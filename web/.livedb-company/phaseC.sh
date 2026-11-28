#!/bin/bash
cd /c/hope/ProQatar/web
L=.livedb-company
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
echo "== tsc"; npx tsc --noEmit > $L/c-tsc.log 2>&1; echo "tsc exit $?"
echo "== eslint"; npx eslint . --max-warnings 0 > $L/c-eslint.log 2>&1; echo "eslint exit $?"
echo "== vitest"; npx vitest run > $L/c-vitest.log 2>&1; echo "vitest exit $?"
echo "== backend"
export DATABASE_URL="sqlite:///C:/hope/ProQatar/web/.livedb-company/live.sqlite3" PRIVATE_STORAGE_ROOT="C:/hope/ProQatar/web/.livedb-company/private" DJANGO_DEBUG=1 ALLOW_DEMO_DATA=1 CORS_ALLOWED_ORIGINS="http://127.0.0.1:3312,http://localhost:3312"
( cd ../backend
  ./.venv/Scripts/python manage.py migrate --noinput > ../web/$L/c-be.log 2>&1
  ./.venv/Scripts/python manage.py seed_catalogue >> ../web/$L/c-be.log 2>&1
  ./.venv/Scripts/python manage.py seed_demo --yes >> ../web/$L/c-be.log 2>&1
  ./.venv/Scripts/python manage.py shell -c "exec(open('C:/hope/ProQatar/web/.livedb-company/multi.py').read())" >> ../web/$L/c-be.log 2>&1
  ./.venv/Scripts/python manage.py runserver 8312 --noreload > ../web/$L/c-be-run.log 2>&1 & )
sleep 15
echo "== build live"
export NEXT_DIST_DIR=.next-company NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8312/api/v1 SESSION_SECRET=company-e2e-only-secret-0001
rm -rf .next-company
npx next build > $L/c-build.log 2>&1; echo "build exit $?"
(npx next start -p 3312 > $L/c-serve.log 2>&1 &)
sleep 10
echo "== playwright"
npx playwright test -c playwright.live-company.config.ts > $L/c-live.log 2>&1; echo "live exit $?"
for p in 3312 8312; do PID=$(powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue).OwningProcess"); [ -n "$PID" ] && powershell -NoProfile -Command "Stop-Process -Id $PID -Force"; done
echo finished > $L/phaseC.done
