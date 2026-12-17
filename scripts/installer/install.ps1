param(
  [string]$SourceDir = $PSScriptRoot,
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA "Programs\GaragemPizzaCafe"),
  [switch]$Silent,
  [switch]$SkipShortcuts
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($SourceDir)) {
  $SourceDir = $PSScriptRoot
}
$PayloadZip = Join-Path $SourceDir "payload.zip"
if (-not (Test-Path $PayloadZip)) {
  throw "Missing payload.zip in $SourceDir"
}

function Copy-TreeOverwrite([string]$Src, [string]$Dst) {
  if (-not (Test-Path $Src)) { return }
  New-Item -ItemType Directory -Force -Path $Dst | Out-Null
  Get-ChildItem -Path $Src -Force | ForEach-Object {
    $target = Join-Path $Dst $_.Name
    if ($_.PSIsContainer) {
      Copy-TreeOverwrite $_.FullName $target
    } else {
      Copy-Item -Path $_.FullName -Destination $target -Force
    }
  }
}

function Invoke-CoreInstall {
  param([scriptblock]$OnProgress = {})

  & $OnProgress 10 "Checking existing Pizza Cafe server..."
  try {
    $runningProcs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue
    foreach ($proc in $runningProcs) {
      if ($proc.ExecutablePath -and $proc.ExecutablePath.StartsWith($InstallDir, [System.StringComparison]::OrdinalIgnoreCase)) {
        Write-Host "Stopping running Pizza Cafe process ($($proc.ProcessId)) for upgrade..."
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 400
      }
    }
  } catch {}

  & $OnProgress 25 "Preparing app installation directory..."
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  $StagingDir = Join-Path $InstallDir "_staging"
  if (Test-Path $StagingDir) {
    Remove-Item -Path $StagingDir -Recurse -Force
  }
  New-Item -ItemType Directory -Force -Path $StagingDir | Out-Null

  & $OnProgress 45 "Extracting Garagem App runtime & POS files..."
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::ExtractToDirectory($PayloadZip, $StagingDir)

  foreach ($pDir in @("backups", "logs")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir $pDir) | Out-Null
  }

  & $OnProgress 65 "Installing runtime, branding logo & desktop launcher..."
  foreach ($topItem in @("runtime", "desktop", "app.ico", "app_logo.png", "Start-PizzaCafe.cmd", "Start-PizzaCafe.ps1", "Stop-PizzaCafe.ps1", "Uninstall-PizzaCafe.ps1")) {
    $srcPath = Join-Path $StagingDir $topItem
    $dstPath = Join-Path $InstallDir $topItem
    if (Test-Path $srcPath) {
      if (Test-Path $srcPath -PathType Container) {
        Copy-TreeOverwrite $srcPath $dstPath
      } else {
        Copy-Item -Path $srcPath -Destination $dstPath -Force
      }
    }
  }

  foreach ($obsolete in @("Launch-PizzaCafe.vbs", "GaragemPizzaCafe.exe")) {
    $obsPath = Join-Path $InstallDir $obsolete
    if (Test-Path $obsPath) { Remove-Item -Path $obsPath -Force -ErrorAction SilentlyContinue }
  }

  & $OnProgress 80 "Updating server & preserving your orders database..."
  $BackendDst = Join-Path $InstallDir "backend"
  New-Item -ItemType Directory -Force -Path $BackendDst | Out-Null
  foreach ($sub in @("src", "node_modules", "storage")) {
    Copy-TreeOverwrite (Join-Path $StagingDir "backend\$sub") (Join-Path $BackendDst $sub)
  }
  $PkgSrc = Join-Path $StagingDir "backend\package.json"
  if (Test-Path $PkgSrc) {
    Copy-Item -Path $PkgSrc -Destination (Join-Path $BackendDst "package.json") -Force
  }

  $DataDst = Join-Path $BackendDst "data"
  New-Item -ItemType Directory -Force -Path $DataDst | Out-Null
  $LiveDbPath = Join-Path $DataDst "pizza_cafe_db.json"
  $SeedDbPath = Join-Path $StagingDir "backend\data\pizza_cafe_db.json"
  if (-not (Test-Path $LiveDbPath) -and (Test-Path $SeedDbPath)) {
    Copy-Item -Path $SeedDbPath -Destination $LiveDbPath -Force
  }

  Copy-TreeOverwrite (Join-Path $StagingDir "frontend") (Join-Path $InstallDir "frontend")
  Remove-Item -Path $StagingDir -Recurse -Force -ErrorAction SilentlyContinue

  & $OnProgress 92 "Creating Desktop App icon, Start Menu & Auto-Start..."
  $IconFile = Join-Path $InstallDir "app.ico"
  if (-not (Test-Path $IconFile)) { $IconFile = "$env:SystemRoot\System32\shell32.dll,21" }
  $PsExe = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $StartArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstallDir\Start-PizzaCafe.ps1`""

  if (-not $SkipShortcuts) {
    $WshShell = New-Object -ComObject WScript.Shell
    $DesktopDir = [Environment]::GetFolderPath("Desktop")
    if ($DesktopDir -and (Test-Path $DesktopDir)) {
      $Shortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "Garagem Pizza Cafe POS.lnk"))
      $Shortcut.TargetPath = $PsExe
      $Shortcut.Arguments = $StartArgs
      $Shortcut.WorkingDirectory = $InstallDir
      $Shortcut.Description = "Launch Garagem Ham Burger - Pizza Cafe POS App"
      $Shortcut.IconLocation = $IconFile
      $Shortcut.WindowStyle = 7
      $Shortcut.Save()
    }

    $StartMenuPrograms = [Environment]::GetFolderPath("Programs")
    if ($StartMenuPrograms) {
      $AppStartDir = Join-Path $StartMenuPrograms "Garagem Pizza Cafe"
      New-Item -ItemType Directory -Force -Path $AppStartDir | Out-Null

      $S1 = $WshShell.CreateShortcut((Join-Path $AppStartDir "Garagem Pizza Cafe POS.lnk"))
      $S1.TargetPath = $PsExe
      $S1.Arguments = $StartArgs
      $S1.WorkingDirectory = $InstallDir
      $S1.IconLocation = $IconFile
      $S1.WindowStyle = 7
      $S1.Save()

      # Also place top-level Start Menu shortcut so Windows Search finds the app immediately
      $TopStartShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuPrograms "Garagem Pizza Cafe POS.lnk"))
      $TopStartShortcut.TargetPath = $PsExe
      $TopStartShortcut.Arguments = $StartArgs
      $TopStartShortcut.WorkingDirectory = $InstallDir
      $TopStartShortcut.Description = "Launch Garagem Ham Burger - Pizza Cafe POS App"
      $TopStartShortcut.IconLocation = $IconFile
      $TopStartShortcut.WindowStyle = 7
      $TopStartShortcut.Save()

      $S2 = $WshShell.CreateShortcut((Join-Path $AppStartDir "Stop Pizza Cafe Server.lnk"))
      $S2.TargetPath = $PsExe
      $S2.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\Stop-PizzaCafe.ps1`""
      $S2.WorkingDirectory = $InstallDir
      $S2.IconLocation = "$env:SystemRoot\System32\shell32.dll,27"
      $S2.Save()

      $S3 = $WshShell.CreateShortcut((Join-Path $AppStartDir "Uninstall Garagem Pizza Cafe.lnk"))
      $S3.TargetPath = $PsExe
      $S3.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\Uninstall-PizzaCafe.ps1`""
      $S3.WorkingDirectory = $InstallDir
      $S3.IconLocation = "$env:SystemRoot\System32\shell32.dll,31"
      $S3.Save()
    }

    $StartupDir = [Environment]::GetFolderPath("Startup")
    if ($StartupDir -and (Test-Path $StartupDir)) {
      $AutoLnk = $WshShell.CreateShortcut((Join-Path $StartupDir "Garagem Pizza Cafe Server.lnk"))
      $AutoLnk.TargetPath = $PsExe
      $AutoLnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstallDir\Start-PizzaCafe.ps1`" -ServerOnly"
      $AutoLnk.WorkingDirectory = $InstallDir
      $AutoLnk.IconLocation = $IconFile
      $AutoLnk.WindowStyle = 7
      $AutoLnk.Save()
    }

    $UninstKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GaragemPizzaCafe"
    New-Item -Path $UninstKey -Force | Out-Null
    Set-ItemProperty -Path $UninstKey -Name "DisplayName" -Value "Garagem Ham Burger - Pizza Cafe POS"
    Set-ItemProperty -Path $UninstKey -Name "DisplayVersion" -Value "2.0.0"
    Set-ItemProperty -Path $UninstKey -Name "Publisher" -Value "Garagem Ham Burger"
    Set-ItemProperty -Path $UninstKey -Name "InstallLocation" -Value $InstallDir
    Set-ItemProperty -Path $UninstKey -Name "DisplayIcon" -Value $IconFile
    Set-ItemProperty -Path $UninstKey -Name "UninstallString" -Value "`"$PsExe`" -NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\Uninstall-PizzaCafe.ps1`""
    Set-ItemProperty -Path $UninstKey -Name "NoModify" -Value 1 -Type DWord
    Set-ItemProperty -Path $UninstKey -Name "NoRepair" -Value 1 -Type DWord

    # Notify Windows Explorer to refresh Desktop & Start Menu icons immediately
    try {
      Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class ShellRefresh { [DllImport("shell32.dll")] public static extern void SHChangeNotify(int wEventId, int uFlags, IntPtr dwItem1, IntPtr dwItem2); }' -ErrorAction SilentlyContinue
      [ShellRefresh]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)
    } catch {}
  }

  & $OnProgress 100 "Installation complete!"
}

if ($Silent) {
  Write-Host "=========================================================="
  Write-Host "  GARAGEM HAM BURGER - Pizza Cafe POS Windows Setup"
  Write-Host "=========================================================="
  Write-Host "Installing to: $InstallDir"
  Invoke-CoreInstall -OnProgress { param($pct, $msg) Write-Host $msg }
  Write-Host "Installation complete!"
  exit 0
}

# Play-Store / Store-Style Graphical Windows App Installer
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$Form = New-Object System.Windows.Forms.Form
$Form.Text = "Garagem Ham Burger - App Installer"
$Form.Size = New-Object System.Drawing.Size(500, 445)
$Form.StartPosition = "CenterScreen"
$Form.FormBorderStyle = "FixedDialog"
$Form.MaximizeBox = $false
$Form.BackColor = [System.Drawing.Color]::White

$SrcIco = Join-Path $SourceDir "app.ico"
if (Test-Path $SrcIco) {
  try { $Form.Icon = New-Object System.Drawing.Icon($SrcIco) } catch {}
}

$HeaderPanel = New-Object System.Windows.Forms.Panel
$HeaderPanel.Location = New-Object System.Drawing.Point(0, 0)
$HeaderPanel.Size = New-Object System.Drawing.Size(500, 120)
$HeaderPanel.BackColor = [System.Drawing.Color]::FromArgb(9, 9, 13)
$Form.Controls.Add($HeaderPanel)

$PicLogo = New-Object System.Windows.Forms.PictureBox
$PicLogo.Location = New-Object System.Drawing.Point(22, 22)
$PicLogo.Size = New-Object System.Drawing.Size(74, 74)
$PicLogo.SizeMode = "Zoom"
$SrcPng = Join-Path $SourceDir "app_logo.png"
if (Test-Path $SrcPng) {
  try { $PicLogo.Image = [System.Drawing.Image]::FromFile($SrcPng) } catch {}
}
$HeaderPanel.Controls.Add($PicLogo)

$LblAppTitle = New-Object System.Windows.Forms.Label
$LblAppTitle.Text = "GARAGEM HAM BURGER"
$LblAppTitle.Font = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold)
$LblAppTitle.ForeColor = [System.Drawing.Color]::FromArgb(251, 191, 36)
$LblAppTitle.Location = New-Object System.Drawing.Point(110, 20)
$LblAppTitle.Size = New-Object System.Drawing.Size(360, 30)
$HeaderPanel.Controls.Add($LblAppTitle)

$LblSub = New-Object System.Windows.Forms.Label
$LblSub.Text = "Pizza Cafe Management & POS App  |  v2.0"
$LblSub.Font = New-Object System.Drawing.Font("Segoe UI", 10)
$LblSub.ForeColor = [System.Drawing.Color]::FromArgb(226, 232, 240)
$LblSub.Location = New-Object System.Drawing.Point(112, 52)
$LblSub.Size = New-Object System.Drawing.Size(355, 22)
$HeaderPanel.Controls.Add($LblSub)

$LblBadge = New-Object System.Windows.Forms.Label
$LblBadge.Text = "[Verified App] Offline POS + Wi-Fi Multi-Device Sync"
$LblBadge.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$LblBadge.ForeColor = [System.Drawing.Color]::FromArgb(74, 222, 128)
$LblBadge.Location = New-Object System.Drawing.Point(112, 78)
$LblBadge.Size = New-Object System.Drawing.Size(355, 20)
$HeaderPanel.Controls.Add($LblBadge)

$LblFeatures = New-Object System.Windows.Forms.Label
$LblFeatures.Text = "Includes:`r`n* Fast POS Billing, Deals & Auto-Fit Thermal Receipt Printer`r`n* Customer Khata Ledger (Add / Jama / Nikalna + Date/Time Detail)`r`n* Daily Start/Close Book, Power-Cut Auto-Resume & Live Sync`r`n* Standalone Desktop App Icon + Start Menu Shortcut"
$LblFeatures.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
$LblFeatures.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$LblFeatures.Location = New-Object System.Drawing.Point(24, 138)
$LblFeatures.Size = New-Object System.Drawing.Size(442, 118)
$Form.Controls.Add($LblFeatures)

$LblPath = New-Object System.Windows.Forms.Label
$LblPath.Text = "Install Location: $InstallDir"
$LblPath.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$LblPath.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$LblPath.Location = New-Object System.Drawing.Point(24, 260)
$LblPath.Size = New-Object System.Drawing.Size(442, 20)
$Form.Controls.Add($LblPath)

$Prog = New-Object System.Windows.Forms.ProgressBar
$Prog.Location = New-Object System.Drawing.Point(24, 290)
$Prog.Size = New-Object System.Drawing.Size(442, 20)
$Prog.Minimum = 0
$Prog.Maximum = 100
$Prog.Value = 0
$Form.Controls.Add($Prog)

$LblStatus = New-Object System.Windows.Forms.Label
$LblStatus.Text = "Ready to install. Click 'Install App' below."
$LblStatus.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$LblStatus.ForeColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
$LblStatus.Location = New-Object System.Drawing.Point(24, 316)
$LblStatus.Size = New-Object System.Drawing.Size(442, 22)
$Form.Controls.Add($LblStatus)

$advProps = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -ErrorAction SilentlyContinue
if ($advProps -and $advProps.HideIcons -eq 1) {
  $LblStatus.ForeColor = [System.Drawing.Color]::FromArgb(180, 83, 9)
  $LblStatus.Text = "Note: Desktop icons hidden in Windows (Right-click Desktop > View > Show icons)."
}

$BtnInstall = New-Object System.Windows.Forms.Button
$BtnInstall.Text = "Install App"
$BtnInstall.Font = New-Object System.Drawing.Font("Segoe UI", 10.5, [System.Drawing.FontStyle]::Bold)
$BtnInstall.BackColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
$BtnInstall.ForeColor = [System.Drawing.Color]::White
$BtnInstall.FlatStyle = "Flat"
$BtnInstall.Location = New-Object System.Drawing.Point(24, 348)
$BtnInstall.Size = New-Object System.Drawing.Size(295, 42)
$Form.Controls.Add($BtnInstall)

$BtnClose = New-Object System.Windows.Forms.Button
$BtnClose.Text = "Close"
$BtnClose.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
$BtnClose.BackColor = [System.Drawing.Color]::FromArgb(241, 245, 249)
$BtnClose.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$BtnClose.FlatStyle = "Flat"
$BtnClose.Location = New-Object System.Drawing.Point(330, 348)
$BtnClose.Size = New-Object System.Drawing.Size(136, 42)
$BtnClose.Add_Click({ $Form.Close() })
$Form.Controls.Add($BtnClose)

$script:IsInstalledReady = $false

$BtnInstall.Add_Click({
  if ($script:IsInstalledReady) {
    $PsExe = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $StartPs = Join-Path $InstallDir "Start-PizzaCafe.ps1"
    Start-Process -FilePath $PsExe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$StartPs`"" -WindowStyle Hidden
    $Form.Close()
    return
  }

  $BtnInstall.Enabled = $false
  $BtnInstall.Text = "Installing..."
  try {
    Invoke-CoreInstall -OnProgress {
      param($pct, $msg)
      $Prog.Value = [Math]::Min(100, [Math]::Max(0, [int]$pct))
      $LblStatus.Text = $msg
      [System.Windows.Forms.Application]::DoEvents()
    }
    $script:IsInstalledReady = $true
    $LblStatus.ForeColor = [System.Drawing.Color]::FromArgb(22, 101, 52)
    $LblStatus.Text = "App installed cleanly! Click 'Open App' to launch."
    $BtnInstall.BackColor = [System.Drawing.Color]::FromArgb(21, 128, 61)
    $BtnInstall.Text = "Open App Now"
    $BtnInstall.Enabled = $true
  } catch {
    $LblStatus.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)
    $LblStatus.Text = "Error: $($_.Exception.Message)"
    $BtnInstall.Enabled = $true
    $BtnInstall.Text = "Retry Install"
  }
})

[void]$Form.ShowDialog()
