#!/bin/zsh
# Double-click to open YT Toolkit at http://127.0.0.1:8765 (keep this window open while you use it).
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url='http://127.0.0.1:8765'
if curl --silent --fail --max-time 1 "$url/api/health" >/dev/null; then
  open "$url"; exit 0   # already running
fi
[[ -x .venv/bin/python ]] || ./install.sh
exec .venv/bin/python app/server.py --open
