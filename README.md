# PlayDeck Studio

Self-hosted Google Play Store screenshot deck & Feature Graphic studio powered by **Google Gemini Vision**, **FastAPI**, **SQLite**, and a **React + TypeScript** deterministic canvas engine.

> Runs natively without Docker—FastAPI serves both `/api/*` and the compiled React SPA (`frontend/dist`) from a single port (`8000`).

---

## Quick Start (Native Local Setup)

### 1. Environment Configuration
Edit `.env` in the repository root (already created from `.env.example`):
- `GEMINI_API_KEY`: Required for holistic AI deck planning, copy regeneration, and ID/EN translation ([Google AI Studio](https://aistudio.google.com/apikey)). Supports **multiple rotating keys** separated by commas (`GEMINI_API_KEY=key1,key2,key3`) for round-robin load balancing & automatic rate-limit failover.
- `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN`: Optional primary free AI backdrop generator (`@cf/black-forest-labs/flux-1-schnell`).
- `POLLINATIONS_API_KEY`: Optional secondary backdrop generator (also works anonymously; falls back cleanly to CSS Mesh when unavailable).

API keys can also be configured or tested anytime inside the app's **API Settings** modal.

### 2. Development Mode (Hot Reload)
Run the helper script:
```powershell
# Windows PowerShell
.\start-dev.ps1
```
```bash
# Git Bash / WSL / Linux / macOS
./start-dev.sh
```
Or start both servers manually:
```powershell
# Terminal 1 — Backend (FastAPI)
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# Terminal 2 — Frontend (Vite)
cd frontend
npm run dev
```
Open `http://localhost:5173`.

### 3. Production Single-Server Mode (No Docker)
Build the frontend bundle and serve everything from FastAPI on port `8000`:
```powershell
# Windows PowerShell
.\start-prod.ps1
```
```bash
# Git Bash / WSL / Linux / macOS
./start-prod.sh
```
Open `http://localhost:8000`.

---

## Verification Commands
```powershell
# Backend unit & API tests
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend TypeScript check & production bundle
cd frontend
npm run typecheck
npm run build
```

## Project Data Storage
All projects, SQLite database (`./data/db/playdeck.db`), raw screenshots, and generated backgrounds are stored locally inside `./data/`.
