"""YouTube Data API v3 client with a local quota meter and response cache.

Quota: Google resets the 10,000 units/day at midnight Pacific Time. Google has no
"units left" call, so we add up the documented cost of every call we make.
Cached answers cost nothing. If Google says quotaExceeded, the meter goes to full.
"""
from __future__ import annotations

import json
import os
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
API = "https://www.googleapis.com/youtube/v3/"
COST = {"search": 100, "videos": 1, "channels": 1, "playlistItems": 1, "videoCategories": 1}
DEFAULTS = {"api_key": "", "daily_quota": 10000, "region": "IN", "language": "en"}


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
                CREATE TABLE IF NOT EXISTS quota (day TEXT PRIMARY KEY, units INTEGER, exhausted INTEGER DEFAULT 0);
                CREATE TABLE IF NOT EXISTS calls (ts REAL, day TEXT, endpoint TEXT, units INTEGER, note TEXT);
            """)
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

    def spend(self, endpoint, units, note=""):
        day = pt_day()
        with self.lock:
            self.db.execute("INSERT INTO quota(day, units) VALUES (?, ?) "
                            "ON CONFLICT(day) DO UPDATE SET units = units + excluded.units",
                            (day, units))
            self.db.execute("INSERT INTO calls VALUES (?,?,?,?,?)",
                            (time.time(), day, endpoint, units, note[:200]))
            self.db.commit()

    def mark_exhausted(self):
        with self.lock:
            self.db.execute("INSERT INTO quota(day, units, exhausted) VALUES (?, 0, 1) "
                            "ON CONFLICT(day) DO UPDATE SET exhausted = 1", (pt_day(),))
            self.db.commit()

    def used_today(self):
        with self.lock:
            row = self.db.execute("SELECT units, exhausted FROM quota WHERE day=?",
                                  (pt_day(),)).fetchone()
        return (row[0], bool(row[1])) if row else (0, False)


def pt_day():
    return datetime.now(PT).strftime("%Y-%m-%d")


def reset_at():
    now = datetime.now(PT)
    nxt = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return nxt.timestamp()


STORE = Store()


def quota_status():
    s = load_settings()
    limit = int(s.get("daily_quota") or 10000)
    used, exhausted = STORE.used_today()
    left = 0 if exhausted else max(0, limit - used)
    return {"limit": limit, "used": min(used, limit) if not exhausted else limit, "left": left,
            "searches_left": left // COST["search"], "exhausted": exhausted,
            "resets_at": reset_at(), "has_key": bool(s.get("api_key"))}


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
    cost = COST[endpoint]
    st = quota_status()
    if st["left"] < cost:
        raise ApiError("Today's API quota is used up. It resets at midnight Pacific Time.",
                       "quotaExceeded")
    url = API + endpoint + "?" + urllib.parse.urlencode({**clean, "key": key})
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = json.loads(r.read())
    except urllib.error.HTTPError as e:
        STORE.spend(endpoint, cost, f"error {e.code}: {note}")  # failed calls still count
        try:
            err = json.loads(e.read())["error"]
            reason = (err.get("errors") or [{}])[0].get("reason", "")
            msg = err.get("message", str(e))
        except Exception:
            reason, msg = "", str(e)
        if reason in ("quotaExceeded", "dailyLimitExceeded"):
            STORE.mark_exhausted()
            raise ApiError("YouTube says today's quota is used up. It resets at midnight "
                           "Pacific Time.", reason)
        if reason in ("keyInvalid", "badRequest") and "API key" in msg:
            raise ApiError("YouTube rejected the API key. Check it in Settings.", "keyInvalid")
        if reason in ("accessNotConfigured", "SERVICE_DISABLED") or "has not been used" in msg:
            raise ApiError("YouTube Data API v3 isn't enabled for this key's project. Enable it "
                           "in Google Cloud Console → APIs & Services → Library.", reason)
        raise ApiError(f"YouTube API error: {msg}", reason)
    except urllib.error.URLError as e:
        raise ApiError(f"Couldn't reach YouTube: {e.reason}", "network")
    STORE.spend(endpoint, cost, note)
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
        "live": sn.get("liveBroadcastContent", "none"),
        "lang": sn.get("defaultAudioLanguage") or sn.get("defaultLanguage") or "",
    }


def age_days(published_iso):
    if not published_iso:
        return None
    t = datetime.fromisoformat(published_iso.replace("Z", "+00:00"))
    return max((datetime.now(t.tzinfo) - t).total_seconds() / 86400, 1 / 24)
