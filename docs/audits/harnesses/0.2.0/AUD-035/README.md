# AUD-035 audit harnesses

These scripts support AUD-035 of commit `46fee8e178d6a90fb43888df5750097384eaa7bb`, prepared as version 0.2.0 and recorded in [the version report](../../../0.2.0.md#aud-035). They use public or synthetic inputs only. They do not fix production code, regenerate canonical WASM, authorize a release or certify cryptography.

Run commands from the repository root with Node 26.15.0, pnpm 12.29.0 and locked dependencies. Rust commands use the workspace Rust 1.100.1 toolchain; the fuzz target uses nightly-2026-11-13. Raw evidence stays in ignored `docs/audits/AUD-035-evidence/`. Reused recorder labels overwrite earlier evidence, so use a new label for a rerun.

## Identity and command records

`capture.mjs` hashes every tracked file, the pre-existing artifacts and the version 2 procedure files. `run.mjs LABEL COMMAND ARGS...` records exact arguments, UTC start/end, exit/signal, resource-stop state and log SHA-256. It stops the process group if available memory falls below five percent; temperature is not used as a stop condition for this record.

```sh
mkdir -p docs/audits/AUD-035-evidence
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-035/run.mjs capture node docs/audits/harnesses/0.2.0/AUD-035/capture.mjs
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-035/run.mjs check pnpm check
```

## Production probes

`vitest.config.mjs` selects the audit probes with one worker and the repository's real path aliases.

```sh
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-035/run.mjs probes pnpm exec vitest run --config docs/audits/harnesses/0.2.0/AUD-035/vitest.config.mjs --maxWorkers=1
```

The baseline is expected to exit non-zero. A passing fixed snapshot changes the audit's verification state only when the report names that later commit.

| Probe | Production surface | Baseline purpose |
| --- | --- | --- |
| `inspector-probes.test.mjs` | Real PSBT parser, transaction reader, policy/wallet builders, descriptor decoder and preimage calculator | Seven contract failures with exact public synthetic inputs |
| `envelope-probes.test.mjs` | Real recovery wrapper and committed Envelope WASM | Two mixed-permit recovery failures and one stranded plaintext array |
| `tooling-probes.test.mjs` | Real output admission/writer and option parsers | One canonical-symlink overwrite and two unknown-option failures |
| `network-probes.test.mjs` | Real DashScan Core and Platform Explorer readers | Two arbitrary-404 to exact-zero failures |

The Envelope test supplies actual committed WASM bytes through Vitest's module boundary. Initial wrong relative paths and a missing WASM-byte loader were harness mistakes; their logs remain in the evidence and are not counted as product failures.

`browser-probes.mjs` requires the eight HTML files from `pnpm build:html` and the pinned Playwright Chromium. It records real concealed SeedQR/recovered-phrase values, concealed preimage clipboard publication and pagehide persistence, then exits non-zero on the baseline.

```sh
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-035/run.mjs browser-secret-probes node docs/audits/harnesses/0.2.0/AUD-035/browser-probes.mjs
```

`launcher-header-probe.mjs` requires the host executable built by `node tooling/build-key-derivation-launchers.mjs --platforms host`. It prints the raw response head and demonstrates the final-header delimiter mismatch in the ordinary launcher verifier. The baseline exits non-zero because the test expects a trailing CRLF that the parsed last header cannot have.

## WASM and report records

`wasm-comparison.mjs` recomputes the closed source/generated manifest without writing it. Baseline exit 1 means all four source hashes differ while generated files match.

`assemble.mjs` reads the authored `docs/audits/0.2.0.md`, extracts its 39 finding sections, 40-check ledger and grants table, adds the 19-row target matrix and local command bindings, and writes `docs/audits/json/0.2.0.json`. It is for this new version record, not for rewriting historical reports.

The standard product commands and their expected baseline outcomes are listed in the report. Canonical Docker requires permission to access the Docker socket; a permission failure is a blocked check, not an application pass or defect. Fuzzing must begin with a locked fetch. The reviewed fuzz lock was stale, so cargo-fuzz updated it before the campaign; retain that diff and restore the baseline afterward. The campaign's 162,197 executions apply to that updated lock and not to a clean locked baseline.
