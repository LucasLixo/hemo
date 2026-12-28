#!/bin/sh
# Starts an Android 15 emulator. The x86_64 image translates arm64, so the same APK runs on it.
set -eu
ANDROID_HOME=$(mise where android-sdk@24.0)
export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"
image="system-images;android-35;google_apis;x86_64"
[ -x "$ANDROID_HOME/emulator/emulator" ] && [ -d "$ANDROID_HOME/system-images/android-35/google_apis/x86_64" ] ||
    { yes | sdkmanager --sdk_root="$ANDROID_HOME" emulator "$image" >/dev/null; }
"$ANDROID_HOME/emulator/emulator" -list-avds | grep -qx hemo ||
    echo no | avdmanager create avd -n hemo -k "$image" -d pixel_6
exec "$ANDROID_HOME/emulator/emulator" -avd hemo -no-boot-anim "$@"
