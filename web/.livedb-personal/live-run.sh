#!/bin/bash
# live phase: reseed the copy DB, start backend 8313, production build (live mode) on 3313, run the live spec, stop both
cd /c/hope/ProQatar/web
kill_port() { powershell -NoProfile -Command "\$p=(Get-NetTCPConnection -LocalPort $1 -State Listen -ErrorAction SilentlyContinue).OwningProcess | Select -Unique; foreach(\$x in \$p){Stop-Process -Id \$x -Force}"; }
kill_port 3313; kill_port 8313
rm -rf .livedb-personal/live.sqlite3* .livedb-personal/private .next-personal
(powershell -NoProfile -ExecutionPolicy Bypass -File .livedb-personal/start.ps1 > .livedb-personal/out.log 2> .livedb-personal/err.log &)
export NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_URL=http://127.0.0.1:8313/api/v1 NEXT_DIST_DIR=.next-personal SESSION_SECRET=live-personal-e2e-only-secret-0001
npx next build --no-lint > .livedb-personal/web.out.log 2> .livedb-personal/web.err.log || { echo LIVE_BUILD_FAILED; kill_port 8313; exit 1; }
(npx next start -p 3313 > .livedb-personal/start3313.log 2>&1 &)
for i in $(seq 1 90); do curl -s -m 3 -o /dev/null http://127.0.0.1:3313/login && curl -s -m 3 -o /dev/null http://127.0.0.1:8313/api/v1/system/status/ && break; sleep 4; done
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
npx playwright test -c playwright.live-personal.config.ts --reporter=list > .livedb-personal/full.log 2>&1
kill_port 3313; kill_port 8313
echo LIVE_DONE
