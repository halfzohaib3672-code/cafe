@echo off
title PIZZA CAFE - Central Server
color 0A
echo ==============================================================
echo     🍕 PIZZA CAFE MANAGEMENT SYSTEM — CENTRAL SERVER
echo ==============================================================
echo.
echo Starting Central REST API & Real-time Database Server...
echo Binding to 0.0.0.0:5000 (Accessible from all local LAN PCs)
echo.
cd /d "%~dp0\..\backend"
node src\server.js
pause
