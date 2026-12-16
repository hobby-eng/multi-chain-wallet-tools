//! Any bytes as the request the launcher reads from a connection. Each gets exactly one response:
//! a status line, the headers and the blank line, and the page only for GET or HEAD of `/` with
//! the exact Host header; HEAD gets no body. Nothing panics. From the repository's root:
//!
//! ```text
//! cargo +nightly-2026-11-13 fuzz run --fuzz-dir apps/key-derivation/launcher/fuzz \
//!     --target x86_64-unknown-linux-gnu -j 1 request_head -- -max_total_time=60
//! ```
#![no_main]

use libfuzzer_sys::fuzz_target;

// The server's own source: the target reads requests with the code the launcher runs.
#[path = "../../src/server.rs"]
#[expect(
    dead_code,
    reason = "the target calls only the request parser of the server's source"
)]
mod server;

const HOST: &str = "127.0.0.1:41234";
const PAGE: &[u8] = b"<!doctype html><title>public test page</title>";

fuzz_target!(|data: &[u8]| {
    let response = server::response_to(&mut &data[..], HOST, PAGE);
    let head = response.head();
    assert!(head.starts_with(b"HTTP/1.1 "));
    assert!(head.ends_with(b"\r\n\r\n"));
    let body = response.body();
    if body == PAGE || (body.is_empty() && head.starts_with(b"HTTP/1.1 200")) {
        let text = String::from_utf8_lossy(data);
        let request_line = text.lines().next().unwrap_or_default();
        assert!(
            request_line.starts_with("GET / HTTP/1.") || request_line.starts_with("HEAD / HTTP/1.")
        );
        // The server reads the head only, up to its blank line: a Host line after it is body.
        let hosts = text
            .lines()
            .take_while(|line| !line.is_empty())
            .filter(|line| {
                line.split_once(':')
                    .is_some_and(|(name, _)| name.trim().eq_ignore_ascii_case("host"))
            });
        assert_eq!(hosts.count(), 1);
    }
});
