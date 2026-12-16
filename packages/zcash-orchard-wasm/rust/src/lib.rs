//! Zcash Orchard keys for the browser, from upstream orchard 0.16.0 built without its proving
//! circuit. For one ZIP-32 account m_Orchard/32'/133'/account' of Zcash mainnet, with use_qsk =
//! false (ZIP 2005), the module gives the viewing key items and the receivers of the account, which
//! of a list of receivers the account owns, and which of them are Orchard receivers at all.
//!
//! Everything crosses the boundary as plain bytes:
//!
//! | Export                    | Gives                                                              |
//! | ------------------------- | ------------------------------------------------------------------ |
//! | `orchard_account`         | FVK item (96) ‖ external IVK item (64) ‖ d ‖ pk_d (43) per index   |
//! | `orchard_owned_indexes`   | status ‖ j (11 bytes, little-endian) per receiver                  |
//! | `orchard_receiver_checks` | 1 or 0 per receiver                                                |
//!
//! No spending key, chain code or seed byte leaves the module. No internal-scope key or outgoing
//! viewing key leaves it as such either, though the FVK item, viewing material by design, yields
//! them. Each export that takes a seed wipes the buffer it is given, after a result and after a
//! refusal, and refuses a request before any key work. A refusal is thrown as its stable code
//! (`OrchardError::code`), from which the page builds its text.
//!
//! The exports take account, start and count as u32. The glue passes any number on, and WebAssembly
//! converts it to a whole number modulo 2^32 (ToInt32): 2^32, 0.5 and NaN arrive as 0, and −1 as
//! 2^32 − 1. A BigInt or a Symbol makes the call throw a TypeError, and a value whose conversion
//! throws makes it throw that value's error, in both cases after the glue has copied the seed: that
//! copy then stays in the module's memory, neither wiped nor freed. So the caller passes only whole
//! numbers of type number, an account below 2^31 and a start and a count below 2^32, and refuses
//! any other value before the call.

/// Every block the module frees is wiped first, so that the copies of a secret that wasm-bindgen,
/// the libraries and the module itself leave in its memory do not stay there once freed: a result
/// handed to the page was copied out of a block freed unwiped before (AUD-037-SEC005).
#[cfg(target_arch = "wasm32")]
#[global_allocator]
static ALLOCATOR: secret_protection_core::ZeroingAllocator =
    secret_protection_core::ZeroingAllocator;

mod account;
mod error;
mod receivers;

pub use account::{check_rows, OrchardAccount, Rows};
pub use error::OrchardError;
pub use receivers::Receivers;
use wasm_bindgen::prelude::*;

/// Zcash mainnet's coin type (SLIP-44), the only one the exports derive.
pub const ZCASH_MAINNET_COIN_TYPE: u32 = 133;
/// The page's MAX_BATCH_SIZE (packages/crypto-core/src/bip32-limits.ts): deliberate copy, since
/// the module cannot import it; tooling/verify-zcash-orchard-wasm.test.mjs keeps the two equal.
pub const MAX_ROWS: u32 = 50;
/// The Wallet Matcher's MAX_MATCHER_TARGETS (packages/wallet-recovery/src/matcher-targets.ts):
/// deliberate copy, kept equal by the same test.
pub const MAX_RECEIVERS: usize = 1_000;
/// A raw Orchard receiver d ‖ pk_d (protocol §5.6.4.2).
pub const RECEIVER_BYTES: usize = DIVERSIFIER_BYTES + PK_D_BYTES;
/// A diversifier d, the first part of a raw receiver (protocol §5.6.4.2): FF1 permutes the 88-bit
/// encoding of its diversifier index j, so the two have one length.
pub const DIVERSIFIER_BYTES: usize = INDEX_BYTES;
/// pk_d, the encoding of a Pallas point that follows d in a raw receiver (protocol §5.6.4.2).
const PK_D_BYTES: usize = 32;
/// The Orchard full viewing key encoding ak ‖ nk ‖ rivk (protocol §5.6.4.4), ZIP-316's FVK item.
pub const FVK_BYTES: usize = 96;
/// The Orchard incoming viewing key encoding dk ‖ ivk (protocol §5.6.4.3), ZIP-316's IVK item.
pub const IVK_BYTES: usize = 64;
/// A diversifier index j, little-endian (ZIP-32: j is below 2^88).
pub const INDEX_BYTES: usize = 11;
/// An ownership record: the status byte, then j.
pub const OWNED_RECORD_BYTES: usize = 1 + INDEX_BYTES;
/// The status byte of an ownership record: the receiver is not the account's.
pub const NOT_OWNED: u8 = 0;
/// The status byte of an ownership record: the account owns the receiver in its external scope.
pub const OWNED: u8 = 1;
/// The status byte of an ownership record: the receiver's bytes are no Orchard receiver.
pub const NOT_A_RECEIVER: u8 = 2;

/// The account `account` of `seed` with its receivers at the `count` diversifier indexes from
/// `start`: the Orchard FVK item ak ‖ nk ‖ rivk (96 bytes) and the external IVK item dk ‖ ivk (64),
/// then d ‖ pk_d (43) for each index. `seed` holds 32 to 252 bytes and is zero on return. Throws
/// zcash.orchard.count, .range, .seed, .account or .key.
#[wasm_bindgen]
pub fn orchard_account(
    seed: &mut [u8],
    account: u32,
    start: u32,
    count: u32,
) -> Result<Vec<u8>, JsValue> {
    let layout = account_layout(seed, account, start, count);
    // Not elided: the glue copies the buffer back to JavaScript after the call.
    seed.fill(0);
    layout.map_err(thrown)
}

/// For each raw receiver d ‖ pk_d of `receivers` (1 to 1,000 of 43 bytes each), whether the
/// account `account` of `seed` owns it in its external scope: 12 bytes each, the status (0 not
/// owned, 1 owned, 2 not an Orchard receiver) and j in 11 little-endian bytes, zero unless owned.
/// `seed` is zero on return. Throws zcash.orchard.receivers, .seed, .account or .key.
#[wasm_bindgen]
pub fn orchard_owned_indexes(
    seed: &mut [u8],
    account: u32,
    receivers: &[u8],
) -> Result<Vec<u8>, JsValue> {
    let owned = owned_indexes(seed, account, receivers);
    // Not elided: the glue copies the buffer back to JavaScript after the call.
    seed.fill(0);
    owned.map_err(thrown)
}

/// For each raw receiver of `receivers` (1 to 1,000 of 43 bytes each), 1 when its bytes are an
/// Orchard receiver, its pk_d a Pallas point other than the identity, else 0. Throws
/// zcash.orchard.receivers.
#[wasm_bindgen]
pub fn orchard_receiver_checks(receivers: &[u8]) -> Result<Vec<u8>, JsValue> {
    Receivers::new(receivers)
        .map(|receivers| receivers.checks())
        .map_err(thrown)
}

/// The layout of `orchard_account`, the rows checked before the seed is read.
fn account_layout(
    seed: &[u8],
    account: u32,
    start: u32,
    count: u32,
) -> Result<Vec<u8>, OrchardError> {
    let rows = check_rows(start, count)?;
    Ok(OrchardAccount::derive(seed, ZCASH_MAINNET_COIN_TYPE, account)?.layout(&rows))
}

/// The records of `orchard_owned_indexes`, the receivers checked before the seed is read.
fn owned_indexes(seed: &[u8], account: u32, receivers: &[u8]) -> Result<Vec<u8>, OrchardError> {
    let receivers = Receivers::new(receivers)?;
    Ok(OrchardAccount::derive(seed, ZCASH_MAINNET_COIN_TYPE, account)?.owned_indexes(&receivers))
}

/// A refusal as the page receives it: its stable code, thrown as a string.
fn thrown(error: OrchardError) -> JsValue {
    JsValue::from_str(error.code())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refusals_come_before_any_key_derivation() {
        // A seed ZIP-32 refuses: a request refused on its own is named first, and the seed comes
        // before the account.
        let short_seed = [0x2a; 31];
        assert_eq!(
            account_layout(&short_seed, 0, 0, 0),
            Err(OrchardError::Count)
        );
        assert_eq!(
            account_layout(&short_seed, 1 << 31, u32::MAX, 2),
            Err(OrchardError::Range)
        );
        assert_eq!(
            owned_indexes(&short_seed, 0, &[0; RECEIVER_BYTES - 1]),
            Err(OrchardError::Receivers)
        );
        assert_eq!(
            account_layout(&short_seed, 0, 0, 1),
            Err(OrchardError::Seed)
        );
        assert_eq!(
            account_layout(&short_seed, 1 << 31, 0, 1),
            Err(OrchardError::Seed)
        );
        assert_eq!(
            owned_indexes(&short_seed, 1 << 31, &[0; RECEIVER_BYTES]),
            Err(OrchardError::Seed)
        );
    }

    #[test]
    fn the_seed_buffer_is_zero_after_a_result() {
        let mut seed = [0x2a; 64];
        let layout = orchard_account(&mut seed, 0, 0, 1).unwrap();
        assert_eq!(layout.len(), FVK_BYTES + IVK_BYTES + RECEIVER_BYTES);
        assert_eq!(seed, [0; 64]);
        let mut seed = [0x2a; 64];
        let receiver = layout[FVK_BYTES + IVK_BYTES..].to_vec();
        let owned = orchard_owned_indexes(&mut seed, 0, &receiver).unwrap();
        assert_eq!(owned, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        assert_eq!(seed, [0; 64]);
    }

    #[test]
    fn every_refusal_has_its_own_code() {
        let codes = [
            OrchardError::Seed,
            OrchardError::Account,
            OrchardError::Count,
            OrchardError::Range,
            OrchardError::Key,
            OrchardError::Receivers,
        ]
        .map(|error| error.to_string());
        assert_eq!(
            codes,
            [
                "zcash.orchard.seed",
                "zcash.orchard.account",
                "zcash.orchard.count",
                "zcash.orchard.range",
                "zcash.orchard.key",
                "zcash.orchard.receivers"
            ]
        );
    }
}
