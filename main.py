"""Root ASGI entrypoint for hosting platforms that run `uvicorn main:app` from the repo root."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if importlib.util.find_spec("fastapi") is None:
    venv_dir = BACKEND_DIR / ".venv"
    for pattern in ("lib/python*/site-packages", "Lib/site-packages"):
        for sp in sorted(venv_dir.glob(pattern)):
            if sp.is_dir() and str(sp) not in sys.path:
                sys.path.append(str(sp))

from app.main import app, create_app  # noqa: E402

__all__ = ["app", "create_app"]
