//! Narrow WebAssembly boundary around the pinned `rust-codex32` reference implementation.
//! The host supplies all entropy. This crate validates, checksums, and interpolates only.

/// Every block the module frees is wiped first, so that the copies of a secret that wasm-bindgen,
/// the libraries and the module itself leave in its memory do not stay there once freed: a result
/// handed to the page was copied out of a block freed unwiped before (AUD-037-SEC005).
#[cfg(target_arch = "wasm32")]
#[global_allocator]
static ALLOCATOR: secret_protection_core::ZeroingAllocator =
    secret_protection_core::ZeroingAllocator;

mod record;

use record::{Codex32Record, MAX_THRESHOLD, MIN_THRESHOLD, SEED_BYTES, SHARE_INDICES};
use wasm_bindgen::prelude::*;
use zeroize::Zeroize;

fn message(error: String) -> JsValue {
    JsValue::from_str(&error)
}

/// The record's limits as JSON, for the page's fields: the seed lengths, the share indices and the
/// threshold range, with the refusal of a seed of another length.
#[wasm_bindgen]
pub fn codex32_parameters_json() -> String {
    let seed_length_error = Codex32Record::seed_length_error();
    format!(
        r#"{{"seedBytes":{SEED_BYTES:?},"shareIndices":"{SHARE_INDICES}","minThreshold":{MIN_THRESHOLD},"maxThreshold":{MAX_THRESHOLD},"seedLengthError":"{seed_length_error}"}}"#
    )
}

/// The Codex32 string of `seed` with `threshold`, `identifier` and `share_index`; the seed's bytes
/// are wiped before it returns. Refuses a seed length, threshold, identifier or index Codex32 lacks.
#[wasm_bindgen]
pub fn encode_codex32_seed(
    mut seed: Vec<u8>,
    threshold: u8,
    identifier: &str,
    share_index: &str,
) -> Result<String, JsValue> {
    let encoded = Codex32Record::from_seed(&seed, usize::from(threshold), identifier, share_index)
        .map(|value| value.text())
        .map_err(message);
    seed.zeroize();
    encoded
}

/// The share at `target_index`, or the secret at `s`, from the newline-separated `shares_text` of
/// one threshold set. Refuses an invalid share, an invalid index and shares that the reference
/// implementation cannot interpolate.
#[wasm_bindgen]
pub fn interpolate_codex32(shares_text: &str, target_index: &str) -> Result<String, JsValue> {
    Codex32Record::interpolate(shares_text, target_index)
        .map(|value| value.text())
        .map_err(message)
}

/// The data of the Codex32 string `value`, the seed of a secret; refuses a string that is not
/// valid Codex32 with the `ms1` prefix.
#[wasm_bindgen]
pub fn decode_codex32_seed(value: &str) -> Result<Vec<u8>, JsValue> {
    Codex32Record::read(value)
        .map(|value| value.data())
        .map_err(message)
}

/// A random share of a new set from the host's `random` bytes, which are wiped before it returns.
#[wasm_bindgen]
pub fn encode_codex32_random_share(
    mut random: Vec<u8>,
    threshold: u8,
    identifier: &str,
    share_index: &str,
    padding: u8,
) -> Result<String, JsValue> {
    let encoded = Codex32Record::random_share(
        &random,
        usize::from(threshold),
        identifier,
        share_index,
        padding,
    )
    .map(|value| value.text())
    .map_err(message);
    random.zeroize();
    encoded
}

/// The crate's readers as plain Rust functions, for its fuzz targets (`fuzz/`, RUST-18): the code
/// of the exported functions, with refusals as text.
pub mod fuzzing {
    use crate::record::Codex32Record;

    /// The data of the Codex32 string `text`, as decode_codex32_seed reads it.
    pub fn decode(text: &str) -> Result<Vec<u8>, String> {
        Codex32Record::read(text).map(|record| record.data())
    }

    /// The Codex32 string at `index`, interpolated from the lines of `shares` as
    /// interpolate_codex32 does.
    pub fn interpolate(shares: &str, index: &str) -> Result<String, String> {
        Codex32Record::interpolate(shares, index).map(|record| record.text())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn official_bip93_vector_two() {
        let shares = concat!(
            "MS12NAMEA320ZYXWVUTSRQPNMLKJHGFEDCAXRPP870HKKQRM\n",
            "MS12NAMECACDEFGHJKLMNPQRSTUVWXYZ023FTR2GDZMPY6PN"
        );
        assert_eq!(
            interpolate_codex32(shares, "s").unwrap(),
            "MS12NAMES6XQGUZTTXKEQNJSJZV4JV3NZ5K3KWGSPHUH6EVW"
        );
    }

    #[test]
    fn round_trip_sixty_four_byte_seed() {
        let seed: Vec<u8> = (0..64).map(|index| index as u8).collect();
        let master = encode_codex32_seed(seed.clone(), 2, "test", "s").unwrap();
        assert_eq!(decode_codex32_seed(&master).unwrap(), seed);
    }
}
