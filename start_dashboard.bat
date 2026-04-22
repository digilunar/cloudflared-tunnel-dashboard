@echo off
title Cloudflared Tunnel Dashboard Launcher
color 0B

echo ===================================================
echo     STARTING CLOUDFLARED TUNNEL DASHBOARD
echo ===================================================
echo.

cd /d "%~dp0"

:: Check if node_modules exists, if not, install dependencies
IF NOT EXIST "node_modules\" (
    echo [INFO] First time setup detected. Installing Node.js dependencies...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install dependencies. Make sure Node.js is installed.
        pause
        exit /b %errorlevel%
    )
    echo [INFO] Dependencies installed successfully.
    echo.
)

echo [INFO] Starting Next.js Local Server...
echo [INFO] The dashboard will open automatically in your default browser.
echo [INFO] Keep this window open while using the dashboard.
echo.

:: Open the browser after a short delay
start "" http://localhost:3000

:: Start the Next.js development server
call npm run dev

pause
