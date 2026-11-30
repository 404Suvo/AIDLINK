@echo off
title PoultryCare MQTT Worker
cd /d "%~dp0services\api"
echo ========================================================
echo   Starting PoultryCare MQTT Worker (broker.emqx.io)
echo ========================================================
echo.
if not exist ".venv\Scripts\python.exe" (
    echo Error: Virtual environment not found in services\api\.venv
    echo Please ensure the python virtualenv is installed.
    pause
    exit /b 1
)

.venv\Scripts\python -m app.worker
pause
