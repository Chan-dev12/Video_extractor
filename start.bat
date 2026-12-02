@echo off
REM Blade Frame Extractor - local launcher for Windows
REM Starts the local server in this folder and opens the app in your browser.
REM The server also lets the app load videos from Google Drive links.
cd /d "%~dp0"
set PORT=8080

where python >nul 2>nul
if %errorlevel%==0 (
  python server.py %PORT%
  goto :end
)

where py >nul 2>nul
if %errorlevel%==0 (
  py server.py %PORT%
  goto :end
)

echo Python was not found, so opening index.html directly instead.
echo (This works in Chrome and Edge, but loading from Google Drive links needs Python.
echo  Install Python 3 from python.org to use it.)
start "" "%~dp0index.html"

:end
pause
