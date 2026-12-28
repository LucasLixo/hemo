#!/bin/sh
# Copies the libraries used by the UI into ui/vendor.
set -eu
cd "$(dirname "$0")/.."
mkdir -p ui/vendor
cp node_modules/markdown-it/dist/browser/markdown-it.umd.min.js ui/vendor/markdown-it.min.js
cp node_modules/dompurify/dist/purify.min.js ui/vendor/
cp node_modules/water.css/out/light.min.css ui/vendor/water-light.css
cp node_modules/water.css/out/dark.min.css ui/vendor/water-dark.css
