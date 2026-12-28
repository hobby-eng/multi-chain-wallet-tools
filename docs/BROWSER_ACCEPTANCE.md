# Browser acceptance

[Verification commands](VERIFICATION.md) · [Live provider checks](VERIFICATION.md#live-provider-checks)

After building both editions, open the eight HTML files directly with `file://`. Keep browser
security, content policies and sandboxes enabled. Use public fixtures only. The runners record
requests, console output and screenshots.

## Run the tests

Release acceptance requires Chromium 156 and Firefox 157 or newer. Playwright 1.66.0 supplies
Chromium 160 and Firefox 162. Install the matching browsers once.

```sh
pnpm exec playwright install chromium firefox
```

| Command                         | What it exercises                                                  |
| ------------------------------- | ------------------------------------------------------------------ |
| `pnpm test:browser:files`       | Startup, edition defaults and basic workflows in the actual files  |
| `pnpm test:browser:regressions` | State changes, isolation, error handling, cancellation and exports |
| `pnpm test:browser:selective`   | Startup and removal of excluded features in smaller builds         |
| `pnpm check:layout`             | Chromium layout at 1280, 768 and 390 pixels                        |

Check the reports from both browsers. A run with no matching cases, a missing browser or an
unmonitored frame leaves acceptance incomplete. A normal page load must have no unexpected
requests, script errors or content policy violations. The boundary tests deliberately inject
blocked scripts and styles. Confirm that the browser refused them.

## Inspect the final files

In both editions, check the **Release passport**, startup result, keyboard navigation, narrow
layouts, clipboard fallback and downloads. Multi-Chain defaults to Bitcoin where available.
Dash Community must expose only Dash workflows.

### Derivation Tool

- Generate a phrase, reveal and hide it, then clear it. Check that derivation makes no HTTP
  requests.
- Compare receive and change results, including a known address on the change branch.
  Check selection, pagination, exported rows and cancellation.
- Derive a BIP85 child wallet. Check the parent and child results independently.
- Restore a backup, cancel an MHFE operation and check MnemoCode cards, page sizes, orientation,
  shares, file formats and heir sheets.

### Viewer

- Check Single and Batch with public inputs. Inspect mixed results and CSV, XLSX and JSON exports.
- Compare Dash Core history, Platform state and identity results with the fixtures.
- Check the Orchard frame's isolation and behaviour after reload. A partial scan must warn
  the reader about incomplete results.

### Scanner

- Check one phrase and a batch with separate passphrases. Repeat with public keys.
- Check the range, gap extension, empty used addresses, cancellation and restart.
- Verify that the sandbox cannot read the outer document. Inspect requests and exported CSV and
  JSON for secret values. Only Demeter should receive its Cardano credential.

### Inspector

- Decode a PSBT and a script offline. Check addresses, amounts, warnings and fee calculations.
- Rebuild a multisig policy and compare receive and change addresses. Verify that changing an input
  clears any earlier verification result.

## Diagnose a failure

The file runner saves `report.json`, browser versions, source revision, artifact hashes, request
details and screenshots under `test-results/browser-files/<timestamp>/`. Review the screenshots
as well as the result codes.

- `HEADED=1` shows browser windows. `PLAYWRIGHT_MODULE` selects a matching local Playwright copy.
- `BROWSER_ENGINES` and `BROWSER_PROFILE` narrow file and regression runs. `BROWSER_TOOLS` selects
  tools in the file runner. `BROWSER_CASES` selects regression cases.
- `pnpm check:layout -- --self-test` checks the layout detector against deliberately broken
  controls.
  [Layout exceptions](../tooling/layout-allowlist.json) record the reasons for permitted
  differences.

A filtered rerun covers only the selected cases. Browser fixtures cannot establish the current
state of a live provider or compatibility with every signing wallet.
