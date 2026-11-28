#!/bin/bash
cd /c/hope/ProQatar/web
source .livedb-company/lock.sh
acquire || exit 1
export NEXT_DIST_DIR=.next-company-mock NEXT_PUBLIC_API_MODE=mock ALLOW_MOCK_IN_PRODUCTION=1 SESSION_SECRET=company-mock-only-secret-0001
npx next build > .livedb-company/mockbuild.log 2>&1 && echo "build ok"
(npx next start -p 3301 > .livedb-company/mockserve.log 2>&1 &)
sleep 12
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
node scripts/parity.mjs --views "${VIEWS:-}" > .livedb-company/parity.log 2>&1
PID=$(powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort 3301 -State Listen -ErrorAction SilentlyContinue).OwningProcess")
[ -n "$PID" ] && powershell -NoProfile -Command "Stop-Process -Id $PID -Force"
release
echo finished > .livedb-company/phaseA.done
