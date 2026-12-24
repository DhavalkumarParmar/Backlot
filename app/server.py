"""Local web server: serves the app in ./web and does the work that needs the network.

Loopback only. Endpoints:
  GET  /api/health, /api/quota, /api/settings, /api/workspace
  POST /api/settings, /api/jobs, /api/channel, /api/export, /api/cache/clear
  PUT  /api/workspace/<collection>

Run:  .venv/bin/python app/server.py --open
"""
import argparse
import json
import mimetypes
import re
import sys
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Lock, Thread
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
sys.path.insert(0, str(ROOT))

import channel_extractor as ex  # noqa: E402
import datasets  # noqa: E402
import keywords  # noqa: E402
import outliers  # noqa: E402
import workspace  # noqa: E402
import ytapi  # noqa: E402

# The app's name lives in one file: web/js/brand.js
BRAND = re.search(r'NAME = "([^"]+)"', (WEB / "js" / "brand.js").read_text()).group(1)
PORT = 8765
MAX_BODY = 25_000_000
# Only this app's own scripts may run; pictures may also come from YouTube's image hosts.
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; "
       "base-uri 'none'; frame-ancestors 'none'; connect-src 'self'; img-src 'self' data: blob: "
       "https://*.ytimg.com https://*.ggpht.com https://*.googleusercontent.com")
LOCK = Lock()
CH_JOBS, JOBS = {}, {}  # channel-list jobs, research jobs
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MIME = {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
        ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml",
        ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}


def clean_error(e):
    msg = re.sub(r"\x1b\[[0-9;]*m", "", str(e)).replace("ERROR: ", "")
    if "404" in msg:
        return "Channel not found. Check the handle or URL."
    if "Sign in to confirm" in msg or "429" in msg:
        return "YouTube is rate-limiting this computer. Wait a while and try again."
    return msg[:400]


def remember(store, job, keep):
    with LOCK:
        store[job["id"]] = job
        for old in list(store)[:-keep]:
            store.pop(old, None)


# ---------- channel videos ----------

def fill_from_api(rows, job, log):
    missing = 0
    for i in range(0, len(rows), 50):
        if job["cancel"].is_set():
            raise ex.Cancelled()
        part = rows[i:i + 50]
        stats = ytapi.videos([r["id"] for r in part])
        for r in part:
            v = stats.get(r["id"])
            if not v:
                missing += 1
                r["availability"] = "unavailable"
                continue
            r.update(views=v["views"], likes=v["likes"], comments=v["comments"],
                     publish_date=v["published"][:10], date_exact=True,
                     duration_seconds=v["duration"], duration=ex.fmt_duration(v["duration"]),
                     tags=", ".join(v["tags"]), description=v.get("description", ""),
                     availability="public")
        job["done"] = min(i + 50, len(rows))
    job["failed"] = missing
    log(f"Details read for {len(rows) - missing} videos")


def run_channel_job(job):
    def log(msg):
        with LOCK:
            job["log"] = (job["log"] + [msg])[-200:]

    try:
        job["stage"] = "listing"
        channel, rows = ex.list_channel(job["input"], job["tabs"], job["limit"], log=log,
                                        cancel=job["cancel"])
        with LOCK:
            job["channel"], job["rows"] = channel, rows
        if job["details"] and rows:
            job["stage"] = "details"
            job["total"] = len(rows)
            if ytapi.has_key():  # exact numbers for 50 videos per request
                fill_from_api(rows, job, log)
                job["stage"] = "done"
                return

            def prog(done, total):
                job["done"] = done

            job["failed"] = ex.add_details(rows, job["workers"], log=log, progress=prog,
                                           cancel=job["cancel"])
        job["stage"] = "done"
    except ex.Cancelled:
        job["stage"] = "cancelled"
    except Exception as e:  # report, don't crash the server
        job["stage"], job["error"] = "error", clean_error(e)


# ---------- keywords + outliers (Data API) ----------

def run_job(job):
    def log(msg):
        with LOCK:
            job["log"] = (job["log"] + [msg])[-50:]

    def prog(done, total):
        job["done"], job["total"] = done, total

    p = job["params"]
    s = ytapi.load_settings()
    region = p.get("region") or s["region"]
    lang = p.get("language") or s["language"]
    try:
        k = job["kind"]
        if k == "ideas":
            job["result"] = {"ideas": keywords.ideas(p["seed"], region, lang, log=log)}
        elif k == "analyze":
            out = []
            kws = [w for w in p["keywords"] if w.strip()][:10]
            for i, kw in enumerate(kws):
                prog(i, len(kws))
                out.append(keywords.analyze(kw.strip(), region, lang, log=log))
                with LOCK:
                    job["result"] = {"analyses": list(out)}
            prog(len(kws), len(kws))
        elif k == "outliers":
            job["result"] = outliers.find(
                p["query"], window_days=int(p.get("window_days") or 0) or None,
                duration=p.get("duration", "any"), order=p.get("order", "viewCount"),
                pages=max(1, min(int(p.get("pages") or 1), 3)),
                region=region, language=lang, log=log, progress=prog)
        elif k == "channel":
            job["result"] = datasets.channel(p["channel"], int(p.get("limit") or 100), log=log)
        elif k == "video":
            job["result"] = datasets.video(p["video"], log=log)
        elif k == "comments":
            job["result"] = datasets.comments(p["video"], int(p.get("limit") or 300),
                                              p.get("order", "relevance"), log=log)
        job["stage"] = "done"
    except ytapi.ApiError as e:
        job["reason"] = e.reason
        job["stage"], job["error"] = "error", str(e)
    except Exception as e:
        job["stage"], job["error"] = "error", clean_error(e)


NEEDS = {"ideas": "seed", "analyze": "keywords", "outliers": "query", "channel": "channel",
         "video": "video", "comments": "video"}


def file_name(text, suffix, fmt):
    base = re.sub(r"[^A-Za-z0-9_-]+", "_", (text or "export").lstrip("@"))[:40].strip("_") or "export"
    return f'attachment; filename="{base}_{suffix}.{fmt}"'


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json; charset=utf-8", headers=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        elif isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def local_only(self):
        """Refuse other websites: they could otherwise reach this server through the browser."""
        ok = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
        origin = self.headers.get("Origin")
        if self.headers.get("Host") in ok and (origin is None or origin.split("://")[-1] in ok):
            return True
        self.send(403, {"error": "Forbidden"})
        return False

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ValueError("That's too large to save.")
        data = json.loads(self.rfile.read(n) or b"{}")
        if not isinstance(data, dict):
            raise ValueError("Bad request")
        return data

    def static(self, path):
        f = (WEB / unquote(path).lstrip("/")).resolve()
        if path == "/":
            f = WEB / "index.html"
        if not f.is_relative_to(WEB) or not f.is_file():
            return self.send(404, {"error": "Not found"})
        ctype = MIME.get(f.suffix) or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith("json"):
            ctype += "; charset=utf-8"
        self.send(200, f.read_bytes(), ctype, {"Content-Security-Policy": CSP,
                                                "X-Content-Type-Options": "nosniff"})

    # ----- GET -----
    def do_GET(self):
        if not self.local_only():
            return
        u = urlsplit(self.path)
        q = parse_qs(u.query)
        if not u.path.startswith("/api/"):
            return self.static(u.path)
        if u.path == "/api/health":
            return self.send(200, {"app": BRAND})
        if u.path == "/api/quota":
            return self.send(200, ytapi.quota_status())
        if u.path == "/api/workspace":
            return self.send(200, workspace.read())
        if u.path == "/api/settings":
            s = ytapi.load_settings()
            k = s.get("api_key") or ""
            return self.send(200, {"region": s["region"], "language": s["language"],
                                   "daily_quota": s["daily_quota"],
                                   "daily_searches": s["daily_searches"],
                                   "new": not ytapi.SETTINGS.exists(),
                                   "key_hint": f"…{k[-4:]}" if k else ""})
        m = re.fullmatch(r"/api/channel/([\w-]+)", u.path)
        if m:
            with LOCK:
                job = CH_JOBS.get(m.group(1))
                if not job:
                    return self.send(404, {"error": "No such job"})
                out = {k: job.get(k) for k in
                       ("stage", "error", "channel", "done", "total", "failed", "details")}
                out["log"] = job["log"][-8:]
                rows = job.get("rows") or []
                if q.get("rows", ["0"])[0] == "1":
                    out["rows"] = rows
                out["row_count"] = len(rows)
            return self.send(200, out)
        m = re.fullmatch(r"/api/jobs/([\w-]+)", u.path)
        if m:
            with LOCK:
                job = JOBS.get(m.group(1))
                if not job:
                    return self.send(404, {"error": "No such job"})
                out = {k: job.get(k) for k in ("kind", "stage", "error", "reason", "done",
                                               "total", "result")}
                out["log"] = job["log"][-6:]
            return self.send(200, out)
        self.send(404, {"error": "Not found"})

    # ----- POST -----
    def do_POST(self):
        if not self.local_only():
            return
        u = urlsplit(self.path)
        try:
            body = self.body()
            return self.post(u, body)
        except (ValueError, TypeError) as e:  # bad JSON, or a wrong type in a field
            return self.send(400, {"error": str(e)[:200] or "Bad request"})

    def do_PUT(self):
        if not self.local_only():
            return
        m = re.fullmatch(r"/api/workspace/([a-z]+)", urlsplit(self.path).path)
        try:
            body = self.body()
            if not m or "value" not in body:
                return self.send(404, {"error": "Not found"})
            workspace.write(m.group(1), body["value"])
        except ValueError as e:
            return self.send(400, {"error": str(e)[:200]})
        return self.send(200, {"ok": True})

    def post(self, u, body):
        if u.path == "/api/settings":
            return self.save_settings(body)

        # channel videos
        if u.path == "/api/channel":
            try:
                ex.channel_base(body.get("channel", ""))
            except ValueError as e:
                return self.send(400, {"error": str(e)})
            tabs = [t for t in body.get("tabs") or ["videos"] if t in ex.TABS] or ["videos"]
            job = {"id": uuid.uuid4().hex[:12], "input": body["channel"], "tabs": tabs,
                   "limit": max(0, min(int(body.get("limit") or 0), 20000)),
                   "details": bool(body.get("details")),
                   "workers": max(1, min(int(body.get("workers") or 4), 8)),
                   "stage": "queued", "log": [], "rows": None, "channel": None,
                   "done": 0, "total": 0, "failed": 0, "cancel": Event()}
            remember(CH_JOBS, job, 20)
            Thread(target=run_channel_job, args=(job,), daemon=True).start()
            return self.send(200, {"id": job["id"]})
        m = re.fullmatch(r"/api/channel/([\w-]+)/(export|cancel)", u.path)
        if m:
            with LOCK:
                job = CH_JOBS.get(m.group(1))
            if not job:
                return self.send(404, {"error": "No such job"})
            if m.group(2) == "cancel":
                job["cancel"].set()
                return self.send(200, {"ok": True})
            return self.export_channel(job, body.get("format", "csv"), body.get("ids"))

        if u.path == "/api/cache/clear":
            return self.send(200, {"removed": ytapi.STORE.clear_cache()})
        if u.path == "/api/export":
            return self.export_rows(body)

        # research jobs
        if u.path == "/api/jobs":
            kind = body.get("kind")
            p = body.get("params") or {}
            if kind not in NEEDS or not p.get(NEEDS[kind]):
                return self.send(400, {"error": "Type something to search first."})
            job = {"id": uuid.uuid4().hex[:12], "kind": kind, "params": p, "stage": "running",
                   "log": [], "result": None, "done": 0, "total": 0}
            remember(JOBS, job, 30)
            Thread(target=run_job, args=(job,), daemon=True).start()
            return self.send(200, {"id": job["id"]})
        self.send(404, {"error": "Not found"})

    def save_settings(self, body):
        upd = {k: body[k] for k in ("region", "language") if body.get(k)}
        if body.get("daily_quota"):
            upd["daily_quota"] = max(100, int(body["daily_quota"]))
        if body.get("daily_searches"):
            upd["daily_searches"] = max(1, int(body["daily_searches"]))
        if body.get("remove_key"):
            upd["api_key"] = ""
        new_key = (body.get("api_key") or "").strip()
        if new_key:
            if not re.fullmatch(r"[\w-]{30,60}", new_key):
                return self.send(400, {"error": "That doesn't look like an API key."})
            old = ytapi.load_settings().get("api_key")
            ytapi.save_settings({"api_key": new_key})
            try:
                ytapi.test_key()
            except ytapi.ApiError as e:
                ytapi.save_settings({"api_key": old or ""})
                return self.send(400, {"error": str(e)})
        ytapi.save_settings(upd)
        return self.send(200, {"ok": True})

    def export_channel(self, job, fmt, ids=None):
        types = {"csv": "text/csv; charset=utf-8", "json": "application/json", "xlsx": XLSX}
        if fmt not in types:
            return self.send(400, {"error": "format must be csv, xlsx or json"})
        with LOCK:
            rows = list(job.get("rows") or [])
        if not rows:
            return self.send(404, {"error": "Nothing to export yet"})
        if ids:  # export in the order and filter the user sees
            by_id = {r["id"]: r for r in rows}
            rows = [by_id[i] for i in ids if i in by_id]
        ch = job["channel"] or {}
        self.send(200, ex.export(ch, rows, fmt), types[fmt],
                  {"Content-Disposition": file_name(ch.get("handle") or ch.get("id"), "videos", fmt)})

    def export_rows(self, body):
        """Any table on the page: {name, format, columns: [[key, heading]], rows: [{...}]}."""
        rows = [r for r in body.get("rows") or [] if isinstance(r, dict)]
        cols = [(str(k), str(h)) for k, h in body.get("columns") or []]
        if not rows or not cols:
            return self.send(400, {"error": "Nothing to export yet"})
        fmt = "xlsx" if body.get("format") == "xlsx" else "csv"
        data = ex.to_xlsx(rows, cols) if fmt == "xlsx" else ex.to_csv(rows, cols)
        self.send(200, data, XLSX if fmt == "xlsx" else "text/csv; charset=utf-8",
                  {"Content-Disposition": file_name(body.get("name"), "export", fmt)})


def main():
    global PORT
    p = argparse.ArgumentParser(description=f"{BRAND} local web app")
    p.add_argument("--open", action="store_true", help="open the browser")
    p.add_argument("--port", type=int, default=PORT)
    a = p.parse_args()
    PORT = a.port
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://127.0.0.1:{PORT}"
    print(f"{BRAND} running at {url}  (close this window or press Control-C to stop)")
    if a.open:
        webbrowser.open(url)
    srv.serve_forever()


if __name__ == "__main__":
    main()
