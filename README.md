<div align="center">

<img src="docs/banner.png" alt="Hemo: the web, as Markdown" width="100%">

# Hemo

A Markdown web page reader: [Blood Browser](https://github.com/context-dot-dev/blood-browser) converts, Tauri displays.

`markdown` `markdown-browser` `reader-mode` `tauri` `rust` `blood-browser` `linux` `flatpak` `android` `windows`

</div>

## Features

**Reading**
- Pages converted to Markdown, with search from the address bar (DuckDuckGo Lite by default, other presets or your own)
- Audio and video from media links and known players
- Downloads as Markdown, HTML, text, PDF and PNG
- Light and dark themes; classless stylesheets as presets (Pico by default; others from
  [awesome-css-frameworks](https://github.com/troxler/awesome-css-frameworks), downloaded from jsDelivr).
  The toolbar and the settings take the colors of the stylesheet in use

**Browsing**
- Tabs, find in page, favorites and history (can be turned off)
- Back with the system gesture on Android, or Alt+Left and the mouse side buttons on the desktop
- Right click, or hold a link on Android, to open it in a new tab, copy, favorite or download it
- The address of a link shows at the bottom left while the pointer is on it
- Page cache with a size limit (50 MB by default, can be turned off)

**Per-site rules**
- Headers, cookies, URL parameters, User-Agent and CSS, by wildcard or regular expression
- Variables: `{url} {origin} {host} {path} {date} {time} {datetime} {timestamp} {http_date} {uuid}
  {ua_chrome} {ua_firefox} {ua_mobile}` (literal inside `regex:`)
- Pages fetched with custom headers or cookies are never cached
- Optional [FlareSolverr](https://github.com/FlareSolverr/FlareSolverr) server of your own for sites
  that block the reader, by rule or when a site answers 403 or 503

**Settings**
- Optional DNS server (DNS over HTTPS or plain), for pages, downloads and stylesheets
- English, Brazilian Portuguese and Spanish
- Export and import of favorites, rules and preferences

## Supported platforms

| Platform | Download (latest release) | Size | Requirements | State |
|----------|---------------------------|------|--------------|-------|
| Linux | [`Hemo-linux-x86_64.flatpak`](https://github.com/LucasLixo/hemo/releases/latest/download/Hemo-linux-x86_64.flatpak) | 14 MB | x86_64, Flathub for the GNOME runtime | Built and started on one distribution |
| Linux, from source | [`install.sh`](https://github.com/LucasLixo/hemo/releases/latest/download/install.sh) | 6 kB | x86_64, about 5 GB free to build | Run on one distribution |
| Android | [`Hemo-android-arm64.apk`](https://github.com/LucasLixo/hemo/releases/latest/download/Hemo-android-arm64.apk) | 21 MB | Android 11 (API 30) or later, arm64 | Tested on the Android 15 emulator, not on a physical phone |
| Windows | [`Hemo-windows-x64.exe`](https://github.com/LucasLixo/hemo/releases/latest/download/Hemo-windows-x64.exe) | 55 MB | x86_64, WebView2 runtime | Opens a page on a GitHub Actions runner; not code-signed |

macOS and iOS are not supported. All files are on the
[releases page](https://github.com/LucasLixo/hemo/releases), with their hashes in `SHA256SUMS.txt`.

**Linux, ready made.** The Flatpak works on any distribution that has `flatpak`:

    flatpak install --user Hemo-linux-x86_64.flatpak

**Linux, compiled on your machine.** The script builds Hemo from source and installs it for your user. It
offers to install `git`, `curl`, `tar`, `gzip` and `flatpak` if they are missing (apt, dnf, pacman, zypper,
apk or xbps), and brings its own Node.js when the system has none:

    curl -fsSLO https://github.com/LucasLixo/hemo/releases/latest/download/install.sh
    sh install.sh               # --help lists the options; --uninstall removes the app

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
- `core/`: rules, variables, URL handling, cache and FlareSolverr messages (tested)
- `src-tauri/`: Blood calls, downloads, saved data and stylesheets
- `ui/`: the interface, in ES2015; `ui/app/` has one script per subject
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
