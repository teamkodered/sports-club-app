@echo off
REM Wrapper for Task Scheduler -- runs the CCTV sync script and logs
REM output to a dated file, e.g. sync_2026-10-06_12-40.log.
REM Each log now starts with who ran it and which Python was found, and
REM ends with the exit code -- so a background run that fails before the
REM script even starts still leaves a clear record.

set SCRIPT_DIR=C:\Users\KR Centre Team\Documents\CCTV Synch
set LOG_DIR=%SCRIPT_DIR%\cctv_sync_logs

if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HH-mm"') do set STAMP=%%i
if "%STAMP%"=="" set STAMP=nodate_%RANDOM%
set LOG=%LOG_DIR%\sync_%STAMP%.log

cd /d "%SCRIPT_DIR%"
echo ===== Task started %DATE% %TIME% as %USERNAME% in %CD% ===== >> "%LOG%"
echo Python found at: >> "%LOG%"
where python >> "%LOG%" 2>&1

python -u "%SCRIPT_DIR%\cctv_stage4_full_sync.py" >> "%LOG%" 2>&1
echo ===== Sync finished with exit code %ERRORLEVEL% ===== >> "%LOG%"

REM Archive: clips over 90 days old -> backup drive (max 40 min a run)
if exist "%SCRIPT_DIR%\cctv_archive.py" python -u "%SCRIPT_DIR%\cctv_archive.py" >> "%LOG%" 2>&1
echo ===== Archive finished with exit code %ERRORLEVEL% ===== >> "%LOG%"
