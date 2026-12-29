@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" call setup.cmd
if exist "node_modules\electron\dist\electron.exe" start "" "node_modules\electron\dist\electron.exe" .
