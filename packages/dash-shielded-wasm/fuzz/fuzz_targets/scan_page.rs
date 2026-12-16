//! Any bytes as a viewing key and one DAPI page of Orchard notes, as the Scanner's vault reads
//! them: the first byte picks the key's kind (full, incoming or outgoing), the next two give the
//! key's length, the next eight the page's start position, and the rest is cut into the page's
//! four fields by the note count it implies. The page is refused with a message, or scanned to the
//! JSON of what it found. Nothing panics. From the repository's root:
//!
//! ```text
//! cargo +nightly-2026-11-13 fuzz run --fuzz-dir packages/dash-shielded-wasm/fuzz \
//!     --target x86_64-unknown-linux-gnu -j 1 scan_page -- -max_total_time=60
//! ```
#![no_main]

use dash_shielded_wasm::fuzzing::{scan, Page};
use libfuzzer_sys::fuzz_target;

/// The bytes of one note: cmx, nullifier and cv_net of 32 each, and the 216-byte encrypted note.
const NOTE_BYTES: usize = 32 * 3 + 216;

fuzz_target!(|data: &[u8]| {
    let [kind, high, low, rest @ ..] = data else {
        return;
    };
    let (key, rest) = rest.split_at(usize::from(u16::from_be_bytes([*high, *low])).min(rest.len()));
    let Some((start, notes)) = rest.split_first_chunk::<8>() else {
        return;
    };
    // Whole notes, and on top a few bytes that make one field longer than the others.
    let count = notes.len() / NOTE_BYTES;
    let (cmx, notes) = notes.split_at(count * 32 + (notes.len() % NOTE_BYTES).min(31));
    let (nullifiers, notes) = notes.split_at((count * 32).min(notes.len()));
    let (cv_net, encrypted_notes) = notes.split_at((count * 32).min(notes.len()));
    let page = Page {
        start_position: u64::from_be_bytes(*start),
        cmx,
        nullifiers,
        cv_net,
        encrypted_notes,
    };
    if let Ok(json) = scan(*kind, key, &page) {
        assert!(json.starts_with("{\"items\":["));
    }
});
