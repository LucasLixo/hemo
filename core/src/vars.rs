//! `{name}` variables usable in rule patterns, header, cookie and parameter values and user agent.
//! They are built in: the system environment is never read, so an imported settings file cannot
//! send it to a site.
use chrono::{DateTime, FixedOffset, Local, Utc};
use std::hash::{BuildHasher, RandomState};
use url::Url;

// Browser versions current at the end of 2026; `mise run update` does not change them.
const UA_CHROME: &str =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const UA_FIREFOX: &str = "Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0";
const UA_MOBILE: &str =
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";

/// The values that change from one request to another.
pub struct Now {
    pub time: DateTime<FixedOffset>,
    pub uuid: String,
}

impl Now {
    pub fn capture() -> Self {
        // `RandomState` is randomly seeded; enough for a request identifier, not for secrets.
        let random = |n: u8| RandomState::new().hash_one(n);
        let (a, b) = (random(1), random(2));
        let uuid = format!(
            "{:08x}-{:04x}-4{:03x}-{:04x}-{:012x}",
            a >> 32,
            (a >> 16) & 0xffff,
            a & 0xfff,
            (b >> 48) & 0x3fff | 0x8000,
            b & 0xffff_ffff_ffff
        );
        Now {
            time: Local::now().fixed_offset(),
            uuid,
        }
    }
}

pub(crate) fn variables(url: &Url, now: &Now) -> [(&'static str, String); 13] {
    let time = now.time;
    [
        ("url", url.to_string()),
        ("origin", url.origin().ascii_serialization()),
        ("host", url.host_str().unwrap_or("").to_string()),
        ("path", url.path().to_string()),
        ("date", time.format("%Y-%m-%d").to_string()),
        ("time", time.format("%H:%M:%S").to_string()),
        ("datetime", time.to_rfc3339()),
        ("timestamp", time.timestamp().to_string()),
        (
            "http_date",
            time.with_timezone(&Utc).format("%a, %d %b %Y %H:%M:%S GMT").to_string(),
        ),
        ("uuid", now.uuid.clone()),
        ("ua_chrome", UA_CHROME.to_string()),
        ("ua_firefox", UA_FIREFOX.to_string()),
        ("ua_mobile", UA_MOBILE.to_string()),
    ]
}

/// One pass over the template; unknown names are left as they are.
pub(crate) fn expand(template: &str, vars: &[(&str, String)], escape: bool) -> String {
    let mut out = String::new();
    let mut rest = template;
    while let Some(start) = rest.find('{') {
        out.push_str(&rest[..start]);
        let inside = &rest[start + 1..];
        match vars
            .iter()
            .find(|(name, _)| inside.strip_prefix(name).is_some_and(|r| r.starts_with('}')))
        {
            Some((name, value)) => {
                if escape {
                    out.push_str(&regex::escape(value));
                } else {
                    out.push_str(value);
                }
                rest = &inside[name.len() + 1..];
            }
            None => {
                out.push('{');
                rest = inside;
            }
        }
    }
    out.push_str(rest);
    out
}
