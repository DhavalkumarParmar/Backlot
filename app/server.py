"""YT Toolkit: one local web app for YouTube research.

Tabs: Channel videos (yt-dlp, no key), Keywords and Outliers (YouTube Data API key),
Settings. Loopback only.

Run:  .venv/bin/python app/server.py --open
"""
import argparse
import json
import re
import sys
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Lock, Thread
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import channel_extractor as ex  # noqa: E402
import keywords  # noqa: E402
import outliers  # noqa: E402
import ytapi  # noqa: E402

PORT = 8765
LOCK = Lock()
CH_JOBS, JOBS = {}, {}  # channel-list jobs, research jobs

KEYWORD_COLS = [("keyword", "Keyword"), ("popularity", "Popularity hint"),
                ("seen", "Seen in expansions"), ("best_rank", "Best autocomplete rank"),
                ("opportunity", "Opportunity"), ("demand", "Demand"), ("competition", "Competition"),
                ("median_views_top20", "Median views (top 20)"),
                ("median_views_per_day_top20", "Median views/day (top 20)"),
                ("median_subs_top20", "Median subs (top 20)"),
                ("uploads_last_90d_in_top50", "Uploads last 90d (top 50)"),
                ("small_channels_with_10k_views_in_top20", "Small channels 10k+ (top 20)")]
VIDEO_COLS = [("outlier", "Outlier ×"), ("confidence", "Confidence"), ("flags", "Flags"),
              ("title", "Title"), ("url", "URL"), ("format", "Format"),
              ("channel_title", "Channel"), ("channel_subs", "Channel subs"),
              ("views", "Views"), ("baseline_median", "Channel median views"),
              ("baseline_n", "Baseline videos"), ("vph", "Views/hour"),
              ("age_days", "Age (days)"), ("published", "Published"),
              ("duration", "Duration (s)"), ("likes", "Likes"), ("comments", "Comments"),
              ("tags", "Tags"), ("id", "Video ID"), ("channel_id", "Channel ID")]

# Rough unit cost shown on buttons before you click (cached repeats cost 0)
COSTS = {"ideas": 0, "analyze": 102, "outliers": 110, "channel": 3}
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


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


# ---------- channel videos (yt-dlp) ----------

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
    before = ytapi.STORE.used_today()[0]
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
                    job["result"] = {"analyses": out}
            prog(len(kws), len(kws))
        elif k == "outliers":
            job["result"] = outliers.find(
                p["query"], window_days=int(p.get("window_days") or 0) or None,
                duration=p.get("duration", "any"), order=p.get("order", "viewCount"),
                pages=max(1, min(int(p.get("pages") or 1), 3)),
                region=region, language=lang, log=log, progress=prog)
        elif k == "channel":
            cid = outliers.resolve_channel(p["channel"])
            job["result"] = outliers.channel_outliers(cid, log=log, progress=prog)
        job["stage"] = "done"
    except ytapi.ApiError as e:
        job["stage"], job["error"] = "error", str(e)
    except Exception as e:
        job["stage"], job["error"] = "error", clean_error(e)
    job["spent"] = ytapi.STORE.used_today()[0] - before


def flat_rows(job, kind):
    r = job.get("result") or {}
    if kind == "videos":
        rows = []
        for v in r.get("videos", []):
            v = dict(v)
            v["url"] = (f"https://www.youtube.com/shorts/{v['id']}" if v.get("format") == "short"
                        else f"https://www.youtube.com/watch?v={v['id']}")
            v["flags"] = ", ".join(v.get("flags") or [])
            v["tags"] = ", ".join(v.get("tags") or [])
            rows.append(v)
        return rows, VIDEO_COLS
    rows = []
    analyses = {a["keyword"]: a for a in r.get("analyses", [])}
    for it in r.get("ideas", []) or [{"keyword": k} for k in analyses]:
        row = dict(it)
        a = analyses.get(it["keyword"])
        if a and not a.get("empty"):
            row.update({k: a[k] for k in ("opportunity", "demand", "competition")})
            row.update(a["inputs"])
        rows.append(row)
    return rows, KEYWORD_COLS


def file_name(text, suffix, fmt):
    base = re.sub(r"[^\w-]+", "_", (text or "export").lstrip("@"))[:40].strip("_") or "export"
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

    # ----- GET -----
    def do_GET(self):
        u = urlsplit(self.path)
        q = parse_qs(u.query)
        if u.path == "/":
            return self.send(200, (ROOT / "web" / "index.html").read_bytes(),
                             "text/html; charset=utf-8")
        if u.path == "/api/health":
            return self.send(200, {"app": "yt toolkit"})
        if u.path == "/api/quota":
            return self.send(200, {**ytapi.quota_status(), "costs": COSTS})
        if u.path == "/api/settings":
            s = ytapi.load_settings()
            k = s.get("api_key") or ""
            return self.send(200, {"region": s["region"], "language": s["language"],
                                   "daily_quota": s["daily_quota"],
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
                out = {k: job.get(k) for k in ("kind", "stage", "error", "done", "total",
                                               "result", "spent")}
                out["log"] = job["log"][-6:]
            return self.send(200, out)
        self.send(404, {"error": "Not found"})

    # ----- POST -----
    def do_POST(self):
        if self.headers.get("Origin") not in (None, f"http://127.0.0.1:{PORT}",
                                              f"http://localhost:{PORT}"):
            return self.send(403, {"error": "Forbidden"})
        u = urlsplit(self.path)
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        except json.JSONDecodeError:
            return self.send(400, {"error": "Bad JSON"})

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

        # keywords + outliers
        if u.path == "/api/jobs":
            kind = body.get("kind")
            p = body.get("params") or {}
            need = {"ideas": "seed", "analyze": "keywords", "outliers": "query", "channel": "channel"}
            if kind not in need or not p.get(need[kind]):
                return self.send(400, {"error": "Type something to search first."})
            job = {"id": uuid.uuid4().hex[:12], "kind": kind, "params": p, "stage": "running",
                   "log": [], "result": None, "done": 0, "total": 0, "spent": 0}
            remember(JOBS, job, 30)
            Thread(target=run_job, args=(job,), daemon=True).start()
            return self.send(200, {"id": job["id"]})
        m = re.fullmatch(r"/api/jobs/([\w-]+)/export", u.path)
        if m:
            with LOCK:
                job = JOBS.get(m.group(1))
            return self.export_research(job, body)
        self.send(404, {"error": "Not found"})

    def save_settings(self, body):
        upd = {k: body[k] for k in ("region", "language") if body.get(k)}
        if body.get("daily_quota"):
            upd["daily_quota"] = max(100, int(body["daily_quota"]))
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

    def export_research(self, job, body):
        if not job or not job.get("result"):
            return self.send(404, {"error": "Nothing to export yet"})
        fmt = "xlsx" if body.get("format") == "xlsx" else "csv"
        kind = "videos" if job["kind"] in ("outliers", "channel") else "keywords"
        rows, cols = flat_rows(job, kind)
        if kind == "keywords" and isinstance(body.get("rows"), list):
            rows = body["rows"]  # the page merges ideas with their analyses
        ids = body.get("ids")
        if ids:  # keep the table's order and filter
            key = "id" if kind == "videos" else "keyword"
            by = {r[key]: r for r in rows}
            rows = [by[i] for i in ids if i in by]
        data = ex.to_xlsx(rows, cols) if fmt == "xlsx" else ex.to_csv(rows, cols)
        p = job["params"]
        name = p.get("seed") or p.get("query") or p.get("channel") or "research"
        self.send(200, data, XLSX if fmt == "xlsx" else "text/csv; charset=utf-8",
                  {"Content-Disposition": file_name(name, kind, fmt)})


def main():
    global PORT
    p = argparse.ArgumentParser(description="YT Toolkit local web app")
    p.add_argument("--open", action="store_true", help="open the browser")
    p.add_argument("--port", type=int, default=PORT)
    a = p.parse_args()
    PORT = a.port
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://127.0.0.1:{PORT}"
    print(f"YT Toolkit running at {url}  (close this window or press Control-C to stop)")
    if a.open:
        webbrowser.open(url)
    srv.serve_forever()


if __name__ == "__main__":
    main()
