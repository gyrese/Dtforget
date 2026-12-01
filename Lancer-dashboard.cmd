@echo off
setlocal
cd /d "%~dp0app" || exit /b 1
set "HOST=127.0.0.1"
set "PORT=3720"
start "" /b powershell -NoProfile -Command "foreach ($attempt in 1..25) { try { $r = Invoke-RestMethod 'http://127.0.0.1:3720/api/library' -TimeoutSec 1 -ErrorAction Stop; if ($null -ne $r.songs) { Start-Process 'http://127.0.0.1:3720/host.html'; exit } } catch {}; Start-Sleep -Milliseconds 500 }"
call npm start
if errorlevel 1 pause
