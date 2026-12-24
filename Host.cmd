@echo off
setlocal
cd /d "%~dp0"
call "%~dp0tools\cache.cmd" || exit /b 1
title Foundry 07 - Friends Host
set "ENGINE=node"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.15 or newer and reopen this file.
  pause
  exit /b 1
)
if not exist "%SystemRoot%\System32\OpenSSH\ssh.exe" (
  echo Please install Windows OpenSSH Client in Optional Features.
  pause
  exit /b 1
)
set "F07_PRIVATE_HOST=1"
set "F07_TEST_SPEED=1"
set "F07_SHARE_SITE=0"
if "%~1"=="--share-site" set "F07_SHARE_SITE=1"
if "%F07_SHARE_SITE%"=="1" (
 echo Foundry 07 - Sharing the public game website and room via localhost.run.
) else (
 echo Foundry 07 - Only the private game gateway is forwarded via localhost.run.
)
echo Keep this window open. Press Ctrl+C here to stop hosting.
"%ENGINE%" launch.mjs
if errorlevel 1 pause
endlocal
