# Stops only the processes listening on the showcase ports (3311-3314, 8311-8314).
foreach ($p in 3311,3312,3313,3314,8311,8312,8313,8314) {
  $pids = Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($id in $pids) { Write-Host "port $p -> stopping PID $id"; Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
}
