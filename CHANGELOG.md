# Changelog

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/). Before 1.0.0, a minor version may break settings files.

The version number lives in `package.json`, `core/Cargo.toml`, `src-tauri/Cargo.toml` and
`src-tauri/tauri.conf.json`. A release moves "Unreleased" under its number and is tagged `vX.Y.Z`.

## [Unreleased]

## [0.3.0] - 2026-12-28

### Added
- A custom stylesheet for all sites (URL or file, light and dark) in the appearance settings
- `install.sh`, which builds Hemo from source and installs it on Linux; also attached to the release
- Optional DNS server for pages, downloads and stylesheets: DNS over HTTPS or plain DNS, with
  presets and a button to test it
- Optional FlareSolverr server (your own) for sites that block the reader: by rule, or when a site
  answers 403 or 503, with a button to test the connection
- A menu for links, by right click or by holding on Android: open, new tab, background tab, copy,
  favorite and download. Elsewhere on a page the desktop menu has back, forward, reload and find
- The Android back gesture, Alt+Left/Right, the browser keys and the mouse side buttons walk the history
- `mise run format`, `.editorconfig` and `.gitattributes`
- A banner in the README, and screenshots of the new interface and settings

### Changed
- All the JavaScript stays within ES2015, for older webviews, and the app scripts are split by subject
- Blood Browser v0.1.12
- The toolbar and the app screens take the colors of the stylesheet in use
- `mise run build:windows` also works outside Windows, through GitHub Actions
- DuckDuckGo Lite is the default search engine and Pico the default stylesheet
- The settings screen is grouped into cards and uses the stylesheet of the pages
- A tab showing favorites, history or settings is named after that screen

### Fixed
- The Android launcher icon was cut off
- Wide tables, as in search results, no longer run off narrow screens
- MVP.css now follows the dark theme
- Changing the theme while a page was loading could redraw the previous page

### Known issues
- The Windows executable is not code-signed. It was checked only by opening a page on a GitHub Actions runner
- The APK was tested on the Android 15 emulator, not on a physical phone
- FlareSolverr was tested against a stand-in server with the same messages, not against FlareSolverr itself
- With another DNS server, images and media on screen still use the DNS of the system
- Android: status bar icons follow the system theme, not the app theme
- Some HTML tags, such as `<sup>`, show up as text
- Open tabs are not restored after restarting
- Android: after a page fails to load, Blood Browser v0.1.12 crashes as it exits; the error is still shown
- YouTube does not play inside the app on Linux

## [0.2.0] - 2026-12-27

### Added
- Downloads in the release: signed Android APK, Flatpak bundle and portable Windows executable
- MIT license
- The address of a link is shown at the bottom left while the pointer is on it
- Search engine presets: DuckDuckGo, DuckDuckGo Lite, Brave, Bing, Yahoo, Ecosia, Wikipedia and Wiby
- Stylesheet presets (MVP.css, Pico, Sakura, Simple.css, Tacit) for all sites or for a single rule
- Bing result links go straight to the target page

### Fixed
- Stylesheets that follow the system theme now follow the theme of the app

### Fixed in the build
- The Windows setup script failed when started from PowerShell 7

### Known issues
- The Windows executable is not code-signed. It was checked only by opening a page on a GitHub Actions runner
- The APK was tested on the Android 15 emulator, not on a physical phone. A debug APK installed before
  must be uninstalled first, because the signature differs
- Android: the system back gesture leaves the app instead of going back a page
- Android: status bar icons follow the system theme, not the app theme
- Some HTML tags, such as `<sup>`, show up as text
- Open tabs are not restored after restarting
- YouTube does not play inside the app on Linux

## [0.1.0] - 2026-12-27

First version.

### Added
- Pages converted to Markdown by Blood Browser v0.1.10, with search from the address bar
- Tabs, back and forward, find in page, favorites and browsing history
- Audio and video from media links and known players
- Downloads as Markdown, HTML, text, PDF and PNG
- Per-site rules for headers, cookies, URL parameters, User-Agent and CSS, with built-in variables
- Page cache with a size limit
- Light and dark themes; English, Brazilian Portuguese and Spanish
- Settings export and import
- Linux (Flatpak) and Android (debug APK) builds, and a mise task for each
- `mise run update` for the dependencies

### Security
- Pages requested with custom headers are fetched by the app, so page scripts, redirects and other
  domains do not receive those headers

### Known issues
- The Windows portable build has not been built or run on Windows
- Android: the system back gesture leaves the app instead of going back a page
- Android: status bar icons follow the system theme, not the app theme
- Some HTML tags, such as `<sup>`, show up as text
- Open tabs are not restored after restarting
- YouTube does not play inside the app on Linux
