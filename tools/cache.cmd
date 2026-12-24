@echo off
for %%I in ("%~dp0..\.cache") do set "F07_DEV_CACHE=%%~fI"
for /f "usebackq tokens=1,2 delims==" %%I in ("%~dp0cache.env") do (
  if not exist "%F07_DEV_CACHE%\%%J" mkdir "%F07_DEV_CACHE%\%%J"
  if not exist "%F07_DEV_CACHE%\%%J" exit /b 1
  set "%%I=%F07_DEV_CACHE%\%%J"
)
exit /b 0
