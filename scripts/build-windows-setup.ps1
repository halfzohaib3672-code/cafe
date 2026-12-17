param(
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($OutDir)) {
  $OutDir = Join-Path $ProjectRoot "dist-windows"
}
$InstallerScriptsDir = Join-Path $PSScriptRoot "installer"
$NodeExeSrc = (Get-Command node -ErrorAction Stop).Source

$BuildRoot = Join-Path $ProjectRoot "_build_setup_tmp"
$StageApp = Join-Path $BuildRoot "app_payload"
$SetupFolder = Join-Path $OutDir "Garagem-Pizza-Cafe-Setup"
$SetupZip = Join-Path $OutDir "Garagem-Pizza-Cafe-Windows-Setup.zip"
$LegacyBlockedExe = Join-Path $OutDir "Garagem-Pizza-Cafe-Setup.exe"

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
if (Test-Path $LegacyBlockedExe) { Remove-Item -Path $LegacyBlockedExe -Force }
if (Test-Path $SetupFolder) { Remove-Item -Path $SetupFolder -Recurse -Force }
if (Test-Path $SetupZip) { Remove-Item -Path $SetupZip -Force }
if (Test-Path $BuildRoot) { Remove-Item -Path $BuildRoot -Recurse -Force }
New-Item -ItemType Directory -Force -Path $StageApp | Out-Null
New-Item -ItemType Directory -Force -Path $SetupFolder | Out-Null

function Convert-JpgToIco([string]$JpgPath, [string]$IcoPath) {
  if (-not (Test-Path $JpgPath)) { return $false }
  Add-Type -AssemblyName System.Drawing
  $srcImg = [System.Drawing.Image]::FromFile($JpgPath)
  try {
    $size = 64
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $gfx.DrawImage($srcImg, 0, 0, $size, $size)
    $gfx.Dispose()

    $pngStream = New-Object System.IO.MemoryStream
    $bmp.Save($pngStream, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngBytes = $pngStream.ToArray()
    $pngStream.Dispose()
    $bmp.Dispose()

    $fs = [System.IO.File]::Create($IcoPath)
    $bw = New-Object System.IO.BinaryWriter($fs)
    $bw.Write([uint16]0)
    $bw.Write([uint16]1)
    $bw.Write([uint16]1)
    $bw.Write([byte]$size)
    $bw.Write([byte]$size)
    $bw.Write([byte]0)
    $bw.Write([byte]0)
    $bw.Write([uint16]1)
    $bw.Write([uint16]32)
    $bw.Write([uint32]$pngBytes.Length)
    $bw.Write([uint32]22)
    $bw.Write($pngBytes)
    $bw.Close()
    $fs.Close()
    return $true
  } finally {
    $srcImg.Dispose()
  }
}

try {
  Write-Host "1. Staging signed Node.js runtime, backend, frontend and launchers..."

  $RuntimeDir = Join-Path $StageApp "runtime"
  New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
  Copy-Item -Path $NodeExeSrc -Destination (Join-Path $RuntimeDir "node.exe") -Force

  $BackendDst = Join-Path $StageApp "backend"
  New-Item -ItemType Directory -Force -Path $BackendDst | Out-Null
  Copy-Item -Path (Join-Path $ProjectRoot "backend\src") -Destination (Join-Path $BackendDst "src") -Recurse -Force
  Copy-Item -Path (Join-Path $ProjectRoot "backend\package.json") -Destination (Join-Path $BackendDst "package.json") -Force
  Copy-Item -Path (Join-Path $ProjectRoot "backend\node_modules") -Destination (Join-Path $BackendDst "node_modules") -Recurse -Force
  if (Test-Path (Join-Path $ProjectRoot "backend\storage")) {
    Copy-Item -Path (Join-Path $ProjectRoot "backend\storage") -Destination (Join-Path $BackendDst "storage") -Recurse -Force
  }
  $DataDst = Join-Path $BackendDst "data"
  New-Item -ItemType Directory -Force -Path $DataDst | Out-Null
  $CleanDbSrc = Join-Path $ProjectRoot "backend\data\pizza_cafe_db.json"
  if (Test-Path $CleanDbSrc) {
    Copy-Item -Path $CleanDbSrc -Destination (Join-Path $DataDst "pizza_cafe_db.json") -Force
  }

  $FrontendDst = Join-Path $StageApp "frontend"
  New-Item -ItemType Directory -Force -Path $FrontendDst | Out-Null
  Copy-Item -Path (Join-Path $ProjectRoot "frontend\public") -Destination (Join-Path $FrontendDst "public") -Recurse -Force

  if (Test-Path (Join-Path $ProjectRoot "desktop")) {
    Copy-Item -Path (Join-Path $ProjectRoot "desktop") -Destination (Join-Path $StageApp "desktop") -Recurse -Force
  }

  $LogoSrc = Join-Path $ProjectRoot "frontend\public\uploads\branding\garagem_logo.jpg"
  $PngLogoSrc = Join-Path $ProjectRoot "frontend\public\uploads\branding\garagem_logo_192.png"
  $IcoDst = Join-Path $StageApp "app.ico"
  if (Convert-JpgToIco $LogoSrc $IcoDst) {
    Write-Host "   Generated app.ico from garagem_logo.jpg"
  }
  if (Test-Path $PngLogoSrc) {
    Copy-Item -Path $PngLogoSrc -Destination (Join-Path $StageApp "app_logo.png") -Force
  }
  foreach ($fName in @("Start-PizzaCafe.cmd", "Start-PizzaCafe.ps1", "Stop-PizzaCafe.ps1", "Uninstall-PizzaCafe.ps1")) {
    Copy-Item -Path (Join-Path $InstallerScriptsDir $fName) -Destination (Join-Path $StageApp $fName) -Force
  }

  Write-Host "2. Packaging Smart-App-Control-safe Windows Setup folder & ZIP..."
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $PayloadZip = Join-Path $SetupFolder "payload.zip"
  [System.IO.Compression.ZipFile]::CreateFromDirectory($StageApp, $PayloadZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

  Copy-Item -Path (Join-Path $InstallerScriptsDir "Install-PizzaCafe.cmd") -Destination (Join-Path $SetupFolder "Install-PizzaCafe.cmd") -Force
  Copy-Item -Path (Join-Path $InstallerScriptsDir "install.ps1") -Destination (Join-Path $SetupFolder "install.ps1") -Force
  if (Test-Path $PngLogoSrc) {
    Copy-Item -Path $PngLogoSrc -Destination (Join-Path $SetupFolder "app_logo.png") -Force
  }
  if (Test-Path $IcoDst) {
    Copy-Item -Path $IcoDst -Destination (Join-Path $SetupFolder "app.ico") -Force
  }

  [System.IO.Compression.ZipFile]::CreateFromDirectory($SetupFolder, $SetupZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

  $zipMB = [math]::Round((Get-Item $SetupZip).Length / 1MB, 2)
  Write-Host "=========================================================="
  Write-Host "  SUCCESS: Built $SetupFolder"
  Write-Host "  ZIP Archive: $SetupZip ($zipMB MB)"
  Write-Host "=========================================================="
} finally {
  if (Test-Path $BuildRoot) {
    Remove-Item -Path $BuildRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
