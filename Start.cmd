@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$url='http://127.0.0.1:8788'; function Test-LimeRunning { try { return (Invoke-RestMethod ($url+'/api/health') -TimeoutSec 2).app -eq 'lime-claude' } catch { return $false } }; if (-not (Test-LimeRunning)) { Start-Process -FilePath 'node.exe' -ArgumentList 'server.mjs' -WindowStyle Hidden }; for ($i=0; $i -lt 16; $i++) { if (Test-LimeRunning) { Start-Process ($url+'/connect'); exit 0 }; Start-Sleep -Milliseconds 350 }; Write-Host 'Cannot start the diary. Install Node.js (winget install OpenJS.NodeJS.LTS) and check that port 8788 is free.'; exit 1"
if errorlevel 1 pause
