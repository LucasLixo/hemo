<div align="center">

<img src="docs/banner.png" alt="Hemo: the web, as Markdown" width="100%">

# Hemo

A Markdown web page reader: [Blood Browser](https://github.com/context-dot-dev/blood-browser) converts, Tauri displays.

`markdown` `markdown-browser` `reader-mode` `tauri` `rust` `blood-browser` `linux` `flatpak` `android` `windows`

</div>

## Supported platforms

Downloads are on the [releases page](https://github.com/LucasLixo/hemo/releases); check them with `SHA256SUMS.txt`.

| Platform | Package | Requirements | State |
|----------|---------|--------------|-------|
| Linux | `.flatpak` | x86_64, Flathub for the GNOME runtime | Installed from the file and started |
| Android | `.apk` | Android 11 (API 30) or later, arm64 | Tested on the Android 15 emulator, not on a physical phone |
| Windows | portable `.exe` | x86_64, WebView2 runtime | Opens a page on a GitHub Actions runner; not code-signed |

Install the Flatpak with `flatpak install --user Hemo-0.2.0-linux-x86_64.flatpak`.

macOS and iOS are not supported.

## Screenshots

### Desktop
<img src="docs/screenshots/desktop-page.png" alt="Desktop: search results from DuckDuckGo Lite" width="820">
<p>
<img src="docs/screenshots/desktop-home.png" alt="Desktop: favorites" width="405">
<img src="docs/screenshots/desktop-dark.png" alt="Desktop: dark theme" width="405">
<img src="docs/screenshots/desktop-settings.png" alt="Desktop: settings" width="405">
</p>

### Mobile (Android)
<p>
<img src="docs/screenshots/mobile-page.png" alt="Android: search results" width="260">
<img src="docs/screenshots/mobile-home.png" alt="Android: favorites" width="260">
<img src="docs/screenshots/mobile-dark.png" alt="Android: dark theme" width="260">
<img src="docs/screenshots/mobile-settings.png" alt="Android: settings" width="260">
</p>

The desktop images are the interface rendered by WebKitGTK with pages converted by Blood Browser,
without the window frame. The mobile images are from the Android 15 emulator.

## Usage
    mise trust                        # each task installs only what it uses
    mise run test
    mise run format                   # rustfmt, Prettier and shfmt, following .editorconfig
    mise run update                   # newer Blood, Rust, Node and libraries; does not commit
    mise run build:flatpak            # build and install; open with: flatpak run app.hemo.reader
    mise run dev                      # needs webkit2gtk-4.1 on the system
    mise run build:blood-android      # installs the NDK if missing
    mise run android:emulator         # Android 15 emulator that runs the arm64 APK
    mise run build:apk                # build/Hemo-debug-arm64.apk
    mise run build:apk:release        # build/Hemo-release-arm64.apk, needs the signing key below
    mise run build:windows            # build/Hemo-portable-x64.exe; off Windows, built by GitHub Actions

The release APK is signed with `~/.config/hemo/release.jks` (or `HEMO_KEYSTORE`), alias `hemo`, with the
password in `release.password` beside it. Create one with `keytool -genkeypair -keystore release.jks
-storetype PKCS12 -alias hemo -keyalg RSA -keysize 4096 -validity 10000`, and keep a backup: updates must
be signed with the same key.

## Layout
- `core/`: per-site rules, URL handling and Blood arguments (tested)
- `src-tauri/`: Blood calls, downloads, favorites and CSS
- Rule variables: `{url} {origin} {host} {path} {date} {time} {datetime} {timestamp} {http_date} {uuid} {ua_chrome} {ua_firefox} {ua_mobile}`, usable in patterns (literal inside `regex:`), headers, cookies, parameters and User-Agent
- Page cache with a size limit (50 MB by default, can be turned off). Pages fetched with custom headers or cookies are never stored
- Back with the system gesture on Android, or Alt+Left and the mouse side buttons on the desktop
- Right click, or hold a link on Android, to open it in a new tab, copy, favorite or download it
- The settings screen uses the same stylesheet as the pages
- The address of a link shows at the bottom left while the pointer is on it
- Presets in the settings: search engines and classless stylesheets (from [awesome-css-frameworks](https://github.com/troxler/awesome-css-frameworks) and Pico). DuckDuckGo Lite and Pico are the defaults; other stylesheets are downloaded from jsDelivr
- `ui/`: tabs, find in page, history (can be turned off), settings export/import (English, pt-BR and es-ES)
- `vendor/blood-browser`: submodule at the release named in `BLOOD_VERSION`

## Status
- Android: Blood is patched by `patches/blood-android.patch`. Downloads open the system save dialog. The back gesture goes back a page and leaves the app when there is nothing to go back to.
- Windows: built by the manual `Windows` workflow in GitHub Actions. A pipeline for the other platforms is pending.
- YouTube does not play inside the app on Linux (error 153); it stays a link. Blogger videos play.
- Open tabs are not restored after restarting.
- With custom headers the app fetches the page itself; page scripts do not get those headers.

See [CHANGELOG.md](CHANGELOG.md) for versions and known issues.

## License

[MIT](LICENSE.txt). Bundled components keep their own licences: Blood Browser (MIT), markdown-it (MIT),
DOMPurify (Apache 2.0 or MPL 2.0), Pico (MIT), Material Symbols (Apache 2.0) and the Rust crates
listed in `Cargo.lock`.
