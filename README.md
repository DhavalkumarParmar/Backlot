# Backlot

A free toolkit for YouTube creators that covers the whole job: find an idea, package it, write it,
plan it, and learn from the result. It runs on your own computer. No account, no tracking, no
subscription.

*("Backlot" is a working name. It's set in one place: `app/web/js/brand.js`.)*

![Home](docs/home.jpg)

## What's in it

| Research | |
|---|---|
| **Outliers** | Videos that beat their channel's usual, by topic or inside one channel |
| **Keywords** | YouTube's own search suggestions, scored for demand and competition |
| **Channel audit** | Which topics, lengths, titles and upload times work on any channel |
| **Compare channels** | Up to five side by side, and what worked for others that you haven't tried |
| **Video X-ray** | One video against its own channel, with tags, chapters and title checks |
| **Comment miner** | Comments sorted into requests, questions and struggles |
| **Watchlist** | New breakouts from the channels you follow |
| **Channel videos** | Every upload as a table. Export to CSV, Excel or JSON |

| Create | |
|---|---|
| **Title lab** | Write versions, check them, preview them in five places viewers see them |
| **Thumbnail lab** | Your thumbnail at real size among its neighbours, plus contrast and clutter checks |
| **Thumbnail maker** | A simple editor with layers and layouts. Saves a 1280 × 720 PNG |
| **Script studio** | Timing for each section, pacing checks, shot list and a teleprompter |
| **Hook library** | Opening lines, in English and Hinglish, with why each one works |
| **Description builder** | Reusable blocks, chapter and tag checks, tracked links |
| **Caption tools** | Clean, move, fix and convert SRT, VTT and SBV |

| Plan and grow | |
|---|---|
| **Planner** | A board and a calendar, from idea to published |
| **Studio check-up** | Drop in your YouTube Studio export and see which videos to fix first |
| **A/B calculator** | Whether a new title or thumbnail really did better |
| **Earnings and rates** | Ad revenue estimates and a sponsorship rate card |
| **Goals** | Progress to monetization, including the rules that change on 1 February 2027 |

| | |
|---|---|
| ![Channel audit](docs/audit.jpg) | ![Thumbnail lab](docs/thumbnails.jpg) |
| ![Script studio](docs/script.jpg) | ![Planner](docs/planner.jpg) |

Screenshots use the built-in sample data. The channels in them are invented.

## Start it

You need [Python 3.10+](https://www.python.org/downloads/) and, to read channels without an API key,
[Node.js](https://nodejs.org).

```bash
python3 start.py        # Windows: py start.py
```

The first run takes about a minute. The app then opens at http://127.0.0.1:8765. On a Mac you can
also run `./install.sh` once and double-click **Start YT Toolkit.command** after that.

If channel listings stop working, YouTube probably changed something: run `python3 start.py --update`.

**No key yet?** Choose **Try sample data** on the home page to use every tool with invented channels.

## What needs an API key

Topic outliers, keyword scores and reading comments use YouTube's official API with your own free
key. **Settings** shows how to get one in about two minutes; no card is needed. Everything else works
without one, with rounded view counts and approximate dates for channel tools.

Google gives each project 100 searches and 10,000 other units a day. The app counts both, and reuses
answers for a few hours so repeat searches cost nothing.

| Action | Cost |
|---|---|
| Topic outliers, 50 results | 1 search, and usually under 100 units |
| Score one keyword | 1 search and 2 units |
| Audit a channel (150 uploads) | about 8 units |
| Read 300 comments | about 4 units |

## How the numbers work

**Outlier score** = a video's views ÷ the middle view count of that channel's last 30 uploads in the
same format, leaving out the video itself and uploads under 7 days old. It's marked *still early*
under 7 days, and *shaky* with fewer than 8 comparable uploads or a usual under 500 views. Shorts are
videos of 3 minutes or less.

**Keyword scores**, from the top results of one search:
- Demand: views a day of the middle top-20 result, on a log scale where 30,000 a day is 100.
- Competition: 65% channel size (1K to 10M subscribers), 35% share of results uploaded in the last 90 days.
- Opportunity: 55% demand, 35% low competition, 10% share of small channels already reaching 10K views.

**Studio check-up** compares each video with what *your* channel usually gets at that many
impressions (for click-through) and that length (for percentage watched), because both fall naturally
as those grow. Within 8% counts as usual.

Title, thumbnail and script checks are rules of thumb. They don't predict clicks, and the app says so.

## Your data

Your API key, saved work and cached answers stay in `~/.yt-toolkit` on your computer (change it with
`YT_TOOLKIT_DATA`). Saved work gets a daily backup, and Settings can export everything. Cached YouTube
answers are deleted after 30 days. The server only accepts connections from your own computer.

## Command line

```bash
.venv/bin/python app/channel_extractor.py @veritasium --tabs videos,shorts --limit 200 --details --out veritasium.xlsx
```

## For developers

No build step and no framework: a Python standard-library server and plain JavaScript modules.

```
start.py                 set up and run on any system
app/server.py            local web server and jobs
app/ytapi.py             YouTube Data API client, daily limits, cache
app/datasets.py          channel, video and comment data for the tools
app/outliers.py          topic outliers        app/keywords.py   ideas and scores
app/channel_extractor.py yt-dlp listing, CSV and Excel writers
app/workspace.py         saved work and backups
app/web/js/tools/        one file per screen
app/web/js/lib/          the logic behind them, with no page code
app/web/js/demo.js       the sample data
```

To add a tool, write `app/web/js/tools/<name>.js` and list it in `app/web/js/registry.js`.

```bash
.venv/bin/python -m unittest discover tests     # server, against a stand-in YouTube API
node --test tests/lib.test.mjs                  # page logic
```

`tests/browser.mjs` drives the whole app in a browser. The steps are at the top of the file.

---

Not made or endorsed by YouTube or Google. Fonts are Anek and Instrument Sans, under the SIL Open
Font License (`app/web/fonts/LICENSES.txt`).
