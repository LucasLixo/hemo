#!/bin/sh
# Compiles the browser (submodule) for android-arm64. Peaks at ~17 GB of memory.
set -eu
cd "$(dirname "$0")/.."
ANDROID_NDK_HOME=${ANDROID_NDK_HOME:-$(mise where android-sdk@24.0)/ndk/28.2.13676358}
export ANDROID_NDK_HOME
mkdir -p build
out=$PWD/build/blood-browser-android-arm64
# memfd_create needs API 30, and compiler 0.0.21 always links with android28.
# The wrapper repeats --target at the end, where it wins.
clang="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin/clang"
"$clang" --target=aarch64-linux-android30 -O2 -c patches/android-uname.c -o build/android-uname.o
cat > build/android-cc <<EOF
#!/bin/sh
clang="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin/clang"
# Everything after "--" is a file name, so --target cannot go there.
for a in "\$@"; do [ "\$a" = -- ] && exec "\$clang" "\$@"; done
# Only the link step asks for libm; it also gets the uname replacement.
for a in "\$@"; do [ "\$a" = -lm ] && exec "\$clang" "\$@" "$PWD/build/android-uname.o" --target=aarch64-linux-android30; done
exec "\$clang" "\$@" --target=aarch64-linux-android30
EOF
chmod +x build/android-cc
export BLOOD_CC="$PWD/build/android-cc"
cd vendor/blood-browser
# Android has no resolv.conf and keeps fonts in /system/fonts. The submodule is restored on exit.
patch=$PWD/../../patches/blood-android.patch
git apply "$patch"
trap 'git apply -R "$patch"' EXIT
blood pkg fetch
blood build app.main --target android-arm64 -o "$out"
cp ../../BLOOD_VERSION "$out.tag"
