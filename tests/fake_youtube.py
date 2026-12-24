"""A stand-in for the YouTube Data API, so tests need no key, quota or network.

Three channels with 60 long videos and 20 Shorts each. One video per channel is a 10x hit.
Run it by hand:  python tests/fake_youtube.py 8899
then start the app with  YT_API_BASE=http://127.0.0.1:8899/
"""
import json
import sys
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import parse_qs, urlsplit

CH = {f"UC{c * 22}": {"title": t, "handle": h, "subs": s, "base": b}
      for c, t, h, s, b in (("a", "Alpha", "@alpha", 50_000, 10_000),
                            ("b", "Beta <b>", "@beta", 900_000, 200_000),
                            ("c", "Gamma", "@gamma", 2_000, 900))}
NOW = datetime.now(timezone.utc)
VIDS = {}
for n, (cid, c) in enumerate(CH.items()):
    for i in range(80):
        short = i % 4 == 3
        vid = f"{'abc'[n]}{i:02d}{'_' * 8}"
        VIDS[vid] = {"cid": cid, "i": i, "short": short, "date": NOW - timedelta(days=2 + i * 3),
                     "views": c["base"] * (10 if i == 5 else 1) + i,
                     "title": f"{'How to' if i % 2 else 'Why'} build thing {i} <script>alert(1)</script>"}
CALLS = []


def video(vid):
    v = VIDS[vid]
    c = CH[v["cid"]]
    return {"id": vid, "snippet": {"title": v["title"], "channelId": v["cid"], "channelTitle": c["title"],
                                   "publishedAt": v["date"].strftime("%Y-%m-%dT%H:%M:%SZ"),
                                   "tags": ["one", "two"], "description": "0:00 Start\n1:00 Middle\n2:00 End",
                                   "thumbnails": {"medium": {"url": "https://i.ytimg.com/vi/x/mqdefault.jpg"}},
                                   "liveBroadcastContent": "none"},
            "statistics": {"viewCount": str(v["views"]), "likeCount": str(v["views"] // 20), "commentCount": "12"},
            "contentDetails": {"duration": "PT45S" if v["short"] else "PT12M5S"}}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, body, code=200):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def fail(self, code, reason, msg="failed"):
        self.reply({"error": {"code": code, "message": msg, "errors": [{"reason": reason}]}}, code)

    def page(self, items, q, size):
        at = int(q.get("pageToken") or 0)
        out = {"items": items[at:at + size], "pageInfo": {"totalResults": len(items)}}
        if at + size < len(items):
            out["nextPageToken"] = str(at + size)
        self.reply(out)

    def do_GET(self):
        u = urlsplit(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        end = u.path.rsplit("/", 1)[-1]
        CALLS.append((end, q))
        if q.get("key", "").startswith("bad"):
            return self.fail(400, "badRequest", "API key not valid. Please pass a valid API key.")
        if end == "search":
            if q["q"] == "quota":
                return self.fail(403, "quotaExceeded")
            after = q.get("publishedAfter", "")
            hits = [v for v in VIDS if VIDS[v]["date"].strftime("%Y-%m-%dT%H:%M:%SZ") > after and VIDS[v]["i"] < 30]
            return self.page([{"id": {"videoId": v}} for v in hits], q, 50)
        if end == "videos":
            return self.reply({"items": [video(v) for v in q["id"].split(",") if v in VIDS]})
        if end == "channels":
            ids = q["id"].split(",") if "id" in q else [c for c in CH if CH[c]["handle"] == q.get("forHandle")]
            return self.reply({"items": [{"id": c, "snippet": {"title": CH[c]["title"], "customUrl": CH[c]["handle"], "thumbnails": {}},
                                          "statistics": {"subscriberCount": str(CH[c]["subs"]), "videoCount": "80", "viewCount": "123"}}
                                         for c in ids if c in CH]})
        if end == "playlistItems":
            pid = q["playlistId"]
            shelf, rest = (pid[:4], pid[4:]) if pid[:4] in ("UULF", "UUSH") else ("UU", pid[2:])
            cid = "UC" + rest
            if cid not in CH or (shelf == "UUSH" and cid.endswith("c")):  # Gamma has no Shorts shelf
                return self.fail(404, "playlistNotFound")
            ids = [v for v in VIDS if VIDS[v]["cid"] == cid and
                   (shelf == "UU" or VIDS[v]["short"] == (shelf == "UUSH"))]
            return self.page([{"contentDetails": {"videoId": v}} for v in ids], q, 50)
        if end == "commentThreads":
            if q["videoId"].startswith("b"):
                return self.fail(403, "commentsDisabled")
            texts = ["Can you make a video about tents?", "How long did this take?", "I'm stuck at step two", "Love it", "At 1:23 I laughed"]
            return self.page([{"id": str(i), "snippet": {"totalReplyCount": i % 3, "topLevelComment": {"snippet": {
                "textDisplay": texts[i % 5] + f" {i}", "likeCount": i, "publishedAt": "2026-12-01T00:00:00Z", "authorDisplayName": "Someone"}}}}
                for i in range(230)], q, 100)
        self.fail(404, "notFound")


def start(port=0):
    srv = ThreadingHTTPServer(("127.0.0.1", port), H)
    Thread(target=srv.serve_forever, daemon=True).start()
    return srv


if __name__ == "__main__":
    s = start(int(sys.argv[1]) if len(sys.argv) > 1 else 8899)
    print("Fake API on", s.server_address)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass
