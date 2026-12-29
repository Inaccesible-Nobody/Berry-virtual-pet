@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing. Install the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
echo This downloads Electron and the speech library from npm and GitHub, about 600 MB on disk.
choice /m "Continue"
if errorlevel 2 exit /b 0
call npm ci || (echo Install failed. Check your internet connection and try again. & pause & exit /b 1)
node node_modules\electron\install.js || (echo Electron did not download. Check your internet connection and try again. & pause & exit /b 1)
echo Done. Double-click start.cmd to launch Berry.
pause
