#!/usr/bin/env bash
# Fair first-come-first-served lock for heavy commands on this PC (7.7 GB RAM).
#   bash /c/hope/lockq.sh acquire <name>   waits for your turn, then returns (hold it only while ONE heavy command runs)
#   bash /c/hope/lockq.sh release <name>   gives the turn to the next waiter
#   bash /c/hope/lockq.sh status           shows the queue (first line = current holder)
# Wrap one command:  bash /c/hope/lockq.sh run <name> -- <command...>
# Tickets that nobody refreshes for 45 minutes are treated as dead and removed. Waiters refresh their own ticket every loop.
Q=/c/hope/.lockq
OLD=/c/hope/Cardfolio/.shoot.lock
OLD2=/c/hope/ProQatar/web/.heavy.lock
mkdir -p "$Q"
cmd="$1"; name="$2"

acquire() {
  local t; t="$(date +%s%N)_${name}"
  : > "$Q/$t"
  while true; do
    find "$Q" -type f -mmin +45 -delete 2>/dev/null
    touch "$Q/$t" 2>/dev/null
    local first; first="$(ls "$Q" 2>/dev/null | sort | head -1)"
    if [ "$first" = "$t" ]; then
      # old-style lock directory (still used by some tools): wait for it, remove it if it is a stray file or stale
      for L in "$OLD" "$OLD2"; do
        while [ -e "$L" ]; do
          if [ -f "$L" ] || [ -n "$(find "$L" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rm -rf "$L"; break; fi
          sleep 5; touch "$Q/$t"
        done
      done
      mkdir "$OLD" 2>/dev/null
      echo "$t" > "$Q/.holder"
      return 0
    fi
    sleep 4
  done
}

release() {
  rm -f "$Q"/*_"${name}" 2>/dev/null
  rm -rf "$OLD" "$OLD2" 2>/dev/null
  rm -f "$Q/.holder"
}

case "$cmd" in
  acquire) acquire ;;
  release) release ;;
  status) ls "$Q" | sort ;;
  run) shift 2; [ "$1" = "--" ] && shift; acquire; "$@"; rc=$?; release; exit $rc ;;
  *) echo "usage: lockq.sh acquire|release <name> | status | run <name> -- cmd"; exit 2 ;;
esac
