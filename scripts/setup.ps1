# Windows counterpart of fetch-blood.sh and vendor-ui.sh.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Check { if ($LASTEXITCODE) { exit $LASTEXITCODE } }

git submodule update --init; Check
npm ci; Check

$tag = (Get-Content BLOOD_VERSION -Raw).Trim()
$asset = 'blood-browser-windows-x64.exe'
$out = 'src-tauri/binaries/blood-browser-x86_64-pc-windows-msvc.exe'
$stamp = "$out.tag"
$found = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() }
if (-not (Test-Path $out) -or $found -ne $tag) {
    $base = "https://github.com/context-dot-dev/blood-browser/releases/download/$tag"
    $tmp = New-Item -ItemType Directory (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()))
    try {
        Invoke-WebRequest -UseBasicParsing "$base/$asset" -OutFile "$tmp/$asset"
        Invoke-WebRequest -UseBasicParsing "$base/SHA256SUMS" -OutFile "$tmp/SHA256SUMS"
        # Not Get-FileHash: Windows PowerShell started from PowerShell 7 cannot load it.
        $sha = [System.Security.Cryptography.SHA256]::Create()
        $hash = -join ($sha.ComputeHash([IO.File]::ReadAllBytes("$tmp/$asset")) | ForEach-Object { $_.ToString('x2') })
        if ((Get-Content "$tmp/SHA256SUMS") -notcontains "$hash  $asset") { throw 'Blood SHA256 mismatch' }
        New-Item -ItemType Directory -Force src-tauri/binaries | Out-Null
        Move-Item -Force "$tmp/$asset" $out
        Set-Content $stamp $tag
    } finally { Remove-Item -Recurse -Force $tmp }
}

New-Item -ItemType Directory -Force ui/vendor | Out-Null
Copy-Item node_modules/markdown-it/dist/browser/markdown-it.umd.min.js ui/vendor/markdown-it.min.js
Copy-Item node_modules/dompurify/dist/purify.min.js ui/vendor/
Copy-Item node_modules/water.css/out/light.min.css ui/vendor/water-light.css
Copy-Item node_modules/water.css/out/dark.min.css ui/vendor/water-dark.css
