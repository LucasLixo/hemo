#!/bin/sh
# Builds a debug-signed arm64 APK with Blood packaged as a native library.
set -eu
cd "$(dirname "$0")/.."
export ANDROID_HOME="$(mise where android-sdk@24.0)"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
[ -x build/blood-browser-android-arm64 ] || mise run build:blood-android
rustup target add aarch64-linux-android
[ -d src-tauri/gen/android ] || tauri android init --ci --skip-targets-install
libs=src-tauri/gen/android/app/src/main/jniLibs/arm64-v8a
mkdir -p "$libs"
cp build/blood-browser-android-arm64 "$libs/libblood.so"
# Executables must be extracted from the APK to be run.
gradle=src-tauri/gen/android/app/build.gradle.kts
grep -q useLegacyPackaging "$gradle" ||
    sed -i 's/^android {/android {\n    packaging { jniLibs.useLegacyPackaging = true }/' "$gradle"
tauri android build --apk --debug --target aarch64
cp src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk build/Hemo-debug-arm64.apk
echo "Built: build/Hemo-debug-arm64.apk"
