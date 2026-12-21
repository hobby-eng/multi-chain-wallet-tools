# AUD-040 · Wallet Key Derivation Tool

These checks reproduce the Deriver findings on `c42c3f41f7d6303c5c238c45aec04dd44b21707d`. Use an installed workspace with the pinned Node, pnpm, Rust, Python 3, libqrencode.so.4 and Playwright browsers. Use only the supplied public examples. The checks open local pages, block HTTP(S) and compare results in memory. They do not need a node, personal wallet or online provider.

## Prepare a fresh local evidence directory

Run from the repository root. Use a fresh evidence directory in a separate run and preserve any retained evidence. The scripts import modules relative to the staging directory. The inventory reads the captured list of hashes and the locked Babel parser. The command records in [the audit](../../../0.2.0.md#aud-040) give the original resource limits. Apply the machine's local resource policy to each command.

```sh
a=docs/audits/harnesses/0.2.0/AUD-040
d=docs/audits/AUD-040-evidence
mkdir "$d" || exit 1
cp "$a"/*.mjs "$a"/native.rs "$a"/seedqr.py "$d"/
git ls-files -z | xargs -0 sha256sum > "$d/source.sha256"
sha256sum ../.github/audits/FULL_AUDIT_GUIDE_V2.md ../.github/audits/AUDIT_STANDARD.md ../.github/audits/AUDIT_TEMPLATE.md ../.github/audits/audit-{report,report-rust,version}.schema.json ../.github/instructions/{code-core,code-browser,code-rust,code-typescript,code-tooling,audits,docs,bip-tools,ci}.instructions.md AGENTS.md docs/audits/TARGETS.md > "$d/procedures"
node "$d/inventory.mjs"
python3 "$d/seedqr.py"
node node_modules/vitest/vitest.mjs run --config "$d/regressions.config.mjs" --reporter verbose
node "$d/abi.mjs"
rustc --edition=2021 "$d/native.rs" -o "$d/head-check"
"$d/head-check"
```

The regression controls must pass, including the independent comparison of two encodings of the public zero-entropy SeedQR. The ABI and HEAD checks exit nonzero on this revision. The Rust check calls the real response parser in memory. It opens no socket.

## Exercise both standalone files

```sh
root=dist/custom-builds/aud040-c42c3f41
multi=$root/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html
dash=$root/dash-community-edition/key-derivation/Dash_Community_Key_Derivation_Tool.html
node tooling/build-html-profiles.mjs --profile multi-chain --tool key-derivation --output "$multi"
node tooling/build-html-profiles.mjs --profile dash-community --tool key-derivation --output "$dash"
export PLAYWRIGHT_BROWSERS_PATH="$PWD/../workingspace/browsers/playwright-1.66.0"
export PLAYWRIGHT_SKIP_BROWSER_GC=1
node "$d/wallet.mjs" chromium "$multi" "$dash"
node "$d/wallet.mjs" firefox "$multi" "$dash"
node "$d/branches.mjs" "$dash"
node "$d/matched.mjs" "$multi"
node "$d/retry.mjs" "$dash" "$multi"
```

Run each command independently. The wallet, branch and funding-label checks exit nonzero on this snapshot. Wallet checks the BIP84 and BIP86 first addresses, headings, exact search admission, parent versus child downloads, QR import, counts and the order of independent protected records. Branches checks selection, native validation and cancellation. Matched compares public labels and counts, then the MuSig2 summary and descriptor. Retry runs existing scenarios in fresh pages with a longer default wait. It should pass. A timeout is inconclusive.

The retained wallet check combines the original page, Firefox and comparison probes. It asserts the expected contracts, reveals only the synthetic QR payload for exact comparison, and tests the fractional count first. Original observation logs remain local. To compare history, supply the two previously built AUD-039 Deriver pages as arguments to the same script after checking the two hashes in AUD-040. No check requires switching the checkout.
