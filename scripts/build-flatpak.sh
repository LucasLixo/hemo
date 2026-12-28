#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user --noninteractive flathub org.gnome.Platform//50 org.gnome.Sdk//50 \
    org.freedesktop.Sdk.Extension.rust-stable//25.08 org.flatpak.Builder
# The folder is named: the builder cannot otherwise see one under /tmp.
flatpak run --filesystem="$PWD" org.flatpak.Builder --user --install --force-clean --repo=build/flatpak-repo \
    --state-dir=build/flatpak-state build/flatpak packaging/flatpak/app.hemo.reader.yml
# A single file to give to others; the GNOME runtime comes from Flathub.
flatpak build-bundle --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo \
    build/flatpak-repo build/Hemo-x86_64.flatpak app.hemo.reader
