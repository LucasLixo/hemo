#!/bin/sh
# Builds Hemo from source and installs it for the current user, as a Flatpak.
# Building inside Flatpak needs no development packages, so it works the same on most distributions.
set -eu

REPO=https://github.com/LucasLixo/hemo
# The release this copy of the script belongs to; --ref picks another one.
VERSION=v0.3.0
APP=app.hemo.reader

usage() {
    cat <<USAGE
Usage: sh install.sh [options]

Builds Hemo $VERSION and installs it for the current user (x86_64 Linux).
Run inside a clone of the repository, it builds that clone instead.

Options:
  --ref REF     build another tag, branch or commit of $REPO
  -y, --yes     install missing system packages without asking
  --uninstall   remove the installed application
  -h, --help    show this help

Needs git, curl, tar, gzip, sha256sum and flatpak (offered for installation when missing),
a network connection and about 5 GB of free disk for the GNOME SDK and the build.
USAGE
}

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }
die() {
    printf 'install.sh: %s\n' "$*" >&2
    exit 1
}
has() { command -v "$1" >/dev/null 2>&1; }

confirm() {
    [ "$assume_yes" = 1 ] && return 0
    # Read from the terminal: standard input may be the script itself.
    (: </dev/tty) 2>/dev/null || die "not a terminal; use --yes to allow: $1"
    printf '%s [y/N] ' "$1" >/dev/tty
    read -r answer </dev/tty
    case $answer in [yY] | [yY][eE][sS]) return 0 ;; *) return 1 ;; esac
}

# The command that installs packages on this distribution.
package_manager() {
    if has apt-get; then
        echo "apt-get install -y"
    elif has dnf; then
        echo "dnf install -y"
    elif has pacman; then
        echo "pacman -S --needed --noconfirm"
    elif has zypper; then
        echo "zypper --non-interactive install"
    elif has apk; then
        echo "apk add"
    elif has xbps-install; then
        echo "xbps-install -y"
    fi
}

install_missing() {
    missing=
    for tool in git curl tar gzip sha256sum flatpak; do
        has "$tool" && continue
        package=$tool
        [ "$tool" = sha256sum ] && package=coreutils
        missing="$missing $package"
    done
    [ -z "$missing" ] && return 0
    manager=$(package_manager)
    [ -n "$manager" ] || die "install these first, then run again:$missing"
    root=
    if [ "$(id -u)" != 0 ]; then
        if has sudo; then root=sudo; elif has doas; then root=doas; else die "run as root: $manager$missing"; fi
    fi
    confirm "Run '$root $manager$missing'?" || die "missing:$missing"
    # shellcheck disable=SC2086 # the command and the package list are meant to be split
    $root $manager $missing
}

# npm builds the interface files. When the system has none recent enough, the official Node.js
# build is downloaded to the cache, checked and used only here.
ensure_node() {
    # A version manager may leave a `node` command that fails to run: that counts as none.
    major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null) || major=0
    if has npm && [ "${major:-0}" -ge 18 ] && npm -v >/dev/null 2>&1; then
        return 0
    fi
    node_version=$(sed -n 's/^node = "\(.*\)"$/\1/p' "$source_dir/mise.toml")
    [ -n "$node_version" ] || die "no Node.js version in mise.toml"
    name=node-v$node_version-linux-x64
    if [ ! -x "$cache/$name/bin/npm" ]; then
        say "Downloading Node.js $node_version"
        base=https://nodejs.org/dist/v$node_version
        curl -fsSL -o "$cache/$name.tar.gz" "$base/$name.tar.gz"
        curl -fsSL -o "$cache/SHASUMS256.txt" "$base/SHASUMS256.txt"
        (cd "$cache" && grep " $name.tar.gz\$" SHASUMS256.txt | sha256sum -c -) || die "Node.js checksum mismatch"
        tar -xzf "$cache/$name.tar.gz" -C "$cache"
        rm -f "$cache/$name.tar.gz"
    fi
    PATH=$cache/$name/bin:$PATH
    export PATH
    node -v >/dev/null 2>&1 || die "this Node.js build does not run here (musl?); install nodejs and npm, then run again"
}

main() {
    ref=$VERSION
    assume_yes=0
    chosen_ref=0
    while [ $# -gt 0 ]; do
        case $1 in
        --ref)
            [ $# -ge 2 ] || die "--ref needs a value"
            ref=$2
            chosen_ref=1
            shift
            ;;
        -y | --yes) assume_yes=1 ;;
        --uninstall)
            has flatpak || die "flatpak is not installed"
            flatpak uninstall --user -y "$APP"
            exit 0
            ;;
        -h | --help)
            usage
            exit 0
            ;;
        *) die "unknown option $1 (see --help)" ;;
        esac
        shift
    done

    [ "$(uname -s)" = Linux ] || die "this script is for Linux; see $REPO/releases"
    [ "$(uname -m)" = x86_64 ] || die "only x86_64 is supported, this is $(uname -m)"
    install_missing

    cache=${XDG_CACHE_HOME:-$HOME/.cache}/hemo
    mkdir -p "$cache"
    here=$(cd "$(dirname "$0")" 2>/dev/null && pwd || echo .)
    if [ "$chosen_ref" = 0 ] && [ -f "$0" ] && [ -f "$here/packaging/flatpak/$APP.yml" ]; then
        source_dir=$here
        say "Building the clone in $source_dir"
    else
        source_dir=$cache/src
        say "Getting $ref from $REPO"
        [ -d "$source_dir/.git" ] || git clone --quiet "$REPO" "$source_dir"
        git -C "$source_dir" fetch --quiet --tags origin
        git -C "$source_dir" checkout --quiet --detach "$ref" 2>/dev/null ||
            git -C "$source_dir" checkout --quiet --detach "origin/$ref" || die "no such ref: $ref"
    fi

    ensure_node
    cd "$source_dir"
    say "Preparing the interface and Blood Browser"
    npm ci --no-fund --no-audit
    scripts/fetch-blood.sh
    scripts/vendor-ui.sh
    say "Building and installing with Flatpak (the first time downloads the GNOME SDK)"
    scripts/build-flatpak.sh
    say "Done. Start Hemo from the application menu or with: flatpak run $APP"
}

# Everything runs from here, so a half downloaded file does nothing.
main "$@"
