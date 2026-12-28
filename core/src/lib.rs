//! Per-site rules, URL normalization and Blood Browser arguments.
pub mod cache;
pub mod dns;
pub mod flare;
mod vars;
pub use vars::Now;
use vars::{expand, variables};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use regex::Regex;
use serde::{Deserialize, Serialize};
use url::Url;

/// DuckDuckGo and Bing results point to a page that redirects with JavaScript; go straight to the target.
fn unwrap_redirect(url: Url) -> Url {
    let host = url.host_str().unwrap_or("");
    if (host == "bing.com" || host == "www.bing.com") && url.path() == "/ck/a" {
        // `u` is "a1" followed by the target in unpadded base64url.
        let target = url
            .query_pairs()
            .find(|(k, _)| k == "u")
            .and_then(|(_, v)| URL_SAFE_NO_PAD.decode(v.strip_prefix("a1")?).ok())
            .and_then(|bytes| Url::parse(std::str::from_utf8(&bytes).ok()?).ok());
        if let Some(target) = target.filter(|t| matches!(t.scheme(), "http" | "https")) {
            return target;
        }
    }
    if (host == "duckduckgo.com" || host.ends_with(".duckduckgo.com")) && url.path() == "/l/" {
        let target = url
            .query_pairs()
            .find(|(k, _)| k == "uddg")
            .and_then(|(_, v)| Url::parse(&v).ok());
        if let Some(target) = target.filter(|t| matches!(t.scheme(), "http" | "https")) {
            return target;
        }
    }
    url
}

pub const SEARCH: &str = "https://lite.duckduckgo.com/lite/?q=%s";

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Rule {
    /// Wildcard (`*.google.*/`, `*`) or `regex:...`. Accepts `{variables}`.
    pub pattern: String,
    /// One header per line: `Name: value`.
    pub headers: String,
    /// One cookie per line: `name=value`.
    pub cookies: String,
    /// One URL parameter per line: `name=value`.
    pub params: String,
    pub user_agent: String,
    pub css_light: String,
    pub css_dark: String,
    /// Drops the CSS of earlier rules.
    pub css_replace: bool,
    /// Loads the page through FlareSolverr, when it is turned on in the settings.
    pub flaresolverr: bool,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Effective {
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub cookies: Vec<(String, String)>,
    pub user_agent: String,
    pub css_light: Vec<String>,
    pub css_dark: Vec<String>,
    pub flaresolverr: bool,
}

/// Accepts only http/https; text that is not an address becomes a search.
pub fn normalize(input: &str, search: &str) -> Result<String, String> {
    let text = input.trim();
    if text.is_empty() {
        return Err("err.empty".into());
    }
    let lower = text.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        return Url::parse(text)
            .map(|u| unwrap_redirect(u).into())
            .map_err(|e| format!("err.invalid|{e}"));
    }
    if ["file:", "data:", "javascript:", "about:", "ftp:"]
        .iter()
        .any(|s| lower.starts_with(s))
    {
        return Err("err.scheme".into());
    }
    let host = text.split(['/', '?', '#']).next().unwrap_or("");
    let looks_like_host = !text.contains(char::is_whitespace)
        && (host.contains('.') || host == "localhost" || host.starts_with("localhost:"));
    if looks_like_host {
        return Url::parse(&format!("https://{text}"))
            .map(|u| unwrap_redirect(u).into())
            .map_err(|e| format!("err.invalid|{e}"));
    }
    let query: String = url::form_urlencoded::byte_serialize(text.as_bytes()).collect();
    let template = if search.contains("%s") { search } else { SEARCH };
    normalize(&template.replacen("%s", &query, 1), SEARCH)
}

fn glob(pattern: &str, text: &str) -> bool {
    let body = regex::escape(pattern).replace(r"\*", ".*");
    Regex::new(&format!("(?i)^{body}$")).is_ok_and(|r| r.is_match(text))
}

/// A wildcard with no path (or a trailing `/`) matches the host only; `*.x` also matches `x`.
pub fn matches(pattern: &str, url: &Url, now: &Now) -> bool {
    let pattern = pattern.trim();
    let vars = variables(url, now);
    if let Some(re) = pattern.strip_prefix("regex:") {
        // Values are literal text inside a regular expression.
        return Regex::new(&expand(re, &vars, true)).is_ok_and(|r| r.is_match(url.as_str()));
    }
    let pattern = &expand(pattern, &vars, false);
    if pattern == "*" {
        return true;
    }
    let host = url.host_str().unwrap_or("");
    let trimmed = pattern.strip_suffix('/').unwrap_or(pattern);
    let text = if trimmed.contains('/') {
        format!("{host}{}", &url[url::Position::BeforePath..])
    } else {
        host.to_string()
    };
    glob(trimmed, &text) || trimmed.strip_prefix("*.").is_some_and(|rest| glob(rest, &text))
}

fn pairs(block: &str, sep: char) -> impl Iterator<Item = (String, String)> + '_ {
    block.lines().filter_map(move |l| {
        let (k, v) = l.split_once(sep)?;
        let k = k.trim();
        (!k.is_empty()).then(|| (k.to_string(), v.trim().to_string()))
    })
}

fn set(list: &mut Vec<(String, String)>, key: String, value: String) {
    list.retain(|(k, _)| !k.eq_ignore_ascii_case(&key));
    list.push((key, value));
}

/// Applies the rules in list order: the lower one wins.
pub fn apply(rules: &[Rule], url: &str, now: &Now) -> Result<Effective, String> {
    let original = Url::parse(url).map_err(|e| format!("err.invalid|{e}"))?;
    let mut target = original.clone();
    let mut out = Effective::default();
    let mut params: Vec<(String, String)> = Vec::new();
    let vars = variables(&original, now);
    // Only values are expanded, after the line is split: `{url}` has its own `:` and `=`.
    let value = |text: &str| expand(text, &vars, false);
    for rule in rules.iter().filter(|r| matches(&r.pattern, &original, now)) {
        pairs(&rule.headers, ':').for_each(|(k, v)| set(&mut out.headers, k, value(&v)));
        pairs(&rule.cookies, '=').for_each(|(k, v)| set(&mut out.cookies, k, value(&v)));
        pairs(&rule.params, '=').for_each(|(k, v)| set(&mut params, k, value(&v)));
        if !rule.user_agent.trim().is_empty() {
            out.user_agent = value(rule.user_agent.trim());
        }
        out.flaresolverr |= rule.flaresolverr;
        if rule.css_replace {
            out.css_light.clear();
            out.css_dark.clear();
        }
        let (light, dark) = (rule.css_light.trim(), rule.css_dark.trim());
        // A single stylesheet serves both themes.
        for (list, css) in [
            (&mut out.css_light, if light.is_empty() { dark } else { light }),
            (&mut out.css_dark, if dark.is_empty() { light } else { dark }),
        ] {
            if !css.is_empty() {
                list.push(css.to_string());
            }
        }
    }
    if !params.is_empty() {
        let kept: Vec<(String, String)> = target
            .query_pairs()
            .filter(|(k, _)| !params.iter().any(|(p, _)| p == k))
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect();
        target.query_pairs_mut().clear().extend_pairs(kept).extend_pairs(params);
    }
    out.url = target.into();
    Ok(out)
}

/// Blood forwards headers to other domains (scripts, redirects and meta refresh).
/// Only these may be given to it; with any other, the app fetches the page itself.
pub fn is_protected(eff: &Effective) -> bool {
    eff.headers
        .iter()
        .any(|(k, _)| !["accept", "accept-language", "dnt"].contains(&k.to_ascii_lowercase().as_str()))
}

/// With `file` (page already fetched by the app), Blood gets no headers or cookies.
/// Arguments are always a list and never go through a shell.
pub fn blood_args(command: &str, eff: &Effective, file: Option<&str>) -> Result<Vec<String>, String> {
    let target = file.map_or_else(|| eff.url.clone(), str::to_string);
    let mut args = vec![command.to_string(), target, "--timeout-ms".into(), "30000".into()];
    let mut push = |flag: &str, value: String| {
        if value.contains(['\r', '\n', '\0']) {
            return Err(format!("err.newline|{flag}"));
        }
        args.push(flag.to_string());
        args.push(value);
        Ok(())
    };
    let none = Vec::new();
    let (headers, cookies) = if file.is_some() {
        (&none, &none)
    } else {
        (&eff.headers, &eff.cookies)
    };
    for (k, v) in headers {
        push("-H", format!("{k}: {v}"))?;
    }
    for (k, v) in cookies {
        push("-b", format!("{k}={v}"))?;
    }
    if !eff.user_agent.is_empty() {
        push("-A", eff.user_agent.clone())?;
    }
    Ok(args)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn now() -> Now {
        Now {
            time: "2026-12-27T22:05:09-03:00".parse().unwrap(),
            uuid: "0000".into(),
        }
    }

    fn rule(pattern: &str) -> Rule {
        Rule {
            pattern: pattern.into(),
            ..Rule::default()
        }
    }

    #[test]
    fn normalizes_input() {
        assert_eq!(normalize("example.com/a", SEARCH).unwrap(), "https://example.com/a");
        assert_eq!(normalize("HTTP://example.com", SEARCH).unwrap(), "http://example.com/");
        assert_eq!(
            normalize("black cat", SEARCH).unwrap(),
            "https://lite.duckduckgo.com/lite/?q=black+cat"
        );
        assert!(normalize("file:///etc/passwd", SEARCH).is_err());
        assert!(normalize("javascript:alert(1)", SEARCH).is_err());
    }

    #[test]
    fn unwraps_search_redirects() {
        let link = "https://duckduckgo.com/l/?uddg=https%3A%2F%2Frust%2Dlang.org%2F&rut=abc";
        assert_eq!(normalize(link, SEARCH).unwrap(), "https://rust-lang.org/");
        let bad = "https://duckduckgo.com/l/?uddg=file%3A%2F%2F%2Fetc%2Fpasswd";
        assert_eq!(normalize(bad, SEARCH).unwrap(), bad);
    }

    #[test]
    fn unwraps_bing_results() {
        let link = "https://www.bing.com/ck/a?!&&p=abc&u=a1aHR0cHM6Ly9ydXN0LWxhbmcub3JnLw&ntb=1";
        assert_eq!(normalize(link, SEARCH).unwrap(), "https://rust-lang.org/");
        // "file:///etc" is refused.
        let bad = "https://www.bing.com/ck/a?u=a1ZmlsZTovLy9ldGM";
        assert_eq!(normalize(bad, SEARCH).unwrap(), bad);
    }

    #[test]
    fn wildcard_matches_host() {
        let u = |s| Url::parse(s).unwrap();
        assert!(matches(
            "*.google.*/",
            &u("https://www.google.com.br/search?q=1"),
            &now()
        ));
        assert!(matches("*.google.*/", &u("https://google.com/"), &now()));
        assert!(!matches("*.google.*/", &u("https://evil.com/?x=.google.com"), &now()));
        assert!(!matches("*.google.*/", &u("https://notgoogle.com/"), &now()));
        assert!(matches("example.com/docs*", &u("https://example.com/docs/a"), &now()));
        assert!(matches("regex:^https://ex", &u("https://example.com/"), &now()));
        assert!(!matches("regex:(", &u("https://example.com/"), &now()));
    }

    #[test]
    fn later_rule_wins_and_css_stacks() {
        let mut all = rule("*");
        all.headers = "X-A: 1\nX-B: 1".into();
        all.css_light = "water.css".into();
        let mut site = rule("example.com");
        site.headers = "x-a: 2".into();
        site.params = "lang=pt".into();
        site.css_light = "site.css".into();
        let eff = apply(&[all.clone(), site.clone()], "https://example.com/?lang=en&q=1", &now()).unwrap();
        assert_eq!(eff.url, "https://example.com/?q=1&lang=pt");
        assert_eq!(
            eff.headers,
            vec![("X-B".into(), "1".into()), ("x-a".into(), "2".into())]
        );
        assert_eq!(eff.css_light, ["water.css", "site.css"]);
        assert_eq!(eff.css_dark, ["water.css", "site.css"]);
        site.css_replace = true;
        assert_eq!(
            apply(&[all, site], "https://example.com/", &now()).unwrap().css_light,
            ["site.css"]
        );
    }

    #[test]
    fn protected_headers_never_reach_blood() {
        let mut eff = Effective {
            url: "https://a.com/".into(),
            headers: vec![("Accept-Language".into(), "pt".into())],
            ..Effective::default()
        };
        assert!(!is_protected(&eff));
        eff.headers.push(("X-Api".into(), "abc".into()));
        assert!(is_protected(&eff));
        let args = blood_args("markdown", &eff, Some("file:///tmp/p.html")).unwrap();
        assert_eq!(args[1], "file:///tmp/p.html");
        assert!(!args.iter().any(|a| a == "-H" || a.contains("abc")));
    }

    #[test]
    fn rejects_header_injection() {
        let eff = Effective {
            url: "https://a.com/".into(),
            headers: vec![("X".into(), "a\r\nY: b".into())],
            ..Effective::default()
        };
        assert!(blood_args("markdown", &eff, None).is_err());
    }

    #[test]
    fn expands_variables() {
        let mut r = rule("*");
        r.headers = "Referer: {origin}/\nX-When: {date} {time} {unknown}".into();
        r.params = "from={host}{path}".into();
        r.user_agent = "{ua_firefox}".into();
        let eff = apply(&[r], "https://a.com:8443/x?q={date}", &now()).unwrap();
        assert_eq!(eff.headers[0].1, "https://a.com:8443/");
        assert_eq!(eff.headers[1].1, "2026-12-27 22:05:09 {unknown}");
        assert!(eff.url.ends_with("from=a.com%2Fx"));
        assert!(eff.user_agent.contains("Firefox"));
        // A value that looks like a variable is not expanded again.
        let mut r = rule("*");
        r.headers = "X-Url: {url}".into();
        let eff = apply(&[r], "https://a.com/#{uuid}", &now()).unwrap();
        assert!(!eff.headers[0].1.contains("0000"));
    }

    #[test]
    fn variables_in_patterns_are_literal() {
        let u = |s| Url::parse(s).unwrap();
        assert!(matches("regex:/{date}/", &u("https://a.com/2026-12-27/x"), &now()));
        assert!(matches("regex:/\\d{4}/", &u("https://a.com/2026/x"), &now()));
        // The dot of the host is not "any character".
        assert!(!matches("regex:^https://{host}$", &u("https://a.com/"), &now()));
        assert!(matches("regex:^https://{host}/", &u("https://a.com/"), &now()));
    }
}
