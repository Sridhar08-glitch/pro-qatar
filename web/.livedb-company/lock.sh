#!/bin/bash
# usage: source lock.sh ; acquire ; ... ; release
LOCK=/c/hope/Cardfolio/.shoot.lock
acquire() {
  for i in $(seq 1 300); do
    if [ -f "$LOCK" ]; then rm -f "$LOCK"; fi
    if [ -d "$LOCK" ] && [ -n "$(find "$LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rmdir "$LOCK" 2>/dev/null; fi
    if mkdir "$LOCK" 2>/dev/null; then echo "lock acquired $(date +%T)"; return 0; fi
    sleep 5
  done
  echo "lock timeout"; return 1
}
release() { rmdir "$LOCK" 2>/dev/null; echo "lock released $(date +%T)"; }
