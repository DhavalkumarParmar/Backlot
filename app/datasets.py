"""Channel and video datasets that the Audit, Compare, Video, Watchlist and Outliers tools share.

With an API key: exact numbers from the official API (a few units per channel).
Without one: a quick yt-dlp listing. Its views are rounded and its dates are approximate,
so every dataset says which kind it is ("approx": true) and the page shows that.
"""
from __future__ import annotations

import re
import time
from datetime import datetime, timezone

import yt_dlp

import channel_extractor as extractor
import outliers
import ytapi


def video_id(text):
    """Watch, youtu.be, Shorts, live or embed link, or a bare 11-character ID."""
    t = (text or "").strip()
    if re.fullmatch(r"[\w-]{11}", t):
        return t
    m = re.search(r"(?:v=|youtu\.be/|/shorts/|/live/|/embed/)([\w-]{11})(?![\w-])", t)
    if not m:
        raise ValueError("That doesn't look like a YouTube video link.")
    return m.group(1)


def channel(text, limit=100, log=print):
    limit = max(10, min(int(limit), 500))
    extractor.channel_base(text)  # friendly error for bad input
    return _channel_api(text, limit, log) if ytapi.has_key() else _channel_free(text, limit, log)


def _channel_api(text, limit, log):
    cid = outliers.resolve_channel(text)
    info = ytapi.channels([cid]).get(cid)
    if not info:
        raise ValueError("Channel not found. Check the handle or URL.")
    log(f"Reading {info['title']}'s last {limit} uploads…")
    stats = ytapi.videos(ytapi.uploads(cid, limit))
    vids = [v for v in stats.values() if v["views"] is not None and v["live"] == "none"]
    return {"channel": info, "videos": [_slim(v) for v in vids], "approx": False,
            "fetched_at": time.time()}


def _slim(v):
    v = {**v, "format": outliers.fmt_of(v)}
    v.pop("description", None)
    return v


def _channel_free(text, limit, log):
    base = extractor.channel_base(text)
    key = f"free:{base}:{limit}"
    hit = ytapi.STORE.get(key, 3 * 3600)
    if hit:
        return hit
    ch, rows = extractor.list_channel(text, ("videos", "shorts"), limit, log=log)
    vids = [{"id": r["id"], "title": r["title"], "channel_id": ch["id"],
             "channel_title": ch["title"], "duration": r["duration_seconds"],
             "published": f"{r['publish_date']}T12:00:00Z" if r["publish_date"] else "",
             "views": r["views"], "likes": None, "comments": None, "tags": [],
             "thumb": f"https://i.ytimg.com/vi/{r['id']}/mqdefault.jpg",
             "format": "short" if r["type"] == "Short" else "long"}
            for r in rows if r["views"] is not None and r["live_status"] != "is_upcoming"]
    vids.sort(key=lambda v: v["published"], reverse=True)
    out = {"channel": {"id": ch["id"], "title": ch["title"], "handle": ch["handle"],
                       "subs": ch["subscribers"], "thumb": ch["avatar"], "views": None,
                       "video_count": None},
           "videos": vids, "approx": True, "fetched_at": time.time()}
    if vids:
        ytapi.STORE.put(key, out)
    return out


def video(text, log=print):
    """One video with its description and tags, plus its channel's recent uploads for context."""
    vid = video_id(text)
    log("Reading the video…")
    if ytapi.has_key():
        v = ytapi.videos([vid]).get(vid)
        if not v:
            raise ValueError("That video is private, removed or doesn't exist.")
        v = {**v, "format": outliers.fmt_of(v)}
    else:
        v = ytapi.STORE.get(f"freevideo:{vid}", 3 * 3600)
        if not v:
            with yt_dlp.YoutubeDL(extractor.BASE_OPTS) as ydl:
                d = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False,
                                     process=False)
            ts = d.get("timestamp")
            day = extractor.date_from(d)
            v = {"id": vid, "title": d.get("title") or "", "channel_id": d.get("channel_id") or "",
                 "channel_title": d.get("channel") or "", "duration": d.get("duration"),
                 "published": (datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                               if ts else f"{day}T12:00:00Z" if day else ""),
                 "views": d.get("view_count"), "likes": d.get("like_count"),
                 "comments": d.get("comment_count"), "tags": d.get("tags") or [],
                 "description": d.get("description") or "",
                 "thumb": f"https://i.ytimg.com/vi/{vid}/mqdefault.jpg"}
            v["format"] = outliers.fmt_of(v)
            ytapi.STORE.put(f"freevideo:{vid}", v)
    ctx = channel(v["channel_id"], 100, log) if v["channel_id"] else {"channel": {}, "videos": []}
    return {"video": v, **ctx}


def comments(text, limit=300, order="relevance", log=print):
    vid = video_id(text)
    if not ytapi.has_key():
        raise ytapi.ApiError("Reading comments needs a free API key. Add one in Settings, "
                             "or paste comments in by hand.", "noKey")
    v = ytapi.videos([vid]).get(vid)
    if not v:
        raise ValueError("That video is private, removed or doesn't exist.")
    rows = ytapi.comments(vid, max(100, min(int(limit), 1000)),
                          "time" if order == "time" else "relevance", log)
    return {"video": _slim({**v}), "comments": rows}
