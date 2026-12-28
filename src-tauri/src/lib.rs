mod dns;

use hemo_core::{apply, blood_args, cache, flare, is_protected, normalize, Effective, Now, Rule, SEARCH};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Data {
    favorites: Vec<Favorite>,
    rules: Vec<Rule>,
    search: String,
    theme: String,
    language: String,
    disable_history: bool,
    disable_cache: bool,
    /// Cache limit in MB; 0 is the default.
    cache_mb: u32,
    /// Stylesheets for sites without a CSS rule; empty is the built-in one.
    style_light: String,
    style_dark: String,
    flare_enabled: bool,
    /// Address of the FlareSolverr server; empty is the local one.
    flare_url: String,
    dns_enabled: bool,
    dns_server: String,
}

const DEFAULT_CACHE_MB: u32 = 50;
/// A cached page is shown for this long; typing the address again reloads it.
const PAGE_MAX_AGE: Duration = Duration::from_secs(60 * 60);

impl Data {
    fn cache_limit(&self) -> u64 {
        let mb = if self.cache_mb == 0 {
            DEFAULT_CACHE_MB
        } else {
            self.cache_mb.min(1024)
        };
        u64::from(mb) * 1024 * 1024
    }
}

/// Its own folder: the rest of the app cache is also Blood's home on Android.
fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("pages"))
}

/// What is needed to show a page again. Stylesheets are kept as sources.
#[derive(Serialize, Deserialize)]
struct Cached {
    key: String,
    url: String,
    markdown: String,
    css_light: Vec<String>,
    css_dark: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct Favorite {
    title: String,
    url: String,
}

#[derive(Deserialize)]
struct BloodResult {
    url: String,
    status: u16,
    content: String,
}

#[derive(Serialize)]
struct Page {
    url: String,
    markdown: String,
    css_light: Vec<String>,
    css_dark: Vec<String>,
    warnings: Vec<String>,
}

fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("hemo.json"))
}

fn read_data(app: &AppHandle) -> Result<Data, String> {
    match std::fs::read(data_file(app)?) {
        // A corrupted file is an error, so empty data never overwrites it.
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| format!("err.data|{e}")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Data::default()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn load(app: AppHandle) -> Result<Data, String> {
    read_data(&app)
}

/// Writes through a temporary file, so a crash never leaves a half-written one.
fn write_json<T: Serialize>(file: PathBuf, value: &T) -> Result<(), String> {
    let tmp = file.with_extension("tmp");
    let json = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, json)
        .and_then(|_| std::fs::rename(&tmp, &file))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn save(app: AppHandle, data: Data) -> Result<(), String> {
    write_json(data_file(&app)?, &data)?;
    let dir = cache_dir(&app)?;
    // Turning the cache off also removes what it holds.
    if data.disable_cache {
        cache::clear(&dir).map_err(|e| e.to_string())?;
    } else {
        cache::trim(&dir, data.cache_limit());
    }
    Ok(())
}

#[tauri::command]
fn clear_cache(app: AppHandle) -> Result<(), String> {
    cache::clear(&cache_dir(&app)?).map_err(|e| e.to_string())
}

/// History lives in its own file, so it is not part of a settings export.
#[derive(Serialize, Deserialize)]
struct Visit {
    title: String,
    url: String,
    /// Milliseconds since the Unix epoch.
    time: u64,
}

#[tauri::command]
fn load_history(app: AppHandle) -> Result<Vec<Visit>, String> {
    match std::fs::read(data_file(&app)?.with_file_name("history.json")) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| format!("err.data|{e}")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn save_history(app: AppHandle, history: Vec<Visit>) -> Result<(), String> {
    write_json(data_file(&app)?.with_file_name("history.json"), &history)
}

/// Asks where to save; false means cancelled. The dialog also works with Android's content URIs.
/// Must not run on the main thread.
fn write_to_chosen(app: &AppHandle, name: &str, bytes: &[u8]) -> Result<bool, String> {
    let Some(path) = app.dialog().file().set_file_name(name).blocking_save_file() else {
        return Ok(false);
    };
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    app.fs()
        .open(path, options)
        .and_then(|mut file| file.write_all(bytes))
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
async fn export_settings(app: AppHandle) -> Result<bool, String> {
    let json = serde_json::to_vec_pretty(&read_data(&app)?).map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || write_to_chosen(&app, "hemo-settings.json", &json))
        .await
        .map_err(|e| e.to_string())?
}

/// Only a file with the shape of an export is accepted, so a wrong pick cannot wipe the settings.
fn parse_settings(bytes: &[u8]) -> Result<Data, String> {
    let value: serde_json::Value = serde_json::from_slice(bytes).map_err(|e| format!("err.import|{e}"))?;
    if !value["favorites"].is_array() || !value["rules"].is_array() {
        return Err("err.import".into());
    }
    serde_json::from_value(value).map_err(|e| format!("err.import|{e}"))
}

/// Replaces the settings, keeping the previous file as `hemo.json.bak`. `None` means cancelled.
#[tauri::command]
async fn import_settings(app: AppHandle) -> Result<Option<Data>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = app.dialog().file().blocking_pick_file() else {
            return Ok(None);
        };
        let data = parse_settings(&app.fs().read(path).map_err(|e| e.to_string())?)?;
        let current = data_file(&app)?;
        if current.exists() {
            std::fs::copy(&current, current.with_extension("json.bak")).map_err(|e| e.to_string())?;
        }
        save(app.clone(), data)?;
        read_data(&app).map(Some)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn http_via(timeout: u64, proxy: Option<&str>) -> ureq::Agent {
    ureq::Agent::config_builder()
        .proxy(proxy.and_then(|p| ureq::Proxy::new(p).ok()))
        .timeout_global(Some(Duration::from_secs(timeout)))
        .http_status_as_error(false)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .build()
        .into()
}

fn http(timeout: u64) -> ureq::Agent {
    http_via(timeout, None)
}

/// Page fetched by the app for Blood to convert; the file is removed afterwards.
struct Fetched(PathBuf);

impl Drop for Fetched {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// A page is not solved in less than this; the server gives up a little earlier than the app.
const FLARE_TIMEOUT: u64 = 60;

/// Writes HTML the app got by itself to a file for Blood to convert.
fn fetched_file(app: &AppHandle, url: &str, html: &str) -> Result<Fetched, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::UNIX_EPOCH.elapsed().map_err(|e| e.to_string())?.as_nanos();
    let file = Fetched(dir.join(format!("page-{stamp}.html")));
    let base = url.replace('"', "%22").replace('&', "&amp;");
    std::fs::write(
        &file.0,
        format!("<!doctype html><meta charset=\"utf-8\"><base href=\"{base}\">{html}"),
    )
    .map_err(|e| e.to_string())?;
    Ok(file)
}

/// Asks the FlareSolverr server of the user for the page.
fn through_flare(data: &Data, eff: &Effective) -> Result<flare::Solution, String> {
    let endpoint = format!("{}/v1", flare::server(&data.flare_url)?);
    let body = flare::request(&eff.url, &eff.cookies, FLARE_TIMEOUT * 1000);
    let fail = |e: ureq::Error| format!("err.flare|{e}");
    let mut response = http(FLARE_TIMEOUT + 10)
        .post(&endpoint)
        .header("Content-Type", "application/json")
        .send(&body)
        .map_err(fail)?;
    let text = response
        .body_mut()
        .with_config()
        .limit(50 * 1024 * 1024)
        .read_to_string()
        .map_err(fail)?;
    flare::response(&text)
}

/// The test button of the settings: the server says who it is.
#[tauri::command]
async fn flare_test(address: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let fail = |e: ureq::Error| format!("err.flare|{e}");
        let mut response = http(10)
            .get(format!("{}/", flare::server(&address)?))
            .call()
            .map_err(fail)?;
        let text = response.body_mut().read_to_string().map_err(fail)?;
        let value: serde_json::Value = serde_json::from_str(&text).map_err(|e| format!("err.flare|{e}"))?;
        match value["msg"].as_str() {
            Some(message) if message.contains("FlareSolverr") => {
                Ok(format!("FlareSolverr {}", value["version"].as_str().unwrap_or("")))
            }
            _ => Err("err.flare|not a FlareSolverr server".to_string()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// With protected headers the app makes the request and follows redirects,
/// reapplying the rules to each target. Without them Blood fetches by itself.
fn resolve(app: &AppHandle, data: &Data, url: &str) -> Result<(Effective, Option<Fetched>), String> {
    let mut current = url.to_string();
    for _ in 0..10 {
        let eff = apply(&data.rules, &current, &Now::capture())?;
        if !is_protected(&eff) {
            return Ok((eff, None));
        }
        let mut request = http_via(30, dns_proxy(data)?.as_deref()).get(&eff.url);
        for (k, v) in &eff.headers {
            request = request.header(k, v);
        }
        if !eff.cookies.is_empty() {
            let cookies: Vec<String> = eff.cookies.iter().map(|(k, v)| format!("{k}={v}")).collect();
            request = request.header("Cookie", cookies.join("; "));
        }
        if !eff.user_agent.is_empty() {
            request = request.header("User-Agent", &eff.user_agent);
        }
        let mut response = request.call().map_err(|e| format!("err.fetch|{}: {e}", eff.url))?;
        if response.status().is_redirection() {
            if let Some(next) = response.headers().get("location").and_then(|l| l.to_str().ok()) {
                let base = url::Url::parse(&eff.url).map_err(|e| e.to_string())?;
                let next = base.join(next).map_err(|e| e.to_string())?;
                current = normalize(next.as_str(), SEARCH)?;
                continue;
            }
        }
        let body = response.body_mut().read_to_string().map_err(|e| e.to_string())?;
        let file = fetched_file(app, &eff.url, &body)?;
        return Ok((eff, Some(file)));
    }
    Err("err.redirects".into())
}

fn args_for(command: &str, eff: &Effective, fetched: &Option<Fetched>) -> Result<Vec<String>, String> {
    let file = match fetched {
        Some(f) => Some(url::Url::from_file_path(&f.0).map_err(|_| "err.temp")?.to_string()),
        None => None,
    };
    blood_args(command, eff, file.as_deref())
}

/// The portable build carries Blood inside the .exe and extracts it on first use.
#[cfg(all(windows, feature = "portable"))]
fn bundled_blood(app: &AppHandle) -> Result<PathBuf, String> {
    static BYTES: &[u8] = include_bytes!("../binaries/blood-browser-x86_64-pc-windows-msvc.exe");
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = LOCK.lock().map_err(|e| e.to_string())?;
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("bin");
    let file = dir.join(concat!("blood-browser-", env!("CARGO_PKG_VERSION"), ".exe"));
    // Compare contents: a replaced or partial file is written again.
    if std::fs::read(&file).map_or(true, |found| found != BYTES) {
        let tmp = file.with_extension("tmp");
        std::fs::create_dir_all(&dir)
            .and_then(|_| std::fs::write(&tmp, BYTES))
            .and_then(|_| std::fs::rename(&tmp, &file))
            .map_err(|e| format!("err.extract|{e}"))?;
    }
    Ok(file)
}

/// Blood sits next to the executable.
#[cfg(not(any(target_os = "android", all(windows, feature = "portable"))))]
fn bundled_blood(_app: &AppHandle) -> Result<PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(exe.with_file_name(if cfg!(windows) {
        "blood-browser.exe"
    } else {
        "blood-browser"
    }))
}

/// Android only executes files from the native library directory, so Blood ships as
/// `libblood.so`. That directory is where our own library was loaded from.
#[cfg(target_os = "android")]
fn bundled_blood(_app: &AppHandle) -> Result<PathBuf, String> {
    let maps = std::fs::read_to_string("/proc/self/maps").map_err(|e| e.to_string())?;
    maps.lines()
        .find_map(|line| {
            line.find('/')
                .map(|at| &line[at..])
                .filter(|path| path.ends_with("/libhemo_lib.so"))
        })
        .map(|path| PathBuf::from(path).with_file_name("libblood.so"))
        .ok_or_else(|| "err.blood_missing".to_string())
}

/// `HEMO_BLOOD` overrides the executable.
fn blood(app: &AppHandle) -> Result<Command, String> {
    let path = match std::env::var_os("HEMO_BLOOD") {
        Some(p) => PathBuf::from(p),
        None => bundled_blood(app)?,
    };
    #[allow(unused_mut)]
    let mut command = Command::new(path);
    #[cfg(target_os = "android")]
    {
        let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        command.env("HOME", &dir).env("TMPDIR", &dir).current_dir(&dir);
    }
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut command, 0x0800_0000); // CREATE_NO_WINDOW
    Ok(command)
}

/// The proxy to go through when another DNS server is chosen.
fn dns_proxy(data: &Data) -> Result<Option<String>, String> {
    if !data.dns_enabled || data.dns_server.trim().is_empty() {
        return Ok(None);
    }
    dns::proxy(data.dns_server.trim()).map(Some)
}

/// The test button of the settings: resolves a known name and times it.
#[tauri::command]
async fn dns_test(server: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let start = std::time::Instant::now();
        let found = dns::resolve(server.trim(), "example.com")?;
        let addresses: Vec<String> = found.iter().take(2).map(|ip| ip.to_string()).collect();
        Ok(format!(
            "example.com = {} ({} ms)",
            addresses.join(", "),
            start.elapsed().as_millis()
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// What Blood itself said. On Android it may crash while leaving after an error, and the noise of
/// that crash would end up in the message.
fn error_message(stderr: &str) -> String {
    let own: Vec<&str> = stderr
        .lines()
        .filter(|line| line.starts_with("blood-browser:"))
        .collect();
    if own.is_empty() {
        stderr.trim().to_string()
    } else {
        own.join("\n")
    }
}

fn run_blood(app: &AppHandle, args: &[String]) -> Result<Vec<u8>, String> {
    let mut command = blood(app)?;
    command.args(args);
    if let Some(proxy) = dns_proxy(&read_data(app)?)? {
        command.args(["--proxy", &proxy]);
    }
    let out = command.output().map_err(|e| format!("err.blood|{e}"))?;
    if !out.status.success() {
        let message = error_message(&String::from_utf8_lossy(&out.stderr));
        // A killed process says nothing; report how it ended.
        return Err(if message.is_empty() {
            format!("err.blood|{}", out.status)
        } else {
            message
        });
    }
    Ok(out.stdout)
}

/// Local or remote CSS; remote files are kept in the cache.
fn css(app: &AppHandle, data: &Data, source: &str) -> Result<String, String> {
    if !source.starts_with("http://") && !source.starts_with("https://") {
        return std::fs::read_to_string(source).map_err(|e| e.to_string());
    }
    let dir = cache_dir(app)?;
    let name = cache::name(source, "css");
    if !data.disable_cache {
        if let Some(cached) = cache::read(&dir, &name, None).and_then(|b| String::from_utf8(b).ok()) {
            return Ok(cached);
        }
    }
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .proxy(dns_proxy(data)?.and_then(|p| ureq::Proxy::new(&p).ok()))
        .build()
        .into();
    let body = agent
        .get(source)
        .call()
        .and_then(|mut r| r.body_mut().read_to_string())
        .map_err(|e| e.to_string())?;
    if !data.disable_cache {
        cache::write(&dir, &name, body.as_bytes(), data.cache_limit());
    }
    Ok(body)
}

fn show(app: &AppHandle, data: &Data, page: Cached, mut warnings: Vec<String>) -> Page {
    let mut sheets = |sources: &[String]| {
        sources
            .iter()
            .filter_map(|s| {
                css(app, data, s)
                    .map_err(|e| warnings.push(format!("warn.css|{s}: {e}")))
                    .ok()
            })
            .collect::<Vec<_>>()
    };
    // Sites with no CSS rule get the style chosen in the settings.
    let chosen = |rules: &[String], style: &String| {
        if rules.is_empty() && !style.is_empty() {
            vec![style.clone()]
        } else {
            rules.to_vec()
        }
    };
    let css_light = sheets(&chosen(&page.css_light, &data.style_light));
    let css_dark = sheets(&chosen(&page.css_dark, &data.style_dark));
    Page {
        url: page.url,
        markdown: page.markdown,
        css_light,
        css_dark,
        warnings,
    }
}

/// `reload` skips the cached copy and replaces it.
fn load_page(app: &AppHandle, input: &str, reload: bool) -> Result<Page, String> {
    let data = read_data(app)?;
    let url = normalize(input, &data.search)?;
    // Rules as written, not expanded: a `{timestamp}` must not make every request a new page.
    // Only their hash is stored, since they may hold tokens.
    let rules = serde_json::to_string(&data.rules).map_err(|e| e.to_string())?;
    let flare = if data.flare_enabled {
        data.flare_url.as_str()
    } else {
        "off"
    };
    let dns = if data.dns_enabled {
        data.dns_server.as_str()
    } else {
        "system"
    };
    let key = format!("{url}\n{}\n{flare}\n{dns}", cache::name(&rules, "rules"));
    let dir = cache_dir(app)?;
    let name = cache::name(&key, "json");
    if !reload && !data.disable_cache {
        let found = cache::read(&dir, &name, Some(PAGE_MAX_AGE))
            .and_then(|bytes| serde_json::from_slice::<Cached>(&bytes).ok())
            .filter(|cached| cached.key == key);
        if let Some(cached) = found {
            return Ok(show(app, &data, cached, Vec::new()));
        }
    }
    let (eff, mut fetched) = resolve(app, &data, &url)?;
    // Custom headers cannot be passed on to FlareSolverr, so those pages never go through it.
    let flare_allowed = data.flare_enabled && fetched.is_none();
    let convert = |fetched: &Option<Fetched>| -> Result<BloodResult, String> {
        let mut args = args_for("markdown", &eff, fetched)?;
        args.push("--json".into());
        serde_json::from_slice(&run_blood(app, &args)?).map_err(|e| format!("err.blood|{e}"))
    };
    let private = fetched.is_some() || !eff.cookies.is_empty();
    let direct = if flare_allowed && eff.flaresolverr {
        None
    } else {
        Some(convert(&fetched)?)
    };
    // Sites that answer 403 or 503 are usually asking for a browser: try the server of the user.
    let blocked = |result: &BloodResult| flare_allowed && matches!(result.status, 403 | 503);
    let mut warnings = if fetched.is_some() {
        vec!["warn.protected".to_string()]
    } else {
        Vec::new()
    };
    let (result, page_url, status) = match direct {
        Some(result) if !blocked(&result) => {
            let page_url = if fetched.is_none() && result.url.starts_with("http") {
                result.url.clone()
            } else {
                eff.url.clone()
            };
            let status = result.status;
            (result, page_url, status)
        }
        direct => match through_flare(&data, &eff) {
            Ok(solution) => {
                let page_url = if solution.url.starts_with("http") {
                    solution.url
                } else {
                    eff.url.clone()
                };
                fetched = Some(fetched_file(app, &page_url, &solution.html)?);
                warnings.push("warn.flare".to_string());
                (convert(&fetched)?, page_url, solution.status)
            }
            // The blocked answer is still worth showing, with the reason it was not solved.
            Err(error) => match direct {
                Some(result) => {
                    warnings.push(error);
                    let status = result.status;
                    (result, eff.url.clone(), status)
                }
                None => return Err(error),
            },
        },
    };
    // Pages requested with headers or cookies of the user may be private: never written to disk.
    let ok = (200..300).contains(&status);
    let page = Cached {
        key,
        url: page_url,
        markdown: result.content,
        css_light: eff.css_light.clone(),
        css_dark: eff.css_dark.clone(),
    };
    if !data.disable_cache {
        if ok && !private {
            let bytes = serde_json::to_vec(&page).map_err(|e| e.to_string())?;
            cache::write(&dir, &name, &bytes, data.cache_limit());
        } else {
            let _ = std::fs::remove_file(dir.join(&name));
        }
    }
    Ok(show(app, &data, page, warnings))
}

fn save_download(app: &AppHandle, input: &str, format: &str) -> Result<String, String> {
    let (command, ext) = match format {
        "md" => ("markdown", "md"),
        "html" => ("html", "html"),
        "txt" => ("text", "txt"),
        "pdf" => ("pdf", "pdf"),
        "png" => ("screenshot", "png"),
        _ => return Err("err.format".into()),
    };
    let data = read_data(app)?;
    let (eff, mut fetched) = resolve(app, &data, &normalize(input, &data.search)?)?;
    if data.flare_enabled && eff.flaresolverr && fetched.is_none() {
        let solution = through_flare(&data, &eff)?;
        fetched = Some(fetched_file(app, &eff.url, &solution.html)?);
    }
    // Android apps cannot write to a folder the user can browse, so the file is built in the
    // cache and then copied to wherever the system dialog says.
    let dir = if cfg!(target_os = "android") {
        app.path().app_cache_dir()
    } else {
        app.path().download_dir()
    }
    .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name: String = eff
        .url
        .split("://")
        .last()
        .unwrap_or("page")
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .take(60)
        .collect();
    let name = name.trim_matches('-');
    // Never overwrite an earlier download.
    let file = (0..)
        .map(|n| {
            dir.join(if n == 0 {
                format!("{name}.{ext}")
            } else {
                format!("{name}-{n}.{ext}")
            })
        })
        .find(|f| !f.exists())
        .ok_or("err.name")?;
    let mut args = args_for(command, &eff, &fetched)?;
    if command == "screenshot" {
        args.push("--full-page".into());
    }
    if command == "pdf" || command == "screenshot" {
        args.extend(["-o".to_string(), file.to_string_lossy().into_owned()]);
        run_blood(app, &args)?;
    } else {
        std::fs::write(&file, run_blood(app, &args)?).map_err(|e| e.to_string())?;
    }
    if cfg!(target_os = "android") {
        let bytes = std::fs::read(&file).map_err(|e| e.to_string());
        let _ = std::fs::remove_file(&file);
        let name = file.file_name().and_then(|n| n.to_str()).unwrap_or("page");
        return Ok(if write_to_chosen(app, name, &bytes?)? {
            name.to_string()
        } else {
            String::new()
        });
    }
    Ok(file.to_string_lossy().into_owned())
}

/// The general stylesheet of the settings, for the screen itself; `None` is the bundled one.
#[tauri::command]
async fn style_sheet(app: AppHandle, dark: bool) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = read_data(&app)?;
        let source = if dark { &data.style_dark } else { &data.style_light };
        if source.is_empty() {
            return Ok(None);
        }
        css(&app, &data, source)
            .map(Some)
            .map_err(|e| format!("warn.css|{source}: {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_page(app: AppHandle, input: String, reload: bool) -> Result<Page, String> {
    tauri::async_runtime::spawn_blocking(move || load_page(&app, &input, reload))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn download(app: AppHandle, url: String, format: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || save_download(&app, &url, &format))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            load,
            save,
            load_history,
            save_history,
            clear_cache,
            style_sheet,
            flare_test,
            dns_test,
            open_page,
            download,
            export_settings,
            import_settings
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Hemo");
}
