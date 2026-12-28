# Security model and limits

[Report a problem](../SECURITY.md) · [Data flow](ARCHITECTURE.md) · [Audit reports](audits/README.md)

Choose the tool that needs the least sensitive input. If a public address answers your question,
keep the phrase on the offline computer. For a wider search, transfer a watch-only export.

| Tool                                                              | Where it runs | What you need to protect                                                 |
| ----------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------ |
| [Wallet Key Derivation Tool](../apps/key-derivation/SECURITY.md)  | Offline       | Recovery phrases, passphrases, private keys and backups                  |
| [PSBT & Multisig Inspector](../apps/psbt-inspector/SECURITY.md)   | Offline       | Unsigned transactions, cosigner paths, BIP38 keys and passwords          |
| [Wallet Activity Viewer](../apps/activity-viewer/SECURITY.md)     | Online        | Address associations, viewing keys and API credentials                   |
| [Wallet Discovery Scanner](../apps/discovery-scanner/SECURITY.md) | Online        | Wallet inputs on the device and the public identifiers sent to providers |

## What the checks cover

**Before use.** Check the file against its release and verify the source of the checksum.
A checksum from the same compromised source as the download could match a modified file.
[Getting started](GETTING_STARTED.md) covers verification and offline use.

**At startup.** Each page checks known results before enabling the operations they protect.
A failed check leaves those operations locked. A successful check says nothing about the integrity
of a browser extension, the operating system or the file that ran the check.

**During a lookup.** The Scanner separates local derivation from network access. The Viewer
isolates viewing keys in builds that support them. Public requests still reveal the IP address,
timing and groups of identifiers. [Provider records](PROVIDERS.md) specify which service sees
each query. Cardano requests to `cardano-mainnet.blockfrost-m1.dmtr.host` also carry the user's
[Demeter key](PROVIDERS.md#cardano-access).

**When reading a result.** A valid checksum can accompany the wrong wallet. Compare a known
address before relying on a recovered phrase. A provider can lag or omit history. A state proof
covers only the state it names. Check the network, indexed height and any partial-result flags
before treating a reported zero as an empty account.

## Residual risks and limitations

<details>
<summary>Local copies, clipboard and memory</summary>

Hiding a value conceals the display. Clearing the page releases results and wipes mutable buffers
where possible. JavaScript strings, browser copies, clipboard history, swap and crash reports may
retain data. A compromised host can also change an address after it appears on screen.

The four Rust/WASM modules built here wipe freed allocations. A panic with `panic=abort` skips Rust
destructors. Dependency and stack copies can survive. The Dash module clears 128 KiB below the
derivation call on normal return. It returns a spending key for display in the Deriver. The Scanner
keeps only the viewing key inside its vault. The Zcash module keeps its Orchard spending key in
WASM.

</details>

<details>
<summary>Network permissions and browser isolation</summary>

When Dash is included, the Viewer and the Scanner's network worker need `connect-src https:`
for nodes discovered at runtime. The fetch policy restricts requests to configured providers, two
quorum hosts and public IPv4 addresses on ports 443 and 1443. It excludes cookies, redirects and
referrers. A permitted IP address alone offers no assurance about who operates that host.

The build checks worker creation and installed restrictions. These checks cannot establish which
bytes every dynamic worker will execute. A compromised outer page can imitate the intended form.
Pattern checks can catch a secret sent verbatim and miss an encoded or fragmented value.

A CSP in a `meta` tag cannot enforce `frame-ancestors`. Open the verified file directly. When
serving it, use an HTTP policy that prevents framing. Keep large scans small enough to fit the
machine and the provider's request limits.

</details>

<details>
<summary>Build environment and release workflow</summary>

The reproducible build pins the Dockerfile, dependencies and toolchain. The host still selects
the Docker daemon and builder. Install steps need network access. The comparison of committed
WASM runs with the network disabled. An ordinary local install can also depend on the package
manager already on the machine.

The workflow checks inspect permissions, pinned actions and selected build steps. They cannot
prove every job condition or execution order. A changed workflow could skip a check or run a
privileged step first. The tag check protects jobs that depend on the browser job succeeding.
Jobs can write branch caches and replace artifacts within a run.

Review changes to the workflows, container and launcher builds together. Verify the exact
distributed bytes against the recorded revision before relying on a past review.

</details>

## Accepted RustSec advisories

The [RustSec workflow](../.github/workflows/audit.yml) checks each lockfile separately.
The [exception list](../tooling/rustsec-accepted.mjs) must match these decisions.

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

## Build verification

The [verification map](VERIFICATION.md) lists the checks and upstream vectors.
The [release procedure](RELEASING.md) explains which artifacts to compare.
The recorded reviews do not include an independent audit by a cryptography specialist.
