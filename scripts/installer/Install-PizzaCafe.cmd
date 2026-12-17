@echo off
setlocal
set "SRC=%~dp0"
if "%SRC:~-1%"=="\" set "SRC=%SRC:~0,-1%"
echo %* | findstr /I "Silent" >nul
if %ERRORLEVEL%==0 (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -SourceDir "%SRC%" %*
  exit /b %ERRORLEVEL%
)
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0install.ps1" -SourceDir "%SRC%" %*
exit /b 0
