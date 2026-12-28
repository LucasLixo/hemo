<img src="src-tauri/icons/hemo.svg" alt="Hemo icon" width="96">

# Hemo

A Markdown web page reader: [Blood Browser](https://github.com/context-dot-dev/blood-browser) converts, Tauri displays.

`markdown` `markdown-browser` `reader-mode` `tauri` `rust` `blood-browser` `linux` `flatpak` `android` `windows`

## Supported platforms

| Platform | Package | Requirements | State |
|----------|---------|--------------|-------|
| Linux | Flatpak | x86_64 | Works; built and installed locally |
| Android | APK (debug) | Android 11 (API 30) or later, arm64 | Tested on the Android 15 emulator, not on a physical phone |
| Windows | portable `.exe` | x86_64 | Build script written; never built or run on Windows |

macOS and iOS are not supported.

## Screenshots

### Desktop
<img src="docs/screenshots/desktop-page.png" alt="Desktop: a Wikipedia article in two tabs" width="820">
<p>
<img src="docs/screenshots/desktop-home.png" alt="Desktop: favorites" width="405">
<img src="docs/screenshots/desktop-dark.png" alt="Desktop: dark theme" width="405">
</p>

### Mobile (Android)
<p>
<img src="docs/screenshots/mobile-page.png" alt="Android: a page" width="260">
<img src="docs/screenshots/mobile-home.png" alt="Android: favorites" width="260">
<img src="docs/screenshots/mobile-dark.png" alt="Android: dark theme" width="260">
</p>

The desktop images are the interface rendered by WebKitGTK with pages converted by Blood Browser,
without the window frame. The mobile images are from the Android 15 emulator.

## Usage
    mise trust                        # each task installs only what it uses
    mise run test
    mise run update                   # newer Blood, Rust, Node and libraries; does not commit
    mise run build:flatpak            # build and install; open with: flatpak run app.hemo.reader
    mise run dev                      # needs webkit2gtk-4.1 on the system
    mise run build:blood-android      # installs the NDK if missing
    mise run android:emulator         # Android 15 emulator that runs the arm64 APK
    mise run build:apk                # build/Hemo-debug-arm64.apk
    mise run build:windows            # on Windows: build/Hemo-portable-x64.exe

## Layout
- `core/`: per-site rules, URL handling and Blood arguments (tested)
- `src-tauri/`: Blood calls, downloads, favorites and CSS
- Rule variables: `{url} {origin} {host} {path} {date} {time} {datetime} {timestamp} {http_date} {uuid} {ua_chrome} {ua_firefox} {ua_mobile}`, usable in patterns (literal inside `regex:`), headers, cookies, parameters and User-Agent
- Page cache with a size limit (50 MB by default, can be turned off). Pages fetched with custom headers or cookies are never stored
- The address of a link shows at the bottom left while the pointer is on it
- Presets in the settings: search engines and classless stylesheets (from [awesome-css-frameworks](https://github.com/troxler/awesome-css-frameworks) and Pico). Stylesheets other than Water.css are downloaded from jsDelivr
- `ui/`: tabs, find in page, history (can be turned off), settings export/import (English, pt-BR and es-ES)
- `vendor/blood-browser`: submodule at the release named in `BLOOD_VERSION`

## Status
- Linux: works as a Flatpak (local install).
- Android (API 30+, arm64): Blood (patched by `patches/blood-android.patch`) works over adb on Android 15. The app runs on the Android 15 emulator; the APK has not been installed on a physical phone. On Android, downloads open the system save dialog; the system back gesture does not walk the page history.
- Windows: task and portable `.exe` written, not yet tested on Windows.
- GitHub Actions: pending.
- YouTube does not play inside the app on Linux (error 153); it stays a link. Blogger videos play.
- Open tabs are not restored after restarting.
- With custom headers the app fetches the page itself; page scripts do not get those headers.

See [CHANGELOG.md](CHANGELOG.md) for versions and known issues.

## License

[MIT](LICENSE.txt). Bundled components keep their own licences: Blood Browser (MIT), markdown-it (MIT),
DOMPurify (Apache 2.0 or MPL 2.0), Water.css (MIT), Material Symbols (Apache 2.0) and the Rust crates
listed in `Cargo.lock`.
