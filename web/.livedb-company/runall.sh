#!/bin/bash
cd /c/hope/ProQatar/web
export PW_CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe"
export NEXT_DIST_DIR=.next-company
for c in live-company live-company-inbox live-company-money live-company-people; do
  bash /c/hope/lockq.sh run company -- npx playwright test -c playwright.$c.config.ts --reporter=list > .livedb-company/final-$c.log 2>&1
  echo "$c exit $?" >> .livedb-company/final-summary.log
done
echo ALLDONE >> .livedb-company/final-summary.log
