@echo off
title PoultryCare ESP32 Firmware Uploader
echo ========================================================
echo   PoultryCare ESP32 Automated Firmware Flasher
echo ========================================================
echo.
echo 1. Ensure your ESP32 is plugged into your PC via USB.
echo 2. Using pre-configured PlatformIO toolchain...
echo.

cd /d "%~dp0firmware\PoultryCareESP32"

set PIO_BIN=%~dp0services\api\.venv\Scripts\pio.exe

if not exist "%PIO_BIN%" (
    echo Error: Python virtual environment not found at:
    echo %PIO_BIN%
    pause
    exit /b 1
)

echo Starting compilation and flashing...
"%PIO_BIN%" run --target upload

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ========================================================
    echo   UPLOAD SUCCESSFUL!
    echo   Your ESP32 is flashed and streaming telemetry.
    echo ========================================================
    echo.
    echo Opening Serial Monitor at 115200 baud...
    "%PIO_BIN%" device monitor -b 115200
) else (
    echo.
    echo ========================================================
    echo   UPLOAD FAILED OR DEVICE NOT DETECTED
    echo ========================================================
    echo Tips:
    echo 1. If it says Connecting.....____, press and hold the physical BOOT button on the ESP32!
    echo 2. Make sure your USB cable supports DATA, not just power charging.
    echo 3. Close Arduino IDE or Serial Monitor if it is currently holding the COM port.
)

pause
