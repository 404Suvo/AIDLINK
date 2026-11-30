@echo off
title PoultryCare FastAPI Backend
cd /d "%~dp0services\api"
echo ========================================================
echo   Starting PoultryCare FastAPI Backend (Port 8000)
echo ========================================================
echo.
if not exist ".venv\Scripts\uvicorn.exe" (
    echo Error: Virtual environment not found in services\api\.venv
    echo Please ensure the python virtualenv is installed.
    pause
    exit /b 1
)

.venv\Scripts\uvicorn app.main:app --reload --port 8000
pause
