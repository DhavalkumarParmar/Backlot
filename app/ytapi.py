"""YouTube Data API v3 client with a local quota meter and response cache.

Quota (since 1 June 2026): searches have their own allowance of 100 calls a day, and every
other read call shares 10,000 units a day. Both reset at midnight Pacific Time. Google has
no "what's left" call, so we count every call we make. Cached answers cost nothing. If
Google says quotaExceeded, that meter goes to full.
https://developers.google.com/youtube/v3/determine_quota_cost
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from threading import Lock
from zoneinfo import ZoneInfo

# Settings (API key) and the cache live outside the repo, so they survive a re-install.
DATA = Path(os.environ.get("YT_TOOLKIT_DATA") or Path.home() / ".yt-toolkit")
DATA.mkdir(parents=True, exist_ok=True)
SETTINGS = DATA / "settings.json"
PT = ZoneInfo("America/Los_Angeles")
API = os.environ.get("YT_API_BASE") or "https://www.googleapis.com/youtube/v3/"
# YouTube's developer policies ask that stored API data is refreshed or deleted after 30 days.
KEEP_DAYS = 30
DEFAULTS = {"api_key": "", "daily_quota": 10000, "daily_searches": 100,
            "region": "US", "language": "en"}


def bucket_of(endpoint):
    return "search" if endpoint == "search" else "units"


class ApiError(Exception):
    def __init__(self, msg, reason=""):
        super().__init__(msg)
        self.reason = reason


# ---------- settings ----------

def load_settings() -> dict:
    s = dict(DEFAULTS)
    if SETTINGS.exists():
        s.update(json.loads(SETTINGS.read_text()))
    return s


def save_settings(updates: dict) -> dict:
    s = load_settings()
    for k in DEFAULTS:
        if k in updates and updates[k] is not None:
            s[k] = updates[k]
    tmp = SETTINGS.with_suffix(".tmp")
    tmp.write_text(json.dumps(s, indent=2))
    os.chmod(tmp, 0o600)
    tmp.replace(SETTINGS)
    return s


# ---------- store (cache + quota log) ----------

class Store:
    def __init__(self, path=DATA / "research.db"):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = Lock()
        with self.lock:
            self.db.executescript("""
                CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, ts REAL, body TEXT);
                CREATE TABLE IF NOT EXISTS usage (day TEXT, bucket TEXT, used INTEGER DEFAULT 0,
                    exhausted INTEGER DEFAULT 0, PRIMARY KEY (day, bucket));
                CREATE TABLE IF NOT EXISTS calls (ts REAL, day TEXT, endpoint TEXT, units INTEGER, note TEXT);
            """)
            self.db.execute("DELETE FROM cache WHERE ts < ?", (time.time() - KEEP_DAYS * 86400,))
            self.db.execute("DELETE FROM calls WHERE ts < ?", (time.time() - KEEP_DAYS * 86400,))
            self.db.commit()

    def get(self, key, ttl):
        with self.lock:
            row = self.db.execute("SELECT ts, body FROM cache WHERE key=?", (key,)).fetchone()
        if row and time.time() - row[0] < ttl:
            return json.loads(row[1])
        return None

    def put(self, key, value):
        with self.lock:
            self.db.execute("REPLACE INTO cache VALUES (?,?,?)",
                            (key, time.time(), json.dumps(value, ensure_ascii=False)))
            self.db.commit()

    def clear_cache(self):
        with self.lock:
            n = self.db.execute("DELETE FROM cache").rowcount
            self.db.commit()
        return n

    def spend(self, endpoint, note=""):
        """Every call costs 1, from the search allowance or from the shared units."""
        day, bucket = pt_day(), bucket_of(endpoint)
        with self.lock:
            self.db.execute("INSERT INTO usage(day, bucket, used) VALUES (?, ?, 1) "
                            "ON CONFLICT(day, bucket) DO UPDATE SET used = used + 1", (day, bucket))
            self.db.execute("INSERT INTO calls VALUES (?,?,?,?,?)",
                            (time.time(), day, endpoint, 1, note[:200]))
            self.db.commit()

    def mark_exhausted(self, bucket):
        with self.lock:
            self.db.execute("INSERT INTO usage(day, bucket, used, exhausted) VALUES (?, ?, 0, 1) "
                            "ON CONFLICT(day, bucket) DO UPDATE SET exhausted = 1",
                            (pt_day(), bucket))
            self.db.commit()

    def used_today(self, bucket):
        with self.lock:
            row = self.db.execute("SELECT used, exhausted FROM usage WHERE day=? AND bucket=?",
                                  (pt_day(), bucket)).fetchone()
        return (row[0], bool(row[1])) if row else (0, False)


def pt_day():
    return datetime.now(PT).strftime("%Y-%m-%d")


def reset_at():
    now = datetime.now(PT)
    nxt = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return nxt.timestamp()


STORE = Store()


def _meter(bucket, limit):
    used, exhausted = STORE.used_today(bucket)
    return {"limit": limit, "used": limit if exhausted else min(used, limit),
            "left": 0 if exhausted else max(0, limit - used)}


def quota_status():
    s = load_settings()
    return {"units": _meter("units", int(s.get("daily_quota") or 10000)),
            "searches": _meter("search", int(s.get("daily_searches") or 100)),
            "resets_at": reset_at(), "has_key": bool(s.get("api_key"))}


def has_key():
    return bool(load_settings().get("api_key"))


# ---------- calls ----------

def _call(endpoint, params, ttl, note=""):
    s = load_settings()
    key = s.get("api_key")
    if not key:
        raise ApiError("Add your YouTube API key in Settings first.", "noKey")
    clean = {k: v for k, v in params.items() if v not in (None, "")}
    cache_key = endpoint + "?" + urllib.parse.urlencode(sorted(clean.items()))
    if ttl:
        hit = STORE.get(cache_key, ttl)
        if hit is not None:
            return hit
    bucket = bucket_of(endpoint)
    if quota_status()["searches" if bucket == "search" else "units"]["left"] < 1:
        what = "topic searches are" if bucket == "search" else "API units are"
        raise ApiError(f"Today's {what} used up. They reset at midnight Pacific Time.",
                       "quotaExceeded")
    url = API + endpoint + "?" + urllib.parse.urlencode({**clean, "key": key})
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = json.loads(r.read())
    except urllib.error.HTTPError as e:
        STORE.spend(endpoint, f"error {e.code}: {note}")  # failed calls still count
        try:
            err = json.loads(e.read())["error"]
            reason = (err.get("errors") or [{}])[0].get("reason", "")
            msg = err.get("message", str(e))
        except Exception:
            reason, msg = "", str(e)
        if reason in ("quotaExceeded", "dailyLimitExceeded"):
            STORE.mark_exhausted(bucket)
            raise ApiError("YouTube says today's quota is used up. It resets at midnight "
                           "Pacific Time.", reason)
        if reason in ("keyInvalid", "badRequest") and "API key" in msg:
            raise ApiError("YouTube rejected the API key. Check it in Settings.", "keyInvalid")
        if reason in ("accessNotConfigured", "SERVICE_DISABLED") or "has not been used" in msg:
            raise ApiError("YouTube Data API v3 isn't enabled for this key's project. Enable it "
                           "in Google Cloud Console → APIs & Services → Library.", reason)
        if reason == "commentsDisabled":
            raise ApiError("Comments are turned off on that video.", reason)
        if reason in ("videoNotFound", "playlistNotFound", "channelNotFound"):
            raise ApiError("YouTube couldn't find that. Check the link.", reason)
        raise ApiError(f"YouTube API error: {re.sub('<[^>]+>', '', msg)}", reason)
    except urllib.error.URLError as e:
        raise ApiError(f"Couldn't reach YouTube: {e.reason}", "network")
    STORE.spend(endpoint, note)
    if ttl:
        STORE.put(cache_key, body)
    return body


def search(q, *, order="relevance", published_after=None, duration="any", region=None,
           language=None, max_results=50, page_token=None):
    s = load_settings()
    return _call("search", {
        "part": "snippet", "type": "video", "q": q, "order": order, "maxResults": max_results,
        "publishedAfter": published_after, "regionCode": region or s["region"],
        "relevanceLanguage": (language or s["language"]) if (language or s["language"]) != "any" else None,
        "videoDuration": None if duration == "any" else duration, "pageToken": page_token,
    }, ttl=6 * 3600, note=f"search {q!r}")


def videos(ids):
    """Stats for any number of video IDs, 50 per call (1 unit each). Cached per video."""
    out, need = {}, []
    for vid in dict.fromkeys(ids):
        hit = STORE.get(f"video:{vid}", 3 * 3600)
        if hit:
            out[vid] = hit
        else:
            need.append(vid)
    for i in range(0, len(need), 50):
        chunk = need[i:i + 50]
        body = _call("videos", {"part": "snippet,statistics,contentDetails",
                                "id": ",".join(chunk), "maxResults": 50}, ttl=0,
                     note=f"videos x{len(chunk)}")
        for it in body.get("items", []):
            v = slim_video(it)
            out[v["id"]] = v
            STORE.put(f"video:{v['id']}", v)
    return out


def channels(ids):
    out, need = {}, []
    for cid in dict.fromkeys(ids):
        hit = STORE.get(f"channel:{cid}", 24 * 3600)
        if hit:
            out[cid] = hit
        else:
            need.append(cid)
    for i in range(0, len(need), 50):
        chunk = need[i:i + 50]
        body = _call("channels", {"part": "snippet,statistics", "id": ",".join(chunk),
                                  "maxResults": 50}, ttl=0, note=f"channels x{len(chunk)}")
        for it in body.get("items", []):
            st = it.get("statistics", {})
            c = {"id": it["id"], "title": it["snippet"]["title"],
                 "handle": it["snippet"].get("customUrl", ""),
                 "subs": None if st.get("hiddenSubscriberCount") else _int(st.get("subscriberCount")),
                 "video_count": _int(st.get("videoCount")), "views": _int(st.get("viewCount")),
                 "thumb": it["snippet"].get("thumbnails", {}).get("default", {}).get("url", "")}
            out[c["id"]] = c
            STORE.put(f"channel:{c['id']}", c)
    return out


def find_channel(**by):
    """by: id=, forHandle= or forUsername=. 1 unit, cached 30 days. Returns a channel ID or None."""
    body = _call("channels", {"part": "id", **by}, ttl=KEEP_DAYS * 86400, note=f"find {by}")
    items = body.get("items") or []
    return items[0]["id"] if items else None


def uploads(channel_id, limit=100, shelf=None):
    """Newest upload IDs through the channel's uploads playlist: 1 unit per 50, cached 3 h.

    shelf "UULF" (long-form) or "UUSH" (Shorts) reads that format only. Those two playlist
    prefixes work but aren't in Google's docs, so callers fall back to the full list.
    """
    ids, token = [], None
    playlist = (shelf or "UU") + channel_id[2:]
    while len(ids) < limit:
        body = _call("playlistItems", {"part": "contentDetails", "playlistId": playlist,
                                       "maxResults": 50, "pageToken": token},
                     ttl=3 * 3600, note=f"uploads {playlist}")
        ids += [it["contentDetails"]["videoId"] for it in body.get("items", [])]
        token = body.get("nextPageToken")
        if not token:
            break
    return ids[:limit]


def comments(video_id, limit=300, order="relevance", log=print):
    """Top-level comments, 1 unit per 100. Commenter names are not kept."""
    out, token = [], None
    while len(out) < limit:
        body = _call("commentThreads", {"part": "snippet", "videoId": video_id, "order": order,
                                        "maxResults": 100, "textFormat": "plainText",
                                        "pageToken": token}, ttl=6 * 3600,
                     note=f"comments {video_id}")
        for it in body.get("items", []):
            t = it["snippet"]
            c = t["topLevelComment"]["snippet"]
            out.append({"id": it["id"], "text": c.get("textDisplay") or "",
                        "likes": _int(c.get("likeCount")) or 0,
                        "replies": _int(t.get("totalReplyCount")) or 0,
                        "published": c.get("publishedAt", "")})
        log(f"{len(out)} comments read")
        token = body.get("nextPageToken")
        if not token:
            break
    return out[:limit]


def test_key():
    """1 unit. Raises ApiError if the key or project is not usable."""
    _call("videos", {"part": "id", "id": "jNQXAC9IVRw"}, ttl=0, note="key test")


# ---------- helpers ----------

def _int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def iso_duration(s):
    """PT1H2M3S -> seconds."""
    if not s or not s.startswith("P"):
        return None
    total, num, in_time = 0, "", False
    for ch in s[1:]:
        if ch == "T":
            in_time = True
        elif ch.isdigit():
            num += ch
        else:
            n = int(num or 0)
            num = ""
            total += {"D": 86400, "H": 3600, "M": 60 if in_time else 0, "S": 1}.get(ch, 0) * n
    return total


def slim_video(it):
    sn, st, cd = it.get("snippet", {}), it.get("statistics", {}), it.get("contentDetails", {})
    thumbs = sn.get("thumbnails", {})
    thumb = (thumbs.get("medium") or thumbs.get("high") or thumbs.get("default") or {}).get("url", "")
    return {
        "id": it["id"], "title": sn.get("title", ""), "channel_id": sn.get("channelId", ""),
        "channel_title": sn.get("channelTitle", ""), "published": sn.get("publishedAt", ""),
        "duration": iso_duration(cd.get("duration")), "views": _int(st.get("viewCount")),
        "likes": _int(st.get("likeCount")), "comments": _int(st.get("commentCount")),
        "tags": sn.get("tags", []), "thumb": thumb,
        "description": sn.get("description", ""),
        "live": sn.get("liveBroadcastContent", "none"),
        "lang": sn.get("defaultAudioLanguage") or sn.get("defaultLanguage") or "",
    }


def age_days(published_iso):
    if not published_iso:
        return None
    t = datetime.fromisoformat(published_iso.replace("Z", "+00:00"))
    return max((datetime.now(t.tzinfo) - t).total_seconds() / 86400, 1 / 24)
