#!/bin/bash
# 🚀 Quick Start - بازی موقعیت‌یابی

echo "🎮 شروع سریع بازی موقعیت‌یابی"
echo "================================"
echo ""

# Check Python
if command -v python3 &> /dev/null; then
    echo "✅ Python یافت شد"
    echo "🌐 درحال باز کردن سرور..."
    echo ""
    echo "🔗 برو به: http://localhost:8000"
    echo "⏹️  برای متوقف کردن: Ctrl+C بزن"
    echo ""
    python3 -m http.server 8000
else
    echo "❌ Python نیست"
    echo ""
    echo "راحل‌ترین راه:"
    echo "1️⃣  index.html رو دو‌بار کلیک کن"
    echo "2️⃣  یا: فولدر رو بگذار در Chrome/Firefox"
    echo ""
    echo "نیاز به Python؟"
    echo "🔗 https://python.org/downloads"
fi
