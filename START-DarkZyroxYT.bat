@echo off
setlocal
cd /d "%~dp0"
title DarkZyroxYT Creator Hub

echo ==========================================
echo       DARKZYROXYT - CREATOR HUB
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js 20 or newer first.
  pause
  exit /b 1
)

if not exist .env.local (
  echo ERROR: .env.local is missing from this project folder.
  echo Keep the private .env.local file beside package.json.
  pause
  exit /b 1
)

if not exist node_modules\next\package.json (
  echo Installing project packages. This requires an internet connection...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Package installation failed.
    pause
    exit /b 1
  )
)

echo Starting DarkZyroxYT at http://localhost:3000 ...
start "" /b cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:3000"
call npm run dev
pause
endlocal
