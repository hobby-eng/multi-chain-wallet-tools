//! Any text as a recipient's agreement public key (`ur:agreement-public-key/…`), as
//! create_seed_envelope_advanced reads each line of its recipient field. It is refused with a
//! message, or admitted as a key whose own UR reads back to the same key. Nothing panics.
//! `node tooling/fuzz-rust.mjs` runs it; by hand, from the repository's root, with the serial
//! backend of curve25519-dalek that the module runs (RUSTSEC-2026-0620, SECURITY_AUDIT.md):
//!
//! ```text
//! RUSTFLAGS='--cfg curve25519_dalek_backend="serial"' cargo +nightly-2026-11-13 fuzz run \
//!     --fuzz-dir packages/recovery-envelope-wasm/fuzz --target x86_64-unknown-linux-gnu -j 1 \
//!     recipient -- -max_total_time=60
//! ```
#![no_main]
#![expect(
    clippy::unwrap_used,
    reason = "a fuzz target answers by stopping the run: its unwraps and assertions are its checks"
)]

// The reader is private to the module's crate: the target compiles its source as a module of its
// own, since a new entry in the crate's `fuzzing` module would change an input of the canonical
// WASM build (tooling/verify-wasm-integrity.mjs).
#[path = "../../rust/src/recipient.rs"]
mod recipient;

use bc_envelope::prelude::UREncodable;
use libfuzzer_sys::fuzz_target;
use recipient::ValidatedRecipient;

fuzz_target!(|text: &str| {
    // As the module's exports do, before any UR is read.
    bc_envelope::register_tags();
    if let Ok(admitted) = ValidatedRecipient::read(text) {
        let again = ValidatedRecipient::read(&admitted.key().ur_string()).unwrap();
        assert_eq!(again.key(), admitted.key());
    }
});
