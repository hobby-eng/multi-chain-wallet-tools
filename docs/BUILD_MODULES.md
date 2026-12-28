# Selective build modules

[Command examples](#command-line-composition) · [Deriver](#key-derivation) · [Viewer](#activity-viewer) · [Scanner](#discovery-scanner) · [Inspector](#psbt-inspector)

Run `pnpm build:html` for both full editions. To build a smaller page, choose a profile and a tool,
then select coins and features. Custom builds go under `dist/custom-builds/` by default. See
[Getting started](GETTING_STARTED.md#build-from-source) for prerequisites.

## Security composition rules

- The Deriver and Inspector block network connections. Selecting fewer features keeps that
  restriction.
- The Scanner keeps an opaque, network-disabled iframe in both modes. Watch-only builds omit the
  seed worker and `secret-vault`.
- Mnemonics, seeds, xprvs and private keys never cross a network boundary.
- Xpubs and descriptors are privacy-sensitive public material. Networked tools derive addresses
  locally and send providers only the concrete addresses or identifiers required for the current
  bounded request.
- Orchard viewing material remains local; network workers receive only public chain-query
  parameters and return public chain data.
- Builds without Dash limit connections to the selected providers. Dash needs to discover Platform
  nodes at runtime. See the [network limits](SECURITY_AUDIT.md#residual-risks-and-limitations) and
  [providers](PROVIDERS.md).
- Network protocols use discriminated request allowlists, reject secret/private-material field
  names and arbitrary URLs, and minimize every request payload. The build generates an operation
  allowlist and dispatcher from the selected coins. The Worker validates exact envelope and payload
  keys, network names, public-token shape, request IDs and per-operation batch/range ceilings
  before dispatch; operations for excluded coins are absent from its code and rejected by
  construction.
- Only a build with Cardano includes the Demeter API key field. The
  [key notice](PROVIDERS.md#cardano-access) explains where the key goes.
- Generated Rust modules must report the exact crates.io `wasm-bindgen 0.2.130` producer.
  Source-built CLIs that append Git metadata are rejected before generation. The canonical manifest
  also checks every generated-file hash and a digest of each module's Rust and build inputs, so a
  host rebuild or stale source fails local verification before packaging.

## Coin bundles and application modules

`--profile` selects the edition. `--coins` selects the networks available to a tool within that
edition. The [support table](../README.md#supported-coins-and-networks) uses display names. The
lists below give the IDs for the command line.

In a Multi-Chain build, `--coins dash` keeps the Multi-Chain interface. Use
`--profile dash-community` for the Dash edition.

| Application       | Dash modules included by `--coins dash`                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key Derivation    | Core, Purpose48 and Core-pkh multisig cosigners, legacy mobile, CoinJoin, Platform payments, Identity, Identity funding, DashPay, Masternode and Orchard derivation adapters |
| Activity Viewer   | Core address activity plus separate Platform address, Identity and Orchard query runtimes                                                                                    |
| Discovery Scanner | Seed/watch adapters for the enabled source modes and the complete supported Core, Platform, Identity and Orchard discovery scopes                                            |
| PSBT Inspector    | Dash Core parsing/formatting within every selected Inspector workflow that supports Dash; Platform and Orchard are not PSBT protocols                                        |

### Stablecoins

When you specify `usdt` or `usdc`, include at least one network that supports it. Removing every
compatible network also removes the token from the default selection. A token uses the
keys of its network.

| Token  | Connected network IDs                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `usdt` | `ethereum`, `avalanche`, `tron`, `solana`, `near`, `ton`, `bnb-chain`                                                                      |
| `usdc` | `ethereum`, `arbitrum`, `optimism`, `base`, `polygon`, `avalanche`, `solana`, `stellar`, `near`, `hedera`, `xrp`, `injective`, `bnb-chain` |

The Deriver groups Arbitrum One, Base and OP Mainnet under Ethereum. Its BNB Smart Chain ID is
`bnb-smart-chain`. See the [token table](../tooling/stablecoins.mjs) for the mapping.

## Key Derivation

Coins: `bitcoin`, `dash`, `ethereum`, `litecoin`, `dogecoin`, `bitcoin-cash`, `zcash`, `xrp`, `tron`, `ethereum-classic`, `avalanche`, `bnb-smart-chain`, `polygon`, `cosmos`, `injective`, `solana`, `stellar`, `near`, `hedera`, `ton`, `cardano`, `usdt`, `usdc`. Choose `derive` as the base feature. The other entries add controls and the implementations they need.

| Feature            | Purpose                                                                                               | Coin dependency                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `derive`           | Generate addresses, public keys and private keys for selected coins. Required.                        | Any selected coin                                 |
| `bip85`            | Derive child mnemonics/application secrets and open a child-wallet derivation workspace.              | Any selected coin                                 |
| `silent-payments`  | Derive BIP352 reusable addresses and keys. Requires Bitcoin in Multi-Chain.                           | Bitcoin                                           |
| `bip38-encrypt`    | Protect P2PKH keys for Bitcoin, Bitcoin Cash, Dash, Dogecoin or Litecoin.                             | Bitcoin, Dash, Litecoin, Dogecoin or Bitcoin Cash |
| `message-signing`  | Requires a coin with a [supported signature format](reference/MESSAGE_SIGNING.md).                    |
| `wallet-matcher`   | Match known addresses against candidate mnemonics, accounts, branches and indices.                    | Any selected coin                                 |
| `multisig`         | Build [shared wallets](reference/MULTISIG.md) from phrases or account keys. Requires Bitcoin or Dash. |
| `seedqr`           | Read and write Standard SeedQR and CompactSeedQR.                                                     |
| `mnemocode`        | Encode, repair, restore and re-encode MnemoCode records.                                              |
| `mnemocode-cards`  | Print cards. Requires `mnemocode`.                                                                    |
| `mhfe`             | Encrypt and recover phrases with MHFE.                                                                |
| `slip39`           | Create and restore SLIP-39 word shares.                                                               |
| `codex32`          | Encode and decode BIP39 entropy or a BIP32 seed.                                                      |
| `sskr`             | Split and restore grouped SSKR shares. Requires `mnemocode`.                                          |
| `gordian-envelope` | Read and write Seed Envelopes with password, recipient or share-based access.                         |

See [backup methods](../apps/key-derivation/README.md#backup-methods) for the differences between
formats. Some QR options require MnemoCode as well as the format's own module.

## Activity Viewer

Coins: `bitcoin`, `cardano`, `dash`, `ethereum`, `bnb-chain`, `polygon`, `arbitrum`, `optimism`, `base`, `avalanche`, `gnosis`, `ethereum-classic`, `solana`, `xrp`, `stellar`, `near`, `tron`, `cosmos`, `injective`, `hedera`, `ton`, `litecoin`, `dogecoin`, `bitcoin-cash`, `zcash`, `avalanche-x-chain`, `avalanche-p-chain`, `usdt`, `usdc`. Single and batch lookups come with the Viewer. Select the networks you need. See [providers](PROVIDERS.md) for balance and history support.

## Discovery Scanner

The Scanner accepts the [Activity Viewer coin IDs](#activity-viewer). Cardano and the networks
listed from `solana` through `avalanche-p-chain` require `seed-discovery`. A watch-only build omits
them by default and rejects an explicit selection. Custom paths require Bitcoin, Dash
or an EVM network.

| Feature                | Purpose                                                                                   | Secret Vault                              |
| ---------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------- |
| `seed-discovery`       | Discover used wallet structures from one or many mnemonics.                               | Required                                  |
| `watch-only-discovery` | Discover activity from xpubs, descriptors and other non-spending public material.         | Public Input Boundary; no seed/Vault code |
| `custom-paths`         | Add explicit derivation templates to the seed scan of Bitcoin, Dash and the EVM networks. | Required, through `seed-discovery`        |

Batch processing, progress, cancellation and base export are always included.

## PSBT Inspector

Coins: `bitcoin`, `bitcoin-cash`, `dash`, `dogecoin`, `litecoin`. At least one workflow feature is required.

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

## Command-line composition

Use `--coins` and `--features` to list what to include, or `--exclude-coins` and `--exclude` to
remove items. Excluding `mnemocode` also removes `mnemocode-cards` and `sskr`. For a minimal build,
list the features explicitly.

```sh
# Complete canonical builds for both editions
pnpm build:html

# General-design Deriver with Bitcoin and Dash, without any backup format
# (MnemoCode's cards and SSKR shares leave with MnemoCode)
pnpm build:html -- --profile multi-chain --tool key-derivation \
  --coins bitcoin,dash --exclude seedqr,mnemocode,mhfe,slip39,codex32,gordian-envelope

# Bitcoin Deriver with only derivation, MnemoCode with its SSKR shares, and Gordian Seed Envelope
pnpm build:html -- --profile multi-chain --tool key-derivation \
  --coins bitcoin --features derive,mnemocode,sskr,gordian-envelope

# Watch-only Bitcoin/Ethereum Discovery, with no mnemonic or seed modules
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins bitcoin,ethereum --features watch-only-discovery

# Seed Discovery on Base and Gnosis only, naming no other network's endpoint
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins base,gnosis --features seed-discovery

# Seed Discovery on Ethereum Classic only: coin types 61 and 60, its history, its custom paths
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins ethereum-classic --features seed-discovery,custom-paths

# Seed Discovery on Solana and Tron only, naming no other coin's endpoint
pnpm build:html -- --profile multi-chain --tool discovery-scanner \
  --coins solana,tron --features seed-discovery

# Bitcoin PSBT and descriptor inspection only
pnpm build:html -- --profile multi-chain --tool psbt-inspector \
  --coins bitcoin --features psbt-decoder,descriptor-decoder
```

The executable Deriver, `<page name>_Desktop-<platform>` next to the page (such as
`Wallet_Key_Derivation_Tool_Desktop-linux-x86_64`), is built from a canonical Deriver page after
the HTML build:
`node tooling/build-key-derivation-launchers.mjs [--profile dash-community] [--platforms host|container|<list>]`.
Selective builds have no executable version.

Selective artifacts are written below `dist/custom-builds/` unless `--output path/to/file.html` is
supplied. `--output` rejects every path inside either canonical edition directory; canonical
release artifacts can only be written by complete profile builds.

Invalid combinations fail before bundling; for example, a Discovery Scanner build requires
`seed-discovery`, `watch-only-discovery` or both, and an Inspector build requires
at least one workflow.

A request without `--profile` builds the tool in both editions, and both must admit its selection
before the first page is written: `--tool activity-viewer --coins bitcoin` is refused whole, since
the Dash Community Edition holds only Dash.

## Full build matrix

The matrix uses the same builders and validation rules as ordinary standalone HTML generation. Its
full plan is representative, since every subset of every tool's coins would be millions of coin
sets: for each tool it takes every subset of the coins with code of their own, each coin of the
single-key, EVM network and stablecoin tables alone, each of those subsets with all the table
coins, and in the Activity Viewer and the Discovery Scanner each stablecoin with each of its
networks alone, every coin set with each valid subset of the tool's optional features
(`tooling/build-matrix-plan.mjs`).

```sh
# Print the number of planned variants without building them
pnpm build:matrix:plan

# Print or compile the bounded representative smoke matrix
pnpm build:matrix:smoke:plan
pnpm build:matrix:smoke

# Compile every planned variant into a temporary directory, then delete it
pnpm build:matrix:check

# Keep every planned variant and a JSON index
pnpm build:matrix
```

The smoke matrix covers every canonical full build, every supported coin alone and every optional
feature in a minimal valid composition. A stablecoin needs one of its networks, so it is never
built alone: the full build covers it. It is a fast regression gate, not proof
of every feature interaction.

The reproducible Docker build runs this bounded matrix after the canonical verification cycle,
without retaining its temporary artifacts.

Saved variants use `dist/build-matrix/<profile>/<tool>/<coins>/<features>.html`. The generated
`matrix-index.json` records each composition, path, byte size and SHA-256 digest. `--profile` and
`--tool` may constrain any matrix command. The full matrix is intentionally expensive because each
optional-feature subset of a coin set is a distinct build.

The `mnemocode` and `mnemocode-cards` features run MnemoCode's own WebAssembly, one file for each
page, vendored from its canonical release archive; see [MnemoCode source](MNEMOCODE_SOURCE.md).
