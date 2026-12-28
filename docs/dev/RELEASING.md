# Building and releasing Wallet Tools

[Developer documentation](README.md) · [Build from source](#build-from-source) · [Custom builds](#custom-builds) · [Verification](VERIFICATION.md) · [Release workflow](../../.github/workflows/release.yml) · [Release notes](../releases/)

This repository builds both editions. Its release workflow publishes Multi-Chain. The
[Dash distribution](https://github.com/hobby-eng/dash-wallet-tools) publishes Dash Community
separately from the same stable tag.

## 1. Prepare the release commit

- [ ] Set `version` and `releaseDate` in the root `package.json`. For `v0.2.0-rc.1`, for example,
      keep `version` at `0.2.0` and set `"releaseCandidate": 1`. Omit `releaseCandidate` for a stable
      release. This pins **More** links to the exact tag in both local and container builds.
- [ ] Create `docs/releases/v<version>.md` and `docs/releases/v<version>-dash-community.md` before
      running metadata sync. Candidates use the same notes as the base version. Keep the title and
      the sentence containing `carry version` that the sync updates.
- [ ] Move relevant [changelog](../CHANGELOG.md) and [draft](../releases/unreleased.md) entries into the
      notes. Include removals and check both editions.
- [ ] Run `pnpm metadata:sync`. Review manifests, lockfiles, notices and the updated release notes.
- [ ] Confirm that [MnemoCode](EXTENDING.md#updating-mnemocode) and MHFE come from published releases. Replace any `unreleased`
      intake with the published files and their verified pins.
- [ ] Run `pnpm check`, `pnpm format:check`, `pnpm check:licenses` and `pnpm verify:provenance`.
      Resolve failures and record any upstream that could not be reached.

<details>
<summary>When a dependency or workflow changes</summary>

| Change                  | Action                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rust lockfile           | Regenerate linked notices with `pnpm licenses:linked`.                                                                                           |
| Production npm packages | Run `node tooling/javascript-licenses.mjs`.                                                                                                      |
| Dash WASM SDK           | Run `node tooling/dash-wasm-sdk-licenses.mjs --registry <folder>` with the reviewed crate sources.                                               |
| Local WASM inputs       | Regenerate with `./tooling/build-reproducible.sh --wasm`. Commit generated files, lockfiles and `tooling/wasm-canonical-manifest.json` together. |
| Canonical container     | Review the Dockerfile and update its digest in `tooling/reproducible-container.mjs`.                                                             |

Review any changed action or script before updating
[workflow pins](../../tooling/workflow-grant-scripts.json). Change local scripts together with their
pins. For a coordinated Dash change, accept both reviewed pins here, update the Dash documentation
sync and then the Dash release workflow. Retire the old pins and check both repositories with
`node tooling/verify-workflow-grants.mjs . ../dash-wallet-tools` before tagging.

</details>

## 2. Test the exact commit

- [ ] From a clean checkout run `./tooling/build-reproducible.sh`. Every generated Dash Orchard,
      Codex32, Gordian Envelope, and Zcash Orchard WASM/glue file
      must match the committed bytes. Check the integrity manifest and the two builds of each edition.
- [ ] Run the [browser checks](VERIFICATION.md#browser-checks) on all eight HTML files.
- [ ] Record [live provider checks](VERIFICATION.md#live-provider-checks) separately. Resolve
      failures or incomplete runs before release.
- [ ] Push the commit to a draft branch. Run the release workflow manually there. This rehearsal
      publishes nothing. Check the fuzz jobs and all five Derivation Tool Desktop targets, including both
      Linux architectures, Windows x86-64 and both Mac architectures.
- [ ] Confirm the working tree is clean and `HEAD` still matches the successful run.

## 3. Sign and publish

Choose `v<version>` for a stable release or `v<version>-rc.<N>` for a candidate. Set `TAG` to the
chosen name. Create a signed annotated tag and inspect it before publishing.

```sh
TZ=UTC git tag -s "$TAG" -m "$TAG"
git verify-tag "$TAG"
git cat-file -p "$TAG"
git for-each-ref --format='%(taggerdate:iso)' "refs/tags/$TAG"
```

Confirm the target commit, signature and `+0000` offset. Push only that tag with
`git push origin "refs/tags/$TAG"`. Follow the tag workflow through publication.

## 4. Verify the published files

- [ ] Check the notes, four HTML pages, five Desktop files, `verification-record.json`, licenses,
      notices and one flat `SHA256SUMS`. [Verify the attestations and hashes](../GETTING_STARTED.md#verify-the-download).
- [ ] Rebuild locally. Compare `dist/multi-chain-edition/release/SHA256SUMS` with the published
      manifest. The default local bundle omits the Desktop executables. Only their lines should differ.
- [ ] For stable versions, check the
      [Dash release run](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml)
      and verify its assets separately. The scheduler checks every 15 minutes. A failed or timed-out
      release can block newer ones. To resume, run it manually with `source_ref` and `release_tag`
      both set to the oldest missing stable tag.

**Keep published tags and files unchanged.** If verification fails, mark the release as unusable
in its notes, fix the cause and publish a new version.

<details>
<summary>Optional detached OpenPGP approval</summary>

`pnpm release:sign -- --tag "$TAG" YOUR_GPG_KEY_ID` compares the downloaded manifest with the
local bundle and signs the published bytes. Upload
`dist/multi-chain-edition/signature/SHA256SUMS.asc`
separately. Keep the signing key outside the repository, CI, browser storage and release files.

</details>

## Dash distribution documentation

Edit the [source templates](../distributions/dash-community/) here. The hourly or manual documentation
sync renders the Markdown and licenses and records the source commit and document hashes in
`documentation-source.json`. Check those hashes after sync.

## Build from source

Use Node.js 26.15.0 from [`.node-version`](../../.node-version) and pnpm 12.29.0 from
[`package.json`](../../package.json). From the repository root run

```bash
pnpm install --frozen-lockfile
pnpm build:html
```

This builds all eight pages. For a subset of the coins or features, see
[Custom builds](#custom-builds).

<details>
<summary>Output paths for both editions</summary>

### Multi-Chain Edition

- `dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html`
- `dist/multi-chain-edition/discovery-scanner/Wallet_Discovery_Scanner.html`
- `dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html`
- `dist/multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html`

### Dash Community Edition

- `dist/dash-community-edition/activity-viewer/Dash_Community_Activity_Viewer.html`
- `dist/dash-community-edition/discovery-scanner/Dash_Community_Discovery_Scanner.html`
- `dist/dash-community-edition/key-derivation/Dash_Community_Key_Derivation_Tool.html`
- `dist/dash-community-edition/psbt-inspector/Dash_Community_PSBT_Multisig_Inspector.html`

</details>

[Check the built pages in Chromium and Firefox](VERIFICATION.md#browser-checks)

To package the full Derivation Tool for Desktop, run
`node tooling/build-key-derivation-launchers.mjs` after the HTML build.
Use `--profile dash-community` for Dash Community and `--platforms host`,
`--platforms container` or `--platforms <list>` to choose targets. Each executable goes beside
its page as `<page name>_Desktop-<platform>`. Only full builds support Desktop.

## Custom builds

[Derivation Tool](#derivation-tool) · [Activity Viewer](#activity-viewer) · [Discovery Scanner](#discovery-scanner) · [PSBT Inspector](#psbt-inspector) · [Tokens](#tokens) · [Build matrix](#build-matrix)

After [installing dependencies](#build-from-source), select an edition, a tool and its networks.
For example, this builds a watch-only Scanner for Bitcoin and Ethereum.

```sh
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins bitcoin,ethereum --features watch-only-discovery
```

| Option                       | How to choose                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `--profile`                  | `multi-chain` or `dash-community`. Omitting it selects both editions. Both must accept the settings before either page is written. |
| `--tool`                     | `key-derivation`, `activity-viewer`, `discovery-scanner` or `psbt-inspector`.                                                      |
| `--coins`, `--exclude-coins` | Include or omit a comma-separated list of network IDs. Selecting `dash` alone keeps the interface of the chosen edition.           |
| `--features`, `--exclude`    | Include or omit feature IDs. The builder drops incompatible defaults and rejects incompatible explicit choices.                    |
| `--output`                   | Set `--profile` and choose a path outside the two edition directories. The default is under `dist/custom-builds/`.                 |

<details>
<summary>More build commands</summary>

```sh
# Derivation Tool for Bitcoin and Dash without any backup format
pnpm build:html -- --profile multi-chain --tool key-derivation \
  --coins bitcoin,dash --exclude seedqr,mnemocode,mhfe,slip39,codex32,gordian-envelope

# Bitcoin derivation with MnemoCode, SSKR and Gordian Seed Envelope
pnpm build:html -- --profile multi-chain --tool key-derivation \
  --coins bitcoin --features derive,mnemocode,sskr,gordian-envelope

# Activity Viewer for Bitcoin and Ethereum
pnpm build:html -- --profile multi-chain --tool activity-viewer --coins bitcoin,ethereum

# Seed scanning on Base and Gnosis
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins base,gnosis --features seed-discovery

# Ethereum Classic with custom paths
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins ethereum-classic --features seed-discovery,custom-paths

# Seed scanning on Solana and Tron
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins solana,tron --features seed-discovery

# Bitcoin PSBT and descriptor inspection
pnpm build:html -- --profile multi-chain --tool psbt-inspector \
  --coins bitcoin --features psbt-decoder,descriptor-decoder
```

</details>

### Derivation Tool

Coins: `bitcoin`, `dash`, `ethereum`, `litecoin`, `dogecoin`, `bitcoin-cash`, `zcash`, `xrp`, `tron`, `ethereum-classic`, `avalanche`, `bnb-smart-chain`, `polygon`, `cosmos`, `injective`, `solana`, `stellar`, `near`, `hedera`, `ton`, `cardano`, `usdt`, `usdc`.

Include `derive` in every selection. The [backup comparison](../derivation-tool/README.md#backup-methods)
explains what each format preserves.

| Feature            | What it adds                                                                  | Requires                                                        |
| ------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `derive`           | Addresses, public keys and private keys                                       | At least one coin                                               |
| `bip85`            | Child phrases, application secrets and child wallets                          | Any coin                                                        |
| `silent-payments`  | BIP352 addresses and keys                                                     | Bitcoin in Multi-Chain                                          |
| `bip38-encrypt`    | BIP38 protection for P2PKH keys                                               | Bitcoin, Bitcoin Cash, Dash, Dogecoin or Litecoin               |
| `message-signing`  | Sign messages                                                                 | A [supported signature format](../reference/MESSAGE_SIGNING.md) |
| `wallet-matcher`   | Match a known address across candidate phrases, accounts and branches         | Any coin                                                        |
| `multisig`         | Build [shared wallets](../reference/MULTISIG.md) from phrases or account keys | Bitcoin or Dash                                                 |
| `seedqr`           | Standard SeedQR and CompactSeedQR                                             | Any coin                                                        |
| `mnemocode`        | Encode, repair, restore and re-encode records                                 | Any coin                                                        |
| `mnemocode-cards`  | Cards and sheets for heirs                                                    | `mnemocode`                                                     |
| `sskr`             | Grouped SSKR shares                                                           | `mnemocode`                                                     |
| `mhfe`             | Encrypt and recover phrases with MHFE                                         | Any coin                                                        |
| `slip39`           | SLIP-39 word shares                                                           | Any coin                                                        |
| `codex32`          | Encode and decode BIP39 entropy or a BIP32 seed                               | Any coin                                                        |
| `gordian-envelope` | Seed Envelopes with password, recipient or share-based access                 | Any coin                                                        |

Excluding `mnemocode` also removes its cards and SSKR. Hidden QR codes for shares and envelopes
need MnemoCode in addition to the relevant format. See [WASM profiles](EXTENDING.md#updating-mnemocode).

### Activity Viewer

Coins: `bitcoin`, `cardano`, `dash`, `ethereum`, `bnb-chain`, `polygon`, `arbitrum`, `optimism`, `base`, `avalanche`, `gnosis`, `ethereum-classic`, `solana`, `xrp`, `stellar`, `near`, `tron`, `cosmos`, `injective`, `hedera`, `ton`, `usdt`, `usdc`.

Single and batch lookups are built in. [Providers](PROVIDERS.md) lists the available history
and balance queries.

### Discovery Scanner

Use the [Activity Viewer coin IDs](#activity-viewer). Select one or both discovery modes.
Only Bitcoin, Dash and EVM networks support watch-only scanning. A watch-only build omits the
seed worker and Secret Vault. The input frame still has no network access.

| Feature                | What it adds                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `seed-discovery`       | Scan one or more phrases. Required for Cardano and account networks such as Solana and Stellar. |
| `watch-only-discovery` | Scan supported public keys and descriptors.                                                     |
| `custom-paths`         | Add path templates to `seed-discovery` for Bitcoin, Dash and EVM networks.                      |

Every build includes batch input, progress, cancellation and export.

### PSBT Inspector

Coins: `bitcoin`, `bitcoin-cash`, `dash`, `dogecoin`, `litecoin`. Choose at least one workflow.

| Feature                | Purpose                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `psbt-decoder`         | Decode PSBT maps, transactions, UTXOs and signing commitments.                           |
| `script-decoder`       | Decode raw Script and classify recognized output/spending forms.                         |
| `descriptor-decoder`   | Parse descriptors, checksums, keys and policy structure.                                 |
| `policy-builder`       | Construct supported multisig, hashlock and timelock output policies.                     |
| `multisig-wallet`      | Build concrete or ranged watch-only multisig wallet artifacts.                           |
| `message-verification` | Verify the signed-message formats of Bitcoin, Bitcoin Cash, Dash, Dogecoin and Litecoin. |
| `bip38-decrypt`        | Decrypt and validate BIP38 private keys locally, and encrypt them.                       |

Dogecoin supports raw scripts but has no `descriptor-decoder` or `multisig-wallet`. The builder
omits unsupported defaults and rejects explicit selections that cannot work together.

The policy builder creates scripts. It cannot create a PSBT.

### Tokens

When you specify `usdt` or `usdc`, include at least one network that supports it. Removing every
compatible network also removes the token from the default selection. A token uses the
keys of its network.

| Token  | Connected network IDs                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `usdt` | `ethereum`, `avalanche`, `tron`, `solana`, `near`, `ton`, `bnb-chain`                                                                      |
| `usdc` | `ethereum`, `arbitrum`, `optimism`, `base`, `polygon`, `avalanche`, `solana`, `stellar`, `near`, `hedera`, `xrp`, `injective`, `bnb-chain` |

The Derivation Tool groups Arbitrum One, Base and OP Mainnet under Ethereum. Its BNB Smart Chain ID is
`bnb-smart-chain`. See the [token table](../../tooling/stablecoins.mjs) for the mapping.

### Build boundaries

- The Derivation Tool and Inspector stay offline. The Viewer and Scanner restrict service
  requests to the operations selected at build time. Their workers validate message fields,
  networks, identifiers and batch limits. See [network isolation](../../SECURITY.md#network-access-and-isolation)
  for the limits on provider access and node discovery.
- Selecting Cardano adds the [Demeter key](PROVIDERS.md#cardano-access) field.
- The [canonical build](VERIFICATION.md#canonical-build) checks the Rust inputs and generated
  files against the manifest. The WASM producer must match crates.io `wasm-bindgen 0.2.130`
  exactly. A CLI build that appends Git metadata fails the check.

### Build matrix

The [planner](../../tooling/build-matrix-plan.mjs) combines valid feature sets with representative
coin selections. It tries subsets of coins with dedicated implementations, individual table
entries, and the dedicated sets with all table entries. The Viewer and Scanner also pair each
token with each supported network. The plan skips some combinations of table entries.

| Command                        | Result                                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `pnpm build:matrix:plan`       | Count planned builds without compiling them.                                                                      |
| `pnpm build:matrix:smoke:plan` | Count the smaller set used for smoke tests.                                                                       |
| `pnpm build:matrix:smoke`      | Compile both full editions and representative single-coin and minimal feature builds. Tokens need a host network. |
| `pnpm build:matrix:check`      | Compile the entire plan and discard the temporary output.                                                         |
| `pnpm build:matrix`            | Keep each HTML file and its path, byte size and SHA-256 in `matrix-index.json`.                                   |

Use `--profile` and `--tool` to narrow any plan. The full run can be expensive. The reproducible
Docker build runs the smoke tests and discards their output. Saved builds use
`dist/build-matrix/<profile>/<tool>/<coins>/<features>.html`.
