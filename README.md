# YT Toolkit

A local YouTube research app for your Mac. One window, four tabs:

| Tab | What it does | Needs an API key? |
|---|---|---|
| **Channel videos** | Every video, Short and live stream of a channel with date, duration, views, likes, comments, tags and description. Sort, filter, copy links, export CSV / Excel / JSON. | No |
| **Keywords** | Keyword ideas from YouTube's own search suggestions, then Demand / Competition / Opportunity scores for the ones you pick. | Ideas: no. Scores: yes |
| **Outliers** | Videos that did far better than their channel's usual, by topic or inside one channel, with a confidence label. | Yes |
| **Settings** | Your YouTube Data API key, region, language and daily quota. | — |

Everything runs on your Mac at http://127.0.0.1:8765. Nothing is uploaded anywhere.

## Install (fresh Mac)

1. Install [Homebrew](https://brew.sh) if you don't have it.
2. Download this repo: `git clone https://github.com/<you>/yt-toolkit.git`
   (or **Code → Download ZIP** on GitHub and unzip it).
3. In Terminal, inside the folder: `./install.sh`
   It installs Python 3.12 and Node with Homebrew if they're missing, then creates a private
   `.venv` with yt-dlp. Run it again any time to update yt-dlp (do this if YouTube changes
   break something).

## Use

Double-click **Start YT Toolkit.command**. The app opens in your browser. Keep the
Terminal window open while you use it; close it to stop.

The first time macOS may block the file: right-click it → **Open** → **Open**.

For Keywords scores and Outliers, open **Settings** and paste a free YouTube Data API key
(steps are on that page; no card needed). The key is saved only on this Mac in
`~/.yt-toolkit/settings.json`, so it survives re-installing the app.

## How the numbers work

**Quota.** Google gives 10,000 units a day, reset at midnight Pacific (1:30 PM IST). The
meter counts the documented cost of every call this app makes: search 100, video and
channel lookups 1 per 50 items. Cached answers cost 0. Every button shows its cost first.

**Keyword scores** (≈102 units, cached 6 h), from the top 50 results:
- Demand = median views/day of the top 20 (log scale, 30k/day = 100).
- Competition = 65% median subscribers of the top 20 channels (1k → 10M) + 35% share of
  the top 50 uploaded in the last 90 days.
- Opportunity = 55% demand + 35% (100 − competition) + 10% share of small channels
  (<100K subs) with 10K+ views in the top 20.

**Outlier score** = video views ÷ median views of the same channel's last 30 uploads of
the same format (Short = 3 min or less), excluding the video itself and uploads under
7 days old. Confidence is **high** with 8+ comparable uploads and a 500+ view channel
median, **medium** for videos under 7 days old, **low** otherwise. With "any time", old
hits from channels that have since slowed down score high, so use a 30- or 90-day window
to see what works now.

**Channel videos.** "Full details" makes one extra request per video (about 1 s each,
4 in parallel). Untick it for a whole channel in seconds, with approximate dates and
rounded views (marked `~`). Private, removed or members-only videos are skipped and
counted as "could not be read".

## Command line

```bash
.venv/bin/python app/channel_extractor.py @veritasium --tabs videos,shorts --limit 200 --details --out veritasium.xlsx
```

## Files

```
install.sh                 one-time setup / update
Start YT Toolkit.command   double-click launcher
app/server.py              local web server (all tabs)
app/web/index.html         the interface
app/channel_extractor.py   channel listing + CSV/XLSX/JSON writers (yt-dlp)
app/ytapi.py               YouTube Data API client, quota meter, SQLite cache
app/keywords.py            keyword ideas and scores
app/outliers.py            outlier scoring
```

Settings and the cache live in `~/.yt-toolkit/` (override with `YT_TOOLKIT_DATA`).
