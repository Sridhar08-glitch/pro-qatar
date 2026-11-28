# Starts the ProQatar local showcase (127.0.0.1 only). Usage: .\start-showcase.ps1 [-Apps site,company,personal,staff] [-Reseed]
# Fresh copy db per app: <livedb>\showcase.sqlite3 (created when missing, or recreated with -Reseed).
param([string[]]$Apps = @("site","company","personal","staff"), [switch]$Reseed, [int]$MinFreeMB = 600)
$ErrorActionPreference = "Stop"
$web = "C:\hope\ProQatar\web"; $be = "C:\hope\ProQatar\backend"; $logs = "C:\hope\handoff\showcase\logs"
New-Item -ItemType Directory -Force $logs | Out-Null
$cfg = @{
  site     = @{ w=3311; b=8311; dist=".next-site";     db=".livedb-site";     secret="showcase-site-secret-0001" }
  company  = @{ w=3312; b=8312; dist=".next-company";  db=".livedb-company";  secret="showcase-company-secret-0001" }
  personal = @{ w=3313; b=8313; dist=".next-personal"; db=".livedb-personal"; secret="showcase-personal-secret-0001" }
  staff    = @{ w=3314; b=8314; dist=".next-staff";    db=".livedb-staff";    secret="showcase-staff-secret-0001" }
}
function FreeMB { [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024) }
function Listening($p) { [bool](Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue) }
function Wait-Port($p, $sec) { for ($i=0; $i -lt $sec; $i += 2) { if (Listening $p) { return $true }; Start-Sleep 2 }; return $false }
$py = "$be\.venv\Scripts\python.exe"
foreach ($a in $Apps) {
  $c = $cfg[$a]; $dbDir = "$web\$($c.db)"
  if ((FreeMB) -lt $MinFreeMB) { Write-Host "STOP: free memory $(FreeMB) MB < $MinFreeMB MB, not starting $a"; break }
  if (-not (Test-Path "$web\$($c.dist)\BUILD_ID")) { Write-Host "SKIP $a : $($c.dist) not built"; continue }
  $dbFile = "$dbDir\showcase.sqlite3"
  $env:DATABASE_URL = "sqlite:///" + $dbFile.Replace([string][char]92,'/')
  $env:PRIVATE_STORAGE_ROOT = ("$dbDir/showcase-private").Replace([string][char]92,'/')
  $env:DJANGO_DEBUG = "1"; $env:ALLOW_DEMO_DATA = "1"
  $env:ALLOWED_HOSTS = "127.0.0.1,localhost"
  $env:CORS_ALLOWED_ORIGINS = "http://127.0.0.1:$($c.w),http://localhost:$($c.w)"
  Push-Location $be
  if ($Reseed -or -not (Test-Path $dbFile)) {
    if (Listening $c.b) { Write-Host "$a backend already up, not reseeding"; } else {
      Remove-Item $dbFile -Force -ErrorAction SilentlyContinue
      & $py manage.py migrate --noinput *> "$logs\$a-seed.log"
      & $py manage.py seed_catalogue *>> "$logs\$a-seed.log"
      & $py manage.py seed_demo --yes *>> "$logs\$a-seed.log"
      if ($a -eq "company") { & $py manage.py shell -c "exec(open(r'$web\.livedb-company\multi.py').read())" *>> "$logs\$a-seed.log" }
    }
  }
  if (-not (Listening $c.b)) {
    Start-Process -FilePath $py -ArgumentList "manage.py","runserver","127.0.0.1:$($c.b)","--noreload" -WorkingDirectory $be -WindowStyle Hidden -RedirectStandardOutput "$logs\$a-backend.log" -RedirectStandardError "$logs\$a-backend.err.log" | Out-Null
  }
  Pop-Location
  $env:NEXT_DIST_DIR = $c.dist; $env:NEXT_PUBLIC_API_MODE = "live"
  $env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:$($c.b)/api/v1"; $env:SESSION_SECRET = $c.secret
  if (-not (Listening $c.w)) {
    Start-Process -FilePath "node" -ArgumentList "node_modules\next\dist\bin\next","start","-p","$($c.w)","-H","127.0.0.1" -WorkingDirectory $web -WindowStyle Hidden -RedirectStandardOutput "$logs\$a-web.log" -RedirectStandardError "$logs\$a-web.err.log" | Out-Null
  }
  $ok1 = Wait-Port $c.b 40; $ok2 = Wait-Port $c.w 40
  Write-Host ("{0}: backend {1} web {2}  free {3} MB" -f $a, $(if($ok1){"up"}else{"DOWN"}), $(if($ok2){"up"}else{"DOWN"}), (FreeMB))
}
