#!/bin/bash
cd /c/hope/ProQatar/web
npx eslint src e2e --max-warnings 0 > .livedb-personal/lint.log 2>&1; echo "lint exit $?" >> .livedb-personal/check.log
npx tsc --noEmit > .livedb-personal/tsc.log 2>&1; echo "tsc exit $?" >> .livedb-personal/check.log
npx vitest run > .livedb-personal/vitest.log 2>&1; echo "vitest exit $?" >> .livedb-personal/check.log
echo CHECK_DONE
