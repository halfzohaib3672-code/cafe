param(
  [int]$Port = 5000,
  [switch]$ServerOnly
)

$BaseDir = $PSScriptRoot
$NodeExe = Join-Path $BaseDir "runtime\node.exe"
$ServerJs = Join-Path $BaseDir "backend\src\server.js"
$LogsDir = Join-Path $BaseDir "logs"
New-Item -ItemType Directory -Force -Path $LogsDir | Out-Null

$HealthUrl = "http://127.0.0.1:$Port/api/health"
$AppUrl = "http://localhost:$Port/"

function Test-ServerOnline {
  try {
    $res = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2 -ErrorAction Stop
    return ($res.status -eq "ONLINE")
  } catch {
    return $false
  }
}

if (-not (Test-ServerOnline)) {
  if (-not (Test-Path $NodeExe)) {
    $NodeExe = (Get-Command node -ErrorAction Stop).Source
  }
  $OutLog = Join-Path $LogsDir "server.out.log"
  $ErrLog = Join-Path $LogsDir "server.err.log"
  Start-Process -FilePath $NodeExe `
    -ArgumentList @("`"$ServerJs`"") `
    -WorkingDirectory (Join-Path $BaseDir "backend") `
    -WindowStyle Hidden `
    -RedirectStandardOutput $OutLog `
    -RedirectStandardError $ErrLog | Out-Null

  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-ServerOnline) { break }
  }

  if (-not (Test-ServerOnline)) {
    try {
      Add-Type -AssemblyName System.Windows.Forms
      [System.Windows.Forms.MessageBox]::Show(
        "Pizza Cafe server start nahi ho saka. Log check karein: $ErrLog",
        "Garagem Pizza Cafe POS",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Error
      ) | Out-Null
    } catch {}
    exit 1
  }
}

if ($ServerOnly) {
  exit 0
}

# Prefer installed signed Chrome/Edge PWA shortcut (shows real Garagem Logo on Windows Taskbar)
$PwaSearchDirs = @(
  (Join-Path ([Environment]::GetFolderPath("Programs")) "Chrome Apps"),
  (Join-Path ([Environment]::GetFolderPath("Programs")) "Edge Apps"),
  ([Environment]::GetFolderPath("Desktop"))
)
foreach ($pDir in $PwaSearchDirs) {
  if ($pDir -and (Test-Path $pDir)) {
    $pwaLnk = Get-ChildItem -Path $pDir -Filter "*Garagem Ham Burger*.lnk" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pwaLnk) {
      Start-Process -FilePath $pwaLnk.FullName | Out-Null
      exit 0
    }
  }
}

# Otherwise launch Chrome or Edge App Mode using signed browser binaries
$AppBrowsers = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)

$Launched = $false
foreach ($browser in $AppBrowsers) {
  if ($browser -and (Test-Path $browser)) {
    Start-Process -FilePath $browser -ArgumentList @("--app=$AppUrl", "--new-window") | Out-Null
    $Launched = $true
    break
  }
}

if (-not $Launched) {
  Start-Process $AppUrl | Out-Null
}
