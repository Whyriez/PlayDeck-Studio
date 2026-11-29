<div align="center">

# PlayDeck Studio

**Self-hosted Google Play Store & App Store visual studio powered by Google Gemini Vision, FastAPI, SQLite, and a deterministic React + TypeScript canvas engine.**

[![License: MIT](https://img.shields.io/badge/License-MIT-141413.svg)](./LICENSE)
[![Backend: FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%2B%20SQLite-141413.svg)](#architecture)
[![Frontend: React + Vite](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-141413.svg)](#architecture)
[![AI: Gemini Vision](https://img.shields.io/badge/AI-Gemini%20Vision-DC2626.svg)](#1-environment-configuration)

<br/>

![PlayDeck Studio Workspace Preview](./assets/hero-banner.svg)

</div>

---

## Why PlayDeck Studio?

Instead of sending screenshots to black-box image generators that warp or hallucinate your app UI, PlayDeck Studio composes **100% pixel-faithful app screenshots** inside precision hardware frames, deterministic React canvas layouts, and exact-dimension 1:1 PNG exports—while letting **Gemini Vision** handle storytelling, ASO copywriting, palette extraction, and OS bar calibration.

![PlayDeck Studio End-to-End Pipeline](./assets/workflow-overview.svg)

---

## Key Features

- **Deterministic Pixel-Exact Canvas (`1080×1920`, `1920×1200`, `1024×500`)** — Exports unscaled 1:1 PNGs and full Play Store ZIP bundles (`slides/`, `feature_graphic_1024x500.png`, `store_listing_copy.md`) directly in the browser.
- **Standalone Transparent Device Cutouts** — Export **only the rendered device frame + screen** (`Current Frame` PNG or `All Frames` ZIP) on a clean transparent background with optional drop shadow.
- **Smart Frame & OS Fit** — Automatically detects Android/iOS status bars and navigation bars, prevents Action Bar overlap, and supports pixel-proportioned **iPhone Pro Dynamic Island** (`Titanium` / `Silver`), **Pixel Modern**, **Clay**, **Minimal Bezel**, **Frameless Glass**, or **No Frame**.
- **Holistic Gemini Vision Planning & Multi-Key Rotation** — Analyzes 2–8 screenshots together for a cohesive ASO narrative, regenerates copy variants, and supports 1-click bilingual cloning (`ID` / `EN` / custom).
- **Flexible Storage Backend (`Local Disk` or `S3-Compatible`)** — Works out-of-the-box on local disk (`./data/storage`) with zero cloud setup required, or switch anytime to **AWS S3**, **Cloudflare R2**, **MinIO**, or **Qinpanel Path-Style S3** with local read-through caching and 1-click **Sync Local to S3**.
- **Built-In First-Time Setup & Authentication** — Fresh installations prompt you to create the owner account on first visit (`PBKDF2-HMAC-SHA256` + SQLite bearer sessions), with in-app **Change Password** and **CLI recovery** (`python -m app.cli reset-password`).
- **Store Tools Hub** — Includes a built-in **512×512 App Icon & Logo Converter** (PNG32 ≤ 1024 KB + Android `mipmap-*` ZIP pack) ready for Play Console submission.
- **No Docker Required** — FastAPI natively serves `/api/*` alongside the compiled React SPA from a single port (`8000`), or pairs with a static hosted frontend via auto-detected local backend + CORS.

---

## Quick Start (Self-Hosted Local Setup)

### 1. Environment Configuration

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

Edit `.env` as needed:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for AI) | `""` | Google AI Studio key(s) for Vision analysis, copy generation & translation. Supports **comma-separated key rotation** (`key1,key2,key3`). |
| `STORAGE_MODE` | No | `local` | `local` (saves in `./data/storage`), `s3` (S3-compatible object storage), or `auto`. Can also be toggled in **API Settings**. |
| `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` | No | `""` | Optional Cloudflare Workers AI (`flux-1-schnell`) backdrop generator; falls back cleanly to Aurora Glow when unset. |
| `AWS_ENDPOINT`, `AWS_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | No | `""` | Optional S3-compatible storage (AWS S3, Cloudflare R2, MinIO, Qinpanel) with `AWS_USE_PATH_STYLE_ENDPOINT` & `AWS_KEY_PREFIX`. |

All provider credentials and the **Local Disk vs S3 Object Storage** toggle can also be updated and tested live inside the app's **API Settings** modal.

### 2. Install Dependencies

**Backend (Python 3.11+):**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

```bash
# Linux / macOS
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

**Frontend (Node.js 18+):**

```bash
cd frontend
npm ci
```

### 3. Run the App

**Development Mode (Hot Reload):**

```powershell
# Windows PowerShell
.\start-dev.ps1
```

```bash
# Git Bash / WSL / Linux / macOS
./start-dev.sh
```

Open `http://localhost:5173`.

**Production Single-Server Mode (No Docker):**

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

## First-Time Setup, Authentication & CLI Password Reset

On a fresh database, PlayDeck Studio displays the **Create Owner Account** screen before granting workspace access. Any pre-existing unowned local projects are automatically claimed by the owner account upon setup or first login.

After signing in, click your **username badge** in the top bar (or the key icon inside Studio) to **Change Password** or **Sign Out**.

### CLI Account & Password Management

If you forget your password or want to provision an account from the server terminal, run the built-in CLI inside `backend/`:

```powershell
# Interactive password reset (prompts securely with masked input)
cd backend
.\.venv\Scripts\python.exe -m app.cli reset-password --username yourname

# Non-interactive password reset
.\.venv\Scripts\python.exe -m app.cli reset-password --username yourname --password newpassword123

# Create owner account manually and claim any unowned local SQLite projects
.\.venv\Scripts\python.exe -m app.cli create-admin --username yourname --password yourpass --claim-existing

# List registered accounts and project counts
.\.venv\Scripts\python.exe -m app.cli list-users
```

Resetting a password immediately revokes all older active sessions for that user.

---

## Optional: Hosted Frontend + Local Backend

You can host `frontend/dist` on any static domain or subpath while keeping SQLite and media storage running on your own machine:

1. Build the static bundle:
   ```bash
   cd frontend
   npm run build:hosted
   ```
2. Start only the backend locally (`.\start-backend.ps1` or `./start-backend.sh`).
3. Open your hosted URL — the frontend automatically probes same-origin, `http://127.0.0.1:8000`, and `http://localhost:8000`, with a custom backend/tunnel URL modal available in the top bar.

---

## Verification Commands

```powershell
# Backend unit & API test suite
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend TypeScript check & production build
cd frontend
npm run typecheck
npm run build
```

---

## Architecture & Data Storage

- **Metadata Database:** SQLite (`./data/db/playdeck.db`) via async SQLAlchemy + `aiosqlite`.
- **Media Storage:** `./data/storage/` by default (`STORAGE_MODE=local`), or synced/stored in any S3-compatible bucket (`STORAGE_MODE=s3`) with local read-through caching.
- **No Secrets Committed:** `.env` and `data/` are excluded in `.gitignore`.

---

## License

PlayDeck Studio is open-source software licensed under the [MIT License](./LICENSE).
