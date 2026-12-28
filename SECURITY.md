# Security policy

[Report a vulnerability](#reporting-a-vulnerability) · [Security model](#security-model) · [Known limits](#known-limitations) · [Audit reports](#security-audit-reports)

## Reporting a vulnerability

[GitHub Issues](https://github.com/hobby-eng/multi-chain-wallet-tools/issues) are public. Describe
the affected tool, edition, version, browser and operating system. Include the source commit or
build fingerprint from the **Release passport**. Explain what you expected and what happened.

Use public test data. Remove recovery phrases, passphrases, keys, personal addresses, wallet
exports and provider credentials from reports, logs and screenshots.

Fixes target the current source. Downloaded files don't update themselves.
[Verify the replacement](docs/GETTING_STARTED.md#verify-the-download) before opening it.

## Security model

Use the least sensitive input that answers your question. If you know the address, look it up
in the Viewer. To check an entire account, transfer a public account key or descriptor to the
Scanner and keep the recovery phrase on the offline computer.

| Tool                                           | Network | What to protect                                                                                    |
| ---------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| [Derivation Tool](#derivation-tool)            | Offline | Recovery phrases, BIP39 passphrases, keys and backups.                                             |
| [Wallet Activity Viewer](#activity-viewer)     | Online  | Address associations, viewing keys and API credentials. A viewing key can reveal private activity. |
| [Wallet Discovery Scanner](#discovery-scanner) | Online  | Recovery candidates, passphrases and the links between addresses in an account.                    |
| [PSBT & Multisig Inspector](#psbt-inspector)   | Offline | Unsigned transactions, cosigner paths, BIP38 keys and passwords.                                   |

## Network access and isolation

The offline tools block external requests. In the two connected tools, a
[data provider](docs/dev/PROVIDERS.md) can see the public identifiers you request, your IP address
and the timing of your queries. A batch can link several accounts. Cardano requests to
`cardano-mainnet.blockfrost-m1.dmtr.host` also carry your [Demeter key](docs/dev/PROVIDERS.md#cardano-access).

### Derivation Tool

Disconnect before you [open a wallet](docs/GETTING_STARTED.md#open-the-tool). Keep the recovery phrase,
passphrase and private exports on a trusted device. The desktop launcher serves the embedded
page to a browser on the same computer. Closing the launcher leaves the tab open. Close it too.

If you use MHFE, check the [limits of the wallet check](docs/derivation-tool/HELP.md#the-wallet-check-and-its-proof)
before choosing a word or enabling Telegram compatibility.

### Activity Viewer

Enter public identifiers or a supported viewing key. Never paste a recovery phrase or spending
key. Input screening cannot distinguish every secret from a permitted value. For example, an
Orchard outgoing viewing key and a spending key can both be 32 bytes.

When Orchard is available, the [lookup frame](docs/dev/ARCHITECTURE.md#activity-viewer)
keeps the viewing key local. The outer page can still see input types, counts, timing and
matching records. A compromised page could imitate the form. Keep [exports](docs/activity-viewer/EXPORT_SCHEMA.md)
private even when they contain only public records.

### Discovery Scanner

Prefer a [public account key or descriptor](docs/discovery-scanner/GUIDE.md#check-public-input).
The isolated frame keeps phrases and viewing keys out of provider requests, but a compromised
computer or extension can read the input. If recovery requires entering a phrase online, use a
dedicated device. Move recovered funds to a new wallet created offline.

The Scanner checks outgoing requests and reports for known secrets. Those checks can miss
unrecognised encodings or fragments spread across fields. Verify the file before opening it.
[Request and export checks](docs/dev/ARCHITECTURE.md#discovery-scanner)

### PSBT Inspector

A decoded transaction can contain misleading amounts, change addresses or signer details.
[Check the payment](docs/psbt-inspector/GUIDE.md#check-a-payment) against your own records.
Offline inspection cannot establish that an input is still unspent. Test a new policy and
its recovery path with a valueless wallet before using it. An unsupported script can lock funds.

Only the [BIP38 panel](docs/psbt-inspector/HELP.md#bip38-keys) needs private keys or passwords.
Use public keys for policies, descriptors and message verification. **Clear tab** cancels a
BIP38 batch and removes its inputs and results.

<details>
<summary>Browser permissions and isolation limits</summary>

When Dash is included, the Viewer and the Scanner's network worker need `connect-src https:`
for nodes discovered at runtime. The fetch policy restricts requests to configured providers, two
quorum hosts and public IPv4 addresses on ports 443 and 1443. It excludes cookies, redirects and
referrers. An allowed IP address alone tells you little about who operates the host.

The build checks worker creation and restrictions. These checks cannot establish which bytes
every dynamic worker will execute. Where the policy grants `wasm-unsafe-eval`, scripts can
compile WebAssembly bytes at runtime.

Open the verified file directly. If you serve it over HTTP, set the response header
`Content-Security-Policy: frame-ancestors 'none'`. A policy in a `meta` tag cannot enforce that
restriction.

[Data flow and trust boundaries](docs/dev/ARCHITECTURE.md#data-flow-and-trust-boundaries)

</details>

## Cryptographic self-tests

Each tool checks known results before enabling the operations they cover. A failed check keeps
those operations locked. Open **Release passport** to identify the failure. The
[self-test list](docs/dev/SELF_TESTS.md) explains what each check covers.

A modified file could also change its own tests. A passing result cannot authenticate the file,
browser extensions or operating system.

## Secret handling and memory

Switching tabs or leaving the window hides revealed secrets in the Derivation Tool and Inspector.
Hidden values can remain in memory. Clearing the page releases results and wipes mutable
buffers where possible. JavaScript strings, browser copies, clipboard history, screenshots,
swap, crash reports and saved exports can retain data.

<details>
<summary>What the WebAssembly modules clear</summary>

The four Rust/WASM modules built here wipe freed allocations. A panic with `panic=abort` skips
Rust destructors. Copies in dependencies and on the stack can survive.

The Dash module clears 128 KiB below the derivation call on normal return. The Derivation Tool
receives a spending key for display. The Scanner keeps only the viewing key inside its vault.
The Zcash module keeps its Orchard spending key in WebAssembly.

</details>

## Known limitations

| Result                           | What to check before relying on it                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| A phrase passes its checksum     | Compare a known address. The passphrase, account or wallet format can still select a different wallet.                                |
| A payment address looks familiar | Compare the entire address on a trusted device. A compromised host can change it after you read it.                                   |
| A provider reports zero          | Check the network, indexed height and coverage flags. An index can lag or omit history. Keep scans within device and provider limits. |
| A state proof verifies           | Check which value and height the proof covers. Separate transaction history may still be incomplete.                                  |

## Build and release integrity

[Verify the download](docs/GETTING_STARTED.md#verify-the-download) against the release and check
where the checksum came from. A compromised download source could replace both the file and
its checksum. To apply an earlier audit to a build, compare the distributed bytes and the source
revision with the evidence in that audit.

<details>
<summary>Build environment and release workflow</summary>

The reproducible build pins the Dockerfile, dependencies and toolchain. The host selects the
Docker daemon and builder. Installation needs network access. The comparison against committed
WebAssembly runs with networking disabled. A local install can also depend on the package
manager already on the machine.

Workflow checks inspect permissions, pinned actions and selected steps. They cannot prove
every condition or execution order. A changed workflow could skip a check or run a privileged
step first. The tag check protects jobs that depend on the browser job succeeding. Jobs can
write branch caches and replace artifacts within a run.

Review the workflows, container and launcher builds together. The
[verification map](docs/dev/VERIFICATION.md) lists checks and upstream vectors. The
[release procedure](docs/dev/RELEASING.md) identifies the artifacts to compare.

</details>

## Accepted RustSec advisories

The [RustSec workflow](.github/workflows/audit.yml) checks each lockfile separately.
The [exception list](tooling/rustsec-accepted.mjs) must match these decisions.

<details>
<summary>dash-shielded-wasm · rust</summary>

### `packages/dash-shielded-wasm/rust/Cargo.lock`

- RUSTSEC-2026-0574, RUSTSEC-2026-0575, RUSTSEC-2026-0576, RUSTSEC-2026-0577, RUSTSEC-2026-0578, RUSTSEC-2026-0579, RUSTSEC-2026-0580, RUSTSEC-2026-0581, RUSTSEC-2026-0582: unsound, `heapless` 0.7.17. Accepted: no build of the Dash Orchard module compiles heapless. Orchard enables reddsa 0.5.2's `serde` feature, which names `frost-rerandomized?/serde`, a weak dependency feature; nothing enables `reddsa/frost`, so Cargo records frost-rerandomized, frost-core, postcard and heapless 0.7 in the lockfile and compiles none of them. Evidence: `cargo tree --target all -e all --all-features -i heapless@0.7.17` prints nothing, and so do the same runs for postcard, frost-core and frost-rerandomized. No 0.7 release fixes these advisories, and postcard 1.2.0 still asks for heapless 0.7.
- RUSTSEC-2023-0089: unmaintained, `atomic-polyfill` 1.0.3. Accepted: informational, and it comes only with heapless 0.7, which no build compiles (`cargo tree … -i atomic-polyfill` prints nothing).

</details>

<details>
<summary>recovery-envelope-wasm · rust</summary>

### `packages/recovery-envelope-wasm/rust/Cargo.lock`

- RUSTSEC-2026-0620: vulnerability, `curve25519-dalek` 4.1.3. Accepted: the advisory affects only the AVX-512 backend on x86_64 (`arch = ["x86_64"]` in the advisory), which curve25519-dalek 4.1.3 compiles only on nightly Rust (`cfg(nightly)`), and the Gordian Envelope module is built only with stable Rust: for `wasm32-unknown-unknown`, and on the host by its tests and Clippy. The fix, curve25519-dalek 5.1.0, is a major version that ed25519-dalek 2.2.0 and x25519-dalek 2.0.1, through which the lockfile holds it, do not take.
- RUSTSEC-2026-0543: unmaintained, `chrono` 0.4.46. Accepted: informational; it comes through dcbor 0.25.2, the latest release.
- RUSTSEC-2024-0436: unmaintained, `paste` 1.0.15. Accepted: informational; paste is a procedural macro, which runs only while the module is built, and it comes through dcbor, bc-tags, bc-envelope and known-values.

</details>

<details>
<summary>dash-shielded-wasm · fuzz</summary>

### `packages/dash-shielded-wasm/fuzz/Cargo.lock`

- RUSTSEC-2026-0574, RUSTSEC-2026-0575, RUSTSEC-2026-0576, RUSTSEC-2026-0577, RUSTSEC-2026-0578, RUSTSEC-2026-0579, RUSTSEC-2026-0580, RUSTSEC-2026-0581, RUSTSEC-2026-0582: unsound, `heapless` 0.7.17. Accepted: the fuzz crate builds the module's code with the module's dependencies, and its build compiles heapless no more than the module's does (`cargo tree --manifest-path packages/dash-shielded-wasm/fuzz/Cargo.toml --target x86_64-unknown-linux-gnu -e normal,build -i heapless` prints nothing).
- RUSTSEC-2023-0089: unmaintained, `atomic-polyfill` 1.0.3. Accepted: informational, and it comes only with heapless 0.7, which the fuzz build does not compile either.

</details>

<details>
<summary>recovery-envelope-wasm · fuzz</summary>

### `packages/recovery-envelope-wasm/fuzz/Cargo.lock`

- RUSTSEC-2026-0620: vulnerability, `curve25519-dalek` 4.1.3. Accepted: the fuzz targets are built with nightly Rust for x86_64, where curve25519-dalek would compile the AVX-512 backend, so `tooling/fuzz-rust.mjs`, the release workflow's runner, builds them with `--cfg curve25519_dalek_backend="serial"`, the serial backend the module runs on wasm32, and no build of this repository compiles the affected backend; a run by hand, to reproduce a crash, passes the same flag in `RUSTFLAGS`, as the target's own comment shows. The fuzz targets ship in no artifact and read only the fuzzer's inputs.
- RUSTSEC-2026-0543: unmaintained, `chrono` 0.4.46. Accepted: informational, as for the module.
- RUSTSEC-2024-0436: unmaintained, `paste` 1.0.15. Accepted: informational, as for the module; it runs only while the targets are built.

</details>

## Security audit reports

The [audit index](docs/audits/README.md) links each version to the reviewed revisions,
findings and follow-up checks. The project has not had an independent human audit by a
cryptography specialist.
