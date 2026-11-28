#!/bin/bash
cd /c/hope/ProQatar/web
L=.livedb-company
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
export DATABASE_URL="sqlite:///C:/hope/ProQatar/web/.livedb-company/live.sqlite3" PRIVATE_STORAGE_ROOT="C:/hope/ProQatar/web/.livedb-company/private" DJANGO_DEBUG=1 ALLOW_DEMO_DATA=1 CORS_ALLOWED_ORIGINS="http://127.0.0.1:3312,http://localhost:3312"
( cd ../backend; ./.venv/Scripts/python manage.py runserver 8312 --noreload > ../web/$L/d-be-run.log 2>&1 & )
sleep 12
export NEXT_DIST_DIR=.next-company NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8312/api/v1 SESSION_SECRET=company-e2e-only-secret-0001
(npx next start -p 3312 > $L/d-serve.log 2>&1 &)
sleep 10
npx playwright test -c playwright.live-company.config.ts e2e/live-company-roles.spec.ts -g "two companies" --reporter=list > $L/d-live.log 2>&1; echo "live exit $?"
for p in 3312 8312; do PID=$(powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue).OwningProcess"); [ -n "$PID" ] && powershell -NoProfile -Command "Stop-Process -Id $PID -Force"; done
echo finished > $L/phaseD.done
