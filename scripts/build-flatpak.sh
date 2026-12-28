#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user --noninteractive flathub org.gnome.Platform//50 org.gnome.Sdk//50 \
  org.freedesktop.Sdk.Extension.rust-stable//25.08 org.flatpak.Builder
flatpak run org.flatpak.Builder --user --install --force-clean \
  --state-dir=build/flatpak-state build/flatpak packaging/flatpak/app.hemo.reader.yml
