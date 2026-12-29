@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 goto node_missing

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 goto node_old

echo Starting local AI chat server...
start "" /b node server.js

powershell -NoProfile -ExecutionPolicy Bypass -Command "$url='http://127.0.0.1:3000'; $ready=$false; for($i=0;$i -lt 30;$i++){ try { $r=Invoke-WebRequest -Uri ($url+'/api/health') -UseBasicParsing -TimeoutSec 1; if($r.StatusCode -eq 200){$ready=$true;break} } catch {}; Start-Sleep -Milliseconds 400 }; if($ready){Start-Process $url}else{exit 1}"
if errorlevel 1 echo Could not reach the local server. Check whether port 3000 is already in use.

echo.
echo Keep this window open while using the app. Press Ctrl+C to stop the server.
pause
exit /b 0

:node_missing
echo Node.js 20 or newer is required. Install it from https://nodejs.org/ and run this file again.
pause
exit /b 1

:node_old
echo Your Node.js version is too old. Install Node.js 20 or newer from https://nodejs.org/.
pause
exit /b 1
