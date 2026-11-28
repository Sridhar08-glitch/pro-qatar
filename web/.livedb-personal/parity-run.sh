#!/bin/bash
# one queued heavy command: production build in mock mode with the showcase seed, serve on 3313, run parity for every personal view, stop the server
cd /c/hope/ProQatar/web
kill_port() { powershell -NoProfile -Command "\$p=(Get-NetTCPConnection -LocalPort $1 -State Listen -ErrorAction SilentlyContinue).OwningProcess | Select -Unique; foreach(\$x in \$p){Stop-Process -Id \$x -Force}"; }
kill_port 3313
rm -rf .next-personal
export NEXT_PUBLIC_API_MODE=mock ALLOW_MOCK_IN_PRODUCTION=1 NEXT_DIST_DIR=.next-personal SESSION_SECRET=personal-parity-only-secret-0001 MOCK_PERSONAL_SEED=1
npx next build --no-lint > .livedb-personal/pbuild.log 2>&1 || { echo BUILD_FAILED; exit 1; }
(npx next start -p 3313 > .livedb-personal/pstart.log 2>&1 &)
for i in $(seq 1 60); do curl -s -m 3 -o /dev/null http://127.0.0.1:3313/login && break; sleep 3; done
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
npm run parity -- --base http://127.0.0.1:3313 --views personal-home,personal-apply,personal-applications,personal-documents,personal-requests,personal-updates,personal-family,personal-payments,personal-messages,personal-profile,personal-apply-details > .livedb-personal/parity.log 2>&1
kill_port 3313
echo PARITY_DONE
rm -f .livedb-personal/check.log
bash .livedb-personal/check-run.sh
bash .livedb-personal/live-run.sh
