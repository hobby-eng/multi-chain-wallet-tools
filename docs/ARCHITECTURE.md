# Repository architecture

[Documentation](README.md) · [Build options](BUILD_MODULES.md) · [Security model](../SECURITY_AUDIT.md) · [Verification](VERIFICATION.md)

The repository builds four standalone browser pages from TypeScript applications in `apps/` and shared packages in `packages/`. Each application has its own HTML template, controller, tests and artifact checks. No page needs another page running.

## Applications and trust boundaries

| Entry point                                              | Local work                                                                             | Network access                                         |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [Deriver](../apps/key-derivation/README.md)              | Derive keys, restore backups, sign messages                                            | Offline. Desktop serves the embedded page on loopback. |
| [Activity Viewer](../apps/activity-viewer/README.md)     | Validate input and process Dash Orchard data in an isolated frame when Dash is present | The page requests public records from providers.       |
| [Discovery Scanner](../apps/discovery-scanner/README.md) | Derive public queries in a sandboxed frame                                             | A separate worker runs allowed provider requests.      |
| [PSBT Inspector](../apps/psbt-inspector/README.md)       | Parse transactions, scripts and descriptors, check policies and handle BIP38 keys      | Offline                                                |

## Compile-time edition profiles

[Build profiles](../tooling/build-profiles.mjs) select the edition before bundling. [Tool manifests](../tooling/tool-manifests.mjs) define which features and coins can go together. The default build creates [eight HTML files](GETTING_STARTED.md#build-from-source).

| Profile          | Coin metadata            | Runtime registry                 |
| ---------------- | ------------------------ | -------------------------------- |
| `multi-chain`    | `coins/registry.ts`      | `coins/runtime-registry.ts`      |
| `dash-community` | `coins/dash-registry.ts` | `coins/dash-runtime-registry.ts` |

The Deriver reads labels, paths and limits from the metadata registry. Runtime adapters supply the implementations. Selective builds omit the UI and entry points of excluded features. Dash builds check the dependency graph against the Dash allowlist.

## Shared packages

| Responsibility                                    | Packages under `packages/`                                                                         |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Key derivation and wallet types                   | `crypto-core`, `coin-protocols`                                                                    |
| Account discovery and address matching            | `wallet-recovery`                                                                                  |
| Backup codecs and share handling                  | `recovery-backup`                                                                                  |
| Locally built Rust/WASM modules                   | `dash-shielded-wasm`, `zcash-orchard-wasm`, `recovery-codex32-wasm`, `recovery-envelope-wasm`      |
| Pinned upstream builds                            | [MHFE](../packages/recovery-mhfe-wasm/README.md), [MnemoCode](MNEMOCODE_SOURCE.md), including SSKR |
| Provider requests and validation                  | `public-data-providers`, `dash-network`                                                            |
| Input isolation, cancellation and worker messages | `secret-boundary`, `secret-vault`, `network-boundary`                                              |
| Rendering, clipboard and files                    | `shared-ui`, `export-core`                                                                         |
| Build metadata and self-tests                     | `edition-profiles`, `build-security`, `verification`                                               |

## Internal application modules

### Derivation requests and results

`DerivationInput` validates network, account, branch and range values. The controls use the same bounds. `DerivationBranches` selects the branch order. `DerivationRequest` captures the range and estimates work before `DerivationConsent` asks for any required confirmation.

Each branch keeps its own results, selection and page. Both the main and BIP85 workspaces use `ResultSelection` and `ResultWindow`. The worker sends bounded batches and the view renders only the current window.

### Secret lifetime

| Component            | Responsibility                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `MnemonicInspection` | Holds normalized text, indexes, suggestions and entropy until the diagnostic view finishes rendering.        |
| `RenderedSecrets`    | Keeps presentation bytes separate from the result. Hiding a value removes the displayed text.                |
| `DerivationSecrets`  | Holds private fields and descriptors. Disposing the container invalidates saved references.                  |
| `DerivationResults`  | Releases replaced results and branch selections. Clearing the DOM alone leaves the underlying result intact. |
| `DerivationStream`   | Releases rows that have not transferred to the receiver. The receiver disposes accepted rows.                |

A result must still match the active request before publication. Edits, cancellation and **Clear all** invalidate outstanding work. Cleanup attempts continue if a field refuses a write. Immutable strings and copies made by the browser may survive cleanup.

### Backups and child wallets

`RecoverySourceRoute` checks which source can reach the selected backup method. The transfer stays in memory. `WalletMatcherPlan` and `MatcherScope` describe the addresses and paths to compare. See [backup methods](BACKUP_METHODS.md).

`Bip85Parameters` validates the output type and index. `Bip85ChildWallet` has its own controls and results. `Bip85ChildDerivation` manages its pending seed and worker independently of the parent's result table. Its account types depend on the [child registry](../apps/key-derivation/src/ui/child-wallet-registry.ts).

### Transaction inspection

`InspectorNetworkChoice` validates the coin and network. `ScriptDecoder` and `DescriptorDecoder` check the input and derivation context before expansion. PSBT parsing, UTXO checks and presentation are separate steps. See the [Inspector guide](guides/PSBT_INSPECTOR.md) for the limits.

`Bip38Input` validates key input. `Bip38Batch` holds mutable request snapshots. `Bip38Feature` checks the input revision and field values before showing a result or clearing a password.

## Offline derivation execution

The page handles input and rendering. The derivation worker runs the selected coin adapter, including Dash and Zcash Orchard where present. The Desktop launcher serves the embedded page locally with isolation headers for threaded MHFE operations.

| Operation                 | Execution                                                                                                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key derivation and BIP85  | A disposable worker receives the seed and selected parameters.                                                                                                    |
| Message signing           | The worker derives the selected key and checks the result against the expected address. The adapter chooses the [signature format](reference/MESSAGE_SIGNING.md). |
| Message verification      | The verifier receives public proof data without the wallet seed.                                                                                                  |
| MHFE                      | A separate worker runs the memory-intensive operation. Closing the worker stops outstanding work.                                                                 |
| Codex32 and Seed Envelope | The offline page uses the embedded WASM modules.                                                                                                                  |
| MnemoCode                 | The pinned browser package handles representations, repair and SSKR. See [source and integration](MNEMOCODE_SOURCE.md).                                           |

## Connected execution

The build selects entries from [EVM networks](../packages/public-data-providers/src/evm-networks.json) and [account networks](../packages/public-data-providers/src/account-coins.json). Cardano uses the user's Demeter key. See [providers](PROVIDERS.md).

### Activity Viewer

The Viewer validates input before starting a lookup. For Dash, the isolated Orchard frame handles viewing keys and trial decryption. The page retrieves pool data for it. Core history, proof-checked Platform state and indexed activity have separate sources. See the [Dash implementation](reference/DASH_IMPLEMENTATION.md) and [export schema](../apps/activity-viewer/docs/EXPORT_SCHEMA.md).

### Discovery Scanner

1. The page opens a sandboxed frame. A seed-capable build uses the Secret Vault. A watch-only build keeps the frame but omits seed derivation.
2. The frame prepares public requests. The Network Worker checks operation, parameters and request limits before contacting a provider.
3. Results stay associated with their original input even when several requests finish out of order. Each wallet has separate accounting and cancellation state.
4. The export layer selects report fields and checks them for registered secrets. The [Scanner security notes](../apps/discovery-scanner/SECURITY.md) describe the limits of this check.

## Release ownership

This repository builds both editions. [Dash Community](https://github.com/hobby-eng/dash-wallet-tools) distributes the Dash files separately. The [release procedure](../RELEASING.md) describes the container, launcher builds and attestations. [Verification](VERIFICATION.md) lists the checks and records they produce.

## Dash Community visual identity

The Dash Community theme is derived from the visual principles and palette in the official [Dash BrandBook](https://www.figma.com/design/cCpB1W2IAmoEGXBbGqGsfD/Dash-BrandBook?node-id=219-108&p=f), the [Dash Brand Guidelines](https://www.dash.org/brand-guidelines/), and the primary [Dash documentation marketing page](https://docs.dash.org/en/stable/docs/user/marketing.html). It applies controlled Dash blue, translucent navy surfaces, restrained ribbed geometry, and the official mark over the shared responsive shell. Expected privacy/security notices use calm caution styling; red is reserved for actual errors. Use of Dash branding identifies the target community and does not imply endorsement.
