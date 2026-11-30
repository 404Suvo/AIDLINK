@echo off
title PoultryCare Local MQTT Broker (Port 1883)
cd /d "%~dp0services\api"
echo ========================================================
echo   Starting PoultryCare Local MQTT Broker on Port 1883
echo ========================================================
echo.
.venv\Scripts\python -m app.broker_server
pause
