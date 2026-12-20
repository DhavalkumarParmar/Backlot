"""Outlier finder.

outlier score = video views / median views of the same channel's recent uploads
of the same format (Shorts vs long), excluding the video itself and uploads under
7 days old. Channel upload lists come from yt-dlp (no quota); their stats come from
videos.list (1 unit per 50 videos).

Flags tell the user when a score is weak:
  early         video is under 7 days old: still collecting views, compare views/hour
  thin_baseline fewer than 8 comparable uploads on the channel
  tiny_baseline channel median under 500 views: multiples get noisy
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from statistics import median

import yt_dlp

import channel_extractor as extractor
import ytapi

SHORT_MAX = 180          # seconds; Shorts can be up to 3 minutes
BASELINE_N = 30          # recent uploads per format used for the median
LIST_N = 45              # IDs pulled per channel tab (some get excluded)
MIN_AGE_DAYS = 7
class _Quiet:
    def debug(self, m): pass
    def info(self, m): pass
    def warning(self, m): pass
    def error(self, m): pass


YDL_OPTS = {"quiet": True, "no_warnings": True, "skip_download": True, "logger": _Quiet(),
            "extract_flat": "in_playlist", "playlistend": LIST_N,
            "js_runtimes": {"node": {}}, "socket_timeout": 30}


def fmt_of(v):
    d = v.get("duration")
    return "short" if d is not None and d <= SHORT_MAX else "long"


def list_tab(channel_id, fmt):
    """Recent video IDs from a channel's Videos or Shorts tab. Free (yt-dlp), cached 3 days."""
    key = f"tab:{channel_id}:{fmt}"
    hit = ytapi.STORE.get(key, 3 * 86400)
    if hit is not None:
        return hit
    tab = "shorts" if fmt == "short" else "videos"
    try:
        with yt_dlp.YoutubeDL(YDL_OPTS) as ydl:
            info = ydl.extract_info(f"https://www.youtube.com/channel/{channel_id}/{tab}",
                                    download=False)
        ids = [e["id"] for e in info.get("entries") or [] if e.get("id")]
    except Exception:
        ids = []
    ytapi.STORE.put(key, ids)
    return ids


def baselines(pairs, log=print, progress=None):
    """pairs: set of (channel_id, fmt). Returns {(cid, fmt): [video dicts]}."""
    pairs = list(pairs)
    log(f"Listing recent uploads for {len(pairs)} channel/format baselines (free)…")
    done = 0
    lists = {}

    def work(p):
        return p, list_tab(*p)

    with ThreadPoolExecutor(max_workers=6) as pool:
        for p, ids in pool.map(work, pairs):
            lists[p] = ids
            done += 1
            if progress:
                progress(done, len(pairs))
    all_ids = [i for ids in lists.values() for i in ids]
    log(f"Fetching stats for {len(all_ids)} baseline videos (~{-(-len(all_ids) // 50)} units)…")
    stats = ytapi.videos(all_ids)
    return {p: [stats[i] for i in ids if i in stats] for p, ids in lists.items()}


def score(v, pool):
    """Attach outlier score + flags to video v using its channel's pool of same-format uploads."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=MIN_AGE_DAYS)
    fmt = fmt_of(v)
    sample = [x for x in pool
              if x["id"] != v["id"] and x.get("views") is not None and fmt_of(x) == fmt
              and x.get("live") == "none"
              and datetime.fromisoformat(x["published"].replace("Z", "+00:00")) < cutoff]
    sample = sorted({x["id"]: x for x in sample}.values(),  # tabs can overlap
                    key=lambda x: x["published"], reverse=True)
    sample = sample[:BASELINE_N]
    base = median(x["views"] for x in sample) if sample else None
    age = ytapi.age_days(v["published"])
    v["format"] = fmt
    v["age_days"] = round(age, 1)
    v["vph"] = round(v["views"] / (age * 24)) if v.get("views") is not None else None
    v["baseline_median"] = round(base) if base else None
    v["baseline_n"] = len(sample)
    v["outlier"] = round(v["views"] / base, 2) if base and v.get("views") is not None else None
    flags = []
    if age < MIN_AGE_DAYS:
        flags.append("early")
    if len(sample) < 8:
        flags.append("thin_baseline")
    if base is not None and base < 500:
        flags.append("tiny_baseline")
    v["flags"] = flags
    v["confidence"] = ("low" if ("thin_baseline" in flags or "tiny_baseline" in flags
                                 or base is None) else "medium" if "early" in flags
                       else "high")
    return v


def find(query, *, window_days=90, duration="any", order="viewCount", pages=1,
         region=None, language=None, log=print, progress=None):
    """Search a topic and score every result. Cost: 100 per page + a few units for stats."""
    after = None
    if window_days:
        after = (datetime.now(timezone.utc) - timedelta(days=window_days)).strftime(
            "%Y-%m-%dT%H:%M:%SZ")
    ids, token = [], None
    for p in range(pages):
        log(f"Searching {query!r} (page {p + 1})…")
        res = ytapi.search(query, order=order, published_after=after, duration=duration,
                           region=region, language=language, page_token=token)
        ids += [it["id"]["videoId"] for it in res.get("items", []) if it.get("id", {}).get("videoId")]
        token = res.get("nextPageToken")
        if not token:
            break
    cands = [v for v in ytapi.videos(ids).values() if v.get("views") is not None
             and v.get("live") == "none"]
    if duration == "short":   # API "short" means under 4 min; Shorts are up to 3 min
        cands = [v for v in cands if fmt_of(v) == "short"]
    log(f"{len(cands)} videos found")
    pairs = {(v["channel_id"], fmt_of(v)) for v in cands}
    tabs = baselines(pairs, log, progress)
    pool = {}  # channel -> every upload we know of; score() picks the same format by duration
    for (cid, _), vs in tabs.items():
        pool.setdefault(cid, []).extend(vs)
    for v in cands:
        score(v, pool.get(v["channel_id"], []))
    # Short-length uploads often sit on the Videos tab (and vice versa): if a baseline is
    # thin, list the channel's other tab too and score again.
    extra = {(v["channel_id"], "long" if fmt_of(v) == "short" else "short") for v in cands
             if v["baseline_n"] < 8} - pairs
    if extra:
        log(f"Thin baselines: checking {len(extra)} more channel tabs…")
        for (cid, _), vs in baselines(extra, log, progress).items():
            pool.setdefault(cid, []).extend(vs)
        for v in cands:
            if v["baseline_n"] < 8:
                score(v, pool.get(v["channel_id"], []))
    chans = ytapi.channels({v["channel_id"] for v in cands})
    for v in cands:
        v["channel_subs"] = chans.get(v["channel_id"], {}).get("subs")
    cands.sort(key=lambda v: -(v["outlier"] or 0))
    return {"query": query, "videos": cands}


def channel_outliers(channel_id, log=print, progress=None):
    """Every recent video on one channel scored against that channel. A few units only."""
    pools = baselines({(channel_id, "long"), (channel_id, "short")}, log, progress)
    pool = list({v["id"]: v for v in pools[(channel_id, "long")] + pools[(channel_id, "short")]}.values())
    chans = ytapi.channels([channel_id])
    for v in pool:
        score(v, pool)
        v["channel_subs"] = chans.get(channel_id, {}).get("subs")
    pool = [v for v in pool if v.get("views") is not None and v.get("live") == "none"]
    pool.sort(key=lambda v: -(v["outlier"] or 0))
    return {"query": chans.get(channel_id, {}).get("title", channel_id), "videos": pool}


def resolve_channel(text):
    """@handle / URL / UC id -> UC id, via yt-dlp (free)."""
    base = extractor.channel_base(text)
    m = base.rsplit("/", 1)[-1]
    if m.startswith("UC") and len(m) == 24:
        return m
    hit = ytapi.STORE.get(f"resolve:{base}", 30 * 86400)
    if hit:
        return hit
    with yt_dlp.YoutubeDL({**YDL_OPTS, "playlistend": 1}) as ydl:
        info = ydl.extract_info(base + "/videos", download=False)
    cid = info.get("channel_id")
    if not cid:
        raise ValueError("Couldn't find that channel.")
    ytapi.STORE.put(f"resolve:{base}", cid)
    return cid
