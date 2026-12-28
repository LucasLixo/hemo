//! Messages of a FlareSolverr server (<https://github.com/FlareSolverr/FlareSolverr>), which opens
//! a page in a real browser and returns it after the anti-bot challenge.
use serde_json::{json, Value};
use url::Url;

/// Where FlareSolverr listens when nothing else is configured.
pub const ADDRESS: &str = "http://localhost:8191";

/// The server address without a trailing slash; only http and https are accepted.
pub fn server(address: &str) -> Result<String, String> {
    let address = address.trim();
    let address = if address.is_empty() { ADDRESS } else { address };
    let url = Url::parse(address).map_err(|e| format!("err.flare|{address}: {e}"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("err.scheme".into());
    }
    Ok(url.as_str().trim_end_matches('/').to_string())
}

/// Body of `POST /v1` to fetch a page.
pub fn request(url: &str, cookies: &[(String, String)], timeout_ms: u64) -> String {
    let cookies: Vec<Value> = cookies
        .iter()
        .map(|(name, value)| json!({ "name": name, "value": value }))
        .collect();
    json!({ "cmd": "request.get", "url": url, "maxTimeout": timeout_ms, "cookies": cookies }).to_string()
}

#[derive(Debug)]
pub struct Solution {
    pub url: String,
    pub status: u16,
    pub html: String,
}

pub fn response(body: &str) -> Result<Solution, String> {
    let value: Value = serde_json::from_str(body).map_err(|e| format!("err.flare|{e}"))?;
    let solution = &value["solution"];
    let html = solution["response"].as_str();
    match (value["status"].as_str(), html) {
        (Some("ok"), Some(html)) => Ok(Solution {
            url: solution["url"].as_str().unwrap_or("").to_string(),
            status: solution["status"]
                .as_u64()
                .and_then(|s| u16::try_from(s).ok())
                .unwrap_or(0),
            html: html.to_string(),
        }),
        _ => Err(format!(
            "err.flare|{}",
            value["message"].as_str().unwrap_or("unexpected answer")
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_server_address() {
        assert_eq!(server("").unwrap(), "http://localhost:8191");
        assert_eq!(server(" http://10.0.0.2:8191/ ").unwrap(), "http://10.0.0.2:8191");
        assert!(server("file:///etc").is_err());
        assert!(server("localhost:8191").is_err());
    }

    #[test]
    fn builds_the_request_and_reads_the_solution() {
        let body: Value = serde_json::from_str(&request("https://a.com/", &[("k".into(), "v".into())], 5)).unwrap();
        assert_eq!(body["cmd"], "request.get");
        assert_eq!(body["cookies"][0]["name"], "k");
        let ok = r#"{"status":"ok","solution":{"url":"https://a.com/x","status":200,"response":"<p>hi</p>"}}"#;
        let solution = response(ok).unwrap();
        assert_eq!(
            (solution.url.as_str(), solution.status, solution.html.as_str()),
            ("https://a.com/x", 200, "<p>hi</p>")
        );
        let error = response(r#"{"status":"error","message":"Challenge not solved"}"#).unwrap_err();
        assert_eq!(error, "err.flare|Challenge not solved");
        assert!(response("<html>").is_err());
    }
}
