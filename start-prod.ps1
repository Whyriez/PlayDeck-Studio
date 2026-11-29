$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Building PlayDeck Studio frontend..." -ForegroundColor Cyan
Set-Location "$RepoRoot\frontend"
npm run build

Write-Host "Starting PlayDeck Studio on http://127.0.0.1:8000 (Single Server - No Docker)..." -ForegroundColor Green
Set-Location "$RepoRoot\backend"
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
