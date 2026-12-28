# Verification map

[Documentation](README.md) · [Browser acceptance](BROWSER_ACCEPTANCE.md) · [Test coverage](COVERAGE.md) · [Release procedure](RELEASING.md)

Choose a check for the code you changed. Record the revision, local changes, environment, command
and outcome. For an audit, use the [version record and procedure](audits/README.md).

## What runs where

| Check                 | Command                                                        | Scope                                                                                          |
| --------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Fast checks           | `pnpm check`                                                   | Types, lint, metadata, links, workflow permissions, licenses, audit records and container pins |
| Formatting            | `pnpm format:check`                                            | Source and documentation                                                                       |
| Release metadata      | `pnpm metadata:check`                                          | Version, file names, provider records and release facts                                        |
| Dependencies          | `pnpm verify:provenance`                                       | Package integrity, source pins and available upstream revisions                                |
| Unit tests            | `pnpm test`                                                    | Apps, packages and tooling                                                                     |
| Public vectors        | `pnpm test:vectors`                                            | Known results and independent comparisons                                                      |
| Dash identities       | `node tooling/verify-dip13-vectors.mjs`                        | DIP13 on mainnet and testnet                                                                   |
| Startup tests         | `pnpm test:self-test` and `pnpm test:self-test:dash-community` | Derivation Tool checks for each edition                                                        |
| Orchard               | `pnpm test:discovery:stream`                                   | Stream integration                                                                             |
| Rust                  | `pnpm test:rust`                                               | Native tests in `verify`, omitted by `verify:ci`                                               |
| WASM                  | `pnpm test:wasm`                                               | Generated bindings, note recovery, key disposal and vectors                                    |
| Edition boundaries    | `node tooling/verify-artifact-profiles.mjs`                    | Allowed modules and content policies for eight pages                                           |
| Repeatability         | `node tooling/verify-reproducible-build.mjs`                   | Two builds and their fingerprints                                                              |
| Release coverage      | `pnpm test:coverage`                                           | [Measured scope and exclusions](COVERAGE.md)                                                   |
| Dependency advisories | `pnpm audit`                                                   | Package registry advisories                                                                    |
| Upstream versions     | `node tooling/check-upstream-versions.mjs`                     | Pinned tools and dependencies                                                                  |

### Canonical build

The manual CI job runs `./tooling/build-reproducible.sh`. The container rebuilds the four local
WASM modules and runs `pnpm verify`. SSKR arrives with MnemoCode. The browser job checks the
resulting pages separately. Routine CI runs a smaller set of source and tooling checks.

**Canonical Docker rebuild of Dash Orchard, Codex32, Gordian Envelope, and Zcash Orchard WASM**
uses `pnpm build:wasm` to replace generated files when their inputs change. The importer checks
the file list, hashes, producer and source identity before writing. It refuses concurrent changes
and writes the manifest last. A filesystem failure can leave a partial update. Compare the bytes
against a fresh canonical build before release.

### Desktop

The manually triggered [launcher workflow](../.github/workflows/launchers.yml) exercises the
Linux x86-64, Windows and Apple silicon executables on their native systems. The release workflow
adds Linux ARM64 and Intel Mac startup checks.

## Live provider checks

Use a connected test machine and public fixtures only. Record the provider, network, time and
outcome. Live data can change between runs. Keep these observations separate from build hashes.

| Scope           | Commands                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------- |
| Viewer          | `pnpm test:activity-viewer:network`                                                           |
| Dash Core       | `pnpm test:activity-viewer:core-mainnet` and `pnpm test:activity-viewer:core-testnet`         |
| Dash Platform   | `pnpm test:activity-viewer:platform-mainnet` and `pnpm test:activity-viewer:platform-testnet` |
| Scanner         | `pnpm test:discovery:mainnet` and `pnpm test:discovery:testnet`                               |
| Scanner batches | `pnpm test:discovery:batch-mainnet` and `pnpm test:discovery:batch5-mainnet`                  |
| USDC and USDT   | `pnpm test:tokens:live`                                                                       |
| Cardano         | `pnpm test:cardano:demeter-mainnet`                                                           |
| Fixed hosts     | `node tooling/live-check-provider-redirects.mjs`                                              |

- Compare Platform Explorer balances and nonces with the DAPI results. Complete one cold Orchard
  scan.
- Check the Base and Polygon transfer histories in a browser when the token script skips them.
- Enter the [Demeter key](PROVIDERS.md#cardano-access) only at the prompt. A skipped run can exit
  successfully. Record it as skipped.
- A redirect or a non-2xx response to the tool's actual request needs investigation. An unrelated
  GET redirect on a POST endpoint has a separate diagnostic. The host probe misses some route
  changes.
- Block an optional provider. The primary result should remain visible with a warning. Confirm
  that an unavailable balance never appears as zero.

## Existing evidence and coverage limits

Use the [audit index](audits/README.md) to find results for a specific revision. For a new build,
check its own verification record.

After a successful run, `pnpm verify` and `pnpm verify:ci` write `dist/verification-record.json`.
Both bundles include that file in `SHA256SUMS`. It identifies the commit, local changes, toolchain
and checks. It records hashes for the eight HTML files, the vendored MHFE package,
all generated Dash Orchard, Codex32, Gordian Envelope, and Zcash Orchard integration files
and the local recovery and QR sources.

If an upstream commit resolves to a different revision, the provenance check fails. An unreachable
upstream produces a warning. The local integrity checks still apply.

- Ethers, dashhd, Go/btcd WASM and literal upstream vectors provide useful comparisons, but shared
  primitive ancestry must be considered. Two package names do not automatically mean two
  independent cryptographic implementations.
- The BitcoinerLab compiler is production code here; comparing its result to another call into
  itself is not an independent script oracle.
- `pnpm test:coverage` measures the coverage of every TypeScript source of the apps and packages
  and of the tooling's scripts, and [the coverage record](COVERAGE.md) holds the latest result with
  its scope. The browser suites, the scripts under `apps/*/scripts` and the Rust crates, the
  launcher's included, are outside it. There is no minimum threshold, and the normal suite does not
  generate coverage reports.
- Vector acquisition in `apps/psbt-inspector/tests/independent-audit/update-vectors.mjs` is pinned
  and explicit. Tests use stored fixtures without network access. Changes to its parsers must
  assert expected suite counts so that silently extracting fewer vectors cannot look like success.
- Real Core wallet import/sign/spend compatibility, every hardware wallet, every Miniscript
  satisfaction and a MuSig signing coordinator are not covered by the current checks. The Inspector
  does not implement a MuSig signing lifecycle.

## Upstream versions and test vectors

The Inspector's [upstream vectors](../apps/psbt-inspector/tests/upstream/) include Bitcoin Core,
Litecoin Core, Dash Core and Bitcoin Cash Node records. Compare the decoded transaction, script
and address with the corresponding node output. The [startup test list](SELF_TESTS.md) identifies
the checks that also run in the browser.

<details>
<summary>Platform, Orchard and note encryption revisions</summary>

- Dash Platform stable release: **v5.1.1**, published 2026-11-27.
- Platform release commit: `e7af551dec01c30683dfd231822d5c350628a95f`.
- Platform repository/license: `dashpay/platform`, MIT.
- Platform payments: current official DIP17 and DIP18 documents, both presently marked
  **Proposed**.
- Shielded implementation: `dashpay/orchard`, tag `dashified-0.14.1`, commit
  `38ac9c19a2df7bf3eeadc22ab23053e8fd538828`, MIT OR Apache-2.0.
- Orchard transitive Dash note-encryption fork: `dashpay/zcash_note_encryption`, revision
  `9f7e93d42cef839d02b9d75918117941d453f8cb`, locked by Cargo.

`Cargo.lock` is authoritative for the complete Rust closure. The WASM build refuses an Orchard lock
entry other than the audited tag and commit.

Weekly monitoring flags changes to source files, manifests, lockfiles and build scripts in the
note-encryption fork. A comparison that reaches GitHub's 300-file limit also needs review.
The checker leaves the pin unchanged.

The native and browser tests compare the incoming viewing key and address from the same public
seed. A separate [Platform wallet fixture](../packages/dash-shielded-wasm/rust/fixtures/README.md)
tests incoming and outgoing recovery, including the 216-byte encrypted note and memo.
See [AUD-001](audits/0.1.4.md#aud-001) for the original review.

When updating a dependency, compare the path rules, address prefixes, byte lengths and test vectors
before accepting the new native and WASM results.

</details>
