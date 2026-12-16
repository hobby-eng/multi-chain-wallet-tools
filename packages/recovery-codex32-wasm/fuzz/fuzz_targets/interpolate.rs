//! Any lines as the shares of one Codex32 set, the first line as the index to interpolate at. The
//! shares are refused with a message, or the result is a valid Codex32 string. Nothing panics.
//! From the repository's root:
//!
//! ```text
//! cargo +nightly-2026-11-13 fuzz run --fuzz-dir packages/recovery-codex32-wasm/fuzz \
//!     --target x86_64-unknown-linux-gnu -j 1 interpolate -- -max_total_time=60
//! ```
#![no_main]

use libfuzzer_sys::fuzz_target;
use recovery_codex32_wasm::fuzzing::{decode, interpolate};

fuzz_target!(|text: &str| {
    let (index, shares) = text.split_once('\n').unwrap_or((text, ""));
    if let Ok(result) = interpolate(shares, index) {
        assert!(decode(&result).is_ok(), "an interpolated string reads back");
    }
});
