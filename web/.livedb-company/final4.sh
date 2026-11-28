#!/bin/bash
cd /c/hope/ProQatar/web
L=.livedb-company
R=$L/final4.log
: > $R
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
echo "START $(date +%T)" >> $R
npx eslint --max-warnings 0 "src/app/(company)" src/features/company src/components/shell src/mocks e2e/company.spec.ts e2e/live-company*.spec.ts scripts > $L/f4-eslint.log 2>&1
echo "ESLINT=exit $?" >> $R
npx tsc --noEmit > $L/f4-tsc.log 2>&1
echo "TSC=exit $?" >> $R
npx vitest run > $L/f4-vitest.log 2>&1
echo "VITEST=exit $? $(grep -E 'Tests |Test Files' $L/f4-vitest.log | tr '
' ' ')" >> $R
NEXT_DIST_DIR=.next-company NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8312/api/v1 SESSION_SECRET=company-e2e-only-secret-0001 npx next build > $L/f4-build.log 2>&1
echo "BUILD=exit $?" >> $R
# fresh db
rm -rf $L/live.sqlite3 $L/private
mkdir -p $L/private
export DATABASE_URL="sqlite:///C:/hope/ProQatar/web/.livedb-company/live.sqlite3" PRIVATE_STORAGE_ROOT="C:/hope/ProQatar/web/.livedb-company/private" DJANGO_DEBUG=1 ALLOW_DEMO_DATA=1 CORS_ALLOWED_ORIGINS="http://127.0.0.1:3312,http://localhost:3312"
PY=../backend/.venv/Scripts/python
( cd ../backend; ./.venv/Scripts/python manage.py migrate --noinput && ./.venv/Scripts/python manage.py seed_catalogue && ./.venv/Scripts/python manage.py seed_demo --yes && ./.venv/Scripts/python manage.py shell -c "exec(open('C:/hope/ProQatar/web/.livedb-company/multi.py').read())" ) > $L/f4-seed.log 2>&1
echo "SEED=exit $?" >> $R
( cd ../backend; nohup ./.venv/Scripts/python manage.py runserver 8312 --noreload > ../web/$L/f4-be.log 2>&1 & )
sleep 15
NEXT_DIST_DIR=.next-company NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8312/api/v1 SESSION_SECRET=company-e2e-only-secret-0001 nohup npx next start -p 3312 > $L/f4-web.log 2>&1 &
sleep 15
sleep 30
npx playwright test -c playwright.live-company.config.ts e2e/live-company-roles.spec.ts e2e/live-company.spec.ts --reporter=list > $L/f4-live-company.log 2>&1
echo "E2ELIVE live-company=exit $? $(grep -E '^\s+[0-9]+ (passed|failed|skipped|flaky)' $L/f4-live-company.log | tr '
' ' ')" >> $R
for p in 3312 8312; do PID=$(powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select -First 1).OwningProcess"); [ -n "$PID" ] && powershell -NoProfile -Command "Stop-Process -Id $PID -Force"; done
npx playwright test -c playwright.company-mock.config.ts --reporter=list > $L/f4-e2emock.log 2>&1
echo "E2EMOCK=exit $? $(grep -E '^\s+[0-9]+ (passed|failed|skipped)' $L/f4-e2emock.log | tr '
' ' ')" >> $R
echo "ALLDONE $(date +%T)" >> $R
