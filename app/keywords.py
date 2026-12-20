"""Keyword ideas (free, YouTube autocomplete) and keyword scoring (~102 API units).

Scores are relative, 0-100, and every input is returned so the UI can show the working:
  demand       how many views the top results pull per day right now
  competition  how big the channels ranking are, and how crowded the topic is lately
  opportunity  demand weighed against competition, with a bonus when small channels rank
"""
from __future__ import annotations

import json
import math
import string
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from statistics import median

import ytapi

SUGGEST = "https://suggestqueries.google.com/complete/search"
PREFIXES = {
    "en": ["how", "why", "what", "best", "is"],
    "hi": ["kya", "kaise", "kyu", "how", "why"],
}


def autocomplete(q, region="IN", language="en"):
    key = f"suggest:{region}:{language}:{q}"
    hit = ytapi.STORE.get(key, 24 * 3600)
    if hit is not None:
        return hit
    url = SUGGEST + "?" + urllib.parse.urlencode(
        {"client": "firefox", "ds": "yt", "hl": language if language != "any" else "en",
         "gl": region, "q": q})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=15) as r:
        raw = r.read()
    try:
        out = json.loads(raw.decode("utf-8"))[1]
    except UnicodeDecodeError:
        out = json.loads(raw.decode("latin-1"))[1]
    ytapi.STORE.put(key, out)
    return out


def ideas(seed, region="IN", language="en", deep=True, log=print):
    """Expand a seed with autocomplete. Returns ideas ranked by a free popularity hint.

    hint: YouTube lists more-searched completions first and repeats popular ones across
    many expansions, so we score each idea by its rank and how often it appears.
    """
    seed = seed.strip().lower()
    queries = [seed]
    if deep:
        queries += [f"{seed} {c}" for c in string.ascii_lowercase]
        queries += [f"{p} {seed}" for p in PREFIXES.get(language, PREFIXES["en"])]
    log(f"Asking YouTube autocomplete {len(queries)} times…")
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda q: _safe(autocomplete, q, region, language), queries))
    found = {}
    for qi, (q, sugg) in enumerate(zip(queries, results)):
        for rank, s in enumerate(sugg or []):
            s = s.strip().lower()
            if not s or s == seed:
                continue
            f = found.setdefault(s, {"keyword": s, "seen": 0, "best_rank": 99, "score": 0.0,
                                     "from_seed": False})
            f["seen"] += 1
            f["best_rank"] = min(f["best_rank"], rank + 1)
            # direct completions of the bare seed are the strongest signal
            f["score"] += (3.0 if qi == 0 else 1.0) * (1 - rank / 12)
            f["from_seed"] |= qi == 0
    out = sorted(found.values(), key=lambda f: -f["score"])
    top = out[0]["score"] if out else 1
    for f in out:
        f["popularity"] = round(100 * f["score"] / top)
        f["words"] = len(f["keyword"].split())
    log(f"{len(out)} keyword ideas")
    return out


def _safe(fn, *a):
    try:
        return fn(*a)
    except Exception:
        return []


def _scale(x, lo, hi):
    """log-scale x between 10**lo and 10**hi onto 0-100."""
    if not x or x <= 0:
        return 0
    return round(max(0, min(100, (math.log10(x) - lo) / (hi - lo) * 100)))


def analyze(keyword, region=None, language=None, log=print):
    """One search (100) + videos (1) + channels (1) = ~102 units. Cached for 6 h."""
    log(f"Searching YouTube for {keyword!r}…")
    res = ytapi.search(keyword, order="relevance", region=region, language=language)
    ids = [it["id"]["videoId"] for it in res.get("items", []) if it.get("id", {}).get("videoId")]
    vids = ytapi.videos(ids)
    ranked = [vids[i] for i in ids if i in vids]
    chans = ytapi.channels({v["channel_id"] for v in ranked})
    top = ranked[:20]
    if not top:
        return {"keyword": keyword, "empty": True, "videos": []}

    vpd = [v["views"] / ytapi.age_days(v["published"]) for v in top if v["views"] is not None]
    views = [v["views"] for v in top if v["views"] is not None]
    subs = [chans[v["channel_id"]]["subs"] for v in top
            if v["channel_id"] in chans and chans[v["channel_id"]]["subs"]]
    cutoff = datetime.now(timezone.utc) - timedelta(days=90)
    recent = sum(1 for v in ranked if v["published"] and
                 datetime.fromisoformat(v["published"].replace("Z", "+00:00")) > cutoff)
    small = [v for v in top if v["channel_id"] in chans and (chans[v["channel_id"]]["subs"] or 0) < 100_000]
    small_hits = [v for v in small if v["views"] and v["views"] > 10_000]

    med_vpd = median(vpd) if vpd else 0
    med_subs = median(subs) if subs else 0
    demand = _scale(med_vpd, 0, 4.5)              # 1 view/day … ~30k views/day
    size = _scale(med_subs, 3, 7)                 # 1k … 10M subscribers
    crowd = round(100 * recent / max(len(ranked), 1))
    competition = round(0.65 * size + 0.35 * crowd)
    small_share = round(100 * len(small_hits) / len(top))
    opportunity = round(max(0, min(100, 0.55 * demand + 0.35 * (100 - competition)
                                   + 0.10 * small_share)))

    for v in ranked:
        c = chans.get(v["channel_id"], {})
        v["channel_subs"] = c.get("subs")
        v["age_days"] = round(ytapi.age_days(v["published"]), 1)
        v["vpd"] = round(v["views"] / v["age_days"]) if v["views"] is not None else None

    return {
        "keyword": keyword, "analyzed_at": datetime.now(timezone.utc).isoformat(),
        "demand": demand, "competition": competition, "opportunity": opportunity,
        "inputs": {
            "median_views_top20": round(median(views)) if views else 0,
            "median_views_per_day_top20": round(med_vpd),
            "median_subs_top20": round(med_subs),
            "uploads_last_90d_in_top50": recent, "results_checked": len(ranked),
            "small_channels_with_10k_views_in_top20": len(small_hits),
            "total_results_estimate": res.get("pageInfo", {}).get("totalResults"),
        },
        "videos": ranked[:20],
    }
