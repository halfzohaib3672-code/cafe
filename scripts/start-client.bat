@echo off
title PIZZA CAFE - Desktop POS Client
color 0E
echo ==============================================================
echo     🍕 PIZZA CAFE MANAGEMENT SYSTEM — DESKTOP CLIENT
echo ==============================================================
echo.
echo Launching Windows Desktop POS Client...
echo If running on a client PC, set PIZZA_SERVER_URL to server IP:
echo Example: set PIZZA_SERVER_URL=http://192.168.1.50:5000
echo.
cd /d "%~dp0\..\desktop"
if exist "node_modules\electron" (
  npx electron .
) else (
  echo Electron not installed locally. Launching default browser interface...
  start http://localhost:5000/
)
pause
