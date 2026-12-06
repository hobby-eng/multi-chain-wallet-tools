//! The module's keys against published values: the vectors of zcash/zcash-test-vectors
//! @78321beacb0e0477e33cd002b56585a107c2708c, which test/fixtures/zcash-test-vectors keeps byte for
//! byte, made by its Python reference implementation of the Orchard math, and the values that two
//! Zcash wallet SDKs assert for their test phrases. Public test data only.

// The whole file is test code. Saying so lets it unwrap and panic as tests do (clippy.toml), since
// clippy recognises test code by this attribute or by #[test].
#![cfg(test)]

use std::collections::BTreeMap;

use orchard::keys::{Diversifier, FullViewingKey, Scope, SpendingKey};
use serde_json::Value;
use zcash_orchard_wasm::{
    check_rows, OrchardAccount, Receivers, DIVERSIFIER_BYTES, FVK_BYTES, IVK_BYTES, OWNED,
    OWNED_RECORD_BYTES, RECEIVER_BYTES, ZCASH_MAINNET_COIN_TYPE,
};

/// The rows of a vector file, whose first row names its generator and second its columns.
struct Vectors {
    columns: Vec<String>,
    rows: Vec<Vec<Value>>,
}

impl Vectors {
    fn read(text: &str) -> Self {
        let mut rows: Vec<Vec<Value>> = serde_json::from_str(text).unwrap();
        let vectors = rows.split_off(2);
        let columns = rows[1][0]
            .as_str()
            .unwrap()
            .split(", ")
            .map(str::to_owned)
            .collect();
        Self {
            columns,
            rows: vectors,
        }
    }

    /// The bytes of column `name` in `row`, or `None` where the row has none.
    fn bytes(&self, row: &[Value], name: &str) -> Option<Vec<u8>> {
        row[self.column(name)]
            .as_str()
            .map(|text| hex::decode(text).unwrap())
    }

    /// The whole number of column `name` in `row`.
    fn number(&self, row: &[Value], name: &str) -> u32 {
        u32::try_from(row[self.column(name)].as_u64().unwrap()).unwrap()
    }

    fn column(&self, name: &str) -> usize {
        self.columns
            .iter()
            .position(|column| column == name)
            .unwrap()
    }
}

/// The accounts of the vectors, each derived once.
#[derive(Default)]
struct Accounts(BTreeMap<(Vec<u8>, u32), OrchardAccount>);

impl Accounts {
    fn get(&mut self, seed: Vec<u8>, account: u32) -> &OrchardAccount {
        self.0
            .entry((seed, account))
            .or_insert_with_key(|(seed, account)| {
                OrchardAccount::derive(seed, ZCASH_MAINNET_COIN_TYPE, *account).unwrap()
            })
    }
}

/// The FVK item, the IVK item and the receiver at `j` of `account`.
fn items(account: &OrchardAccount, j: u32) -> (Vec<u8>, Vec<u8>, Vec<u8>) {
    let mut layout = account.layout(&check_rows(j, 1).unwrap());
    let receiver = layout.split_off(FVK_BYTES + IVK_BYTES);
    let ivk = layout.split_off(FVK_BYTES);
    (layout, ivk, receiver)
}

/// The ownership record of a receiver the account owns at `j`: `OWNED`, then j little-endian.
fn owned_at(j: u32) -> Vec<u8> {
    let mut record = vec![OWNED];
    record.extend(j.to_le_bytes());
    record.resize(OWNED_RECORD_BYTES, 0);
    record
}

#[test]
fn orchard_key_components_of_ten_spending_keys() {
    let vectors = Vectors::read(include_str!(
        "../../../../test/fixtures/zcash-test-vectors/orchard_key_components.json"
    ));
    assert_eq!(vectors.rows.len(), 10);
    for row in &vectors.rows {
        let column = |name| vectors.bytes(row, name).unwrap();
        let sk = SpendingKey::from_bytes(column("sk").try_into().unwrap());
        let fvk = FullViewingKey::from(&Option::<SpendingKey>::from(sk).unwrap());
        assert_eq!(
            fvk.to_bytes().to_vec(),
            [column("ak"), column("nk"), column("rivk")].concat()
        );
        let ivk = fvk.to_ivk(Scope::External).to_bytes().to_vec();
        assert_eq!(ivk, [column("dk"), column("ivk")].concat());
        assert_eq!(fvk.to_ovk(Scope::External).as_ref().to_vec(), column("ovk"));
        let d = Diversifier::from_bytes(column("default_d").try_into().unwrap());
        let address = fvk.address(d, Scope::External).to_raw_address_bytes();
        assert_eq!(
            address[DIVERSIFIER_BYTES..].to_vec(),
            column("default_pk_d")
        );
    }
}

#[test]
fn every_orchard_receiver_of_unified_address_json() {
    let vectors = Vectors::read(include_str!(
        "../../../../test/fixtures/zcash-test-vectors/unified_address.json"
    ));
    let mut accounts = Accounts::default();
    let mut checked = 0;
    for row in &vectors.rows {
        let Some(published) = vectors.bytes(row, "orchard_raw_addr") else {
            continue;
        };
        let number = vectors.number(row, "account");
        let account = accounts.get(vectors.bytes(row, "root_seed").unwrap(), number);
        let j = vectors.number(row, "diversifier_index");
        assert_eq!(items(account, j).2, published, "account {number}, j = {j}");
        let owned = account.owned_indexes(&Receivers::new(&published).unwrap());
        assert_eq!(owned, owned_at(j), "account {number}, j = {j}");
        checked += 1;
    }
    assert_eq!(checked, 48);
}

#[test]
fn every_orchard_item_of_the_unified_viewing_key_vectors() {
    let mut accounts = Accounts::default();
    let files = [
        (
            include_str!(
                "../../../../test/fixtures/zcash-test-vectors/unified_full_viewing_keys.json"
            ),
            "orchard_fvk_bytes",
        ),
        (
            include_str!(
                "../../../../test/fixtures/zcash-test-vectors/unified_incoming_viewing_keys.json"
            ),
            "orchard_ivk_bytes",
        ),
    ];
    for (text, column) in files {
        let vectors = Vectors::read(text);
        let mut checked = 0;
        for row in &vectors.rows {
            let Some(published) = vectors.bytes(row, column) else {
                continue;
            };
            let number = vectors.number(row, "account");
            let account = accounts.get(vectors.bytes(row, "root_seed").unwrap(), number);
            let (fvk, ivk, _) = items(account, 0);
            let item = if column == "orchard_fvk_bytes" {
                fvk
            } else {
                ivk
            };
            assert_eq!(item, published, "{column} of account {number}");
            checked += 1;
        }
        assert_eq!(checked, 17, "{column}");
    }
}

/// zcash-android-wallet-sdk @1aaf2c4cca83a8a64cf3b8ccb714437e0155b4c8, TransparentTest.kt: the BIP39
/// seed of its test phrase "deputy visa gentle among clean scout farm drive comfort patch skin salt
/// ranch cool ramp warrior drink narrow normal lunch behind salt deal person".
const ANDROID_SEED: &str = concat!(
    "6ef5f84def6f4b9d38f466586a8380a38593bd47c8cda77f091856176da47f26",
    "b5bd1c8d097486e5635df5a66e820d28e1d73346f499801c86228d43f390304f"
);
/// The Orchard receiver of the unified address that the same test asserts for account 0 (its
/// `uAddr`), which the SDK makes at diversifier index 1.
const ANDROID_RECEIVER: &str =
    "dc17d8d56665a0744ee69f5a116167b4f117962b1c558c0cd40bb462296184539e230bda9fa9161e565eb7";

#[test]
fn the_android_sdk_phrase_has_its_orchard_receiver_at_index_1() {
    let seed = hex::decode(ANDROID_SEED).unwrap();
    let account = OrchardAccount::derive(&seed, ZCASH_MAINNET_COIN_TYPE, 0).unwrap();
    let published = hex::decode(ANDROID_RECEIVER).unwrap();
    assert_eq!(items(&account, 1).2, published);
    assert_ne!(items(&account, 0).2, published);
    let owned = account.owned_indexes(&Receivers::new(&published).unwrap());
    assert_eq!(owned, owned_at(1));
    // The Android d with the pk_d of account 9's receiver at j = 0 of unified_address.json: a
    // Pallas point, but not this account's for that d.
    let forged = hex::decode(concat!(
        "dc17d8d56665a0744ee69f",
        "4eab448adbb5a8c0f4d386eeff337e88e6915f6c3ec1b6ea835a88d56612d2bd"
    ))
    .unwrap();
    assert_eq!(forged.len(), RECEIVER_BYTES);
    let owned = account.owned_indexes(&Receivers::new(&forged).unwrap());
    assert_eq!(owned, [0; OWNED_RECORD_BYTES]);
}

#[test]
fn the_swift_sdk_phrase_has_its_ufvk_orchard_item() {
    // zcash-swift-wallet-sdk @01eb750bae6b108f134a4d56d6ccfafd45bad967,
    // DerivationToolMainnetTests.swift: the BIP39 seed of its test phrase "still champion voice
    // habit trend flight survey between bitter process artefact blind carbon truly provide dizzy
    // crush flush breeze blouse charge solid fish spread", and the Orchard item of the unified full
    // viewing key the test asserts for account 0.
    let seed = hex::decode(concat!(
        "f550d5399659396587a59b6ad446eb89da7741ebb1e42f87c22451d20ece8bb1",
        "e09ccb3c19f967f37fbf435367bc295c692c0ce000c52f5b991f1ca91169565e"
    ))
    .unwrap();
    let published = hex::decode(concat!(
        "d4c3f960afb2f822afde5a80d6d192ab5044af0a0c7ede19b9a8dcaaa6df1b03",
        "5cd40a02bf9eef2f19abe94d3a3dcdfeb4eb879bc1ad670ed668214ccc15c932",
        "f7efe2ee773c57d686da41760b5247e2b0c6d5d627b78defb78c485f408c4416"
    ))
    .unwrap();
    let account = OrchardAccount::derive(&seed, ZCASH_MAINNET_COIN_TYPE, 0).unwrap();
    assert_eq!(items(&account, 0).0, published);
}
