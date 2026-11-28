#!/bin/bash
L="/c/hope/Cardfolio/.shoot.lock"
for i in $(seq 1 75); do
  if [ -e "$L" ] && [ ! -d "$L" ]; then rm -f "$L"; fi
  if [ -d "$L" ] && [ -n "$(find "$L" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rmdir "$L" 2>/dev/null; fi
  if mkdir "$L" 2>/dev/null; then echo LOCKED; exit 0; fi
  sleep 20
done
echo TIMEOUT; exit 1
