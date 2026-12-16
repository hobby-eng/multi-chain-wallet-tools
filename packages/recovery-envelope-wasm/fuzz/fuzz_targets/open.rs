//! Any lines as Gordian Envelope records (`ur:envelope/…`) and a recipient private key, split at
//! the first NUL. They are refused with a message, or open to standard BIP39 entropy of 16, 20,
//! 24, 28 or 32 bytes, which the target wipes. Nothing panics. `node tooling/fuzz-rust.mjs` runs it;
//! by hand, from the repository's root, with the serial backend of curve25519-dalek that the
//! module runs (RUSTSEC-2026-0620, SECURITY_AUDIT.md):
//!
//! ```text
//! RUSTFLAGS='--cfg curve25519_dalek_backend="serial"' cargo +nightly-2026-11-13 fuzz run \
//!     --fuzz-dir packages/recovery-envelope-wasm/fuzz --target x86_64-unknown-linux-gnu -j 1 \
//!     open -- -max_total_time=60
//! ```
#![no_main]

use libfuzzer_sys::fuzz_target;
use recovery_envelope_wasm::fuzzing::open;

fuzz_target!(|text: &str| {
    let (records, key) = text.split_once('\0').unwrap_or((text, ""));
    if let Ok(mut entropy) = open(records, key) {
        assert!(matches!(entropy.len(), 16 | 20 | 24 | 28 | 32));
        entropy.fill(0);
    }
});
