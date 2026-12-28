#!/bin/sh
# `mise run build:windows` outside Windows: GitHub Actions builds the portable .exe from the pushed
# commit, and it is downloaded into build/.
set -eu
cd "$(dirname "$0")/.."
command -v gh >/dev/null || {
    echo "needs the GitHub CLI (gh), signed in" >&2
    exit 1
}
git fetch -q
if [ -n "$(git status --porcelain)" ] || [ "$(git rev-parse HEAD)" != "$(git rev-parse '@{upstream}')" ]; then
    echo "commit and push first: GitHub builds what it has, not this folder" >&2
    exit 1
fi
url=$(gh workflow run windows.yml --ref "$(git rev-parse --abbrev-ref HEAD)")
run=${url##*/}
case $run in *[!0-9]* | '')
    echo "gh did not say which run it started; see the Actions page" >&2
    exit 1
    ;;
esac
echo "Building on GitHub: $url"
gh run watch "$run" --exit-status --interval 20 >/dev/null
rm -f build/Hemo-portable-x64.exe
gh run download "$run" --name windows --dir build
echo "Built: build/Hemo-portable-x64.exe"
