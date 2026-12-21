# Rust targets, runners and fuzz budgets

Every Rust crate of this repository, the targets it is built for, where each is linked and run, and what stays a gap. Audits read their target matrix from this file (`FULL_AUDIT_GUIDE_V2.md`, section 17); `tooling/targets-document.test.mjs` keeps it equal to the crate catalog (`tooling/wasm-modules.mjs`), the fuzz catalog (`tooling/fuzz-crates.mjs`), the launcher platforms (`tooling/key-derivation-launchers.mjs`), the runners of the release workflow and the fuzz runner (`tooling/fuzz-rust.mjs`).

## Crates

| Crate                          | Manifest                                          | Kind               |
| ------------------------------ | ------------------------------------------------- | ------------------ |
| Dash Orchard WASM              | `packages/dash-shielded-wasm/rust/Cargo.toml`     | WebAssembly module |
| Codex32 WASM                   | `packages/recovery-codex32-wasm/rust/Cargo.toml`  | WebAssembly module |
| Gordian Envelope WASM          | `packages/recovery-envelope-wasm/rust/Cargo.toml` | WebAssembly module |
| Zcash Orchard WASM             | `packages/zcash-orchard-wasm/rust/Cargo.toml`     | WebAssembly module |
| Executable Key Derivation Tool | `apps/key-derivation/launcher/Cargo.toml`         | native program     |

MnemoCode's SSKR module and MHFE's browser package are vendored built, each pinned by commit and SHA-256; their crates and targets belong to their own repositories.

## Target matrix

| Crate                          | Target                                        | Runner                                                        | Clippy                                               | Linked                 | Run                                                                                                             |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| The four WebAssembly modules   | `wasm32-unknown-unknown`, release             | `Dockerfile.reproducible`                                     | `pnpm check:rust`, except the Envelope module (Gaps) | in the container       | in Node (`pnpm test:wasm`, `vitest`) and in Chromium and Firefox (the browser suites), from the committed bytes |
| The four WebAssembly modules   | `x86_64-unknown-linux-gnu`, debug and release | the computer that runs `pnpm check:rust` and `pnpm test:rust` | `pnpm check:rust`                                    | yes                    | their Rust tests                                                                                                |
| Executable Key Derivation Tool | `x86_64-unknown-linux-gnu`                    | `ubuntu-24.04`                                                | `pnpm check:rust`                                    | `Dockerfile.launchers` | `tooling/verify-key-derivation-launcher.mjs`                                                                    |
| Executable Key Derivation Tool | `aarch64-unknown-linux-gnu`                   | `ubuntu-24.04-arm`                                            | `pnpm check:rust`                                    | `Dockerfile.launchers` | `tooling/verify-key-derivation-launcher.mjs`                                                                    |
| Executable Key Derivation Tool | `x86_64-pc-windows-gnu`                       | `windows-2025`                                                | `pnpm check:rust`                                    | `Dockerfile.launchers` | `tooling/verify-key-derivation-launcher.mjs`                                                                    |
| Executable Key Derivation Tool | `aarch64-apple-darwin`                        | `macos-15`                                                    | `pnpm check:rust`                                    | the macOS runner       | `tooling/verify-key-derivation-launcher.mjs`                                                                    |
| Executable Key Derivation Tool | `x86_64-apple-darwin`                         | `macos-15-intel`                                              | `pnpm check:rust`                                    | the macOS runner       | `tooling/verify-key-derivation-launcher.mjs`                                                                    |

The release workflow runs every row before a release, and by manual dispatch before the tag (the dispatch before the tag in `RELEASING.md`, Release checklist): its `rust` job runs `tooling/check-rust.mjs`, the Clippy column, with the pinned toolchain, rustfmt, Clippy and every target installed. The WebAssembly modules have no other target: a page runs them in the browser alone.

### Platform properties

What a `cfg` or an `unsafe` block would depend on, for each target above (AUD-036-DOC001). Every first-party crate forbids `unsafe` (`unsafe_code = "forbid"` in its lints table), so Miri and the sanitizers have no first-party code to check; the fuzz targets run under AddressSanitizer, which cargo-fuzz enables.

| Target                      | Pointer width | Byte order    | Page size                 | Profile and features                                             | Artifact identity                                                            | Miri and sanitizers               |
| --------------------------- | ------------- | ------------- | ------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------- |
| `wasm32-unknown-unknown`    | 32            | little-endian | 64 KiB (WebAssembly page) | release, the modules' default features                           | `tooling/wasm-canonical-manifest.json`, which the canonical container writes | not run: no first-party `unsafe`  |
| `x86_64-unknown-linux-gnu`  | 64            | little-endian | 4 KiB                     | debug and release tests; release, no features for the executable | the release's `SHA256SUMS`                                                   | not run; AddressSanitizer in fuzz |
| `aarch64-unknown-linux-gnu` | 64            | little-endian | 4 KiB on the runner       | release, no features                                             | the release's `SHA256SUMS`                                                   | not run: no first-party `unsafe`  |
| `x86_64-pc-windows-gnu`     | 64            | little-endian | 4 KiB                     | release, no features                                             | the release's `SHA256SUMS`                                                   | not run: no first-party `unsafe`  |
| `aarch64-apple-darwin`      | 64            | little-endian | 16 KiB                    | release, no features                                             | the release's `SHA256SUMS`                                                   | not run: no first-party `unsafe`  |
| `x86_64-apple-darwin`       | 64            | little-endian | 4 KiB                     | release, no features                                             | the release's `SHA256SUMS`                                                   | not run: no first-party `unsafe`  |

## Fuzz targets

Each fuzz crate is a workspace of its own with its own lockfile, which the provenance, RustSec and Clippy checks read. The release workflow runs every target for the release budget with the pinned nightly toolchain and cargo-fuzz (`node tooling/fuzz-rust.mjs`); a finding stops the release, a run whose binary loaded no coverage counters fails, and a crash it keeps becomes a regression test. Each target starts from the public seeds committed in its crate's `seeds/<target>/` (the BIP93 vectors, an unencrypted Seed Envelope, recipient public keys, a request for the page) beside the corpus it grows in `corpus/<target>/`, which Git and the build context leave out. Each input may run for 30 seconds (`-timeout`) before libFuzzer reports it as a hang. Before a crate's first target runs, `cargo fetch --locked` admits its lockfile; its targets then build offline, and a run that changed the lockfile fails. The Envelope's targets are built with curve25519-dalek's serial backend (`--cfg curve25519_dalek_backend="serial"`), the one its wasm32 module runs.

| Fuzz crate                             | Target         | What it reads                                              | Release budget |
| -------------------------------------- | -------------- | ---------------------------------------------------------- | -------------- |
| `packages/zcash-orchard-wasm/fuzz`     | `receivers`    | the raw Orchard receivers of a unified address             | 120 s          |
| `packages/dash-shielded-wasm/fuzz`     | `scan_page`    | a viewing key and one DAPI page of Orchard notes           | 120 s          |
| `packages/recovery-codex32-wasm/fuzz`  | `decode`       | a Codex32 string                                           | 120 s          |
| `packages/recovery-codex32-wasm/fuzz`  | `interpolate`  | the shares of one Codex32 set and an index                 | 120 s          |
| `packages/recovery-codex32-wasm/fuzz`  | `encode`       | a typed identifier and share index, a threshold and a seed | 120 s          |
| `packages/recovery-envelope-wasm/fuzz` | `open`         | Gordian Envelope records and a recipient key (Gaps)        | 120 s          |
| `packages/recovery-envelope-wasm/fuzz` | `recipient`    | a recipient's public key, as a UR (Gaps)                   | 120 s          |
| `apps/key-derivation/launcher/fuzz`    | `request_head` | the bytes of an HTTP request to the executable             | 120 s          |

## Gaps

- The `open` target's inputs seldom pass a UR's checksum once mutated, so it reaches mostly the UR text layer and seldom the Envelope's CBOR, SSKR or recipient code; its seed opens to entropy.
- Accepted: Clippy does not run for the Envelope module on `wasm32-unknown-unknown`. Its C dependencies compile only with the WASI headers of the canonical container, which runs no Clippy. Its host row checks the same Rust code, tests included; what only wasm32 compiles is its allocator line and the `getrandom` backends, which the container builds into the module checked in Node and both browsers.
- `pnpm check:rust` needs the standard libraries of the cross targets above (`rustup target add`); it checks code, and links nothing.
- Clippy lints the tests and examples (`--all-targets`) on every target, `wasm32-unknown-unknown` included: the modules' tests draw no randomness of the operating system, which that target lacks, so they build for it too. Before the crates, `tooling/check-rust.mjs` checks itself on a planted crate, `tooling/fixtures/clippy-cross-target`, whose one warning stands in test code that only wasm32 compiles: the arguments of a wasm32 row must refuse it and the same arguments without the tests must pass it.
- The WebAssembly modules' Rust tests run on the host only. Their behaviour on `wasm32-unknown-unknown` is checked through the generated module, in Node and in both browsers, not by `wasm-bindgen-test`.
- The `encode` and `recipient` targets compile the module's `record.rs` and `recipient.rs` as modules of their own (`#[path]`): those readers are private to their crates, and an entry in a crate's `fuzzing` module would change an input of the canonical WASM build. The `recipient` target's mutated inputs seldom pass the UR's checksum; its seeds reach the key check with two admitted keys and two low-order ones.
- The Envelope fuzz target opens records without a password: an Argon2id unlock per input would spend the run on one memory-hard function.
- The `receivers` and `scan_page` targets have no committed seeds: their seeds are a derived account's receivers and an encrypted note page, which their crates' tests derive at run time. Without them a run reaches the length and format refusals but seldom a whole valid input.
