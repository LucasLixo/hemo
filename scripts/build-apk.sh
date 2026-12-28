#!/bin/sh
# Builds an arm64 APK with Blood packaged as a native library: debug-signed by default, or
# `build-apk.sh release`, signed with the key in HEMO_KEYSTORE (password in the .password file beside it).
set -eu
cd "$(dirname "$0")/.."
export ANDROID_HOME="$(mise where android-sdk@24.0)"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
# Rebuilt when BLOOD_VERSION changes.
[ -x build/blood-browser-android-arm64 ] && cmp -s BLOOD_VERSION build/blood-browser-android-arm64.tag ||
    mise run build:blood-android
rustup target add aarch64-linux-android
[ -d src-tauri/gen/android ] || tauri android init --ci --skip-targets-install
# `tauri android init` starts with the Tauri logo.
rm -rf build/icons src-tauri/gen/android/app/src/main/res/mipmap-*
tauri icon src-tauri/icons/android.json -o build/icons >/dev/null
cp -r build/icons/android/. src-tauri/gen/android/app/src/main/res/
libs=src-tauri/gen/android/app/src/main/jniLibs/arm64-v8a
mkdir -p "$libs"
cp build/blood-browser-android-arm64 "$libs/libblood.so"
sed -i 's/minSdk = [0-9]*/minSdk = 30/' src-tauri/gen/android/app/build.gradle.kts
# Executables must be extracted from the APK to be run.
gradle=src-tauri/gen/android/app/build.gradle.kts
grep -q useLegacyPackaging "$gradle" ||
    sed -i 's/^android {/android {\n    packaging { jniLibs.useLegacyPackaging = true }/' "$gradle"
# Packaging over the previous APK leaves dead space in it.
outputs=src-tauri/gen/android/app/build/outputs/apk
rm -rf "$outputs"
if [ "${1:-}" != release ]; then
    tauri android build --apk --debug --target aarch64
    cp "$outputs/universal/debug/app-universal-debug.apk" build/Hemo-debug-arm64.apk
    echo "Built: build/Hemo-debug-arm64.apk"
    exit 0
fi

keystore=${HEMO_KEYSTORE:-$HOME/.config/hemo/release.jks}
[ -f "$keystore" ] || {
    echo "no signing key at $keystore (see README)" >&2; exit 1
}
# libblood.so is an executable that only looks like a library: leave it exactly as built.
grep -q 'libblood.so")' "$gradle" ||
    sed -i 's/jniLibs.useLegacyPackaging = true/jniLibs.useLegacyPackaging = true; jniLibs.keepDebugSymbols.add("**\/libblood.so")/' "$gradle"
# Pages may embed http:// images and media.
sed -i 's/manifestPlaceholders\["usesCleartextTraffic"\] = "false"/manifestPlaceholders["usesCleartextTraffic"] = "true"/' "$gradle"
tauri android build --apk --target aarch64
tools=$ANDROID_HOME/build-tools/35.0.0
out=build/Hemo-release-arm64.apk
"$tools/zipalign" -f -p 4 "$outputs/universal/release/app-universal-release-unsigned.apk" build/aligned.apk
"$tools/apksigner" sign --ks "$keystore" --ks-pass "file:${keystore%.jks}.password" --out "$out" build/aligned.apk
rm -f build/aligned.apk "$out.idsig"
"$tools/apksigner" verify --print-certs "$out" | head -3
echo "Built: $out"
