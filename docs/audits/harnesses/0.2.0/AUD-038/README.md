# AUD-038 release audit harnesses

These scripts support the complete pre-release AUD-038 of commit `7fa5de6015d144255d72d03e9c39065267a17188`, recorded in [the version 0.2.0 report](../../../0.2.0.md#aud-038). They review the whole snapshot, including unchanged code, and use public fixtures and synthetic inputs only. No production file, dependency, fixture or release setting is changed.

Run commands from the repository root with Node 26.15.0, pnpm 12.29.0 and locked dependencies. Rust uses the workspace toolchain with `CARGO_HOME` and `RUSTUP_HOME` set to the workspace locations. Raw evidence stays in ignored `docs/audits/AUD-038-evidence/`; use a new recorder label for every rerun.

## Identity and commands

`capture.mjs` records tracked path/content hashes, existing artifacts, environment and procedure hashes, including `docs/audits/TARGETS.md`. `run.mjs LABEL COMMAND ARGS...` records exact arguments, UTC start/end, exit/signal, resource-stop state and log SHA-256.

```sh
mkdir -p docs/audits/AUD-038-evidence
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs capture node docs/audits/harnesses/0.2.0/AUD-038/capture.mjs
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs check pnpm check
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs verify pnpm verify
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs check-rust pnpm check:rust
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs fuzz-rust pnpm fuzz:rust
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs build-html pnpm build:html
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs browser-files pnpm test:browser:files
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs browser-selective pnpm test:browser:selective
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs browser-regressions pnpm test:browser:regressions
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs matrix-smoke-build pnpm build:matrix:smoke
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-038/run.mjs layout-check pnpm check:layout
```

A scoped browser run is diagnostic evidence and does not replace a complete matrix. Docker canonical builds require access to the Docker socket; permission errors are blocked checks. Coverage is not measured during this re-audit; a release coverage record belongs to the final unchanged code before release.

## Regression probes and report

The AUD-035/036/037 harnesses remain frozen evidence. Their production probes are replayed with current safe-contract expectations where applicable. New probes use the public BIP39 vectors, official BIP93 records in `packages/recovery-backup/tests/fixtures/bip93-vectors.json`, public BIP38 vectors and synthetic provider responses. Browser probes open actual final artifacts without weakening CSP or sandboxing.

The final Markdown/JSON round records exact results, open findings and gaps. Publication validation checks shared/Rust/version schemas, unique IDs, paired metadata, links, source identity and command/log hashes before writing local `SHA256SUMS` and `report-validation.json`.

## Scripts copied from the scratch folder

`probes/` (the candidate probes and the replay of corrected expectations), `canonical.sh` (the uncached canonical container checks) and `msrv1100.sh` (the per-crate checks on the declared Rust versions) produced evidence in this audit. Each is the script that was run, with its machine paths written as `/home/user`. The `canonical.sh` export folder is a scratch folder outside the repository. The probes' `vitest.config.mjs` and the replay test name the scratch folder `tmp/aud038` (workspace root, ignored by Git), so a rerun from this folder needs that path, or the same files copied there.
