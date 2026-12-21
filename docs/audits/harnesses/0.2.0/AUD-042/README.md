# AUD-042 connected-tool checks

Run at the repository root with the toolchain in AGENTS.md. The [audit record](../../../0.2.0.md#aud-042) gives the exact four HTML hashes, the base commit and the limits of this working-tree snapshot. Reuse those files where available. A different build needs its own hashes. The machine-readable record contains the initial manifest, procedure and local log digests, browser commands and outcomes.

Use a fresh ignored evidence directory. The scripts resolve repository dependencies relative to that directory, three levels below the root. Use only disposable synthetic inputs. The browser tests intercept provider requests. No production wallet or live provider is needed.

```sh
a=docs/audits/harnesses/0.2.0/AUD-042
d=docs/audits/AUD-042-evidence
mkdir -p "$d"
cp "$a"/*.mjs "$a"/oracle.py "$d"/
b=dist/custom-builds/aud042-a2c35ee9
set -- "$b"/multi-chain-edition/discovery-scanner/*.html \
       "$b"/multi-chain-edition/activity-viewer/*.html \
       "$b"/dash-community-edition/discovery-scanner/*.html \
       "$b"/dash-community-edition/activity-viewer/*.html
pnpm exec vitest run --maxWorkers=1 --config "$d/vitest.mjs" "$d/adapters.test.mjs" "$d/readers.test.mjs" "$d/dash-history.test.mjs"
for engine in chromium firefox
do
  node "$d/scanner.mjs" "$engine" "$@"
  node "$d/viewer.mjs" "$engine" "$@"
done
```

Use the workspace resource limiter on the maintainer laptop and the installed Playwright browser path. To replay the repository regressions with longer waits, set `PLAYWRIGHT_MODULE=$PWD/$d/timeouts.mjs` and select the cases and artifacts recorded in the JSON twin. The module extends waits for pauses imposed by the laptop guard. It leaves the assertions unchanged.

- `scanner.mjs` generates five disposable English phrases, one per BIP39 size, and pairs each with a distinct synthetic passphrase. It exercises a funded index and the following gap, repeated phrases, a skipped line, empty and omitted passwords, Unicode normalization, account 7, Dash extra families, testnet, Bitcoin and Ethereum. The expected set comes from `oracle.py` with Python cryptography, the public BIP32 arithmetic helpers and a shared Keccak primitive. Use `CASES=funded,special,wrapped` to select only the Dash cases. Positive controls run first.
- `viewer.mjs` exercises startup and full self-tests, available coin selectors, source and input modes, public input refusal, a pending transaction, downloads, Clear and cross-coin state. It logs observed product behavior, including wrong behavior. An exit code of zero means the probe ran to completion. Compare the observations with the expected behavior in the register.
- `adapters.test.mjs` compares public lookup sets for repeated and changed inputs. `readers.test.mjs` records controlled disagreements in provider replies, viewing capabilities and cancellation. `dash-history.test.mjs` exercises a display limit with pending rows and a missing Platform direction. Compare the recorded outcomes with the findings. The audit does not change the release gates.
- `inventory.mjs` uses the initial local `source.sha256` and `procedures` lists in GNU checksum format. Run `node "$d/inventory.mjs" "$@"` against the original manifest or create a new manifest for a different snapshot. It resolves changed files against the original Git base only if the bytes match the recorded digest. The scanner template embeds another document, so a text match for a nested style tag is not a separate outer-page CSP check.
