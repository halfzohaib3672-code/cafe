param(
  [string]$InstallDir = $PSScriptRoot,
  [switch]$Silent
)

$StopScript = Join-Path $InstallDir "Stop-PizzaCafe.ps1"
if (Test-Path $StopScript) {
  & $StopScript | Out-Null
}

$DeleteData = $false
if (-not $Silent) {
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $confirm = [System.Windows.Forms.MessageBox]::Show(
      "Kya aap Garagem Pizza Cafe POS ko computer se uninstall karna chahte hain?",
      "Uninstall Garagem Pizza Cafe POS",
      [System.Windows.Forms.MessageBoxButtons]::YesNo,
      [System.Windows.Forms.MessageBoxIcon]::Question
    )
    if ($confirm -ne [System.Windows.Forms.DialogResult]::Yes) { exit 0 }

    $dataChoice = [System.Windows.Forms.MessageBox]::Show(
      "Kya aap apna saved shop database aur backups bhi delete karna chahte hain?`n`nNo dabayein to aapka sales/khata database mehfooz rahega.",
      "Keep or Delete Saved Data?",
      [System.Windows.Forms.MessageBoxButtons]::YesNo,
      [System.Windows.Forms.MessageBoxIcon]::Warning
    )
    $DeleteData = ($dataChoice -eq [System.Windows.Forms.DialogResult]::Yes)
  } catch {}
}

$DesktopLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "Garagem Pizza Cafe POS.lnk"
if (Test-Path $DesktopLnk) { Remove-Item $DesktopLnk -Force -ErrorAction SilentlyContinue }

$StartupLnk = Join-Path ([Environment]::GetFolderPath("Startup")) "Garagem Pizza Cafe Server.lnk"
if (Test-Path $StartupLnk) { Remove-Item $StartupLnk -Force -ErrorAction SilentlyContinue }

$StartDir = Join-Path ([Environment]::GetFolderPath("Programs")) "Garagem Pizza Cafe"
if (Test-Path $StartDir) { Remove-Item $StartDir -Recurse -Force -ErrorAction SilentlyContinue }

$UninstKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GaragemPizzaCafe"
if (Test-Path $UninstKey) { Remove-Item $UninstKey -Recurse -Force -ErrorAction SilentlyContinue }

if ($DeleteData) {
  Start-Process cmd.exe -ArgumentList "/c ping 127.0.0.1 -n 2 >nul & rmdir /s /q `"$InstallDir`"" -WindowStyle Hidden
} else {
  foreach ($item in @("runtime", "desktop", "frontend", "logs", "app.ico", "Start-PizzaCafe.cmd", "Start-PizzaCafe.ps1", "Stop-PizzaCafe.ps1", "Launch-PizzaCafe.vbs", "GaragemPizzaCafe.exe")) {
    $p = Join-Path $InstallDir $item
    if (Test-Path $p) { Remove-Item $p -Recurse -Force -ErrorAction SilentlyContinue }
  }
  foreach ($sub in @("backend\src", "backend\node_modules", "backend\storage", "backend\package.json")) {
    $p = Join-Path $InstallDir $sub
    if (Test-Path $p) { Remove-Item $p -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

if (-not $Silent) {
  try {
    [System.Windows.Forms.MessageBox]::Show(
      "Garagem Pizza Cafe POS uninstall ho gaya hai.",
      "Uninstalled",
      [System.Windows.Forms.MessageBoxButtons]::OK,
      [System.Windows.Forms.MessageBoxIcon]::Information
    ) | Out-Null
  } catch {}
}
