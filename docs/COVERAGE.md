# Test coverage

The Linux x86-64 run on 2026-11-15 covered **79.27%** of the measured lines of the apps and packages (26,106 of 32,932). All 5,286 unit tests in 494 files passed. The build and verification tooling, measured apart, covered 46.47% (2,556 of 5,500 lines).

## Measurement

| Item     | Value                                                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date     | 2026-11-15                                                                                                                                                                                                          |
| Source   | `d757c291570047e3be9c5e7e454680ba6bc9215d`, with the five code files below in the versions measured, named by their Git blob IDs; the commits from `d757c29` to the one that first held them changed documents only |
| Platform | Linux x86-64, Node.js 26.13.0                                                                                                                                                                                       |
| Tool     | Vitest 5.1.0 with `@vitest/coverage-v8` 5.1.0: V8's own counters, mapped to source lines through the source maps                                                                                                    |
| Command  | `pnpm test:coverage --maxWorkers=2`, then `node tooling/coverage-table.mjs`                                                                                                                                         |
| Time     | 412 s                                                                                                                                                                                                               |

The five code files as measured, by their Git blob IDs (`git hash-object <file>` gives the ID of a copy):

- `vitest.config.ts`: `c0ce777760e8ce745a63fff796412c1043adfbe1`;
- `package.json`: `c48bd4491a6cfaf926a58592604db330fda7aa35`;
- `pnpm-lock.yaml`: `03812594d3b0799ebcc8fdb120d9c443b1c8cf28`;
- `tooling/coverage-table.mjs`: `b9bbf60949eef8be9077b625e25a459f4e5d274a`, before it printed the scope table;
- `tooling/coverage-table.test.mjs`: `580231fe50e87a167cb522620dfc69be9408502c`, with its first 3 tests.

| Scope             |                    Lines |               Statements |                 Branches |              Functions |
| ----------------- | -----------------------: | -----------------------: | -----------------------: | ---------------------: |
| Apps and packages | 79.27% (26,106 / 32,932) | 77.78% (28,526 / 36,673) | 69.72% (13,440 / 19,277) | 80.58% (6,296 / 7,813) |
| Tooling           |   46.47% (2,556 / 5,500) |   46.35% (2,831 / 6,108) |   49.73% (1,647 / 3,312) |   59.93% (727 / 1,213) |

The lines are those that V8 reports for each source file after the source maps, as Vitest's json-summary counts them. A file that no test loads counts with all of its lines uncovered. The statement and branch counts come from one run and can differ by a few between runs with the file and its tests unchanged: `apps/activity-viewer/src/dash-orchard-activity.ts`, whose progress display waits on the clock, counted 44 and then 43 of its 52 statements, and 9 and then 8 of its 14 branches, with the same lines.

No earlier measurement exists. Before this one, the configuration measured only `crypto-core` and `coin-protocols`, and no result was recorded.

## Scope and exclusions

- **Measured code.**
  - Every TypeScript file under `apps/*/src` and `packages/*/src`.
  - The `.mjs` files under `tooling`, except the browser cases and the browser regression scripts, which are tests, and the unit-test fixtures under `tooling/fixtures`.
  - The `.d.ts` files and the tests themselves are not measured.
- **Tests run.** Every unit test under `apps/`, `packages/` and `tooling/`, except one file, as `pnpm test` runs them.
- **Edition.** The unit tests run with `__DASH_COMMUNITY__` false (`vitest.config.ts`), so the figures are those of the Multi-Chain build; a branch that only the Dash Community edition takes counts as uncovered unless a test sets the flag.
- **The test file left out.** `packages/crypto-core/tests/bip39-chosen-words-randomness.test.ts`, with 11 tests:
  - Its statistical datasets take 87–105 s without instrumentation. Under coverage, three of its tests ran past their 120 s limit.
  - It passes in the ordinary `pnpm test`.
  - Lines that only it reaches count as uncovered here.
- **Not measured:**
  - **The browser regression suite.** It runs the built pages in Chromium and Firefox; at `d757c29` it ran 72 Multi-Chain and 65 Dash Community cases in each. Page code that only a browser reaches counts as uncovered here. That covers the recovery panels and controls, the Inspector's features and the Web Workers. It is the main reason the Scanner, the Viewer, `network-boundary` and `verification` stay lower.
  - **The Rust crates behind the WebAssembly modules.** `pnpm test:rust` runs them, but this tool measures JavaScript only, and they have not been measured yet.
  - **The executable Deriver's Rust launcher** (`apps/key-derivation/launcher`). `cargo test` runs its tests; `pnpm test:rust` does not, since it runs the crates behind the WebAssembly modules.
  - **The build, verification and smoke scripts under `apps/*/scripts`.** The include list does not name them: the page builds, the self-test and artifact verifiers and the smoke scripts.
  - **MnemoCode's SSKR producer recipe** (`packages/recovery-sskr-wasm/producer-recipe/build-sskr-wasm.mjs`). It lies outside `src`, and it is kept as the record of how MnemoCode builds that module; no test runs it.
  - **Scripts that run as their own processes.** These are the build, the `verify-*` scripts and the browser runners. Vitest's `coverage.autoAttachSubprocess` is off, so a child process that a test starts is not counted, and most of the tooling's uncovered lines are such scripts, which the gates run directly. Four test files start measured scripts that way: `wasm-catalog.test.mjs` starts `tooling/wasm-catalog.mjs`, `selective-composition.test.mjs` `tooling/build-html-profiles.mjs`, `verify-no-copies.test.mjs` `tooling/verify-no-copies.mjs` and `build-reproducible.test.mjs` `tooling/build-reproducible.mjs`.
  - **Generated and vendored code outside `src`.** These are the WebAssembly glue under `packages/*/generated` and the vendored MHFE package.
  - **Test helpers and audit harnesses.** The helpers under `test/support`, `apps/*/tests` and `packages/*/tests`, and the audit harnesses under `docs/audits`, are not product code.
- **Platforms.** Only Linux x86-64 was measured.

## Reproduce

From the repository root, with the pinned toolchain:

```sh
pnpm install --frozen-lockfile
pnpm test:coverage
node tooling/coverage-table.mjs
```

`pnpm test:coverage` writes `coverage/coverage-summary.json`, which Git ignores. `tooling/coverage-table.mjs` makes the scope table above and the tables by module below from it. On a machine that overheats, run fewer workers; the measured run used `--maxWorkers=2`.

## Coverage by module

| Module                           | Files | Covered lines | Measured lines | Coverage |
| -------------------------------- | ----: | ------------: | -------------: | -------: |
| `apps/activity-viewer`           |    34 |         1,417 |          2,054 |   68.99% |
| `apps/discovery-scanner`         |   105 |         2,454 |          3,927 |   62.49% |
| `apps/key-derivation`            |   229 |         8,952 |         11,805 |   75.83% |
| `apps/psbt-inspector`            |    62 |         2,677 |          3,465 |   77.26% |
| `packages/build-security`        |     2 |             0 |              4 |    0.00% |
| `packages/coin-protocols`        |   164 |         2,874 |          2,951 |   97.39% |
| `packages/crypto-core`           |    74 |         1,815 |          1,929 |   94.09% |
| `packages/dash-network`          |    30 |           942 |          1,228 |   76.71% |
| `packages/edition-profiles`      |     1 |             3 |              3 |  100.00% |
| `packages/export-core`           |    11 |           221 |            224 |   98.66% |
| `packages/network-boundary`      |    14 |           145 |            257 |   56.42% |
| `packages/public-data-providers` |    24 |           756 |            787 |   96.06% |
| `packages/recovery-backup`       |    53 |         1,771 |          1,871 |   94.66% |
| `packages/secret-boundary`       |     4 |           168 |            173 |   97.11% |
| `packages/secret-vault`          |     1 |             0 |              1 |    0.00% |
| `packages/shared-ui`             |    22 |           968 |          1,082 |   89.46% |
| `packages/verification`          |    26 |           148 |            336 |   44.05% |
| `packages/wallet-recovery`       |    40 |           795 |            835 |   95.21% |
| **Apps and packages**            |   896 |        26,106 |         32,932 |   79.27% |

| Module    | Files | Covered lines | Measured lines | Coverage |
| --------- | ----: | ------------: | -------------: | -------: |
| `tooling` |    99 |         2,556 |          5,500 |   46.47% |

`packages/build-security` (the build's own facts and a random fraction) and `packages/secret-vault` (the Scanner's vault worker start) hold 5 lines between them, and at `d757c29` no unit test loaded them. The built pages run them, so only the browser checks reach them.
