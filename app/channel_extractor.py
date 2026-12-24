"""YouTube channel video list extractor (yt-dlp based).

Two passes:
  1. Fast list: one flat listing per channel tab (videos / shorts / streams).
     Gives title, URL, ID, duration, rounded views and an approximate date.
  2. Details (optional): one request per video, run in parallel. Adds the exact
     publish date and views, likes, comments, tags, description and category.

CLI:
  .venv/bin/python app/channel_extractor.py @veritasium \
      --tabs videos,shorts --limit 200 --details --out veritasium.xlsx
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from threading import Event
from xml.sax.saxutils import escape

import yt_dlp

TABS = ("videos", "shorts", "streams")

COLUMNS = [
    ("channel_title", "Channel Title"),
    ("channel_url", "Channel URL"),
    ("channel_id", "Channel ID"),
    ("position", "Position"),
    ("type", "Type"),
    ("title", "Video Title"),
    ("url", "Video URL"),
    ("id", "Video ID"),
    ("publish_date", "Publish Date"),
    ("date_exact", "Date Exact"),
    ("duration", "Duration"),
    ("duration_seconds", "Duration (s)"),
    ("views", "Views"),
    ("likes", "Likes"),
    ("comments", "Comment Count"),
    ("category", "Category"),
    ("tags", "Tags"),
    ("description", "Description"),
    ("thumbnail", "Thumbnail URL"),
    ("availability", "Availability Status"),
    ("live_status", "Live Status"),
]

BASE_OPTS = {
    "quiet": True,
    "no_warnings": True,
    "skip_download": True,
    "ignore_no_formats_error": True,
    "js_runtimes": {"node": {}},
    "socket_timeout": 30,
    "retries": 3,
}


class Cancelled(Exception):
    pass


# ---------- input ----------

def channel_base(text: str) -> str:
    """Turn a channel URL, @handle or UC... ID into https://www.youtube.com/<id>."""
    s = text.strip()
    if not s:
        raise ValueError("Paste a channel URL, @handle or channel ID.")
    if re.fullmatch(r"UC[\w-]{22}", s):
        return f"https://www.youtube.com/channel/{s}"
    if re.fullmatch(r"@[\w.\-·]+", s):
        return f"https://www.youtube.com/{s}"
    if not re.match(r"https?://", s):
        s = "https://" + s
    m = re.match(
        r"https?://(?:www\.|m\.)?youtube\.com/(@[^/?#]+|channel/UC[\w-]{22}|c/[^/?#]+|user/[^/?#]+)",
        s,
    )
    if not m:
        raise ValueError(
            "That doesn't look like a YouTube channel. Use youtube.com/@handle, "
            "youtube.com/channel/UC…, or just @handle."
        )
    return f"https://www.youtube.com/{m.group(1)}"


# ---------- helpers ----------

def fmt_duration(sec) -> str:
    if sec is None:
        return ""
    sec = int(round(sec))
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def date_from(info) -> str:
    d = info.get("upload_date") or info.get("release_date")
    if d and len(str(d)) == 8:
        d = str(d)
        return f"{d[:4]}-{d[4:6]}-{d[6:]}"
    ts = info.get("timestamp") or info.get("release_timestamp")
    if ts:
        return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")
    return ""


def best_thumb(entry) -> str:
    thumbs = entry.get("thumbnails") or []
    if thumbs:
        return max(thumbs, key=lambda t: (t.get("width") or 0))["url"]
    vid = entry.get("id")
    return f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else ""


# ---------- pass 1: fast list ----------

def list_channel(text, tabs=("videos",), limit=1000, log=print, cancel: Event | None = None):
    """Return (channel_info, rows). Rows are sorted newest first within each tab."""
    base = channel_base(text)
    opts = {
        **BASE_OPTS,
        "extract_flat": "in_playlist",
        "extractor_args": {"youtubetab": {"approximate_date": [""]}},
    }
    if limit:
        opts["playlistend"] = int(limit)
    channel, rows, seen = {}, [], set()
    with yt_dlp.YoutubeDL(opts) as ydl:
        for tab in tabs:
            if cancel and cancel.is_set():
                raise Cancelled()
            log(f"Listing {tab}…")
            try:
                info = ydl.extract_info(f"{base}/{tab}", download=False)
            except yt_dlp.utils.DownloadError as e:
                msg = str(e)
                if "does not have a" in msg and "tab" in msg:
                    log(f"  no {tab} tab on this channel")
                    continue
                raise
            if not channel:
                channel = {
                    "title": info.get("channel") or info.get("uploader") or "",
                    "id": info.get("channel_id") or "",
                    "url": info.get("channel_url") or base,
                    "handle": info.get("uploader_id") or "",
                    "subscribers": info.get("channel_follower_count"),
                    "description": info.get("description") or "",
                    "verified": bool(info.get("channel_is_verified")),
                    "avatar": next(
                        (t["url"] for t in info.get("thumbnails") or []
                         if t.get("id") == "avatar_uncropped"), ""),
                }
            n = 0
            for e in info.get("entries") or []:
                vid = e.get("id")
                if not vid or vid in seen:
                    continue
                seen.add(vid)
                n += 1
                kind = {"videos": "Video", "shorts": "Short", "streams": "Live"}[tab]
                rows.append({
                    "channel_title": channel["title"],
                    "channel_url": channel["url"],
                    "channel_id": channel["id"],
                    "position": n,
                    "type": kind,
                    "title": e.get("title") or "",
                    "url": (f"https://www.youtube.com/shorts/{vid}" if tab == "shorts"
                            else f"https://www.youtube.com/watch?v={vid}"),
                    "id": vid,
                    "publish_date": date_from(e),
                    "date_exact": False,
                    "duration": fmt_duration(e.get("duration")),
                    "duration_seconds": e.get("duration"),
                    "views": e.get("view_count"),
                    "likes": None,
                    "comments": None,
                    "category": "",
                    "tags": "",
                    "description": e.get("description") or "",
                    "thumbnail": best_thumb(e),
                    "availability": e.get("availability") or "",
                    "live_status": e.get("live_status") or "",
                })
            log(f"  {n} {tab}")
    if not channel:
        raise ValueError("Couldn't read that channel.")
    channel["count"] = len(rows)
    return channel, rows


# ---------- pass 2: per-video details ----------

def _fetch_one(vid):
    with yt_dlp.YoutubeDL(BASE_OPTS) as ydl:
        return ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False,
                                process=False)


def add_details(rows, workers=4, log=print, progress=None, cancel: Event | None = None):
    """Fill exact date, views, likes, comments, tags, description in place."""
    total, done, failed = len(rows), 0, 0
    by_id = {r["id"]: r for r in rows}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(_fetch_one, vid): vid for vid in by_id}
        try:
            for fut in as_completed(futures):
                if cancel and cancel.is_set():
                    raise Cancelled()
                r = by_id[futures[fut]]
                done += 1
                try:
                    d = fut.result()
                except Exception as e:  # private, removed, age-gated, members-only
                    failed += 1
                    r["availability"] = r["availability"] or "unavailable"
                    log(f"  skipped {r['id']}: {str(e).splitlines()[0][:120]}")
                else:
                    r["publish_date"] = date_from(d) or r["publish_date"]
                    r["date_exact"] = bool(d.get("upload_date") or d.get("timestamp"))
                    if d.get("duration") is not None:
                        r["duration_seconds"] = d["duration"]
                        r["duration"] = fmt_duration(d["duration"])
                    for key, src in (("views", "view_count"), ("likes", "like_count"),
                                     ("comments", "comment_count")):
                        if d.get(src) is not None:
                            r[key] = d[src]
                    r["tags"] = ", ".join(d.get("tags") or [])
                    r["category"] = ", ".join(d.get("categories") or [])
                    r["description"] = d.get("description") or r["description"]
                    r["availability"] = d.get("availability") or r["availability"]
                    r["live_status"] = d.get("live_status") or r["live_status"]
                    if d.get("thumbnail"):
                        r["thumbnail"] = d["thumbnail"]
                if progress:
                    progress(done, total)
        except Cancelled:
            for f in futures:
                f.cancel()
            raise
    return failed


# ---------- export ----------

def _cell(row, key):
    v = row.get(key)
    if key == "date_exact":
        return "yes" if v else "approx."
    if isinstance(v, str) and v[:1] == "=":
        return "'" + v  # a title starting with "=" must not run as a formula in Excel
    return "" if v is None else v


def to_csv(rows, columns=None) -> bytes:
    columns = columns or COLUMNS
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([h for _, h in columns])
    for r in rows:
        w.writerow([_cell(r, k) for k, _ in columns])
    return buf.getvalue().encode("utf-8-sig")  # BOM so Excel reads Hindi/emoji right


def to_json(channel, rows) -> bytes:
    return json.dumps({"channel": channel, "videos": rows}, ensure_ascii=False,
                      indent=2).encode("utf-8")


_ILLEGAL_XML = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def _col(i):
    s = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def to_xlsx(rows, columns=None) -> bytes:
    """Minimal single-sheet XLSX with no third-party packages."""
    COLUMNS = columns or globals()["COLUMNS"]
    def c(ref, v, style=0):
        if isinstance(v, bool):
            v = "yes" if v else "no"
        if isinstance(v, (int, float)):
            return f'<c r="{ref}" s="{style}"><v>{v}</v></c>'
        t = escape(_ILLEGAL_XML.sub("", str(v)))[:32000]
        return f'<c r="{ref}" t="inlineStr" s="{style}"><is><t xml:space="preserve">{t}</t></is></c>'

    xml_rows = ['<row r="1">' + "".join(
        c(f"{_col(i)}1", h, 1) for i, (_, h) in enumerate(COLUMNS)) + "</row>"]
    for n, r in enumerate(rows, start=2):
        cells = "".join(c(f"{_col(i)}{n}", _cell(r, k)) for i, (k, _) in enumerate(COLUMNS)
                        if _cell(r, k) != "")
        xml_rows.append(f'<row r="{n}">{cells}</row>')
    widths = {"title": 60, "url": 45, "description": 60, "tags": 40, "thumbnail": 45,
              "channel_url": 40, "channel_title": 22, "id": 14, "channel_id": 26,
              "publish_date": 12}
    cols = "".join(f'<col min="{i+1}" max="{i+1}" width="{widths.get(k, 12)}" customWidth="1"/>'
                   for i, (k, _) in enumerate(COLUMNS))
    sheet = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" '
        'activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
        f'<cols>{cols}</cols><sheetData>{"".join(xml_rows)}</sheetData>'
        f'<autoFilter ref="A1:{_col(len(COLUMNS)-1)}{max(len(rows)+1, 1)}"/></worksheet>'
    )
    files = {
        "[Content_Types].xml":
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            '</Types>',
        "_rels/.rels":
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            '</Relationships>',
        "xl/workbook.xml":
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<sheets><sheet name="Videos" sheetId="1" r:id="rId1"/></sheets>'
            '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'
            f'Videos!$A$1:${_col(len(COLUMNS)-1)}${max(len(rows)+1, 1)}</definedName></definedNames>'
            '</workbook>',
        "xl/_rels/workbook.xml.rels":
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            '</Relationships>',
        "xl/styles.xml":
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
            '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
            '<fills count="2"><fill><patternFill patternType="none"/></fill>'
            '<fill><patternFill patternType="gray125"/></fill></fills>'
            '<borders count="1"><border/></borders>'
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'
            '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
            '</styleSheet>',
        "xl/worksheets/sheet1.xml": sheet,
    }
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return out.getvalue()


def export(channel, rows, fmt) -> bytes:
    if fmt == "csv":
        return to_csv(rows)
    if fmt == "xlsx":
        return to_xlsx(rows)
    if fmt == "json":
        return to_json(channel, rows)
    raise ValueError(f"Unknown format {fmt}")


# ---------- CLI ----------

def main(argv=None):
    p = argparse.ArgumentParser(description="Export a YouTube channel's video list.")
    p.add_argument("channel", help="channel URL, @handle or UC… channel ID")
    p.add_argument("--tabs", default="videos", help="comma list of videos,shorts,streams")
    p.add_argument("--limit", type=int, default=1000, help="max items per tab (0 = all)")
    p.add_argument("--details", action="store_true",
                   help="fetch exact dates, likes, comments, tags, descriptions (slower)")
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--out", help="output file (.csv, .xlsx or .json); default <handle>.csv")
    a = p.parse_args(argv)

    tabs = [t.strip() for t in a.tabs.split(",") if t.strip()]
    bad = set(tabs) - set(TABS)
    if bad:
        p.error(f"unknown tab(s): {', '.join(bad)}")
    log = lambda m: print(m, file=sys.stderr)
    channel, rows = list_channel(a.channel, tabs, a.limit, log=log)
    log(f"{channel['title']}: {len(rows)} items")
    if a.details and rows:
        def prog(d, t):
            if d % 10 == 0 or d == t:
                log(f"  details {d}/{t}")
        failed = add_details(rows, a.workers, log=log, progress=prog)
        if failed:
            log(f"  {failed} video(s) could not be read")
    out = Path(a.out or f"{(channel['handle'] or channel['id']).lstrip('@')}.csv")
    fmt = out.suffix.lstrip(".").lower() or "csv"
    out.write_bytes(export(channel, rows, fmt))
    log(f"Saved {out}")


if __name__ == "__main__":
    main()
