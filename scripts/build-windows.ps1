$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
npx tauri build --no-bundle --features portable
if ($LASTEXITCODE) { exit $LASTEXITCODE }
New-Item -ItemType Directory -Force build | Out-Null
Copy-Item target/release/hemo.exe build/Hemo-portable-x64.exe
Write-Host 'Built: build/Hemo-portable-x64.exe'
