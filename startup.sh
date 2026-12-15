#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$ROOT"

# Revive is idempotent: preserve a healthy dev server instead of spawning a
# second Vite process (or stopping unrelated preview servers).
if node -e "fetch('http://127.0.0.1:8080/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"; then
  exit 0
fi

LOG_FILE="${TMPDIR:-/tmp}/shadow-hunter-startup.log"
nohup npm run dev >>"$LOG_FILE" 2>&1 </dev/null &
