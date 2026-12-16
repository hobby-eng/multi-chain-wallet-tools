//! Any text as a Codex32 string (BIP93). It is refused with a message, or read: a string read once
//! reads again to the same data, in either case. Nothing panics. From the repository's root:
//!
//! ```text
//! cargo +nightly-2026-11-13 fuzz run --fuzz-dir packages/recovery-codex32-wasm/fuzz \
//!     --target x86_64-unknown-linux-gnu -j 1 decode -- -max_total_time=60
//! ```
#![no_main]
#![expect(
    clippy::unwrap_used,
    reason = "a fuzz target answers by stopping the run: its unwraps and assertions are its checks"
)]

use libfuzzer_sys::fuzz_target;
use recovery_codex32_wasm::fuzzing::decode;

fuzz_target!(|text: &str| {
    if let Ok(data) = decode(text) {
        assert_eq!(decode(&text.to_ascii_lowercase()).unwrap(), data);
        assert_eq!(decode(&text.to_ascii_uppercase()).unwrap(), data);
    }
});
