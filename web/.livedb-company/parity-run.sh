#!/bin/bash
# usage: parity-run.sh <tag>   (mock build of the company app, parity on my views, results copied to .livedb-company/parity-<tag>-*.json)
cd /c/hope/ProQatar/web
TAG="$1"
export NEXT_DIST_DIR=.next-company-mock NEXT_PUBLIC_API_MODE=mock ALLOW_MOCK_IN_PRODUCTION=1 SESSION_SECRET=company-mock-only-secret-0001
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
npx next build > .livedb-company/mockbuild-$TAG.log 2>&1 || { echo BUILD FAILED; exit 1; }
(npx next start -p 3322 > .livedb-company/mockserve-$TAG.log 2>&1 &)
sleep 12
LIGHT="company-reports,company-settings,company-team,company-renewals,company-messages,company-billing,company-requests,company-documents,company-requested,company-overview,company-updates,company-employees"
node scripts/parity.mjs --base http://127.0.0.1:3322 --views "$LIGHT" --langs en --themes light > .livedb-company/parity-$TAG-enlight.log 2>&1
cp parity-report/report.json .livedb-company/parity-$TAG-enlight.json
node scripts/parity.mjs --base http://127.0.0.1:3322 --views "company-documents,company-requested" --langs ar --themes dark > .livedb-company/parity-$TAG-ardark.log 2>&1
cp parity-report/report.json .livedb-company/parity-$TAG-ardark.json
PID=$(powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort 3322 -State Listen -ErrorAction SilentlyContinue).OwningProcess")
[ -n "$PID" ] && powershell -NoProfile -Command "Stop-Process -Id $PID -Force"
echo PARITY-DONE-$TAG
