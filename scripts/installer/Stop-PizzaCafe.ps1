$BaseDir = $PSScriptRoot
$Stopped = 0
try {
  $procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue
  foreach ($p in $procs) {
    $matchExe = $p.ExecutablePath -and $p.ExecutablePath.StartsWith($BaseDir, [System.StringComparison]::OrdinalIgnoreCase)
    $matchCmd = $p.CommandLine -and $p.CommandLine.IndexOf($BaseDir, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
    if ($matchExe -or $matchCmd) {
      Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
      $Stopped++
    }
  }
} catch {}
Write-Host "Stopped $Stopped Pizza Cafe server process(es)."
