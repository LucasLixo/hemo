//! The DNS wire format (RFC 1035), used both over UDP and as DNS over HTTPS (RFC 8484).
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use url::Url;

pub const A: u16 = 1;
pub const AAAA: u16 = 28;

/// Where names are looked up.
#[derive(Debug, PartialEq)]
pub enum Server {
    /// Plain DNS over UDP.
    Udp(SocketAddr),
    /// DNS over HTTPS.
    Https(String),
}

/// An `https://` address is DNS over HTTPS; otherwise an IP address, with an optional port.
pub fn server(text: &str) -> Result<Server, String> {
    let text = text.trim();
    if text.to_ascii_lowercase().starts_with("https://") {
        return Url::parse(text)
            .map(|url| Server::Https(url.into()))
            .map_err(|e| format!("err.dns|{e}"));
    }
    text.parse::<IpAddr>()
        .map(|ip| SocketAddr::new(ip, 53))
        .or_else(|_| text.parse::<SocketAddr>())
        .map(Server::Udp)
        .map_err(|_| "err.dns_address".to_string())
}

/// A query for one name and record type.
pub fn query(id: u16, name: &str, kind: u16) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(name.len() + 18);
    out.extend_from_slice(&id.to_be_bytes());
    // Recursion desired, one question.
    out.extend_from_slice(&[0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0]);
    for label in name.trim_end_matches('.').split('.') {
        if label.is_empty() || label.len() > 63 {
            return Err(format!("err.dns|invalid name {name}"));
        }
        out.push(label.len() as u8);
        out.extend_from_slice(label.as_bytes());
    }
    out.push(0);
    out.extend_from_slice(&kind.to_be_bytes());
    out.extend_from_slice(&[0, 1]); // class IN
    Ok(out)
}

/// The position after a name, which may end in a compression pointer.
fn skip_name(data: &[u8], mut at: usize) -> Option<usize> {
    loop {
        let length = *data.get(at)? as usize;
        match length {
            0 => return Some(at + 1),
            l if l & 0xc0 == 0xc0 => return Some(at + 2),
            l => at += 1 + l,
        }
    }
}

/// The addresses of an answer to the query `id`.
pub fn answers(data: &[u8], id: u16) -> Result<Vec<IpAddr>, String> {
    let fail = || "err.dns|malformed answer".to_string();
    let word = |at: usize| {
        data.get(at..at + 2)
            .map(|b| u16::from_be_bytes([b[0], b[1]]))
            .ok_or_else(fail)
    };
    if word(0)? != id || data.get(2).map_or(true, |flags| flags & 0x80 == 0) {
        return Err(fail());
    }
    match data.get(3).map(|flags| flags & 0x0f) {
        Some(0) => {}
        Some(3) => return Err("err.dns_name".into()),
        code => return Err(format!("err.dns|server error {}", code.unwrap_or(0))),
    }
    let (questions, count) = (word(4)?, word(6)?);
    let mut at = 12;
    for _ in 0..questions {
        at = skip_name(data, at).ok_or_else(fail)? + 4;
    }
    let mut found = Vec::new();
    for _ in 0..count {
        at = skip_name(data, at).ok_or_else(fail)?;
        let (kind, length) = (word(at)?, word(at + 8)? as usize);
        let value = data.get(at + 10..at + 10 + length).ok_or_else(fail)?;
        if kind == A {
            if let Ok(bytes) = <[u8; 4]>::try_from(value) {
                found.push(IpAddr::V4(Ipv4Addr::from(bytes)));
            }
        } else if kind == AAAA {
            if let Ok(bytes) = <[u8; 16]>::try_from(value) {
                found.push(IpAddr::V6(Ipv6Addr::from(bytes)));
            }
        }
        at += 10 + length;
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_server() {
        assert_eq!(server(" 1.1.1.1 ").unwrap(), Server::Udp("1.1.1.1:53".parse().unwrap()));
        assert_eq!(
            server("10.0.0.2:5353").unwrap(),
            Server::Udp("10.0.0.2:5353".parse().unwrap())
        );
        assert_eq!(
            server("2606:4700:4700::1111").unwrap(),
            Server::Udp("[2606:4700:4700::1111]:53".parse().unwrap())
        );
        assert_eq!(
            server("https://1.1.1.1/dns-query").unwrap(),
            Server::Https("https://1.1.1.1/dns-query".into())
        );
        assert!(server("dns.google").is_err());
        assert!(server("http://1.1.1.1/dns-query").is_err());
    }

    #[test]
    fn builds_a_query_and_reads_the_answer() {
        let query = query(7, "a.io", A).unwrap();
        assert_eq!(&query[12..], [1, b'a', 2, b'i', b'o', 0, 0, 1, 0, 1]);
        // The same question, one CNAME and one A record, names given as pointers.
        let mut reply = query.clone();
        reply[2] = 0x81;
        reply[3] = 0x80;
        reply[7] = 2;
        reply.extend_from_slice(&[0xc0, 12, 0, 5, 0, 1, 0, 0, 0, 60, 0, 2, 0xc0, 12]);
        reply.extend_from_slice(&[0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 93, 184, 216, 34]);
        assert_eq!(
            answers(&reply, 7).unwrap(),
            ["93.184.216.34".parse::<IpAddr>().unwrap()]
        );
        assert!(answers(&reply, 8).is_err());
        assert!(answers(&reply[..20], 7).is_err());
        reply[3] = 0x83;
        assert_eq!(answers(&reply, 7).unwrap_err(), "err.dns_name");
    }
}
