@echo off
REM 🚀 Quick Start - بازی موقعیت‌یابی (Windows)

echo 🎮 شروع سریع بازی موقعیت‌یابی
echo ================================
echo.

REM Check Python
python --version >nul 2>&1
if %errorlevel% equ 0 (
    echo ✅ Python یافت شد
    echo 🌐 درحال باز کردن سرور...
    echo.
    echo 🔗 برو به: http://localhost:8000
    echo ⏹️  برای متوقف کردن: Ctrl+C بزن
    echo.
    python -m http.server 8000
) else (
    echo ❌ Python نیست
    echo.
    echo راحل‌ترین راه:
    echo 1️⃣  index.html رو دو‌بار کلیک کن
    echo 2️⃣  یا: فولدر رو بگذار در Chrome/Firefox
    echo.
    echo نیاز به Python؟
    echo 🔗 https://python.org/downloads
    pause
)
