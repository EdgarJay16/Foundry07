@echo off
setlocal
cd /d "%~dp0"
call "%~dp0tools\cache.cmd" || exit /b 1
if defined F07_PY for %%I in ("%F07_PY%") do set "PATH=%%~dpI;%PATH%"
if "%~1"=="" goto shell
%*
exit /b %errorlevel%
:shell
echo Foundry 07 development shell. Cache at "%F07_DEV_CACHE%".
"%ComSpec%" /d /k
exit /b %errorlevel%
