//! One Zcash Orchard account's viewing keys, derived from a seed by ZIP-32, with its receivers and
//! the test of which receivers it owns.

use core::iter;
use core::ops::RangeInclusive;

use orchard::keys::{DiversifierIndex, FullViewingKey, IncomingViewingKey, Scope, SpendingKey};
use orchard::Address;
use zip32::AccountId;

use crate::error::OrchardError;
use crate::receivers::Receivers;
use crate::{
    FVK_BYTES, INDEX_BYTES, IVK_BYTES, MAX_ROWS, NOT_A_RECEIVER, NOT_OWNED, OWNED,
    OWNED_RECORD_BYTES, RECEIVER_BYTES,
};

/// The lengths of a wallet seed that ZIP-32 admits ("Wallet seeds").
const SEED_BYTES: RangeInclusive<usize> = 32..=252;

/// The diversifier indexes of one request: 1 to `MAX_ROWS` consecutive indexes, none past
/// 2^32 − 1. Only `check_rows` makes one.
pub struct Rows(RangeInclusive<u32>);

/// The indexes of `count` rows from `start`, checked before any key work: refuses `Count` unless
/// `count` is 1 to `MAX_ROWS`, and `Range` when the last index would pass 2^32 − 1.
pub fn check_rows(start: u32, count: u32) -> Result<Rows, OrchardError> {
    if !(1..=MAX_ROWS).contains(&count) {
        return Err(OrchardError::Count);
    }
    let last = start.checked_add(count - 1).ok_or(OrchardError::Range)?;
    Ok(Rows(start..=last))
}

/// One Zcash Orchard account's viewing keys: ZIP-32's m_Orchard/32'/coin_type'/account', with
/// use_qsk = false (ZIP 2005), the only derivation orchard implements. It holds no spending key:
/// `derive` makes one, and orchard's `zeroize` feature wipes it, ask and the extended key when
/// they go out of scope there. The viewing keys are not wiped.
pub struct OrchardAccount {
    /// The full viewing key, whose ZIP-316 item leads the layout.
    fvk: FullViewingKey,
    /// The external incoming viewing key, made once: every receiver comes from it.
    ivk: IncomingViewingKey,
}

impl OrchardAccount {
    /// The account `account` of `seed` at `coin_type` (`ZCASH_MAINNET_COIN_TYPE` in every export).
    /// Refuses `Seed` unless the seed has 32 to 252 bytes, `Account` for an account from 2^31, and
    /// `Key` when ZIP-32 discards the account's spending key (ask = 0, or ivk 0 or ⊥).
    pub fn derive(seed: &[u8], coin_type: u32, account: u32) -> Result<Self, OrchardError> {
        if !SEED_BYTES.contains(&seed.len()) {
            return Err(OrchardError::Seed);
        }
        let account = AccountId::try_from(account).map_err(|_| OrchardError::Account)?;
        let spending_key = SpendingKey::from_zip32_seed(seed, coin_type, account).map_err(
            |error| match error {
                orchard::zip32::Error::InvalidSpendingKey => OrchardError::Key,
                // InvalidChildIndex, which only a test's coin type from 2^31 reaches: the account
                // is checked above, and a path of three keys never meets MaxDerivationDepth.
                _ => OrchardError::Account,
            },
        )?;
        let fvk = FullViewingKey::from(&spending_key);
        let ivk = fvk.to_ivk(Scope::External);
        Ok(Self { fvk, ivk })
    }

    /// The FVK item ak ‖ nk ‖ rivk (`FVK_BYTES`), the external IVK item dk ‖ ivk (`IVK_BYTES`), then
    /// the raw receiver d ‖ pk_d (`RECEIVER_BYTES`) of each index of `rows` in the external scope:
    /// ZIP-316's items, as protocol §5.6.4.2–4 encodes them.
    pub fn layout(&self, rows: &Rows) -> Vec<u8> {
        let fvk: [u8; FVK_BYTES] = self.fvk.to_bytes();
        let ivk: [u8; IVK_BYTES] = self.ivk.to_bytes();
        // From ivk, made once: fvk.address_at would make it again for every index.
        let receivers = rows.0.clone().flat_map(|j| -> [u8; RECEIVER_BYTES] {
            self.ivk.address_at(j).to_raw_address_bytes()
        });
        fvk.into_iter().chain(ivk).chain(receivers).collect()
    }

    /// One record of `OWNED_RECORD_BYTES` per receiver: its status, then its diversifier index j in
    /// `INDEX_BYTES` little-endian bytes, zero unless the account owns it. The status is 1 when the
    /// account owns the receiver in its external scope, 0 when not, and 2 when its bytes are no
    /// Orchard receiver.
    pub fn owned_indexes(&self, receivers: &Receivers<'_>) -> Vec<u8> {
        let mut records = Vec::with_capacity(receivers.count() * OWNED_RECORD_BYTES);
        for address in receivers.addresses() {
            records.extend(self.ownership(address));
        }
        records
    }

    /// The ownership record of one receiver. orchard's `diversifier_index` decrypts d under dk
    /// (FF1-AES256) and compares the address at the j it gives with the receiver, so the answer is
    /// exact for every j below 2^88. Only the external scope is tested: ZIP-316 puts no internal
    /// (change) receiver into a unified address.
    fn ownership(&self, address: Option<Address>) -> impl Iterator<Item = u8> {
        let (status, j) = match address.map(|address| self.ivk.diversifier_index(&address)) {
            None => (NOT_A_RECEIVER, DiversifierIndex::new()),
            Some(None) => (NOT_OWNED, DiversifierIndex::new()),
            Some(Some(j)) => (OWNED, j),
        };
        let index: [u8; INDEX_BYTES] = *j.as_bytes();
        iter::once(status).chain(index)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{DIVERSIFIER_BYTES, ZCASH_MAINNET_COIN_TYPE};

    /// The seed of zcash-test-vectors' generators: bytes(range(32)).
    fn vector_seed() -> [u8; 32] {
        core::array::from_fn(|index| index as u8)
    }

    fn account(account: u32) -> OrchardAccount {
        OrchardAccount::derive(&vector_seed(), ZCASH_MAINNET_COIN_TYPE, account).unwrap()
    }

    /// The account's receiver at diversifier index `j`.
    fn receiver(account: &OrchardAccount, j: u32) -> Vec<u8> {
        account.layout(&check_rows(j, 1).unwrap())[FVK_BYTES + IVK_BYTES..].to_vec()
    }

    /// The ownership record of one raw receiver.
    fn record(account: &OrchardAccount, receiver: &[u8]) -> Vec<u8> {
        account.owned_indexes(&Receivers::new(receiver).unwrap())
    }

    /// The ownership record of bytes the account does not own, receiver or not: `status`, then
    /// zeros for j.
    fn status_only(status: u8) -> Vec<u8> {
        let mut record = vec![status];
        record.resize(OWNED_RECORD_BYTES, 0);
        record
    }

    #[test]
    fn seeds_outside_zip32_lengths_are_refused() {
        for length in [0, 31, 253, 512] {
            let refused = OrchardAccount::derive(&vec![0x2a; length], ZCASH_MAINNET_COIN_TYPE, 0);
            assert_eq!(refused.err(), Some(OrchardError::Seed), "{length} bytes");
        }
    }

    #[test]
    fn seeds_of_32_and_252_bytes_derive() {
        for length in [32, 64, 252] {
            let derived = OrchardAccount::derive(&vec![0x2a; length], ZCASH_MAINNET_COIN_TYPE, 0);
            assert!(derived.is_ok(), "{length} bytes");
        }
    }

    #[test]
    fn accounts_from_2_pow_31_are_refused() {
        for account in [1 << 31, u32::MAX] {
            let refused = OrchardAccount::derive(&vector_seed(), ZCASH_MAINNET_COIN_TYPE, account);
            assert_eq!(
                refused.err(),
                Some(OrchardError::Account),
                "account {account}"
            );
        }
        assert!(
            OrchardAccount::derive(&vector_seed(), ZCASH_MAINNET_COIN_TYPE, (1 << 31) - 1).is_ok()
        );
    }

    #[test]
    fn counts_outside_1_to_50_are_refused() {
        for count in [0, MAX_ROWS + 1, u32::MAX] {
            assert_eq!(
                check_rows(0, count).err(),
                Some(OrchardError::Count),
                "{count}"
            );
        }
        for count in [1, MAX_ROWS] {
            assert!(check_rows(0, count).is_ok(), "{count}");
        }
    }

    #[test]
    fn ranges_past_u32_max_are_refused() {
        assert_eq!(check_rows(u32::MAX, 2).err(), Some(OrchardError::Range));
        assert_eq!(
            check_rows(u32::MAX - 48, MAX_ROWS).err(),
            Some(OrchardError::Range)
        );
        assert!(check_rows(u32::MAX - 49, MAX_ROWS).is_ok());
        assert!(check_rows(u32::MAX, 1).is_ok());
    }

    #[test]
    fn the_layout_holds_fvk_ivk_and_43_bytes_per_index() {
        let account = account(0);
        let one = account.layout(&check_rows(7, 1).unwrap());
        let fifty = account.layout(&check_rows(0, MAX_ROWS).unwrap());
        assert_eq!(one.len(), FVK_BYTES + IVK_BYTES + RECEIVER_BYTES);
        assert_eq!(fifty.len(), FVK_BYTES + IVK_BYTES + RECEIVER_BYTES * 50);
        // The same keys lead both; index 7 sits at its own place among the fifty.
        assert_eq!(one[..FVK_BYTES + IVK_BYTES], fifty[..FVK_BYTES + IVK_BYTES]);
        let seventh = FVK_BYTES + IVK_BYTES + RECEIVER_BYTES * 7;
        assert_eq!(
            one[FVK_BYTES + IVK_BYTES..],
            fifty[seventh..seventh + RECEIVER_BYTES]
        );
    }

    #[test]
    fn an_owned_receiver_gives_its_index() {
        let account = account(3);
        for (j, little_endian) in [(0, [0, 0, 0, 0]), (2, [2, 0, 0, 0]), (u32::MAX, [0xff; 4])] {
            let mut expected = vec![OWNED];
            expected.extend(little_endian);
            expected.resize(OWNED_RECORD_BYTES, 0);
            assert_eq!(
                record(&account, &receiver(&account, j)),
                expected,
                "j = {j}"
            );
        }
    }

    #[test]
    fn a_forged_receiver_is_not_owned() {
        // The d of index 3 with the pk_d of index 4: a Pallas point, but not the account's for d.
        let account = account(5);
        let mut forged = receiver(&account, 3);
        forged[DIVERSIFIER_BYTES..].copy_from_slice(&receiver(&account, 4)[DIVERSIFIER_BYTES..]);
        assert_eq!(record(&account, &forged), status_only(NOT_OWNED));
    }

    #[test]
    fn another_accounts_receiver_is_not_owned() {
        let theirs = receiver(&account(1), 0);
        assert_eq!(record(&account(2), &theirs), status_only(NOT_OWNED));
    }

    #[test]
    fn an_internal_scope_receiver_is_not_owned_by_the_external_test() {
        let account = account(4);
        let change = account
            .fvk
            .address_at(0u32, Scope::Internal)
            .to_raw_address_bytes();
        assert_eq!(record(&account, &change), status_only(NOT_OWNED));
    }

    #[test]
    fn a_receiver_that_is_no_pallas_point_is_reported_as_such() {
        let mut invalid = receiver(&account(6), 0);
        invalid[DIVERSIFIER_BYTES..].fill(0xff);
        assert_eq!(record(&account(6), &invalid), status_only(NOT_A_RECEIVER));
    }

    #[test]
    fn zingo_abandon_art_regtest_orchard_receiver_is_index_0_at_coin_type_1() {
        // zingo-testvectors 0.0.1 (zingolabs/zingolib @e80c666, MIT): REG_O_ADDR_FROM_ABANDONART,
        // the regtest unified address of "abandon" x 23 "art", holds this Orchard receiver. Its
        // BIP39 seed, without a passphrase:
        let seed = hex::decode(concat!(
            "408b285c123836004f4b8842c89324c1f01382450c0d439af345ba7fc49acf70",
            "5489c6fc77dbd4e3dc1dd8cc6bc9f043db8ada1e243c4a0eafb290d399480840"
        ))
        .unwrap();
        let published =
            hex::decode("3dfd06375a67036265df9a53d1f82a554b13f392850a130d67c3f947319580b31dddeb76342d9b7e88c793")
                .unwrap();
        let regtest = OrchardAccount::derive(&seed, 1, 0).unwrap();
        let found = record(&regtest, &published);
        assert_eq!(
            found[0], OWNED,
            "status and j of Zingo's receiver: {found:?}"
        );
        assert_eq!(
            found[1..],
            [0; INDEX_BYTES],
            "status and j of Zingo's receiver: {found:?}"
        );
        assert_eq!(receiver(&regtest, 0), published);
    }
}
