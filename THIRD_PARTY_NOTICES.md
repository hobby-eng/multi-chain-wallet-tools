# Dependency and third-party license report

Initial provenance review: 2026-09-08, using exact package manifests, `pnpm-lock.yaml`, `Cargo.lock`, and locked Cargo metadata. Direct JavaScript versions were reconciled with the current manifest again on 2026-09-12; this does not renew the upstream source or license review. This is dependency provenance information, not legal advice. The upstream license files remain authoritative.

Original project code is licensed under the repository's [MIT License](LICENSE), copyright (c) 2026 hobby-eng. The tables below describe separately licensed third-party components and do not transfer their authorship or trademarks to this project.

## JavaScript production dependencies

| Package                           | Exact version | Source repository                            | License           | Purpose                                                                                                                           |
| --------------------------------- | ------------- | -------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `@bitcoinerlab/miniscript`        | 2.0.1         | `bitcoinerlab/miniscript`                    | MIT               | Local Bitcoin Miniscript parsing, safety analysis, and Script ASM compilation                                                     |
| `bip68`                           | 1.0.4         | `bitcoinjs/bip68`                            | ISC               | Relative-locktime handling used by the Miniscript analyzer                                                                        |
| `@scure/btc-signer`               | 2.5.0         | `paulmillr/scure-btc-signer`                 | MIT               | Local BIP-327 MuSig2 key aggregation, BIP-328 derivation, Taproot output construction, and BIP-373 field definitions              |
| `btcutil-js`                      | 0.5.0         | `guggero/btcutil-js`                         | MIT               | Offline BIP-322 legacy/simple/full/proof-of-funds verification using a btcd-derived Bitcoin Script engine compiled to WebAssembly |
| `micro-packed`                    | 0.12.0        | `paulmillr/micro-packed`                     | MIT               | Binary codecs used by Scure BTC Signer                                                                                            |
| `@noble/curves`                   | 2.5.0         | `paulmillr/noble-curves`                     | MIT               | secp256k1, BIP340/Schnorr utilities; Ed25519, which every connected tool (Dash Community's too) uses to refuse a hex keypair      |
| `@noble/ciphers`                  | 2.5.0         | `paulmillr/noble-ciphers`                    | MIT               | AES-256-ECB primitive used only for BIP38 compatibility; padding is disabled as required by BIP38                                 |
| `@noble/hashes`                   | 2.5.0         | `paulmillr/noble-hashes`                     | MIT               | SHA-2, RIPEMD160, Keccak, byte utilities                                                                                          |
| `@scure/base`                     | 2.5.1         | `paulmillr/scure-base`                       | MIT               | Base58Check, Bech32, Bech32m                                                                                                      |
| `@scure/bip32`                    | 2.5.0         | `paulmillr/scure-bip32`                      | MIT               | BIP32 HD key derivation/serialization                                                                                             |
| `@scure/bip39`                    | 2.5.0         | `paulmillr/scure-bip39`                      | MIT               | BIP39 validation, PBKDF2 seed, English list                                                                                       |
| `@dashevo/evo-sdk`                | 5.1.2         | `dashpay/platform` (`packages/js-evo-sdk`)   | MIT               | Connected Viewer/Recovery facades and trusted DAPI queries                                                                        |
| `@dashevo/wasm-sdk`               | 5.1.2         | `dashpay/platform` (`packages/wasm-sdk`)     | MIT; WASM: below  | Embedded proof-verifying DAPI transport for connected artifacts                                                                   |
| `write-excel-file`                | 4.1.21        | `gitlab.com/catamphetamine/write-excel-file` | MIT               | Local XLSX workbook generation for Activity Viewer exports                                                                        |
| `archiver-node`                   | 9.0.1         | `catamphetamine/node-archiver`               | MIT               | ZIP and TAR streams of the Node.js export of `write-excel-file`; bundled into no page                                             |
| `@isaacs/nonrecursive-glob-match` | 1.1.9         | `isaacs/nonrecursive-glob-match`             | BlueOak-1.0.0     | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `abort-controller`                | 3.0.0         | `mysticatea/abort-controller`                | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `async`                           | 3.2.6         | `caolan/async`                               | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `b4a`                             | 1.9.1         | `holepunchto/b4a`                            | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `balanced-match`                  | 4.0.4         | `juliangruber/balanced-match`                | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `bare-buffer`                     | 3.7.4         | `holepunchto/bare-buffer`                    | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `bare-events`                     | 2.10.3        | `holepunchto/bare-events`                    | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `bare-fs`                         | 4.10.0        | `holepunchto/bare-fs`                        | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `bare-path`                       | 3.1.3         | `holepunchto/bare-path`                      | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `bare-stream`                     | 2.13.4        | `holepunchto/bare-stream`                    | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `bare-url`                        | 2.7.0         | `holepunchto/bare-url`                       | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `base64-js`                       | 1.5.1         | `beatgammit/base64-js`                       | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `brace-expansion`                 | 5.1.6         | `juliangruber/brace-expansion`               | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `buffer`                          | 6.0.3         | `feross/buffer`                              | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `buffer-crc32`                    | 1.0.0         | `brianloveswords/buffer-crc32`               | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `compress-commons`                | 7.0.1         | `archiverjs/node-compress-commons`           | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `crc-32`                          | 1.2.2         | `SheetJS/js-crc32`                           | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `crc32-stream`                    | 7.0.1         | `archiverjs/node-crc32-stream`               | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `event-target-shim`               | 5.0.1         | `mysticatea/event-target-shim`               | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `events`                          | 3.3.0         | `Gozala/events`                              | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `events-universal`                | 1.0.1         | `holepunchto/events-universal`               | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `fast-fifo`                       | 1.3.2         | `mafintosh/fast-fifo`                        | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `ieee754`                         | 1.2.1         | `feross/ieee754`                             | BSD-3-Clause      | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `is-stream`                       | 4.0.1         | `sindresorhus/is-stream`                     | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `minimatch`                       | 11.0.19       | `isaacs/minimatch`                           | BlueOak-1.0.0     | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `normalize-path`                  | 3.0.0         | `jonschlinkert/normalize-path`               | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `process`                         | 0.11.10       | `shtylman/node-process`                      | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `readable-stream`                 | 4.8.0         | `nodejs/readable-stream`                     | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `readdir-glob`                    | 4.0.0         | `Yqnn/node-readdir-glob`                     | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `safe-buffer`                     | 5.2.1         | `feross/safe-buffer`                         | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `streamx`                         | 2.28.1        | `mafintosh/streamx`                          | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `string_decoder`                  | 1.4.0         | `nodejs/string_decoder`                      | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `tar-stream`                      | 3.3.0         | `mafintosh/tar-stream`                       | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `teex`                            | 1.0.1         | `mafintosh/teex`                             | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `text-decoder`                    | 1.2.7         | `holepunchto/text-decoder`                   | Apache-2.0        | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `zip-stream`                      | 7.0.5         | `archiverjs/node-zip-stream`                 | MIT               | In the dependency tree of `archiver-node`; bundled into no page                                                                   |
| `fflate`                          | 0.8.4         | `101arrowz/fflate`                           | MIT               | ZIP files: XLSX exports, and MnemoCode card and word-table files                                                                  |
| `uqr`                             | 0.1.3         | `unjs/uqr`                                   | MIT               | Offline QR matrix encoding for public payment addresses                                                                           |
| `qr`                              | 0.7.2         | `paulmillr/qr`                               | MIT OR Apache-2.0 | Offline QR image decoding for SeedQR and recovery-share imports                                                                   |

The two Dash SDK packages are bundled into both editions of the Wallet Activity Viewer and scan-only Wallet Discovery Scanner, never into either Wallet Key Derivation Tool. Their pnpm integrity pins are `sha512-5IPP4QOJzdOyXEZXjac7iln3ie1yGNll3HqX8Ij+vz3k3apqfQ6O8mnXaL4Ze/HQ7WA+fZojI7w9hYaWIh02Ow==` and `sha512-M7fCefKHDOb/EwTJrYxOeQEB+pGAvlaHUgcKapLFodZ5HU9vgIDM3jBVH3dx3EHkNy2TREZ4EXlVfbRYGG3GNg==`. Copyright notices embedded by Noble/Scure identify Paul Miller and, for Scure BIP32/BIP39, Patricio Palladino. esbuild preserves inline legal comments in the standalone JavaScript.

The MIT provenance for `@dashevo/evo-sdk` and `@dashevo/wasm-sdk` is based explicitly on `dashpay/platform` v5.1.2 at commit `e3e594cec3c711c499b503353fe64d1d5d130ed6` and that repository's root `LICENSE.md`. The published npm package manifests and tarballs omit license metadata, so the upstream tagged source is the authoritative license reference for these two packages.

`@dashevo/wasm-sdk` embeds a WebAssembly module built upstream from Rust: its `wasm_sdk_bg.wasm`, gzip-compressed and base64-encoded in `dist/sdk.compressed.js`, which the connected pages embed. It links the `dashpay/platform` packages of the same release (MIT), more than a hundred crates of crates.io under their own licences (MIT, Apache-2.0, BSD-3-Clause, BSL-1.0, Unicode-3.0, CC0-1.0 and others), crates of seven git checkouts (pinned by the `Cargo.lock` of `dashpay/platform` v5.1.2), and the standard library of Rust 1.98.1 (rustc `48a229ceaefd4985c50990b14116b6d856af0985`, the release that `static.rust-lang.org/dist/channel-rust-1.98.1.toml` names), not that of this project's own Rust. `tooling/dash-wasm-sdk-licenses.mjs` writes the licence texts of its crates by the rules of `tooling/linked-licenses.mjs` (below) to `notices/dash-wasm-sdk-LINKED_LICENSES.txt`, released as `dash-wasm-sdk-LINKED_LICENSES.txt`. The npm package carries no `Cargo.lock`, so the file lists the crates whose source paths the WebAssembly's panic messages name and, since a crate that never panics names none, the dependencies that the `Cargo.toml` of each crates.io crate there names, followed to the end: the normal ones for every target, for `wasm32-unknown-unknown` or for a cfg that only the build's flags could set, the optional ones where the features that these crates.io crates ask of each other turn them on, without proc-macro crates, which are not linked. Where no path names such a dependency's version, the file takes the newest version matching the requirement that crates.io had published when `@dashevo/wasm-sdk` 5.1.2 was (18 December 2026), and that admits the versions the paths name, and marks it as resolved, not read from the lock. The `Cargo.lock` of `dashpay/platform` v5.1.2, from which only the crates and commits of the git checkouts are taken, would give the exact versions of those, the dependencies of the `dashpay/platform` packages and git checkouts, and the features these ask for. Rust 1.98.1's library notices are kept byte for byte as `notices/rust-1.98.1-library-NOTICE.html`, released as `Rust-1.98.1-library-NOTICE.html`. The licence files that a package or a git checkout lacks are kept in `tooling/linked-license-texts/` as their repositories hold them at the commit the package was published from or the lock pins: those of `blst`, `lhash` and four `grovedb` packages, of the git checkouts' crates that no crates.io package of the same commit stands for (`grovedb`, the two `base-sdk` crates, and the forks of `jsonschema` and `serde-wasm-bindgen`; the five `rust-dashcore` crates and the two `rust-bitcoin` ones are CC0-1.0), and the root `LICENSE.md` of `dashpay/platform` v5.1.2. `rs-tenderdash-abci` holds no licence file at its commit: its `abci/Cargo.toml` names Apache-2.0, whose text is taken from the SPDX License List (its README names MIT and links a `LICENSE.md` that is not there). `pnpm check` refuses the file when it was not written from the installed WebAssembly, was changed after the writer ran (a contents line holds the SHA-256 of the rest), misses a crate path that it names, or lacks the licence text of a crate it lists, other than one under CC0-1.0 alone. Only the writer, with the crates, can tell that a crate no path names is missing.

### Licence texts of the bundled npm packages

`write-excel-file` depends on `archiver-node` from 4.1.2 on, for the ZIP stream of its Node.js export, and with it come the 36 packages listed after it in the table. The pages import `write-excel-file/universal`, which reaches none of their modules, so no page bundles them; the table and the licence file list them because both cover every package that the production dependencies reach.

MIT, ISC and BSD-3-Clause ask for the copyright and permission notice to travel with every copy, Apache-2.0 for its text and the NOTICE file a package ships, and the Blue Oak Model License 1.0.0 for its text or a link to it. `tooling/javascript-licenses.mjs` writes the licence texts of every package of the table above, as pnpm installs them, to `notices/JavaScript-LICENSES.txt`, released as `JavaScript-LICENSES.txt`: the production dependencies of `package.json` and of the workspace packages, and every package they depend on in turn. Of a package offered under several licences, MIT is taken where it is one of them. Three packages were published without a licence file. For `@dashevo/evo-sdk` and `@dashevo/wasm-sdk`, the file carries the root `LICENSE.md` named above, kept in `tooling/linked-license-texts/dashpay-platform-e3e594c/`. For `@bitcoinerlab/miniscript`, it carries the copyright notice that the package's own files hold and the MIT License of the SPDX License List: `bitcoinerlab/miniscript` holds no licence file at commit `3dcc489f730d77b7b18e778cfac6a99036ee345d`, from which npm records 2.0.1 was published, and its `package.json` and README name MIT. `pnpm check` refuses the file when it is not what the installed packages give, and a package of the table without its text there.

All four Dash Community Edition headers embed the official “Dash D Circle” SVG, © Dash (dash.org), from the [Dash Brand Guidelines](https://www.dash.org/brand-guidelines/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The pages show it recoloured (`packages/shared-ui/styles/dash-community.css`, with its colour in each theme's `dash-theme-*.css`). Their color and geometric treatment is based on the official [Dash BrandBook](https://www.figma.com/design/cCpB1W2IAmoEGXBbGqGsfD/Dash-BrandBook?node-id=219-108&p=f) and the palette recorded in the primary [Dash documentation](https://docs.dash.org/en/stable/docs/user/marketing.html). Multi-Chain Edition headers do not display the Dash-only mark. Use of the mark and palette identifies the Dash-only Community Edition and does not imply endorsement.

## External runtime services (not bundled dependencies)

The connected Multi-Chain applications use Blockchain.com, BlockCypher, Blockstream.info, and Mempool.space for Bitcoin public-address state or confirmed history; PublicNode for the JSON-RPC state (balance, nonce and chain id) of Ethereum (`ethereum-rpc.publicnode.com`, Sepolia `ethereum-sepolia-rpc.publicnode.com`) and of the other EVM networks: BNB Chain (`bsc-rpc.publicnode.com`), Polygon (`polygon-bor.publicnode.com`), Arbitrum One (`arbitrum-one-rpc.publicnode.com`), OP Mainnet (`optimism-rpc.publicnode.com`), Base (`base-rpc.publicnode.com`), Avalanche C-Chain (`avalanche-c-chain-rpc.publicnode.com`) and Gnosis (`gnosis-rpc.publicnode.com`); HebeBlock's public JSON-RPC endpoint for the state of Ethereum Classic (`etc.etcdesktop.com`); and Blockscout for the confirmed native-asset and internal-transfer history of Ethereum (`eth.blockscout.com`, Sepolia `eth-sepolia.blockscout.com`) and Ethereum Classic (`etc.blockscout.com`, the same Blockscout API v2; on 2026-11-11 it answered without a key and allowed any origin). ethereumclassic.org's list of public Ethereum Classic endpoints, read on 2026-11-11, names HebeBlock for `etc.etcdesktop.com`, and the ETC Desktop site (`etcdesktop.com`) is copyright HebeBlock. Neither page states terms, a privacy policy or a rate limit for the endpoint, and HebeBlock's own site (`hebeblock.com`) could not be read on 2026-11-11, since its TLS certificate does not name that host, so no terms are stated here. What is known: on 2026-11-11 the endpoint answered without a key, allowed any origin (CORS `*`), carried no rate-limit headers and answered a 200-call JSON-RPC batch. It was the one working Ethereum Classic endpoint among those that ethereumclassic.org and the ethereum-lists chain registry list: ETC Cooperative's `etc.rivet.link`, ETC Planets' `rpc.etcplanets.com` and four of ETC-Network.info's six nodes had no DNS record, its two other nodes and TokenPocket's endpoint did not answer within 20 seconds, and Blockscout's own JSON-RPC for Ethereum Classic takes at most 5 calls per batch. The account coins' balances come from one public provider each, mainnet only: Solana from PublicNode's JSON-RPC (`solana-rpc.publicnode.com`; [terms](https://www.publicnode.com/terms), [privacy](https://www.publicnode.com/privacy)); XRP from XRPL Labs' public rippled cluster (`xrplcluster.com`, which states on its page that it is free for non-commercial use under dynamic rate limits and fair use, and links no terms page); Stellar from the Stellar Development Foundation's Horizon (`horizon.stellar.org`; SDF's [terms of service](https://stellar.org/terms-of-service) cover its website and services and do not name Horizon); NEAR from FastNEAR's free RPC (`free.rpc.fastnear.com`; its site links a [privacy policy](https://fastnear.com/privacy) and no terms page); and Tron from TronGrid (`api.trongrid.io`, the TRON network's public API service). No TronGrid terms page could be read on 2026-11-10: its site renders only through script and its documentation refused automated reading, so no terms are stated here. What is known: it answered requests without an API key, its answers carried no rate-limit headers, and the tools send it one request at a time. Cosmos and Injective come from PublicNode's Cosmos SDK REST gateways (`cosmos-rest.publicnode.com`, `injective-rest.publicnode.com`), under the same [terms](https://www.publicnode.com/terms) and [privacy](https://www.publicnode.com/privacy) pages as its JSON-RPC. Hedera comes from Hedera's public mainnet mirror node (`mainnet.mirrornode.hedera.com`). Hedera's [mirror node documentation](https://docs.hedera.com/hedera/core-concepts/mirror-nodes/hedera-mirror-node), read on 2026-11-10, calls the public mainnet mirror node non-production, throttles it to 50 requests a second per IP address and requires no authentication; Hedera Hashgraph's [terms of use](https://hedera.com/terms) cover the Hedera network and sites, and the part of that page that could be read verbatim on 2026-11-10 does not name the mirror node. TON comes from TON Center's API v3 (`toncenter.com`), operated by the Toncenter API team under its [Terms of Use of Toncenter API](https://toncenter.com/toncenter_gtc.pdf) (updated June 1, 2024, read on 2026-11-10). They license reading public blockchain information such as balances and addresses, and forbid excessive requests and getting around the API's request limits. Their §2.1 authorizes use of the services "for your internal business purposes", and their §2.4(i) forbids using the API, its database or its content in a way that would permit their use by anyone other than the licensee's employees or third-party service providers, or enable the API to be used in any location other than the licensee's site, unless Toncenter agreed in writing (read on 2026-11-10). The tools call TON Center from each user's own browser, without a key. TON Center was weighed against TonAPI on 2026-11-11 and kept: its keyless use is documented, while TonAPI's terms (updated 2025-09-12) admit businesses only and require its own API key. TON Center's site links no privacy policy and, on the pages read, states no rate limit for a client without a key; it answered a second request within a second with HTTP 429, so the tools send it one request at a time, 1.1 seconds after the previous answer, and ask a rate-limited request again once. The USDT and USDC balances of the Activity Viewer and the Discovery Scanner come from each network's own provider named above (on Injective its bank module, through the same REST gateway). The Viewer reads their transfer history, where a provider without a key serves it, from Routescan's Etherscan-compatible API (`api.routescan.io`, Ethereum and Avalanche C-Chain; it serves 2 requests a second without a key and asks for the attribution "Powered by Routescan.io APIs", which each history's source shows), Blockscout's API v2 (`explorer.optimism.io` for OP Mainnet, `base.blockscout.com`, `polygon.blockscout.com`, `blockscout.injective.network`; the Base and Polygon instances challenge clients that are not browsers through Cloudflare and answered browsers on 2026-12-13), NearBlocks' API v3 (`api.nearblocks.io`, a community service without warranty that asks for the attribution "Powered by NearBlocks.io APIs" and serves a few requests a minute without a key), and TronGrid, TON Center, the Hedera mirror node, Horizon (which keeps one year of history) and the XRP Ledger cluster for their own networks. Arbitrum One and Solana have no keyless token history and read balances only. Dash queries use DashScan (`pshenmic/dashscan`, API package MIT) for Core L1 state/history, Dash Platform Explorer (`pshenmic/platform-explorer`, API package MIT) for Platform address and Identity history, and Dash Platform DAPI through Evo SDK for proof-verified Platform address, Identity, and encrypted-note state. No external service implementation is copied or bundled into the artifacts; only typed clients and response validators are project code. Service availability, indexing, privacy, and trust limitations are documented in README and SECURITY_AUDIT.

## Rust/WASM direct and official git dependencies

| Package                  | Exact version/revision                                                            | Source repository                              | License             | Purpose                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orchard`                | 0.14.0, tag `dashified-0.14.1`, commit `38ac9c19a2df7bf3eeadc22ab23053e8fd538828` | `dashpay/orchard`                              | MIT OR Apache-2.0   | Official Dash Orchard/ZIP32 key and address logic                                                                                                                                        |
| `zcash_note_encryption`  | 0.4.1, revision `9f7e93d42cef839d02b9d75918117941d453f8cb`                        | `dashpay/zcash_note_encryption`                | MIT OR Apache-2.0   | Locked Orchard transitive dependency                                                                                                                                                     |
| `wasm-bindgen`           | 0.2.130                                                                           | `rustwasm/wasm-bindgen` / crates.io            | MIT OR Apache-2.0   | Browser WASM ABI                                                                                                                                                                         |
| `codex32`                | 0.1.0                                                                             | `apoelstra/rust-codex32` / crates.io           | CC0-1.0             | BIP93 Codex32 checksum, master-seed encoding, and GF(32) share interpolation                                                                                                             |
| `sskr`                   | 0.12.0                                                                            | `BlockchainCommons/bc-sskr-rust`               | BSD-2-Clause-Patent | SSKR shares of Gordian Seed Envelope's SSKR permits; MnemoCode links its own for the SSKR panel                                                                                          |
| `bc-envelope`            | 0.43.0                                                                            | `BlockchainCommons/bc-envelope-rust`           | BSD-2-Clause-Patent | Gordian Seed Envelope encoding, encryption, password/recipient permits, and SSKR permits                                                                                                 |
| `bc-components`          | 0.31.1                                                                            | `BlockchainCommons/bc-components-rust`         | BSD-2-Clause-Patent | X25519 recipient keys, symmetric content keys, SSKR specs, and standard Blockchain Commons key derivation                                                                                |
| `zeroize`                | 1.9.2                                                                             | `RustCrypto/utils` / crates.io                 | MIT OR Apache-2.0   | Rust recovery-boundary secret-buffer clearing                                                                                                                                            |
| `secret-protection-core` | 0.4.1                                                                             | `hobby-eng/secret-protection-core` / crates.io | MIT OR Apache-2.0   | The WebAssembly modules' allocator, which wipes every block they free, so that the copies of a secret that wasm-bindgen and the libraries leave in the module's memory do not stay there |
| `zip32`                  | 0.2.1                                                                             | `zcash/librustzcash` / crates.io               | MIT OR Apache-2.0   | ZIP32 account identifier/types                                                                                                                                                           |
| `orchard` (Zcash)        | 0.16.0, VCS revision `8190e4d9b7e9c0140964e88b71f95276d2b50470`                   | `zcash/orchard` / crates.io                    | MIT OR Apache-2.0   | Zcash Orchard ZIP-32 keys, receivers and viewing key items (use_qsk = false), no proving circuit                                                                                         |
| `zip32` (Zcash)          | 0.3.0, VCS revision `83f2b2726bb81eede83c9bbfd9875225b6c23bff`                    | `zcash/zip32` / crates.io                      | MIT OR Apache-2.0   | ZIP-32 account identifiers of the Zcash Orchard module                                                                                                                                   |
| `hex`                    | 0.4.3                                                                             | `KokaKiwi/rust-hex` / crates.io                | MIT OR Apache-2.0   | Raw boundary serialization                                                                                                                                                               |
| `serde`                  | 1.0.230                                                                           | `serde-rs/serde` / crates.io                   | MIT OR Apache-2.0   | Typed Rust boundary serialization                                                                                                                                                        |
| `serde_json`             | 1.0.157                                                                           | `serde-rs/json` / crates.io                    | MIT OR Apache-2.0   | Escaped JSON boundary encoding and fixture parsing                                                                                                                                       |
| `bech32` (test only)     | 0.12.0                                                                            | `rust-bitcoin/rust-bech32` / crates.io         | MIT                 | Independent Rust display-vector encoding                                                                                                                                                 |
| `rand_core` (test only)  | 0.6.4                                                                             | `rust-random/rand_core` / crates.io            | MIT OR Apache-2.0   | Real encrypted-note scanner round-trip fixture                                                                                                                                           |
| `sha2` (executable)      | 0.11.3                                                                            | `RustCrypto/hashes` / crates.io                | MIT OR Apache-2.0   | SHA-256 check of the page embedded in the executable Key Derivation Tool                                                                                                                 |

The TypeScript SLIP-39 implementation is a project-local port of the current MIT-licensed Trezor `python-shamir-mnemonic` reference implementation and includes its official recovery vectors and 1024-word list. The Codex32 tests use vectors published in BIP93 and the CC0 Rust reference implementation. No Python interpreter or Python package is bundled into a browser artifact or required at runtime.

Zcash's own `orchard` and `zip32` were added for Zcash Orchard: no TypeScript library implements Pallas and Sinsemilla (`@noble/curves` 2.x has no Pasta curves), and Dash's Orchard fork is kept for Dash alone, so that Dash Community holds no Zcash code. They are built into a WebAssembly module of their own, `packages/zcash-orchard-wasm`, without orchard's default features, so without the proving circuit and its halo2 crates; its lock holds no `getrandom`, `halo2_proofs`, `halo2_gadgets` or `tracing`, which `tooling/verify-zcash-orchard-wasm.mjs` checks before every build of it.

The fixed scanner fixture is output from the MIT-licensed official stable `dashpay/platform` v4.1.1 wallet source at commit `69b85c81af8e000e8506edaa13406d1f6274af5a`; no upstream source code is copied into the fixture. The Orchard MIT notice identifies The Electric Coin Company (2020–2025) and Zcash Open Development Lab (2026). wasm-bindgen's MIT notice identifies Alex Crichton (2014). Their upstream distributions also contain Apache-2.0 texts where dual licensed.

## JavaScript build and independent-test dependencies

These packages are not imported by production source except esbuild/TypeScript during the build.

| Package                    | Exact version | Source repository      | License    | Use                                                           |
| -------------------------- | ------------- | ---------------------- | ---------- | ------------------------------------------------------------- |
| `@dashincubator/secp256k1` | 1.7.1-5       | `dashhive/secp256k1`   | MIT        | Dash verification dependency                                  |
| `dashhd`                   | 3.3.3         | `dashhive/dashhd.js`   | MIT        | Independent Dash Core cross-check                             |
| `dashkeys`                 | 1.1.5         | `dashhive/dashkeys.js` | MIT        | DashHD test closure                                           |
| `pdf-lib`                  | 1.17.1        | `Hopding/pdf-lib`      | MIT        | Reading MnemoCode's PDF files in browser tests                |
| `@pdf-lib/upng`            | 1.0.1         | `Hopding/upng`         | MIT        | PNG decoding of MnemoCode cards in a browser test             |
| `ethers`                   | 6.18.0        | `ethers-io/ethers.js`  | MIT        | Independent Ethereum cross-check                              |
| `esbuild`                  | 0.28.2        | `evanw/esbuild`        | MIT        | Browser bundle and CSS minification                           |
| `typescript`               | 7.1.2         | `microsoft/TypeScript` | Apache-2.0 | Static type checking                                          |
| `vitest`                   | 5.1.2         | `vitest-dev/vitest`    | MIT        | JS/TS tests                                                   |
| `@vitest/coverage-v8`      | 5.1.2         | `vitest-dev/vitest`    | MIT        | Coverage of the unit tests (`pnpm test:coverage`)             |
| `playwright`               | 1.66.0        | `microsoft/playwright` | Apache-2.0 | Chromium/Firefox standalone-file and browser-regression tests |
| `vite`                     | 8.4.2         | `vitejs/vite`          | MIT        | Vitest's bundler peer, held by an override (below)            |
| `ws`                       | 8.23.4        | `websockets/ws`        | MIT        | `ethers`' WebSocket client, held by an override (below)       |

`pnpm-workspace.yaml` overrides two transitive packages with these exact versions, each above an advisory of the version they resolved to: `vite` 8.3.1, which Vitest takes as a peer, had six advisories against its development server (among them GHSA-587h-7wmj-h5pm), which `vitest run` does not start; `ws` 8.23.1, which `ethers` 6.18.0 pins exactly, has four advisories that 8.23.4 fixes, GHSA-rx28-c24h-x234 (memory exhaustion through retained buffers), GHSA-w7p6-25gg-jppr (an uncaught exception while parsing frames), GHSA-8862-65x6-997w (decompression that goes on past the payload limit) and GHSA-25qv-j4h4-x525 (quadratic time on many small buffered chunks), and the tests open no WebSocket.

## Complete locked Rust metadata closure

The following is the complete Cargo metadata package set of this project's own WASM modules; the executable Deriver's crates follow in their own section below. The crates of the Dash WASM SDK's WebAssembly, built upstream, are listed in `dash-wasm-sdk-LINKED_LICENSES.txt` (above). Registry packages come from crates.io; the two non-registry git sources are pinned above. Duplicate names represent simultaneously locked major versions.

### MIT OR Apache-2.0 family

```text
aead 0.5.2                      aes 0.8.4
arrayvec 0.7.9                  atomic-polyfill 1.0.3
autocfg 1.5.1                   base16ct 0.2.0
bls12_381 0.8.0                 bumpalo 3.20.4
cbc 0.1.2                       cfg-if 1.0.5
chacha20 0.9.1                  chacha20poly1305 0.10.1
cipher 0.4.4                    cobs 0.3.0
corez 0.1.1                     cpufeatures 0.2.17
critical-section 1.2.0          crypto-common 0.1.7
dash-shielded-wasm 0.2.0
recovery-codex32-wasm 0.2.0
recovery-envelope-wasm 0.2.0
document-features 0.2.12
either 1.19.0                   embedded-io 0.4.0
embedded-io 0.6.1               ff 0.13.1
fpe 0.6.1                       frost-core 3.0.0
frost-rerandomized 3.0.0        group 0.13.0
halo2_poseidon 0.1.0            hash32 0.2.1
heapless 0.7.17                 hex 0.4.3
incrementalmerkletree 0.8.2     inout 0.1.4
itertools 0.14.0                jubjub 0.10.0
lazy_static 1.5.1               libc 0.2.191
litrs 1.1.0                     lock_api 0.4.14
memuse 0.2.2                    num-bigint 0.4.8
num-integer 0.1.47              num-traits 0.2.19
opaque-debug 0.3.1
orchard 0.14.0                  pasta_curves 0.5.2
pin-project-lite 0.2.19         poly1305 0.8.0
postcard 1.2.0                  proc-macro2 1.0.107
quote 1.0.47                    rand 0.8.8
rand_core 0.6.4                 reddsa 0.5.2
rustc_version 0.4.1             rustversion 1.0.23
scopeguard 1.2.0                semver 1.0.28
serde 1.0.230                   serde_core 1.0.230
serde_derive 1.0.230            serdect 0.2.0
sinsemilla 0.1.0               stable_deref_trait 1.2.1
static_assertions 1.1.0         syn 2.0.119
syn 3.0.10                      thiserror 2.0.21
thiserror-impl 2.0.21           typenum 1.20.1
universal-hash 0.5.1            version_check 0.9.5
wasm-bindgen 0.2.130            wasm-bindgen-macro 0.2.130
wasm-bindgen-macro-support 0.2.130
wasm-bindgen-shared 0.2.130     zcash_note_encryption 0.4.1
zcash_spec 0.2.1                zeroize 1.9.2
zeroize_derive 1.5.0            zip32 0.2.1
itoa 1.0.19                     serde_json 1.0.157
```

`bls12_381`, `ff`, `fpe`, `group`, `jubjub`, `memuse`, and `version_check` spell the dual expression as `MIT/Apache-2.0`; the others use `MIT OR Apache-2.0` or its reversed equivalent.

### MIT and other permissive licenses

```text
bech32 0.11.1 / 0.12.0          bitvec 1.1.1                  MIT
blake2b_simd 1.0.5             const-crc32-nostd 1.3.1      MIT
derive-getters 0.5.0           funty 2.0.0                   MIT
generic-array 0.14.7           getrandom 0.2.17             MIT OR Apache-2.0
getset 0.1.7                  MIT
libm 0.2.16                                                    MIT
nonempty 0.11.0                radium 0.7.0                  MIT
spin 0.9.9                     tap 1.0.1                     MIT
tracing 0.1.44                 tracing-core 0.1.37           MIT
wyz 0.5.1                                                     MIT
zmij 1.0.23                                                   MIT
byteorder 1.5.1                                               Unlicense OR MIT
memchr 2.8.4                                                  Unlicense OR MIT
codex32 0.1.0                                                CC0-1.0
constant_time_eq 0.4.2                                        CC0-1.0 OR MIT-0 OR Apache-2.0
subtle 2.6.1                                                  BSD-3-Clause
unicode-ident 1.0.27                                          (MIT OR Apache-2.0) AND Unicode-3.0
visibility 0.1.1                                             Zlib OR MIT OR Apache-2.0
wasi 0.11.1+wasi-snapshot-preview1                           Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT
```

### Additional Blockchain Commons WASM dependency closure

The two new WASM modules add the following exact locked package/version/license entries beyond the closure listed above. Cargo archive SHA-256 values remain authoritative in their checked-in lockfiles.

```text
adler2 2.0.1                                     0BSD OR MIT OR Apache-2.0
android_system_properties 0.1.7                  MIT OR Apache-2.0
argon2 0.5.3                                     MIT OR Apache-2.0
base64ct 1.8.3                                   Apache-2.0 OR MIT
bc-components 0.31.1                             BSD-2-Clause-Patent
bc-crypto 0.14.0                                 BSD-2-Clause-Patent
bc-envelope 0.43.0                               BSD-2-Clause-Patent
bc-rand 0.5.0                                    BSD-2-Clause-Patent
bc-shamir 0.13.0                                 BSD-2-Clause-Patent
bc-tags 0.12.0                                   BSD-2-Clause-Patent
bc-ur 0.19.2                                     BSD-2-Clause-Patent
bitcoin-consensus-encoding 1.3.0                 CC0-1.0
bitcoin-internals 0.7.0                          CC0-1.0
bitcoin-io 0.1.101                               CC0-1.0
bitcoin-private 0.1.0                            CC0-1.0
bitcoin_hashes 0.12.0                            CC0-1.0
bitcoin_hashes 0.14.101                          CC0-1.0
blake2 0.10.6                                    MIT OR Apache-2.0
block-buffer 0.10.4                              MIT OR Apache-2.0
bytes 1.12.2                                     MIT
cc 1.14.0                                        MIT OR Apache-2.0
chrono 0.4.46                                    MIT OR Apache-2.0
const-oid 0.9.6                                  Apache-2.0 OR MIT
core-foundation-sys 0.8.7                        MIT OR Apache-2.0
crc 3.4.0                                        MIT OR Apache-2.0
crc-catalog 2.5.0                                MIT OR Apache-2.0
crc32fast 1.5.6                                  MIT OR Apache-2.0
crunchy 0.2.4                                    MIT
curve25519-dalek 4.1.3                           BSD-3-Clause
curve25519-dalek-derive 0.1.1                    MIT/Apache-2.0
dcbor 0.25.2                                     BSD-2-Clause-Patent
der 0.7.10                                       Apache-2.0 OR MIT
digest 0.10.7                                    MIT OR Apache-2.0
displaydoc 0.2.7                                 MIT OR Apache-2.0
ed25519 2.2.3                                    Apache-2.0 OR MIT
ed25519-dalek 2.2.0                              BSD-3-Clause
fiat-crypto 0.2.9                                MIT OR Apache-2.0 OR BSD-1-Clause
find-msvc-tools 0.1.18                           MIT OR Apache-2.0
form_urlencoded 1.2.3                            MIT OR Apache-2.0
futures-core 0.3.34                              MIT OR Apache-2.0
futures-task 0.3.34                              MIT OR Apache-2.0
futures-util 0.3.34                              MIT OR Apache-2.0
getrandom 0.3.4                                  MIT OR Apache-2.0
half 2.7.1                                       MIT OR Apache-2.0
hex-conservative 0.2.3                           CC0-1.0
hex-conservative 1.3.0                           CC0-1.0
hkdf 0.12.4                                      MIT OR Apache-2.0
hmac 0.12.1                                      MIT OR Apache-2.0
iana-time-zone 0.1.65                            MIT OR Apache-2.0
iana-time-zone-haiku 0.1.2                       MIT OR Apache-2.0
icu_collections 2.4.0                            Unicode-3.0
icu_locale_core 2.4.0                            Unicode-3.0
icu_normalizer 2.4.0                             Unicode-3.0
icu_normalizer_data 2.4.0                        Unicode-3.0
icu_properties 2.4.0                             Unicode-3.0
icu_properties_data 2.4.0                        Unicode-3.0
icu_provider 2.4.0                               Unicode-3.0
idna 1.1.0                                       MIT OR Apache-2.0
idna_adapter 1.2.2                               Apache-2.0 OR MIT
js-sys 0.3.107                                   MIT OR Apache-2.0
known-values 0.15.5                              BSD-2-Clause-Patent
litemap 0.8.3                                    Unicode-3.0
log 0.4.35                                       MIT OR Apache-2.0
minicbor 0.19.1                                  BlueOak-1.0.0
minicbor-derive 0.13.0                           BlueOak-1.0.0
miniz_oxide 0.8.9                                MIT OR Zlib OR Apache-2.0
password-hash 0.5.0                              MIT OR Apache-2.0
paste 1.0.15                                     MIT OR Apache-2.0
pbkdf2 0.12.2                                    MIT OR Apache-2.0
percent-encoding 2.3.2                           MIT OR Apache-2.0
phf 0.11.3                                       MIT
phf_generator 0.11.3                             MIT
phf_macros 0.11.3                                MIT
phf_shared 0.11.3                                MIT
pkcs8 0.10.2                                     Apache-2.0 OR MIT
potential_utf 0.1.6                              Unicode-3.0
ppv-lite86 0.2.21                                MIT OR Apache-2.0
r-efi 5.3.0                                      MIT OR Apache-2.0 OR LGPL-2.1-or-later
rand 0.9.5                                       MIT OR Apache-2.0
rand_chacha 0.9.0                                MIT OR Apache-2.0
rand_core 0.9.5                                  MIT OR Apache-2.0
rand_xoshiro 0.6.0                               MIT OR Apache-2.0
rand_xoshiro 0.7.0                               MIT OR Apache-2.0
salsa20 0.10.2                                   MIT OR Apache-2.0
scrypt 0.11.0                                    MIT OR Apache-2.0
secp256k1 0.31.1                                 CC0-1.0
secp256k1-sys 0.11.0                             CC0-1.0
serde_json 1.0.157                               MIT OR Apache-2.0
sha2 0.10.9                                      MIT OR Apache-2.0
shlex 2.0.1                                      MIT OR Apache-2.0
signature 2.2.0                                  Apache-2.0 OR MIT
siphasher 1.0.5                                  MIT OR Apache-2.0
slab 0.4.12                                      MIT
smallvec 1.16.6                                  MIT OR Apache-2.0
spki 0.7.3                                       Apache-2.0 OR MIT
sskr 0.12.0                                      BSD-2-Clause-Patent
syn 1.0.109                                      MIT OR Apache-2.0
syn 3.0.10                                       MIT OR Apache-2.0
synstructure 0.14.0                              MIT
tinystr 0.8.5                                    Unicode-3.0
tinyvec 1.13.3                                   Zlib OR Apache-2.0 OR MIT
unicode-normalization 0.1.26                     MIT OR Apache-2.0
ur 0.4.1                                         MIT
url 2.5.9                                        MIT OR Apache-2.0
utf8_iter 1.1.0                                  Apache-2.0 OR MIT
utf_types 1.0.0                                  Apache-2.0 OR MIT
wasip2 1.0.4+wasi-0.2.12                         Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT
windows-core 0.62.2                              MIT OR Apache-2.0
windows-implement 0.60.2                         MIT OR Apache-2.0
windows-interface 0.59.3                         MIT OR Apache-2.0
windows-link 0.2.1                               MIT OR Apache-2.0
windows-result 0.4.1                             MIT OR Apache-2.0
windows-strings 0.5.1                            MIT OR Apache-2.0
wit-bindgen 0.57.1                               Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT
writeable 0.6.4                                  Unicode-3.0
x25519-dalek 2.0.1                               BSD-3-Clause
yoke 0.8.4                                       Unicode-3.0
yoke-derive 0.8.4                                Unicode-3.0
zerocopy 0.8.66                                  BSD-2-Clause OR Apache-2.0 OR MIT
zerocopy-derive 0.8.66                           BSD-2-Clause OR Apache-2.0 OR MIT
zerofrom 0.1.8                                   Unicode-3.0
zerofrom-derive 0.1.8                            Unicode-3.0
zerotrie 0.2.5                                   Unicode-3.0
zerovec 0.11.9                                   Unicode-3.0
zerovec-derive 0.11.7                            Unicode-3.0
```

### Zcash Orchard WASM dependency closure

The Zcash Orchard module (`packages/zcash-orchard-wasm`) adds the following exact locked package/version/license entries beyond the closures listed above. Cargo archive SHA-256 values remain authoritative in its checked-in lockfile.

```text
zcash-orchard-wasm 0.2.0                         MIT
addchain 0.3.1                                   MIT OR Apache-2.0
aead 0.6.1                                       MIT OR Apache-2.0
aes 0.9.4                                        MIT OR Apache-2.0
arrayvec 0.7.9                                   MIT OR Apache-2.0
block-buffer 0.12.2                              MIT OR Apache-2.0
bls12_381 0.9.2                                  MIT/Apache-2.0
cbc 0.2.1                                        MIT OR Apache-2.0
chacha20 0.10.2                                  MIT OR Apache-2.0
chacha20poly1305 0.11.0                          Apache-2.0 OR MIT
cipher 0.5.2                                     MIT OR Apache-2.0
cmov 0.5.4                                       Apache-2.0 OR MIT
cpubits 0.1.1                                    MIT OR Apache-2.0
cpufeatures 0.3.2                                MIT OR Apache-2.0
crypto-common 0.2.2                              MIT OR Apache-2.0
ctutils 0.4.9                                    Apache-2.0 OR MIT
ff 0.14.0                                        MIT/Apache-2.0
ff_derive 0.14.0                                 MIT/Apache-2.0
fpe 0.7.0                                        MIT OR Apache-2.0
group 0.14.0                                     MIT/Apache-2.0
halo2_poseidon 0.2.1                             MIT OR Apache-2.0
hybrid-array 0.4.16                              MIT OR Apache-2.0
incrementalmerkletree 0.9.2                      MIT OR Apache-2.0
inout 0.2.6                                      MIT OR Apache-2.0
itoa 1.0.19                                      MIT OR Apache-2.0
jubjub 0.11.1                                    MIT/Apache-2.0
libc 0.2.191                                     MIT OR Apache-2.0
num-bigint 0.5.1                                 MIT OR Apache-2.0
orchard 0.16.0                                   MIT OR Apache-2.0
pasta_curves 0.6.4                               MIT OR Apache-2.0
poly1305 0.9.1                                   Apache-2.0 OR MIT
rand 0.10.5                                      MIT OR Apache-2.0
rand_core 0.10.1                                 MIT OR Apache-2.0
reddsa 0.6.1                                     MIT OR Apache-2.0
sinsemilla 0.2.1                                 MIT OR Apache-2.0
syn 3.0.10                                       MIT OR Apache-2.0
unicode-ident 1.0.27                             (MIT OR Apache-2.0) AND Unicode-3.0
universal-hash 0.6.1                             MIT OR Apache-2.0
zcash_note_encryption 0.5.1                      MIT OR Apache-2.0
zeroize 1.9.2                                    Apache-2.0 OR MIT
zip32 0.3.0                                      MIT OR Apache-2.0
```

### Executable Key Derivation Tool

The executable versions of the Deriver compile exactly the crates of `apps/key-derivation/launcher/Cargo.lock`, all licensed MIT OR Apache-2.0:

```text
block-buffer 0.12.2             cfg-if 1.0.5                  cpufeatures 0.3.2
crypto-common 0.2.2             digest 0.11.3                 hybrid-array 0.4.16
libc 0.2.191                    sha2 0.11.3                   typenum 1.20.1
```

Each executable also contains the Rust standard library of the pinned toolchain, licensed MIT OR Apache-2.0; its version is given under [the licence texts of the linked Rust crates](#licence-texts-of-the-linked-rust-crates) below, and its notices are released as `Rust-library-NOTICE.html`. The Linux and Windows executables are linked in `Dockerfile.launchers` with the GNU toolchains of its pinned Ubuntu snapshot (`gcc-aarch64-linux-gnu`, MinGW-w64 `gcc-mingw-w64-x86-64`), the macOS executables with Apple's toolchain on the release runner.

## Reproduced notices for Recovery and QR components

These notices accompany the standalone binary HTML distributions. The release bundler copies this file and `ATTRIBUTION.md` beside every artifact and includes both files in `SHA256SUMS`.

### Blockchain Commons BSD-2-Clause-Patent notice

This notice applies to the bundled `sskr`, `bc-envelope`, `bc-components`, and the Blockchain Commons transitive crates listed above.

```text
Copyright © 2023 Blockchain Commons, LLC

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    1. Redistributions of source code must retain the above copyright notice,
    this list of conditions and the following disclaimer.

    2. Redistributions in binary form must reproduce the above copyright notice,
    this list of conditions and the following disclaimer in the documentation
    and/or other materials provided with the distribution.

Subject to the terms and conditions of this license, each copyright holder and
contributor hereby grants to those receiving rights under this license a
perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable
(except for failure to satisfy the conditions of this license) patent license to
make, have made, use, offer to sell, sell, import, and otherwise transfer this
software, where such license applies only to those patent claims, already
acquired or hereafter acquired, licensable by such copyright holder or
contributor that are necessarily infringed by:

    (a) their Contribution(s) (the licensed copyrights of copyright holders and
    non-copyrightable additions of contributors, in source or binary form)
    alone; or

    (b) combination of their Contribution(s) with the work of authorship to
    which such Contribution(s) was added by such copyright holder or
    contributor, if, at the time the Contribution is added, such addition causes
    such combination to be necessarily infringed. The patent license shall not
    apply to any other combinations which include the Contribution.

Except as expressly stated above, no rights or licenses from any copyright
holder or contributor is granted under this license, whether expressly, by
implication, estoppel or otherwise.

DISCLAIMER

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDERS OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR
TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### Licence texts of the linked Rust crates

MIT, the BSD licences and Blue Oak ask for their copyright and permission texts to travel with the binary. `tooling/linked-licenses.mjs` writes the licence texts of every crate that each of this project's Rust products links, read from the crates' own sources: the crates that `cargo metadata` gives for the product's targets through normal dependencies, procedural macros left out. Of a crate offered under several licences, MIT is taken where it is one of them; a crate under CC0-1.0 is only listed. Four crates were published without their licence files (`blake2b_simd`, `frost-core`, `frost-rerandomized`, and `halo2_poseidon` in its versions 0.1.0 and 0.2.1), and six in the Dash WASM SDK's WebAssembly (below); their texts are kept in `tooling/linked-license-texts/` as they are at the commit each package was published from.

- Gordian Envelope WebAssembly: `packages/recovery-envelope-wasm/LINKED_LICENSES.txt`, released as `recovery-envelope-wasm-LINKED_LICENSES.txt`.
- Codex32 WebAssembly: `packages/recovery-codex32-wasm/LINKED_LICENSES.txt`, released as `recovery-codex32-wasm-LINKED_LICENSES.txt`.
- Dash Shielded WebAssembly: `packages/dash-shielded-wasm/LINKED_LICENSES.txt`, released as `dash-shielded-wasm-LINKED_LICENSES.txt`.
- Zcash Orchard WebAssembly: `packages/zcash-orchard-wasm/LINKED_LICENSES.txt`, released as `zcash-orchard-wasm-LINKED_LICENSES.txt`.
- Executable Key Derivation Tool, for the crates of its five platforms: `apps/key-derivation/launcher/LINKED_LICENSES.txt`, released as `key-derivation-launcher-LINKED_LICENSES.txt`.
- Dash WASM SDK WebAssembly, built upstream and embedded in the connected pages: `dash-wasm-sdk-LINKED_LICENSES.txt` (above), by the same rules from the crates' crates.io packages; `blake3` and `tonic-web-wasm-client` name their licence files with an underscore, `tonic-prost` 0.14.6 takes the `LICENSE` of the `tonic` package of the same commit, and `blst`, `lhash` and four `grovedb` packages take the licence files of their repositories.

Each of these products, and the MnemoCode WebAssembly too, also links the Rust standard library of Rust 1.100.1. Its own notices, which the toolchain writes for binaries that link it, are kept byte for byte as `notices/rust-1.100.1-library-NOTICE.html`, released as `Rust-library-NOTICE.html`. The MHFE WebAssembly, built in its own project, links that of Rust 1.99.1, whose notices are kept as `notices/rust-1.99.1-library-NOTICE.html`, released as `Rust-1.99.1-library-NOTICE.html`, and the Dash WASM SDK's WebAssembly that of Rust 1.98.1 (above).

`pnpm check` refuses a file written from another `Cargo.lock`, or a library notice of another Rust; `pnpm check:licenses` writes every file again offline and compares it. The MHFE WebAssembly's crates are in `MHFE-THIRD_PARTY_NOTICES.md`, and MnemoCode's, the SSKR panel's among them, in `MnemoCode-THIRD_PARTY_NOTICES.md`.

### MIT notices

The following Recovery and QR sources, the Zcash test vectors and wallet SDK test values that the unit tests read and the Zcash self-tests embed, and the excerpt of Blockfrost's OpenAPI document that the Cardano reader's tests read, are distributed or adapted under the MIT License. The common MIT terms below apply to every listed copyright notice:

```text
Copyright 2019 SatoshiLabs
python-shamir-mnemonic — SLIP-39 reference implementation, wordlist, and vectors

Copyright (c) 2021 SeedSigner
SeedSigner — SeedQR specification and vectors

Copyright (c) 2026 Sergei Semenov
MHFE 0.8.0 — browser package (runtime, worker, WebAssembly and module classes)
(its Emscripten, musl and wasm-bindgen notices, the licences of the Rust crates in its WebAssembly, and
the EFF large wordlist by the Electronic Frontier Foundation, CC BY 4.0, built into that WebAssembly,
are in `packages/recovery-mhfe-wasm/notices/THIRD_PARTY_NOTICES.md`, released as
`MHFE-THIRD_PARTY_NOTICES.md`)

Copyright (c) Project Nayuki
Copyright (c) 2023 Anthony Fu <https://github.com/antfu>
uqr — QR encoder

Copyright (c) 2023 Paul Miller (https://paulmillr.com)
qr — QR decoder; distributed here under its MIT option

Copyright (c) 2018-2021 The Electric Coin Company
zcash-test-vectors — Sapling, Orchard, ZIP-32 and ZIP-316 test vectors
(test/fixtures/zcash-test-vectors, values in the Sapling unit tests, the Zcash Orchard module's
tests, and values in the Zcash self-tests of the Key Derivation Tool); used here under its MIT
option

Copyright (c) 2020 Zcash
zcash-swift-wallet-sdk — the unified full viewing key and the zxviews key of its test seed
(commit 01eb750bae6b108f134a4d56d6ccfafd45bad967), in the Sapling unit tests, the Zcash Orchard
module's tests and the Zcash Sapling full self-test

Copyright (c) 2017-2024 Electric Coin Company
zcash-android-wallet-sdk — the unified address of its test phrase (commit
1aaf2c4cca83a8a64cf3b8ccb714437e0155b4c8), in the Sapling unit tests, the Zcash Orchard module's
tests and the Zcash Sapling full self-test

zingo-testvectors 0.0.1 (crates.io, from zingolabs/zingolib at commit
e80c6668df1c0d50940ff5804eceba502541a803), MIT licensed by its authors, Zingolabs, whose manifest
states no copyright line — the Orchard receiver of its regtest unified address of the public
"abandon" x 23 "art" phrase (REG_O_ADDR_FROM_ABANDONART), in the Zcash Orchard module's Rust tests

Copyright (c) 2021 blockfrost.io
blockfrost/openapi — an excerpt of its OpenAPI document (commit
1d4d5d8bac8f0c641eea5c6f7b1f3fbbed8d1505) and values of its examples, in the Cardano reader's
test fixtures

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Codex32

`codex32` 0.1.0 and its BIP93 vectors are dedicated under CC0-1.0. CC0 does not require preservation of a copyright notice; the source and license identifier remain recorded here and in `ATTRIBUTION.md` for provenance.

### Go code in the btcutil-js WebAssembly

`btcutil-js` (MIT) carries `btcutil.wasm`, which its author builds with Go 1.26.10 from the wrapper in `guggero/btcutil-js`, and the Go runtime glue `wasm_exec.js` of the same Go release in `index.js`. The build information inside the module names the Go modules compiled into it; the btcd modules marked as forked come from `guggero/btcd` at commit `b24ef08df461`, which the wrapper's `go.mod` puts in their place. The pages that embed btcutil (Bitcoin message verification and signing) carry this code. Each licence text below is the module's own at that version, from `proxy.golang.org`, and the Go standard library's from Go 1.26.10.

```text
Go standard library and runtime, go1.26.10                     BSD-3-Clause
golang.org/x/crypto v0.58.0                                     BSD-3-Clause
golang.org/x/sys v0.49.0                                        BSD-3-Clause
github.com/btcsuite/btcd: bip322, btcec/v2, chaincfg/v2,        ISC
  descriptors, psbt/v2, silentpayments, txscript/v2
  and wire/v2 (forked, b24ef08df461); address/v2
  v2.0.0 and chainhash/v2 v2.0.0
github.com/btcsuite/btcd/btcutil/v2 (forked, b24ef08df461)    ISC
github.com/btcsuite/btclog v1.0.0                               ISC
github.com/decred/dcrd/crypto/blake256 v1.1.0                   ISC
github.com/decred/dcrd/dcrec/secp256k1/v4 v4.4.1                ISC
github.com/aead/siphash v1.0.1                                  MIT
github.com/kkdai/bstream v1.0.0                                 MIT
```

The Go standard library, golang.org/x/crypto and golang.org/x/sys, one text:

```text
Copyright 2009 The Go Authors.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of Google LLC nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

btcd, every module named above but btcutil/v2:

```text
ISC License

Copyright (c) 2013-2025 The btcsuite developers
Copyright (c) 2015-2016 The Decred developers

Permission to use, copy, modify, and distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

btcutil/v2, which has a licence file of its own:

```text
ISC License

Copyright (c) 2013-2017 The btcsuite developers
Copyright (c) 2016-2017 The Lightning Network Developers

Permission to use, copy, modify, and distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

btclog:

```text
ISC License

Copyright (c) 2013-2014 Conformal Systems LLC.

Permission to use, copy, modify, and distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

dcrd's blake256 and secp256k1, one text:

```text
ISC License

Copyright (c) 2013-2017 The btcsuite developers
Copyright (c) 2015-2024 The Decred developers
Copyright (c) 2017 The Lightning Network Developers

Permission to use, copy, modify, and distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

siphash:

```text
The MIT License (MIT)

Copyright (c) 2016 Andreas Auernhammer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

bstream:

```text
The MIT License (MIT)

Copyright (c) 2015 Evan Lin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Lock and artifact policy

- `package.json` uses exact dependency versions; pnpm's lockfile pins the npm closure and integrity hashes.
- `Cargo.toml` uses exact registry versions and one exact audited Orchard tag; `Cargo.lock` pins all transitive versions and git commits.
- Every supported build validates SHA-512 integrity entries for the complete pnpm package closure, SHA-256 checksums for every crates.io package, and full commit pins for Cargo git sources before compiling.
- Exact GitHub revisions are recorded for Orchard, note encryption, rust-codex32, the SLIP-39 reference, SeedSigner SeedQR, MnemoCode (whose WebAssembly holds the SSKR code), MHFE 0.8.0, Gordian Envelope, bc-components, and Zcash's orchard 0.16.0 (`8190e4d9b7e9c0140964e88b71f95276d2b50470`) and zip32 0.3.0 (`83f2b2726bb81eede83c9bbfd9875225b6c23bff`), the commits their crates.io packages were published from. If GitHub is reachable, a differing revision fails the build. If it is unavailable, the build prints a conspicuous warning while the mandatory local/package-manager hash checks still apply. The registry-published `blahaj` source is bound by its Cargo SHA-256 checksum.
- The verification record also carries SHA-256 hashes for the local SeedQR, MnemoCode, MHFE, SLIP-39, Codex32, SSKR, Gordian Seed Envelope, Zcash Orchard key, QR rendering, and QR decoding sources. The vendored MHFE package files are checked against the package's `modules.json`, whose own SHA-256 is pinned, before every supported build. The package's Argon2 builds contain the reference C implementation of Argon2 (`P-H-C/phc-winner-argon2`, commit `f57e61e19229e23c4445b85494dbf7c07de721cb`), which is dual licensed CC0-1.0 or Apache-2.0; MHFE uses it under Apache-2.0, whose text is in `packages/recovery-mhfe-wasm/LICENSE-ARGON2`, released as `MHFE-LICENSE-ARGON2`.
- `apps/key-derivation/src/index.html` contains a human-readable embedded production-dependency notice so the standalone artifact retains provenance when copied alone.
- `apps/activity-viewer/src/index.html` identifies its embedded Evo SDK/Orchard versions and online security boundary; the current Bitcoin, EVM network, account coin, and Dash runtime providers are documented in its application README and the root security audit.
- `apps/discovery-scanner/src/index.html` identifies its embedded Evo SDK/Orchard versions and mnemonic-bearing online boundary; its current Bitcoin, EVM network, account coin, and Dash providers are documented in its application README and the root security audit.
- `apps/psbt-inspector/src/index.html` identifies its embedded BitcoinerLab Miniscript compiler/analyzer and Scure BTC Signer MuSig2 inspection dependency. The pinned dependency remains unmodified; the standalone esbuild bundle may tree-shake signing APIs that this inspect/derive-only application does not import.
- Every flat release carries the licence and notice files this report names (MHFE's, MnemoCode's, the licence texts of the linked Rust crates and of the bundled npm packages, and the Rust library notices), byte for byte and under the release names given with them, next to this file. `tooling/release-legal-documents.mjs` lists them, and the release scripts check each copy against its package file.
- Original project code is licensed under MIT as declared in the root `LICENSE` and `package.json`. Third-party components retain the licenses and notices listed above.

## Unicode data

The Deriver's NFKD tables (`packages/crypto-core/src/unicode-nfkd-data.ts`), embedded in every page that derives a BIP39 seed, are generated from the Unicode Character Database 18.0.0 (`UnicodeData.txt`); the unit test reads Unicode 18.0.0's `NormalizationTest.txt`. Both files are kept, compressed, in `test/fixtures/unicode18/`. © 2026 Unicode®, Inc., distributed under the Unicode License v3: https://www.unicode.org/license.txt.

## Zcash test vectors

The unit tests of Zcash's Sapling keys, rows and unified encodings (`packages/coin-protocols/tests/zip32-sapling.test.ts`, `zcash-shielded.test.ts`, `zcash-unified.test.ts`), and the Rust tests and the verifier of the Zcash Orchard module (`packages/zcash-orchard-wasm/rust/tests/vectors.rs`, `tooling/verify-zcash-orchard-wasm.mjs`), use the published vectors of `zcash/zcash-test-vectors` at commit `78321beacb0e0477e33cd002b56585a107c2708c`; nine of its files are kept byte for byte in `test/fixtures/zcash-test-vectors/`. The Zcash self-tests of the Key Derivation Tool include values copied from those files: the startup self-test of every build with Zcash (`packages/verification/src/derivation-self-test-zcash.ts`) and the full self-test (`apps/key-derivation/src/workers/zcash-sapling-key-self-test.ts`), so these values are part of those artifacts. Copyright (c) 2018-2021 The Electric Coin Company, under the MIT license or the Apache License 2.0; used here under the MIT license (MIT notices above).

The Sapling unit tests and the full self-test also include values that the tests of two Zcash wallet SDKs give: the unified full viewing key and the zxviews key of the test seed of `zcash/zcash-swift-wallet-sdk` (commit `01eb750bae6b108f134a4d56d6ccfafd45bad967`), and the unified address of the test phrase of `zcash/zcash-android-wallet-sdk` (commit `1aaf2c4cca83a8a64cf3b8ccb714437e0155b4c8`). Both are MIT licensed (MIT notices above). The Zcash Orchard module's tests compare the Orchard items of the same two values, and its Rust tests also the Orchard receiver of Zingo's regtest unified address of the public "abandon" x 23 "art" phrase (`REG_O_ADDR_FROM_ABANDONART` of `zingo-testvectors` 0.0.1 on crates.io, from `zingolabs/zingolib` at commit `e80c6668df1c0d50940ff5804eceba502541a803`), MIT licensed (MIT notices above).

## Blockfrost OpenAPI excerpt

The Cardano reader's unit tests and its live check (`apps/activity-viewer/scripts/smoke-cardano-demeter.mjs`) check the answers of Demeter's Blockfrost-compatible API against an excerpt of Blockfrost's OpenAPI document: `openapi.json` of `blockfrost/openapi` at commit `1d4d5d8bac8f0c641eea5c6f7b1f3fbbed8d1505` (version 0.1.93, SHA-256 `64e4bd641e9da8959fa36f67c18c25d9ad03c1ac7dce116b36303425f0166011`). `tooling/blockfrost-openapi-excerpt.mjs` writes the excerpt, `packages/public-data-providers/tests/fixtures/blockfrost/openapi-excerpt.json`, from that file and refuses a file of other bytes: eleven GET paths, their parameters and their answers' schemas, without the document's examples and servers. The Cardano reader (`packages/public-data-providers/src/cardano/blockfrost.ts`) reads all eleven: `/blocks/latest`, `/accounts/{stake_address}`, `/accounts/{stake_address}/addresses`, `/accounts/{stake_address}/addresses/assets`, `/accounts/{stake_address}/addresses/total`, `/accounts/{stake_address}/utxos`, `/addresses/{address}`, `/addresses/{address}/total`, and for the Activity Viewer's Cardano transaction history `/addresses/{address}/transactions`, `/txs/{hash}` and `/txs/{hash}/utxos`. The fixtures beside the excerpt hold values of the document's examples, and the transaction fixtures synthetic hashes and amounts. No page holds the excerpt or the fixtures. Copyright (c) 2021 blockfrost.io, under the MIT License (MIT notices above).

The reader reads Demeter's Cardano mainnet endpoint of the Blockfrost-compatible API (`cardano-mainnet.blockfrost-m1.dmtr.host`), which answers only requests that carry a key of a Demeter account's port; Demeter's documentation of that API is https://demeter.run/docs/blockfrost, and its free tier is described at https://demeter.run/free-tier. The use of the key is under the person's own agreement with Demeter.

## MnemoCode

MnemoCode reaches the pages as its own WebAssembly, one file for each page, vendored under `packages/recovery-mnemocode-wasm/generated/`. The Key Derivation Tool's file embeds the DejaVu Sans font subset, the Natural Earth world map and the card artwork that MnemoCode draws its cards and sheets with, and the number, name and colour of DMC's threads for its cross-stitch patterns, from `makebead/craft-color-codes` under CC BY 4.0. MnemoCode is licensed MIT OR Apache-2.0, at the recipient's option, and so is its SSKR engine's own code: its licence texts are `packages/recovery-mnemocode-wasm/LICENSE-MIT` and `packages/recovery-mnemocode-wasm/LICENSE-APACHE`, released as `MnemoCode-LICENSE-MIT` and `MnemoCode-LICENSE-APACHE`, and its notice is `packages/recovery-mnemocode-wasm/NOTICE`, released as `MnemoCode-NOTICE`. Its third-party notices, `packages/recovery-mnemocode-wasm/THIRD_PARTY_NOTICES.md`, released as `MnemoCode-THIRD_PARTY_NOTICES.md`, give the font's licence, the origin of the map and of the twelve card images with the SHA-256 of each image, the attribution of the DMC thread colours, and the licence texts of every Rust crate the WebAssembly links.
