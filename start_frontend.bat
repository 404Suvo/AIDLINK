@echo off
title PoultryCare Next.js Frontend
cd /d "%~dp0apps\web"
echo ========================================================
echo   Starting PoultryCare Web Frontend (Port 3000)
echo ========================================================
echo.
call npm run dev
pause
