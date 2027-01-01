@echo off
echo =====================================================================
echo   NOTE: NexusPad v3.0 now uses the standalone desktop app:
echo         ..\releases\NexusPad-PC-v3.0.exe
echo.
echo   Do NOT run this old v1 script alongside NexusPad-PC-v3.0.exe,
echo   because both use UDP port 42420 and this script will steal packets!
echo =====================================================================
if exist "..\releases\NexusPad-PC-v3.0.exe" (
    echo Launching NexusPad-PC-v3.0.exe...
    start "" "..\releases\NexusPad-PC-v3.0.exe"
    exit /b 0
)
pause
