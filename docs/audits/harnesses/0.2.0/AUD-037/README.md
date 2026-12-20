# AUD-037 release audit harnesses

These scripts support the pre-release AUD-037 of commit `3f1033af5ef2410646f0c3748ddbfccca1df86d5`, recorded in [the version 0.2.0 report](../../../0.2.0.md#aud-037). They use public fixtures and synthetic inputs only. No production file, dependency, fixture or release setting is changed.

Run commands from the repository root with Node 26.15.0, pnpm 12.29.0 and locked dependencies. Rust uses the workspace toolchain; minimum supported versions are installed there, never in home-directory defaults. Raw evidence stays in ignored `docs/audits/AUD-037-evidence/`; use a new recorder label for every rerun.

## Identity and commands

`capture.mjs` records tracked path/content hashes, artifacts and procedure hashes, including the repository-owned target matrix. `run.mjs LABEL COMMAND ARGS...` records exact arguments, UTC start/end, exit/signal, resource-stop state and log SHA-256. Only available memory can stop a command for this record.

```sh
mkdir -p docs/audits/AUD-037-evidence
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs capture node docs/audits/harnesses/0.2.0/AUD-037/capture.mjs
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs check pnpm check
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs verify pnpm verify
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs coverage pnpm test:coverage
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs check-rust pnpm check:rust
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs fuzz-rust pnpm fuzz:rust
```

Coverage is measured once for a release candidate, not as an audit-quality score or certification. Only a complete run over unchanged reviewed source is accepted; this candidate has no accepted percentage because the concurrent run timed out and the single-worker run was stopped after later production edits appeared. Docker canonical builds require permission to access the Docker socket; a permission error is a blocked check and does not count as application failure or success.

## Regression probes

The AUD-035 and AUD-036 harnesses remain frozen evidence. Their probes are replayed only with their current contract expectations: staged key mismatches are refused, entropy arrays are wiped immediately, `displayVersion` is signed while serialized versions stay unsigned, output symlinks are refused and concealed output uses placeholders. A refusal or immediate wipe is not reported as a new defect.

New direct probes for this round are selected with `vitest.config.mjs` where needed. Browser checks open the actual final artifacts from `pnpm build:html` in the pinned Chromium and Firefox revisions without weakening CSP or sandboxing. Inputs are the public `abandon … about` BIP39 vector, `legal winner … yellow`, the official BIP93 records in `packages/recovery-backup/tests/fixtures/bip93-vectors.json`, public BIP38 vectors and synthetic responses. No real wallet material or live provider credentials are used.

## Release evidence

The report records the actual outcomes of the complete verification, Rust debug/release tests, fuzz release budgets, direct-file/selective/extended browser suites, layout, 127-build smoke matrix, dependency advisory scans, minimum-Rust builds, package contents and native launcher acceptance. Semver checks are not applicable to these private unpublished crates; the launcher has no library target. Later parallel edits are outside the reviewed commit and source fingerprint.

`viewer-probes.test.mjs`, `deriver-probes.test.mjs`, `scanner-probes.test.mjs`, `inspector-probes.test.mjs` and `build-probes.test.mjs` exercise the production functions with public fixtures. `security-browser-probes.mjs` opens the actual Multi-Chain Deriver and Inspector in Chromium. Their assertions describe the safe contract, so a failure is evidence of the recorded defect. `findings.mjs` assigns the unified IDs after the independent sessions used overlapping local numbers.

`assemble.mjs --write` adds only AUD-037 as a third round and appends its register entries as text; it preserves AUD-035/036 byte structure except for their recorded dispositions. Run it only after setting the final coverage and extended-browser outcomes. `finalize.mjs` validates the published pair, evidence hashes and source identity, then writes the local `SHA256SUMS` and `report-validation.json`.

The production probes and publication checks run as follows. A probe exits non-zero while its defect remains; schema/publication validation exits non-zero on inconsistency.

```sh
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs viewer-probes-v2 pnpm exec vitest run --config docs/audits/harnesses/0.2.0/AUD-037/vitest.config.mjs docs/audits/harnesses/0.2.0/AUD-037/viewer-probes.test.mjs --maxWorkers=1
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs deriver-inspector-probes-final pnpm exec vitest run --config docs/audits/harnesses/0.2.0/AUD-037/vitest.config.mjs docs/audits/harnesses/0.2.0/AUD-037/deriver-probes.test.mjs docs/audits/harnesses/0.2.0/AUD-037/inspector-probes.test.mjs --maxWorkers=1
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs scanner-probes-v2 pnpm exec vitest run --config docs/audits/harnesses/0.2.0/AUD-037/vitest.config.mjs docs/audits/harnesses/0.2.0/AUD-037/scanner-probes.test.mjs --maxWorkers=1
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs build-probes pnpm exec vitest run --config docs/audits/harnesses/0.2.0/AUD-037/vitest.config.mjs docs/audits/harnesses/0.2.0/AUD-037/build-probes.test.mjs --maxWorkers=1
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs security-browser-probes-v3 node docs/audits/harnesses/0.2.0/AUD-037/security-browser-probes.mjs
node docs/audits/harnesses/0.2.0/AUD-037/assemble.mjs --write
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-037/run.mjs schema-validation python3 docs/audits/harnesses/0.2.0/AUD-037/validate-schemas.py
node docs/audits/harnesses/0.2.0/AUD-037/finalize.mjs
```
