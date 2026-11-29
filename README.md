# PlayDeck Studio

Self-hosted Google Play Store screenshot deck & Feature Graphic studio powered by **Google Gemini Vision**, **FastAPI**, **SQLite**, and a **React + TypeScript** deterministic canvas engine.

> Runs natively without Docker—FastAPI serves both `/api/*` and the compiled React SPA (`frontend/dist`) from a single port (`8000`).

---

## Quick Start (Native Local Setup)

### 1. Environment Configuration
Edit `.env` in the repository root (already created from `.env.example`):
- `GEMINI_API_KEY`: Required for holistic AI deck planning, copy regeneration, and ID/EN translation ([Google AI Studio](https://aistudio.google.com/apikey)). Supports **multiple rotating keys** separated by commas (`GEMINI_API_KEY=key1,key2,key3`) for round-robin load balancing & automatic rate-limit failover.
- `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN`: Optional AI backdrop generator (`@cf/black-forest-labs/flux-1-schnell`, 10,000 free neurons/day without credit card; falls back cleanly to Aurora Glow when unconfigured or exhausted).
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BUCKET`, `AWS_ENDPOINT`, `AWS_DEFAULT_REGION`, `AWS_USE_PATH_STYLE_ENDPOINT`, `AWS_KEY_PREFIX`: Optional S3-compatible object storage (e.g. Qinpanel at `https://storage-qin.limapp.my.id`, bucket `media`, scope `playdeck.limapp.my.id`) with local read-through caching. Can also be configured, tested, and synced in **API Settings**.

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

### 4. Hosted Frontend (1 Domain / Multi-Project) + Local Backend
You can host `frontend/dist` on your domain (even alongside another project on the same domain) while keeping the FastAPI backend + SQLite/storage running locally on your computer:

1. **Build the static frontend**:
   - **Portable folder / subpath hosting** (e.g. `https://yourdomain.com/playdeck/` with zero server rewrite rules required):
     ```powershell
     cd frontend
     npm run build:hosted
     ```
     Upload the contents of `frontend/dist` to `/playdeck/` on your hosting.
   - **Clean-URL subpath build** (if your host configures SPA rewrites for `/playdeck/*`):
     ```powershell
     cd frontend
     $env:VITE_BASE_PATH="/playdeck/"; npm run build
     ```
   - **Root / subdomain build**: `npm run build` in `frontend/`.
2. **Start only the local backend** on your computer:
   ```powershell
   # Windows PowerShell
   .\start-backend.ps1
   ```
   ```bash
   # Git Bash / WSL / Linux / macOS
   ./start-backend.sh
   ```
3. Open your hosted domain: the frontend automatically probes same-origin, `http://127.0.0.1:8000`, and `http://localhost:8000`, shows connection status in the top bar, and lets you configure or test a custom backend/tunnel URL anytime.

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
Project metadata lives in SQLite (`./data/db/playdeck.db`). Uploaded screenshots and generated backgrounds are stored in `./data/storage/` by default, or automatically uploaded to S3-compatible object storage (with `./data/storage/` acting as a fast local read-through cache) once S3 credentials are configured.
