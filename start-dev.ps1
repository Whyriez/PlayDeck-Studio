$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting PlayDeck Studio (Development Mode - No Docker)..." -ForegroundColor Cyan

# Start FastAPI backend in a new PowerShell window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$RepoRoot\backend'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000"

# Start Vite frontend dev server in current terminal
Set-Location "$RepoRoot\frontend"
Write-Host "Frontend: http://localhost:5173 (API proxy -> http://127.0.0.1:8000)" -ForegroundColor Green
npm run dev
