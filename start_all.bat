@echo off
title PoultryCare Master Launcher
echo ========================================================
echo   Launching PoultryCare Full Stack Services
echo ========================================================
echo.
echo 1. Launching Local MQTT Broker on Port 1883...
start "PoultryCare Local MQTT Broker" "%~dp0start_local_broker.bat"

echo 2. Launching FastAPI Backend on Port 8000...
start "PoultryCare FastAPI Backend" "%~dp0start_backend.bat"

echo 3. Launching MQTT Telemetry Worker...
start "PoultryCare MQTT Worker" "%~dp0start_worker.bat"

echo 4. Launching Next.js Web Frontend on Port 3000...
start "PoultryCare Next.js Frontend" "%~dp0start_frontend.bat"

echo.
echo ========================================================
echo   All services are launched!
echo   Dashboard: http://localhost:3000
echo   API Docs:  http://127.0.0.1:8000/docs
echo ========================================================
echo.
pause
