@echo off
setlocal
cd /d "%~dp0"
call "%~dp0tools\cache.cmd" || exit /b 1
set "ENGINE=node"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.15 or newer and reopen this file.
  pause
  exit /b 1
)
if not defined PORT set "PORT=7071"
"%ENGINE%" launch.mjs
if errorlevel 1 pause
endlocal
