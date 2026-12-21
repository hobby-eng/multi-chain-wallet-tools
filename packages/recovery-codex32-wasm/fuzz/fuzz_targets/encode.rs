//! A typed Codex32 identifier and share index (BIP93) with a threshold, a padding byte and seed
//! bytes, as encode_codex32_seed and encode_codex32_random_share take them. They are refused with a
//! message, or encoded into a string that reads back to the same seed. Nothing panics. The input
//! is byte 0 the threshold, byte 1 the padding, bytes 2 and 3 the lengths of the identifier and of
//! the index in bytes, then the identifier, the index and the seed. `node tooling/fuzz-rust.mjs`
//! runs it; by hand, from the repository's root:
//!
//! ```text
//! cargo +nightly-2026-11-13 fuzz run --fuzz-dir packages/recovery-codex32-wasm/fuzz \
//!     --target x86_64-unknown-linux-gnu -j 1 encode -- -max_total_time=60
//! ```
#![no_main]
#![expect(
    clippy::unwrap_used,
    reason = "a fuzz target answers by stopping the run: its unwraps and assertions are its checks"
)]

// The encoders are private to the module's crate: the target compiles their source as a module of
// its own, since a new entry in the crate's `fuzzing` module would change an input of the
// canonical WASM build (tooling/verify-wasm-integrity.mjs).
#[path = "../../rust/src/record.rs"]
#[expect(
    dead_code,
    reason = "the target calls the record's encoders and reader only"
)]
mod record;

use libfuzzer_sys::fuzz_target;
use record::Codex32Record;

fuzz_target!(|data: &[u8]| {
    let [threshold, padding, identifier_length, index_length, rest @ ..] = data else {
        return;
    };
    let Some((identifier, rest)) = rest.split_at_checked(usize::from(*identifier_length)) else {
        return;
    };
    let Some((index, seed)) = rest.split_at_checked(usize::from(*index_length)) else {
        return;
    };
    let (Ok(identifier), Ok(index)) = (std::str::from_utf8(identifier), std::str::from_utf8(index))
    else {
        return;
    };
    let threshold = usize::from(*threshold);
    if let Ok(record) = Codex32Record::from_seed(seed, threshold, identifier, index) {
        assert_eq!(Codex32Record::read(&record.text()).unwrap().data(), seed);
    }
    if let Ok(record) = Codex32Record::random_share(seed, threshold, identifier, index, *padding) {
        assert_eq!(Codex32Record::read(&record.text()).unwrap().data(), seed);
    }
});
