"""The creator's own work (ideas, scripts, titles, goals…), saved as one JSON file on this computer.

The page saves one collection at a time. Each save is atomic, and the first save of a day
keeps the previous file as a dated backup (last 7 kept).
"""
import json
import re
from datetime import date
from threading import Lock

import ytapi

FILE = ytapi.DATA / "workspace.json"
BACKUPS = ytapi.DATA / "backups"
LOCK = Lock()


def read() -> dict:
    with LOCK:
        return _read()


def _read():
    if not FILE.exists():
        return {}
    try:
        return json.loads(FILE.read_text(encoding="utf-8"))
    except ValueError:  # damaged file: fall back to the newest backup that opens
        for b in sorted(BACKUPS.glob("workspace-*.json"), reverse=True):
            try:
                return json.loads(b.read_text(encoding="utf-8"))
            except ValueError:
                continue
        return {}


def _opens(path):
    try:
        json.loads(path.read_text(encoding="utf-8"))
        return True
    except ValueError:
        return False


def write(collection: str, value) -> None:
    if not re.fullmatch(r"[a-z]{2,20}", collection):
        raise ValueError("Bad collection name")
    with LOCK:
        data = _read()
        if FILE.exists() and not _opens(FILE):  # keep a damaged file for rescue, never overwrite it
            FILE.replace(FILE.with_name("workspace-damaged.json"))
        today = BACKUPS / f"workspace-{date.today().isoformat()}.json"
        if FILE.exists() and not today.exists():
            BACKUPS.mkdir(exist_ok=True)
            today.write_bytes(FILE.read_bytes())
            for old in sorted(BACKUPS.glob("workspace-*.json"))[:-7]:
                old.unlink()
        data[collection] = value
        tmp = FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        tmp.replace(FILE)
