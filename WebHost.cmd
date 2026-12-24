@echo off
setlocal
cd /d "%~dp0"
if not exist ".site\dist\index.html" (
 echo Run python tools\portable.py --site first.
 pause
 exit /b 1
)
call "%~dp0Host.cmd" --share-site
endlocal
