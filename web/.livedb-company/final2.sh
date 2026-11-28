#!/bin/bash
cd /c/hope/ProQatar/web
L=.livedb-company
R=$L/final2.log
: > $R
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
echo "START $(date +%T)" >> $R
npx eslint --max-warnings 0 "src/app/(company)" src/features/company src/components/shell src/mocks e2e/company.spec.ts e2e/live-company*.spec.ts scripts > $L/f2-eslint.log 2>&1
echo "ESLINT=exit $?" >> $R
npx vitest run > $L/f2-vitest.log 2>&1
echo "VITEST=exit $? $(grep -E 'Tests |Test Files' $L/f2-vitest.log | tr '\n' ' ')" >> $R
npx tsc --noEmit > $L/f2-tsc.log 2>&1
echo "TSC=exit $?" >> $R
NEXT_DIST_DIR=.next-company NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8312/api/v1 SESSION_SECRET=company-e2e-only-secret-0001 npx next build > $L/f2-build.log 2>&1
echo "BUILD=exit $?" >> $R
npx playwright test -c playwright.company-mock.config.ts --reporter=list > $L/f2-e2emock.log 2>&1
echo "E2EMOCK=exit $? $(grep -E '^\s+[0-9]+ (passed|failed|skipped)' $L/f2-e2emock.log | tr '\n' ' ')" >> $R
# fresh db
rm -rf $L/live.sqlite3 $L/private
mkdir -p $L/private
export DATABASE_URL="sqlite:///C:/hope/ProQatar/web/.livedb-company/live.sqlite3" PRIVATE_STORAGE_ROOT="C:/hope/ProQatar/web/.livedb-company/private" DJANGO_DEBUG=1 ALLOW_DEMO_DATA=1 CORS_ALLOWED_ORIGINS="http://127.0.0.1:3312,http://localhost:3312"
PY=../backend/.venv/Scripts/python
( cd ../backend; ./.venv/Scripts/python manage.py migrate --noinput && ./.venv/Scripts/python manage.py seed_catalogue && ./.venv/Scripts/python manage.py seed_demo --yes ) > $L/f2-seed.log 2>&1
echo "SEED=exit $?" >> $R
( cd ../backend; nohup ./.venv/Scripts/python manage.py runserver 8312 --noreload > ../web/$L/f2-be.log 2>&1 & )
sleep 15
NEXT_DIST_DIR=.next-company NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8312/api/v1 SESSION_SECRET=company-e2e-only-secret-0001 nohup npx next start -p 3312 > $L/f2-web.log 2>&1 &
sleep 15
for c in live-company live-company-inbox live-company-people live-company-money live-company-trust; do
  npx playwright test -c playwright.$c.config.ts --reporter=list > $L/f2-$c.log 2>&1
  echo "E2ELIVE $c=exit $? $(grep -E '^\s+[0-9]+ (passed|failed|skipped|flaky)' $L/f2-$c.log | tr '\n' ' ')" >> $R
done
for p in 3312 8312; do PID=$(powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select -First 1).OwningProcess"); [ -n "$PID" ] && powershell -NoProfile -Command "Stop-Process -Id $PID -Force"; done
echo "ALLDONE $(date +%T)" >> $R
