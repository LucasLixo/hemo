#!/bin/sh
set -eu
sdk=$(mise where android-sdk@24.0)
yes | sdkmanager --sdk_root="$sdk" --licenses >/dev/null || true
sdkmanager --sdk_root="$sdk" "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;28.2.13676358"
