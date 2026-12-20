#!/bin/zsh
# One-time setup for YT Toolkit on a Mac. Safe to run again (it updates yt-dlp).
set -e
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

say() { print -P "%F{cyan}==>%f $1"; }

# 1. Homebrew (needed for Python 3.10+ and Node)
if ! command -v brew >/dev/null; then
  print -P "%F{red}Homebrew is not installed.%f Install it first (copy into Terminal):"
  echo '  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
  echo "Then run this installer again."
  exit 1
fi

# 2. Python 3.10 or newer (macOS ships 3.9, which yt-dlp no longer supports)
PY=""
for c in python3.13 python3.12 python3.11 python3.10 python3; do
  if command -v $c >/dev/null && $c -c 'import sys; sys.exit(sys.version_info < (3, 10))' 2>/dev/null; then
    PY=$(command -v $c); break
  fi
done
if [[ -z $PY ]]; then
  say "Installing Python 3.12 with Homebrew…"
  brew install python@3.12
  PY=$(brew --prefix python@3.12)/bin/python3.12
fi
say "Using $($PY --version)"

# 3. Node (yt-dlp uses it to read YouTube pages)
if ! command -v node >/dev/null; then
  say "Installing Node with Homebrew…"
  brew install node
fi
say "Using Node $(node --version)"

# 4. Private Python environment for the app
if [[ ! -x .venv/bin/python ]]; then
  say "Creating .venv…"
  $PY -m venv .venv
fi
say "Installing / updating yt-dlp…"
.venv/bin/python -m pip install --quiet --upgrade pip
.venv/bin/python -m pip install --quiet --upgrade -r requirements.txt

chmod +x "Start YT Toolkit.command"
print -P "%F{green}Done.%f Double-click 'Start YT Toolkit.command' to open the app."
