//! A local proxy that looks names up in the DNS server chosen in the settings. Blood Browser has no
//! option for a DNS server, but takes a proxy.
use hemo_core::dns::{self, Server, A, AAAA};
use hemo_core::Now;
use std::io::{Read, Write};
use std::net::{IpAddr, Shutdown, TcpListener, TcpStream, UdpSocket};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

const TIMEOUT: Duration = Duration::from_secs(5);

/// The server in use, as written in the settings; read by every connection.
static SERVER: Mutex<String> = Mutex::new(String::new());

fn exchange(server: &Server, id: u16, message: &[u8]) -> Result<Vec<u8>, String> {
    let fail = |e: std::io::Error| format!("err.dns|{e}");
    match server {
        Server::Udp(address) => {
            let local = if address.is_ipv4() { "0.0.0.0:0" } else { "[::]:0" };
            let socket = UdpSocket::bind(local).map_err(fail)?;
            socket.set_read_timeout(Some(TIMEOUT)).map_err(fail)?;
            // Connected, so only the server can answer.
            socket.connect(address).map_err(fail)?;
            let mut buffer = [0u8; 4096];
            // A lost packet is normal for UDP: ask twice.
            for attempt in 0..2 {
                socket.send(message).map_err(fail)?;
                match socket.recv(&mut buffer) {
                    Ok(length) if buffer.starts_with(&id.to_be_bytes()) => return Ok(buffer[..length].to_vec()),
                    Err(e) if attempt == 1 => return Err(fail(e)),
                    _ => {}
                }
            }
            Err("err.dns|no answer".into())
        }
        Server::Https(url) => {
            let agent: ureq::Agent = ureq::Agent::config_builder()
                .timeout_global(Some(TIMEOUT))
                .build()
                .into();
            let fail = |e: ureq::Error| format!("err.dns|{e}");
            let mut response = agent
                .post(url)
                .header("Content-Type", "application/dns-message")
                .header("Accept", "application/dns-message")
                .send(message)
                .map_err(fail)?;
            response.body_mut().read_to_vec().map_err(fail)
        }
    }
}

/// IPv4 addresses, or IPv6 ones for a name that only has those.
pub fn resolve(server: &str, name: &str) -> Result<Vec<IpAddr>, String> {
    if let Ok(ip) = name.parse::<IpAddr>() {
        return Ok(vec![ip]);
    }
    if name.eq_ignore_ascii_case("localhost") {
        return Ok(vec![IpAddr::from([127, 0, 0, 1])]);
    }
    let server = dns::server(server)?;
    for kind in [A, AAAA] {
        let random = Now::capture().uuid;
        let id = u16::from_str_radix(&random[..4], 16).unwrap_or(1);
        let found = dns::answers(&exchange(&server, id, &dns::query(id, name, kind)?)?, id)?;
        if !found.is_empty() {
            return Ok(found);
        }
    }
    Err("err.dns_name".into())
}

fn connect(host: &str, port: u16) -> Result<TcpStream, String> {
    let server = SERVER.lock().map_err(|e| e.to_string())?.clone();
    let mut last = "err.dns_name".to_string();
    for ip in resolve(&server, host)? {
        match TcpStream::connect_timeout(&(ip, port).into(), TIMEOUT * 2) {
            Ok(stream) => return Ok(stream),
            Err(e) => last = e.to_string(),
        }
    }
    Err(last)
}

/// `host:port`, where an IPv6 host comes in brackets.
fn split_host(authority: &str, default_port: u16) -> Option<(&str, u16)> {
    if let Some(rest) = authority.strip_prefix('[') {
        let (host, rest) = rest.split_once(']')?;
        let port = rest.strip_prefix(':').map_or(Some(default_port), |p| p.parse().ok())?;
        return Some((host, port));
    }
    match authority.rsplit_once(':') {
        Some((host, port)) => Some((host, port.parse().ok()?)),
        None => Some((authority, default_port)),
    }
}

/// Copies both ways until either side closes.
fn tunnel(client: TcpStream, server: TcpStream) -> std::io::Result<()> {
    let (mut client_read, mut server_write) = (client.try_clone()?, server.try_clone()?);
    let upload = std::thread::spawn(move || {
        let _ = std::io::copy(&mut client_read, &mut server_write);
        let _ = server_write.shutdown(Shutdown::Write);
    });
    let (mut server_read, mut client_write) = (server, client);
    let _ = std::io::copy(&mut server_read, &mut client_write);
    let _ = client_write.shutdown(Shutdown::Both);
    let _ = upload.join();
    Ok(())
}

fn handle(mut client: TcpStream, credentials: &str) -> std::io::Result<()> {
    client.set_read_timeout(Some(Duration::from_secs(60)))?;
    let mut data = Vec::new();
    let mut buffer = [0u8; 4096];
    let end = loop {
        if let Some(at) = data.windows(4).position(|w| w == b"\r\n\r\n") {
            break at + 4;
        }
        let length = client.read(&mut buffer)?;
        if length == 0 || data.len() > 64 * 1024 {
            return Ok(());
        }
        data.extend_from_slice(&buffer[..length]);
    };
    let head = String::from_utf8_lossy(&data[..end]).into_owned();
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or("").split(' ');
    let (method, target) = (first.next().unwrap_or(""), first.next().unwrap_or(""));
    let headers: Vec<&str> = lines.filter(|l| !l.is_empty()).collect();
    // Other programs on the device can reach this port, so it asks for the password of this run.
    let authorized = headers.iter().any(|l| {
        l.split_once(':').is_some_and(|(name, value)| {
            name.eq_ignore_ascii_case("proxy-authorization") && value.trim() == credentials
        })
    });
    if !authorized {
        return client.write_all(
            b"HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm=\"hemo\"\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
    }
    let refuse = |mut client: TcpStream, reason: String| {
        let reason = reason.replace(['\r', '\n'], " ");
        client.write_all(format!("HTTP/1.1 502 {reason}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").as_bytes())
    };
    client.set_read_timeout(None)?;
    if method == "CONNECT" {
        let Some((host, port)) = split_host(target, 443) else {
            return Ok(());
        };
        return match connect(host, port) {
            Ok(server) => {
                client.write_all(b"HTTP/1.1 200 Connection established\r\n\r\n")?;
                tunnel(client, server)
            }
            Err(reason) => refuse(client, reason),
        };
    }
    let Some(rest) = target.strip_prefix("http://") else {
        return Ok(());
    };
    let (authority, path) = rest.find('/').map_or((rest, "/"), |at| rest.split_at(at));
    let Some((host, port)) = split_host(authority, 80) else {
        return Ok(());
    };
    let mut server = match connect(host, port) {
        Ok(server) => server,
        Err(reason) => return refuse(client, reason),
    };
    // One request per connection, without the headers meant for the proxy.
    let mut request = format!("{method} {path} HTTP/1.1\r\n");
    for line in headers {
        let name = line.split(':').next().unwrap_or("").to_ascii_lowercase();
        if name != "connection" && !name.starts_with("proxy-") {
            request.push_str(line);
            request.push_str("\r\n");
        }
    }
    request.push_str("Connection: close\r\n\r\n");
    server.write_all(request.as_bytes())?;
    server.write_all(&data[end..])?;
    tunnel(client, server)
}

fn base64(data: &[u8]) -> String {
    const TABLE: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in data.chunks(3) {
        let n = chunk
            .iter()
            .enumerate()
            .fold(0u32, |n, (i, b)| n | u32::from(*b) << (16 - 8 * i));
        for i in 0..4 {
            out.push(if i <= chunk.len() {
                TABLE[(n >> (18 - 6 * i) & 63) as usize] as char
            } else {
                '='
            });
        }
    }
    out
}

/// Starts the proxy once and returns its address, password included, for `--proxy`.
pub fn proxy(server: &str) -> Result<String, String> {
    static ADDRESS: OnceLock<Result<String, String>> = OnceLock::new();
    dns::server(server)?;
    *SERVER.lock().map_err(|e| e.to_string())? = server.to_string();
    ADDRESS
        .get_or_init(|| {
            let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| format!("err.dns|{e}"))?;
            let port = listener.local_addr().map_err(|e| format!("err.dns|{e}"))?.port();
            let password = Now::capture().uuid;
            let credentials = format!("Basic {}", base64(format!("hemo:{password}").as_bytes()));
            std::thread::spawn(move || {
                for client in listener.incoming().flatten() {
                    let credentials = credentials.clone();
                    std::thread::spawn(move || handle(client, &credentials));
                }
            });
            Ok(format!("http://hemo:{password}@127.0.0.1:{port}"))
        })
        .clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_and_splits() {
        assert_eq!(base64(b"hemo:tok"), "aGVtbzp0b2s=");
        assert_eq!(base64(b"a"), "YQ==");
        assert_eq!(split_host("a.com:8443", 443), Some(("a.com", 8443)));
        assert_eq!(split_host("a.com", 80), Some(("a.com", 80)));
        assert_eq!(split_host("[::1]:80", 80), Some(("::1", 80)));
    }
}
