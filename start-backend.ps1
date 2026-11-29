$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting PlayDeck Studio local backend on http://127.0.0.1:8000 (CORS enabled for hosted frontends)..." -ForegroundColor Green
Set-Location "$RepoRoot\backend"
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
