//! HEAD response check on public strings, without opening a socket.
#[allow(dead_code)]
#[rustfmt::skip]
#[path = "../../../apps/key-derivation/launcher/src/server.rs"]
mod server;

fn main() {
    let mut failures = 0;
    for (method, path, host, status, length) in [
        ("GET", "/", "localhost", 200, 4),
        ("HEAD", "/", "localhost", 200, 0),
        ("HEAD", "/missing", "localhost", 404, 0),
        ("HEAD", "/", "example.test", 403, 0),
    ] {
        let request = format!("{method} {path} HTTP/1.1\r\nHost: {host}\r\n\r\n");
        let r = server::response_to(&mut request.as_bytes(), "localhost", b"page");
        assert!(r
            .head()
            .starts_with(format!("HTTP/1.1 {status} ").as_bytes()));
        println!(
            "{method} {status} expected {length} actual {}",
            r.body().len()
        );
        failures += usize::from(r.body().len() != length);
    }
    assert_eq!(failures, 0);
}
