# Upstream attribution

These utilities are an independent integration project. They are not an official Dash product, are
not maintained by Dash Core Group or the Dash Platform maintainers, and no endorsement by those
projects or contributors is implied.

Original integration code in this repository is released under the [MIT License](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/main/LICENSE),
copyright (c) 2026 hobby-eng. That license does not replace or relicense embedded and linked
third-party work; each upstream component retains the license identified in its own distribution
and in this repository's notices.

[Third-party notices](THIRD_PARTY_NOTICES.md) list licences and package versions. See the
[verification records](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/main/docs/dev/VERIFICATION.md#upstream-versions-and-test-vectors) for source pins and
the **Release passport** for the components in a particular build.

## Protocols and visual assets

- **Dash Platform** — protocol specifications, Evo SDK, WASM SDK, proof-verification and Platform
  client implementations: [github.com/dashpay/platform](https://github.com/dashpay/platform)
- **Dash Orchard fork** — Dash-specific Orchard/ZIP-32 cryptographic implementation:
  [github.com/dashpay/orchard](https://github.com/dashpay/orchard)
- **Dash Core** — network definitions and the wider Dash protocol implementation:
  [github.com/dashpay/dash](https://github.com/dashpay/dash)
- **Dash brand mark and palette** — the official “Dash D Circle” asset and the blue, navy, white,
  and cool-neutral visual direction from the official
  [Dash BrandBook](https://www.figma.com/design/cCpB1W2IAmoEGXBbGqGsfD/Dash-BrandBook?node-id=219-108&p=f),
  [Dash Brand Guidelines](https://www.dash.org/brand-guidelines/), and primary
  [Dash documentation](https://docs.dash.org/en/stable/docs/user/marketing.html), © Dash
  (dash.org), used under the Creative Commons Attribution 4.0 license
  ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The pages show the mark recoloured.
  The mark remains the property of its respective owner; use in the Dash-only Community Edition
  identifies the target ecosystem and does not imply endorsement.

## Script and signature libraries

- **BitcoinerLab Miniscript** — TypeScript Miniscript compiler, safety analyzer, and symbolic
  satisfier: [github.com/bitcoinerlab/miniscript](https://github.com/bitcoinerlab/miniscript), MIT
  licensed.
- **btcutil-js** — Bitcoin utilities and BIP-322 verification backed by btcd/btcutil compiled to
  WebAssembly: [github.com/guggero/btcutil-js](https://github.com/guggero/btcutil-js), MIT
  licensed.
- **Noble Ciphers** — audited JavaScript cryptographic primitives; AES-256-ECB is used only by the
  BIP38 compatibility layer:
  [github.com/paulmillr/noble-ciphers](https://github.com/paulmillr/noble-ciphers), MIT licensed.
- **Scure BTC Signer** — audited Bitcoin, Taproot, PSBT, and BIP-327 MuSig2 primitives used for
  inspection, derivation and local Bitcoin BIP322 message signing in the Key Derivation Tool:
  [github.com/paulmillr/scure-btc-signer](https://github.com/paulmillr/scure-btc-signer), MIT
  licensed.

## Recovery formats and test vectors

- **SLIP-39 reference implementation and wordlist** — recovery encoding logic and official vectors
  adapted from Trezor's MIT-licensed
  [`python-shamir-mnemonic`](https://github.com/trezor/python-shamir-mnemonic).
- **Codex32 / BIP93** — checksum and GF(32) interpolation use Andrew Poelstra's CC0
  [`rust-codex32`](https://github.com/apoelstra/rust-codex32) reference implementation and official
  BIP93 vectors.
- **Blockchain Commons SSKR** — grouped secret-sharing and Bytewords/UR transport use the
  BSD-2-Clause-Patent [`bc-sskr-rust`](https://github.com/BlockchainCommons/bc-sskr-rust)
  implementation.
- **Gordian Seed Envelope** — typed envelope encoding, encryption, password/recipient permits, and
  SSKR permits use the BSD-2-Clause-Patent
  [`bc-envelope-rust`](https://github.com/BlockchainCommons/bc-envelope-rust) and
  [`bc-components-rust`](https://github.com/BlockchainCommons/bc-components-rust) modules.
- **uqr** — offline QR matrix encoding uses the MIT-licensed
  [`unjs/uqr`](https://github.com/unjs/uqr) module.
- **Ian Coleman BIP39** — the Seed Diagnostic entropy-detail presentation (word indexes, binary
  groups, and checksum breakdown) is adapted conceptually from the MIT-licensed
  [`iancoleman/bip39`](https://github.com/iancoleman/bip39); all BIP39 validation and entropy
  conversion remain delegated to the pinned `@scure/bip39` implementation.
- **SeedSigner SeedQR** — Standard SeedQR and CompactSeedQR formats and public test vectors:
  [github.com/SeedSigner/seedsigner](https://github.com/SeedSigner/seedsigner), MIT licensed.
- **Zcash Orchard** — the Orchard keys, receivers and viewing key items of Zcash's shielded
  addresses come from the Zcash project's [`orchard`](https://github.com/zcash/orchard) and
  [`zip32`](https://github.com/zcash/zip32) crates, MIT or Apache-2.0 licensed (used under MIT),
  built into a WebAssembly module of their own.
- **Zcash test vectors** — the unit tests of the Sapling keys (ZIP-32), the Orchard keys and the
  unified encodings (ZIP-316) use the published vectors of
  [`zcash/zcash-test-vectors`](https://github.com/zcash/zcash-test-vectors), Copyright (c)
  2018-2021 The Electric Coin Company, MIT or Apache-2.0 licensed (used under MIT); nine of its
  files are kept in `test/fixtures/zcash-test-vectors/`, and the Key Derivation Tool's Zcash
  self-tests include values from them. Those self-tests also include test values of the
  MIT-licensed [`zcash/zcash-swift-wallet-sdk`](https://github.com/zcash/zcash-swift-wallet-sdk)
  and [`zcash/zcash-android-wallet-sdk`](https://github.com/zcash/zcash-android-wallet-sdk), and
  the Orchard tests the address of the public "abandon … art" phrase that the MIT-licensed
  [`zingolabs/zingolib`](https://github.com/zingolabs/zingolib) publishes in its
  `zingo-testvectors` crate.
- **MHFE** — the experimental Memory-Hard Feistel Encryption specification and browser WASM
  implementation are maintained by this project's author in
  [`hobby-eng/mhfe-spec`](https://github.com/hobby-eng/mhfe-spec) and
  [`hobby-eng/mhfe`](https://github.com/hobby-eng/mhfe). The embedded 0.8.0 browser package is MIT
  licensed and pinned by source revision and file SHA-256; its Argon2 builds compile the reference
  C implementation of Argon2 (`P-H-C/phc-winner-argon2`, Apache-2.0 as chosen by MHFE).
- **Paul Miller QR** — zero-dependency offline QR image decoder used for local recovery imports:
  [github.com/paulmillr/qr](https://github.com/paulmillr/qr), MIT OR Apache-2.0 licensed.
