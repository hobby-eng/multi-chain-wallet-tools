# Test coverage

The Linux x86-64 run on 2026-12-12 covered **81.66%** of the measured lines of the apps and
packages (28,695 of 35,138). All 6,471 unit tests in 553 files passed, with 2 skipped. The build
and verification tooling, measured apart, covered 56.96% (3,987 of 7,000 lines).

## Measurement

| Item     | Value                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| Date     | 2026-12-12                                                                                                       |
| Source   | `a5e64ff39767385bbfda70b6734c8f6d879291bb`, with no local changes                                                |
| Platform | Linux x86-64, Node.js 26.15.0                                                                                    |
| Tool     | Vitest 5.1.2 with `@vitest/coverage-v8` 5.1.2: V8's own counters, mapped to source lines through the source maps |
| Command  | `pnpm test:coverage`, then `node tooling/coverage-table.mjs`                                                     |
| Time     | 190 s                                                                                                            |

| Scope             |                    Lines |               Statements |                 Branches |              Functions |
| ----------------- | -----------------------: | -----------------------: | -----------------------: | ---------------------: |
| Apps and packages | 81.66% (28,695 / 35,138) | 80.09% (31,432 / 39,245) | 72.23% (15,064 / 20,857) | 82.58% (7,126 / 8,629) |
| Tooling           |   56.96% (3,987 / 7,000) |   56.90% (4,482 / 7,877) |   61.96% (2,762 / 4,458) | 66.79% (1,048 / 1,569) |

The lines are those that V8 reports for each source file after the source maps, as Vitest's
json-summary counts them. A file that no test loads counts with all of its lines uncovered. The
statement and branch counts come from one run and can differ by a few between runs with the file
and its tests unchanged: `apps/activity-viewer/src/dash-orchard-activity.ts`, whose progress
display waits on the clock, counted 44 and then 43 of its 52 statements, and 9 and then 8 of its 14
branches, with the same lines.

The previous measurement, on 2026-11-15 at `d757c29` with Node.js 26.13.0 and Vitest 5.1.0, covered
79.27% of the apps' and packages' lines (26,106 of 32,932) and 46.47% of the tooling's (2,556 of
5,500). Before it, the configuration measured only `crypto-core` and `coin-protocols`, and no
result was recorded.

## Scope and exclusions

- **Measured code.**
  - Every TypeScript file under `apps/*/src` and `packages/*/src`.
  - The `.mjs` files under `tooling`, except the browser cases and the browser regression scripts,
    which are tests, and the unit-test fixtures under `tooling/fixtures`.
  - The `.d.ts` files and the tests themselves are not measured.
- **Tests run.** Every unit test under `apps/`, `packages/` and `tooling/`, except one file, as
  `pnpm test` runs them.
- **Edition.** The unit tests run with `__DASH_COMMUNITY__` false (`vitest.config.ts`), so the
  figures are those of the Multi-Chain build; a branch that only the Dash Community edition takes
  counts as uncovered unless a test sets the flag.
- **The test file left out.** `packages/crypto-core/tests/bip39-chosen-words-randomness.test.ts`,
  with 11 tests:
  - Its statistical datasets take 87–105 s without instrumentation. Under coverage, three of its
    tests ran past their 120 s limit.
  - It passes in the ordinary `pnpm test`.
  - Lines that only it reaches count as uncovered here.
- **Not measured:**
  - **The browser regression suite.** It runs the built pages in Chromium and Firefox; at `d757c29`
    it ran 72 Multi-Chain and 65 Dash Community cases in each. Page code that only a browser
    reaches counts as uncovered here. That covers the recovery panels and controls, the Inspector's
    features and the Web Workers. It is the main reason the Scanner, the Viewer, `network-boundary`
    and `verification` stay lower.
  - **The Rust crates behind the WebAssembly modules.** `pnpm test:rust` runs them, but this tool
    measures JavaScript only, and they have not been measured yet.
  - **The executable Derivation Tool's Rust launcher** (`apps/key-derivation/launcher`). `pnpm test:rust`
    runs its tests, but this tool measures JavaScript only.
  - **The build, verification and smoke scripts under `apps/*/scripts`.** The include list does not
    name them: the page builds, the self-test and artifact verifiers and the smoke scripts.
  - **Scripts that run as their own processes.** These are the build, the `verify-*` scripts and
    the browser runners. Vitest's `coverage.autoAttachSubprocess` is off, so a child process that a
    test starts is not counted, and most of the tooling's uncovered lines are such scripts, which
    the gates run directly. Four test files start measured scripts that way:
    `wasm-catalog.test.mjs` starts `tooling/wasm-catalog.mjs`, `selective-composition.test.mjs`
    `tooling/build-html-profiles.mjs`, `verify-no-copies.test.mjs` `tooling/verify-no-copies.mjs`
    and `build-reproducible.test.mjs` `tooling/build-reproducible.mjs`.
  - **Generated and vendored code outside `src`.** These are the WebAssembly glue under
    `packages/*/generated` and the vendored MHFE package.
  - **Test helpers and audit harnesses.** The helpers under `test/support`, `apps/*/tests` and
    `packages/*/tests`, and the audit harnesses under `docs/audits`, are not product code.
- **Platforms.** Only Linux x86-64 was measured.

## Reproduce

From the repository root, with the pinned toolchain:

```sh
pnpm install --frozen-lockfile
pnpm test:coverage
node tooling/coverage-table.mjs
```

`pnpm test:coverage` writes `coverage/coverage-summary.json`, which Git ignores.
`tooling/coverage-table.mjs` makes the scope table above and the tables by module below from it. On
a machine that overheats, run fewer workers with `--maxWorkers=2`, as the 2026-11-15 run did; the
2026-12-12 run used Vitest's default.

## Coverage by module

| Module                           | Files | Covered lines | Measured lines | Coverage |
| -------------------------------- | ----: | ------------: | -------------: | -------: |
| `apps/activity-viewer`           |    50 |         2,112 |          2,814 |   75.05% |
| `apps/discovery-scanner`         |   106 |         2,774 |          4,213 |   65.84% |
| `apps/key-derivation`            |   233 |         9,370 |         11,873 |   78.92% |
| `apps/psbt-inspector`            |    62 |         2,705 |          3,491 |   77.48% |
| `packages/build-security`        |     2 |             0 |              4 |    0.00% |
| `packages/coin-protocols`        |   168 |         3,060 |          3,145 |   97.30% |
| `packages/crypto-core`           |    76 |         1,833 |          1,948 |   94.10% |
| `packages/dash-network`          |    33 |           983 |          1,266 |   77.65% |
| `packages/edition-profiles`      |     1 |             3 |              3 |  100.00% |
| `packages/export-core`           |    12 |           232 |            235 |   98.72% |
| `packages/network-boundary`      |    19 |           311 |            357 |   87.11% |
| `packages/public-data-providers` |    45 |         1,197 |          1,229 |   97.40% |
| `packages/recovery-backup`       |    53 |         1,804 |          1,876 |   96.16% |
| `packages/secret-boundary`       |     6 |           347 |            356 |   97.47% |
| `packages/secret-vault`          |     1 |             0 |              1 |    0.00% |
| `packages/shared-ui`             |    24 |           986 |          1,115 |   88.43% |
| `packages/verification`          |    26 |           148 |            341 |   43.40% |
| `packages/wallet-recovery`       |    40 |           830 |            871 |   95.29% |
| **Apps and packages**            |   957 |        28,695 |         35,138 |   81.66% |

| Module    | Files | Covered lines | Measured lines | Coverage |
| --------- | ----: | ------------: | -------------: | -------: |
| `tooling` |   116 |         3,987 |          7,000 |   56.96% |

`packages/build-security` (the build's own facts and a random fraction) and `packages/secret-vault`
(the Scanner's vault worker start) hold 5 lines between them, and at `a5e64ff` no unit test loaded
them. The built pages run them, so only the browser checks reach them.
