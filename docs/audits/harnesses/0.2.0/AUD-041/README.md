# AUD-041 · PSBT & Multisig Inspector

Use public fixtures only. The [audit record](../../../0.2.0.md#aud-041) gives the results and limitations. The [JSON record](../../../json/0.2.0.json) retains the exact original commands, log digests, budgets and snapshot. Run the selected commands individually from the repository root on the recorded version. Do not execute command strings taken from a report automatically.

## Inputs

- Use the project Node, pnpm, Playwright and Python environments. The Python reference checker needs cryptography. The mobile accessibility check uses axe-core 4.14.1 from the pinned modules.
- Use a fresh ignored directory at the same depth as `docs/audits/AUD-041-evidence`. Put the scripts there so their relative imports resolve. Use `visible.mjs` as `fields.mjs`. Give the browser command paths for Multi-Chain, Dash Community and, for the fields probe, the selective build. Use new output paths so existing evidence remains unchanged.
- For the inventory, supply the SHA-256 lists `source.sha256` for the tracked snapshot and `procedures` for the files indexed in the round. The former is in Git path order. The comparison with the two manual-test files is specific to the original machine. Omit its two HTML arguments when those files are unavailable.
- For `confirm.mjs`, obtain [the published BIP 322 examples](https://github.com/bitcoin/bips/blob/master/bip-0322/generated-test-vectors.json). From each of the three proof_of_funds rows select only message, address and the first bip322_signatures entry as proof. Serialize the array as compact JSON in that key order with no final newline. Check the resulting `proofs.json` SHA-256 against `3ff28b5acc8e2fe3aee07bd97dbcc2f59feefa4698e1b0901ecba1caafb74f4e`. No private fields are required.

## Run order

1. Build the two Inspector profiles and the descriptor-only Bitcoin/Dogecoin example. Run unit, composition and the six targeted browser groups on both engines.
2. Use the supplied Vitest config. Run `interop.test.mjs`, then `scripts.test.mjs`, `matrix.test.mjs` and `boundary.test.mjs`. Their local JSON outputs feed the other checks.
3. Use only verified original nodes at the versions and SHA-256 values in the Python harnesses. Run one at a time. Linux user and network namespaces, an empty temporary data directory and loopback only are required. The harnesses assert isolation and use fresh node data. Do not substitute a live wallet, add peers, disable assertions or broadcast. The reference run checks mainnet encoding with networking disabled. The other runs use local regtest only.
4. For each of bitcoin, dash and litecoin run `reference.py`, `mature.py` and `imports.py` with the coin name. Then run `boundary.py` for bitcoin and litecoin. Each command uses the isolated wrapper in the record, for example

```sh
unshare --user --map-root-user --net sh -ec 'ip link set lo up; ip -br address; ip route; exec python3 -B "$1/reference.py" bitcoin' sh "$evidence"
```

5. Run `psbt.mjs` with the two edition files. It covers both engines. Run `fields.mjs`, `confirm.mjs`, `numeric.mjs` and `replay.mjs` separately with chromium or firefox as the first argument followed by the edition paths. The page must load from a local file. The browser routes block HTTP and HTTPS. Inspect the logged decisions as well as the exit codes.
6. Compare the final rows and per-case counts. In this snapshot the fields and Litecoin import/descriptor checks return nonzero. Monitor the separate signed spend counts before the last descriptor assertion. The numerical, display and export probes log individual values for review.

Only the current replay procedures are retained here. The earlier local timing experiment, superseded form setup, interrupted checks and narrow download replay remain in local evidence. The final matrix includes the expanded policy set, the mature run uses a local test clock, and the replay script includes both download modes. The local command and source digests distinguish the original executions from the formatted replay copies.
