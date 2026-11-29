#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

resolve_uvicorn() {
  if [[ -x "$REPO_ROOT/backend/.venv/Scripts/uvicorn.exe" ]]; then
    echo "$REPO_ROOT/backend/.venv/Scripts/uvicorn.exe"
  elif [[ -x "$REPO_ROOT/backend/.venv/Scripts/uvicorn" ]]; then
    echo "$REPO_ROOT/backend/.venv/Scripts/uvicorn"
  elif [[ -x "$REPO_ROOT/backend/.venv/bin/uvicorn" ]]; then
    echo "$REPO_ROOT/backend/.venv/bin/uvicorn"
  else
    return 1
  fi
}

if ! UVICORN_BIN="$(resolve_uvicorn)"; then
  echo "Backend venv not found. Run ./start-dev.sh or ./start-prod.sh once to create backend/.venv." >&2
  exit 1
fi

echo "Starting PlayDeck Studio local backend on http://127.0.0.1:8000 (CORS enabled for hosted frontends)..."
cd "$REPO_ROOT/backend"
exec "$UVICORN_BIN" app.main:app --host 127.0.0.1 --port 8000
