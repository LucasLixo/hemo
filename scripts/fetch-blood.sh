#!/bin/sh
# Downloads the Blood Browser release named in BLOOD_VERSION and checks its SHA256.
set -eu
cd "$(dirname "$0")/.."
tag=$(cat BLOOD_VERSION)
case "$(uname -s)-$(uname -m)" in
Linux-x86_64)
    asset=blood-browser-linux-x64.gz
    triple=x86_64-unknown-linux-gnu
    ;;
Linux-aarch64)
    asset=blood-browser-linux-arm64.gz
    triple=aarch64-unknown-linux-gnu
    ;;
Darwin-arm64)
    asset=blood-browser-macos-arm64.gz
    triple=aarch64-apple-darwin
    ;;
MINGW* | MSYS*)
    asset=blood-browser-windows-x64.exe
    triple=x86_64-pc-windows-msvc
    ;;
*)
    echo "no Blood binary for this platform: $(uname -sm)" >&2; exit 1
    ;;
esac
out=src-tauri/binaries/blood-browser-$triple
case $asset in *.exe) out=$out.exe ;; esac
# The tag of the downloaded binary is kept beside it, so a new version replaces it.
[ -x "$out" ] && [ "$(cat "$out.tag" 2>/dev/null)" = "$tag" ] && exit 0
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=https://github.com/context-dot-dev/blood-browser/releases/download/$tag
curl -fsSL -o "$tmp/$asset" "$base/$asset"
curl -fsSL -o "$tmp/SHA256SUMS" "$base/SHA256SUMS"
(cd "$tmp" && grep " $asset\$" SHA256SUMS | sha256sum -c -)
mkdir -p src-tauri/binaries
case $asset in *.gz) gunzip -c "$tmp/$asset" >"$out" ;; *) cp "$tmp/$asset" "$out" ;; esac
chmod +x "$out"
echo "$tag" >"$out.tag"
