# AUD-039 replay

Run from the repository root on the recorded clean revision with the workspace toolchains and locked dependencies. The audit used Node 26.15.0, pnpm 12.29.0, Playwright 1.66.0 with its headless Chromium and Firefox, Rust 1.100.1 and Python 3.14.4 with cryptography 46.0.5. Use only the supplied public or synthetic data. No wallet, remote provider, miner or live transaction is needed.

The commands assume a fresh evidence directory and unused build names. Preserve the original evidence. On the audited revision, supply the harness files from this report separately. The scripts import modules relative to the evidence directory. The JSON round records the original invocations and log digests. The replay here consolidates the three PSBT passes and corrected browser selectors and omits superseded probes.

```sh
set -eu
d=docs/audits/AUD-039-evidence
h=docs/audits/harnesses/0.2.0/AUD-039
test "$(git rev-parse HEAD)" = a3aafcc2e2398bf65595101912d53e41ba40470b
mkdir "$d"
cp "$h"/*.mjs "$h"/*.py "$h"/*.sh "$d/"
git ls-files -z | xargs -0 sha256sum > "$d/source.sha256"
git ls-tree -r HEAD > "$d/tree.txt"
export TZ=UTC CPU_HOT=87 CPU_COOL=81 ACPI_HOT=87 ACPI_COOL=81
export PLAYWRIGHT_BROWSERS_PATH="$PWD/../workingspace/browsers/playwright-1.66.0"
export PLAYWRIGHT_SKIP_BROWSER_GC=1
audit_run() { run-capped --mem 3G --time 25m -- "$@"; }
audit_run node "$d/surface.mjs"
audit_run node "$d/core.mjs"
audit_run node "$d/build-check.mjs"
audit_run bash "$d/html.sh" > "$d/html.log"
audit_run node "$d/artifacts.mjs"
audit_run node "$d/browser-files.mjs"
audit_test() { audit_run node node_modules/vitest/vitest.mjs run --config "$d/vitest.config.mjs" --reporter=verbose "$@"; }
audit_test "$d/interop.test.mjs"
audit_test "$d/scripts.test.mjs"
audit_run node "$d/psbt.mjs"
```

The following contract assertions intentionally fail at the reviewed commit. Read the failures individually. A runner failure does not reproduce a defect. The separate Cargo check uses a populated local advisory database and reports the unfiltered default-policy result.

```sh
audit_test "$d/regression.test.mjs" "$d/groups.test.mjs" "$d/more.test.mjs"
audit_run env RUSTUP_TOOLCHAIN=1.100.1 bash "$d/cargo-policy.sh"
```

## Local reference nodes

Use the exact release archives and executable digests in the audit. Check the signed manifests before extracting only the named executables into `../workingspace/wallet-aud039-core/`. The harness uses a temporary empty data directory under that directory, wallet support disabled, localhost RPC and a loopback-only Linux network namespace. It checks peer count and height and stops the node. Do not remove the namespace guard. Each node needs the synthetic JSON output of the preceding tests.

```sh
for coin in bitcoin litecoin dash; do
  audit_run unshare --user --map-root-user --net sh -ec '
    ip link set lo up
    ip -br address
    ip route
    exec python3 -B docs/audits/AUD-039-evidence/reference.py "$1"
  ' offline "$coin"
done
```

The Go interpreter checks the Bitcoin scripts independently. The Python runner uses decoded previous-output scripts and the fixed fixture amounts to reconstruct the SIGHASH_ALL messages for these specific two-input transactions. It is not a general PSBT verifier. Finalization alone cannot establish signature validity. All transaction inputs are synthetic.
