@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo LayerForge needs Node.js 18 or newer.
  echo Download it from https://nodejs.org and run start.bat again.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Installing LayerForge dependencies. This only happens once...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

echo Starting LayerForge studio...
node server/index.js
if errorlevel 1 pause
