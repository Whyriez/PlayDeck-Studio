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
  echo "Backend venv not found. Creating backend/.venv and installing dependencies..."
  PYTHON_CMD="$(command -v python3 || command -v python || true)"
  if [[ -z "$PYTHON_CMD" ]]; then
    echo "Error: Python 3.11+ not found in PATH." >&2
    exit 1
  fi
  "$PYTHON_CMD" -m venv "$REPO_ROOT/backend/.venv"
  if [[ -x "$REPO_ROOT/backend/.venv/Scripts/pip.exe" ]]; then
    "$REPO_ROOT/backend/.venv/Scripts/pip.exe" install -r "$REPO_ROOT/backend/requirements.txt"
  else
    "$REPO_ROOT/backend/.venv/bin/pip" install -r "$REPO_ROOT/backend/requirements.txt"
  fi
  UVICORN_BIN="$(resolve_uvicorn)"
fi

if [[ ! -d "$REPO_ROOT/frontend/node_modules" ]]; then
  echo "Installing frontend dependencies..."
  (cd "$REPO_ROOT/frontend" && npm install)
fi

echo "Starting PlayDeck Studio (Development Mode - No Docker)..."
(
  cd "$REPO_ROOT/backend"
  exec "$UVICORN_BIN" app.main:app --reload --host 127.0.0.1 --port 8000
) &
BACKEND_PID=$!

cleanup() {
  if kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "Backend API: http://127.0.0.1:8000"
echo "Frontend:    http://localhost:5173 (Ctrl+C stops both servers)"
cd "$REPO_ROOT/frontend"
npm run dev
