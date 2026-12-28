# Zcash test vectors

Published test vectors of Zcash's Sapling and Orchard keys and ZIP-316's unified encodings, byte for
byte as zcash/zcash-test-vectors publishes them at commit `78321beacb0e0477e33cd002b56585a107c2708c`,
in its folder `test-vectors/json/`. Each file is made by the generator that its first row names, in
`zcash_test_vectors/`.

| File                                 | What it holds                                                         |
| ------------------------------------ | --------------------------------------------------------------------- |
| `f4jumble.json`                      | F4Jumble of eight messages of 48 to 16449 bytes                       |
| `f4jumble_long.json`                 | The BLAKE2b-512 of F4Jumble of two long messages, up to 4194368 bytes |
| `unified_address.json`               | 60 unified addresses with their receivers                             |
| `unified_full_viewing_keys.json`     | 20 unified full viewing keys with their items                         |
| `unified_incoming_viewing_keys.json` | 20 unified incoming viewing keys with their items                     |
| `sapling_generators.json`            | Sapling's group generators, among them G and H of ak and nk           |
| `sapling_key_components.json`        | The key components of ten Sapling spending keys                       |
| `sapling_zip32_hard.json`            | ZIP-32 Sapling keys of four hardened paths, with their diversifiers   |
| `orchard_key_components.json`        | The key components of ten Orchard spending keys                       |

`SHA256SUMS` holds the SHA-256 of each file. `packages/coin-protocols/tests/zcash-unified.test.ts`,
`packages/coin-protocols/tests/zcash-shielded.test.ts`, `test/oracles/zcash_unified_oracle.py`,
`test/oracles/zcash_sapling_oracle.py`, the Zcash Orchard module's Rust tests
(`packages/zcash-orchard-wasm/rust/tests/vectors.rs`) and its verifier
(`tooling/verify-zcash-orchard-wasm.mjs`) read them. The Zcash self-tests of the Key Derivation Tool
embed some of their values ([Zcash test vectors](../../../docs/THIRD_PARTY_NOTICES.md#zcash-test-vectors)).

Copyright (c) 2018-2021 The Electric Coin Company. The files are published under the MIT license or
the Apache License 2.0, at the reader's option, and are used here under the MIT license, whose text
is in [MIT notices](../../../docs/THIRD_PARTY_NOTICES.md#mit-notices) for the
[upstream vectors](https://github.com/zcash/zcash-test-vectors).
