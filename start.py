#!/usr/bin/env python3
"""Sets the app up the first time, then starts it. Works on Mac, Windows and Linux.

    python3 start.py            (Windows: py start.py)
    python3 start.py --update   also updates yt-dlp, if YouTube changed something
"""
import os
import shutil
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
PY = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def main():
    if sys.version_info < (3, 10):
        sys.exit(f"Python 3.10 or newer is needed. This is {sys.version.split()[0]}. "
                 "Get a newer one at https://www.python.org/downloads/")
    args = sys.argv[1:]
    fresh = not PY.exists()
    if fresh:
        print("First run: setting up (about a minute)…")
        venv.create(ENV, with_pip=True)
    if fresh or "--update" in args:
        done = subprocess.call([str(PY), "-m", "pip", "install", "-q", "--upgrade", "-r",
                                str(ROOT / "requirements.txt")])
        if done:
            if fresh:
                shutil.rmtree(ENV, ignore_errors=True)  # so the next run starts clean
            sys.exit("Setup failed. Check your internet connection and run this again.")
    if not shutil.which("node"):
        print("Tip: install Node.js (https://nodejs.org) to read channels without an API key.")
    args = [a for a in args if a != "--update"]
    try:
        sys.exit(subprocess.call([str(PY), str(ROOT / "app" / "server.py"), "--open", *args]))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
