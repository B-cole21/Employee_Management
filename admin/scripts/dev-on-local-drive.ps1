# Run Vite from %LOCALAPPDATA% (C:) to avoid EIO read errors on slow/USB D: drives.
$ProjectRoot = Split-Path $PSScriptRoot -Parent
$LocalDev = Join-Path $env:LOCALAPPDATA 'EmployeeMangment-admin-dev'

Write-Host "Syncing frontend to: $LocalDev"
New-Item -ItemType Directory -Force -Path $LocalDev | Out-Null

$items = @('src', 'public', 'index.html', 'vite.config.js', 'package.json')
if (Test-Path (Join-Path $ProjectRoot 'package-lock.json')) {
  $items += 'package-lock.json'
}

foreach ($item in $items) {
  $src = Join-Path $ProjectRoot $item
  $dst = Join-Path $LocalDev $item
  if (-not (Test-Path $src)) { continue }
  if (Test-Path $src -PathType Container) {
    robocopy $src $dst /MIR /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
  } else {
    Copy-Item $src $dst -Force
  }
}

if (-not (Test-Path (Join-Path $LocalDev 'node_modules\vite'))) {
  Write-Host "First run: npm install on C: (one-time, may take a few minutes)..."
  Push-Location $LocalDev
  npm install
  Pop-Location
}

Remove-Item -Recurse -Force (Join-Path $LocalDev 'node_modules\.vite') -ErrorAction SilentlyContinue

Write-Host "Starting Vite from local drive..."
Push-Location $LocalDev
npm run dev
