//! Any bytes as the raw Orchard receivers of a unified address. A list of 1 to `MAX_RECEIVERS`
//! whole receivers is taken: each gets a check byte and an ownership record of the account of a
//! fixed public seed, and the two agree on which receivers are Orchard receivers. Any other length
//! is refused as `Receivers`. Nothing panics.
//!
//! Without `-max_len`, libFuzzer keeps to 4,096 bytes for this target's small inputs, at most 95
//! receivers; `-max_len=43043` admits 1,001 receivers, one past `MAX_RECEIVERS`. Since libFuzzer
//! raises its length limit gradually, a run of minutes reaches lists near the bound only from seeds
//! of that length in its corpus (`corpus/receivers/`): the receivers of account 1 of the public
//! seed bytes(range(32)) at j = 0 to 999 and at j = 0 to 1,000, one after another (43,000 and
//! 43,043 bytes), which `orchard_account` gives 50 at a time. From the repository's root:
//!
//! ```text
//! cargo +nightly-2026-11-13 fuzz run --fuzz-dir packages/zcash-orchard-wasm/fuzz \
//!     --target x86_64-unknown-linux-gnu -j 1 receivers -- -max_len=43043 -max_total_time=600
//! ```
#![no_main]
#![expect(
    clippy::unwrap_used,
    reason = "a fuzz target answers by stopping the run: its unwraps and assertions are its checks"
)]

use std::sync::OnceLock;

use libfuzzer_sys::fuzz_target;
use zcash_orchard_wasm::{
    OrchardAccount, OrchardError, Receivers, NOT_A_RECEIVER, OWNED, OWNED_RECORD_BYTES,
    RECEIVER_BYTES, ZCASH_MAINNET_COIN_TYPE,
};

/// Account 1 of zcash-test-vectors' seed bytes(range(32)), whose receivers at j = 3, 7 and 8 are
/// published in `unified_address.json`: public, and derived once for the run.
fn account() -> &'static OrchardAccount {
    static ACCOUNT: OnceLock<OrchardAccount> = OnceLock::new();
    ACCOUNT.get_or_init(|| {
        let seed: [u8; 32] = core::array::from_fn(|index| index as u8);
        OrchardAccount::derive(&seed, ZCASH_MAINNET_COIN_TYPE, 1).unwrap()
    })
}

fuzz_target!(|data: &[u8]| {
    match Receivers::new(data) {
        Ok(receivers) => {
            let checks = receivers.checks();
            let records = account().owned_indexes(&receivers);
            assert_eq!(checks.len() * RECEIVER_BYTES, data.len());
            assert_eq!(records.len(), checks.len() * OWNED_RECORD_BYTES);
            // Whole records only: the length check above leaves no rest.
            let (records, _) = records.as_chunks::<OWNED_RECORD_BYTES>();
            for (check, [status, index @ ..]) in checks.iter().zip(records) {
                assert_eq!(*check == 0, *status == NOT_A_RECEIVER);
                assert!(*status <= NOT_A_RECEIVER);
                // Only an owned receiver carries an index.
                assert!(*status == OWNED || index.iter().all(|byte| *byte == 0));
            }
        }
        Err(error) => assert_eq!(error, OrchardError::Receivers),
    }
});
