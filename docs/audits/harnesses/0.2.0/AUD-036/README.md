# AUD-036 audit harnesses

These scripts support AUD-036 of commit `a829285d744f8547d8c1eeed1cc87a4db4df6c53`, the 24-commit remediation range following AUD-035. The round belongs in [the version 0.2.0 record](../../../0.2.0.md#aud-036). They use public or synthetic inputs only and make no production changes.

Run from the repository root with Node 26.15.0, pnpm 12.29.0 and locked dependencies. Rust uses the workspace toolchain. Raw evidence stays in ignored `docs/audits/AUD-036-evidence/`; use new recorder labels for reruns because labels overwrite logs.

## Identity and recording

`capture.mjs` records tracked path/content hashes, the current artifacts and procedure hashes, including `docs/audits/TARGETS.md`. `run.mjs LABEL COMMAND ARGS...` records exact arguments, UTC start/end, exit/signal, resource-stop state and log SHA-256. The recorder enforces only the memory reserve for this record.

```sh
mkdir -p docs/audits/AUD-036-evidence
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-036/run.mjs capture node docs/audits/harnesses/0.2.0/AUD-036/capture.mjs
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-036/run.mjs check pnpm check
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-036/run.mjs verify pnpm verify
```

## Remediation probes

`vitest.config.mjs` selects the updated probes with one worker. `regression-probes.test.mjs` checks the new `displayVersion` contract, immediate wiping of phrase/entropy working arrays and refusal of canonical-output symlinks. `regression-browser-probes.mjs` requires fresh artifacts from `pnpm build:html` and checks concealed placeholders, clipboard denial and `pagehide` cleanup in real Chromium.

```sh
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-036/run.mjs regression-probes pnpm exec vitest run --config docs/audits/harnesses/0.2.0/AUD-036/vitest.config.mjs --maxWorkers=1
TZ=UTC node docs/audits/harnesses/0.2.0/AUD-036/run.mjs regression-browser-probes node docs/audits/harnesses/0.2.0/AUD-036/regression-browser-probes.mjs
```

The original AUD-035 probes remain frozen evidence. Several assumptions changed with the fixes: raw serialized versions stay unsigned while `displayVersion` is signed, temporary arrays are wiped before return, output symlinks throw instead of proving an overwrite, and concealed values use `Hidden` placeholders with no Copy control. The updated probes test those contracts instead of preserving the old assumptions. Loader and placeholder corrections are retained in evidence, not counted as product failures.

## Full checks

The report records the actual outcomes of `pnpm check:rust`, `pnpm fuzz:rust`, all three browser suites, `pnpm check:layout`, dependency advisory scans, build-matrix planning/builds and the canonical Docker attempt. A timeout caused by concurrent audit workloads is reported separately from an application defect. A Docker socket permission error is a blocked check, not a pass. No real wallet data, live provider credentials, release publication or remote CI dispatch is used.
