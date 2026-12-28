# Hemo

A Markdown web page reader: [Blood Browser](https://github.com/context-dot-dev/blood-browser) converts, Tauri displays.

## Usage
    mise trust                        # each task installs only what it uses
    mise run test
    mise run build:flatpak            # build and install; open with: flatpak run app.hemo.reader
    mise run dev                      # needs webkit2gtk-4.1 on the system
    mise run build:blood-android      # installs the NDK if missing
    mise run build:apk                # build/Hemo-debug-arm64.apk
    mise run build:windows            # on Windows: build/Hemo-portable-x64.exe

## Layout
- `core/`: per-site rules, URL handling and Blood arguments (tested)
- `src-tauri/`: Blood calls, downloads, favorites and CSS
- `ui/`: interface (user-facing text is in Portuguese)
- `vendor/blood-browser`: submodule at tag v0.1.10

## Status
- Linux: works as a Flatpak (local install).
- Android (API 30+, arm64): Blood (patched by `patches/blood-android.patch`) works over adb on Android 15. The APK builds but has not been run on a device yet.
- Windows: task and portable `.exe` written, not yet tested on Windows.
- GitHub Actions: pending.
- YouTube does not play inside the app on Linux (error 153); it stays a link.
- With custom headers the app fetches the page itself; page scripts do not get those headers.
