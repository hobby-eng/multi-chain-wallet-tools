# How the four tools handle wallet data

Each tool is a separate HTML file. Opening one doesn't open the others. To check an address
from the Derivation Tool in the Viewer, copy the address yourself. Both editions work this way.

## Data flow and trust boundaries

The arrows show what each tool can send and where. Only the Viewer and Scanner contact
[network providers](PROVIDERS.md). The table links to each tool’s overview. The [source map](#source-map) lists
entry points for each tool.

```mermaid
flowchart LR
    Seed["BIP39 seed phrase"] --> Offline["Offline Derivation Tool"]
    Offline --> Material["Addresses, keys, descriptors"]

    Seed --> Vault["Scanner Secret Vault<br/>network denied"]
    Watch["Public key or descriptor"] --> Vault
    Vault --> Public["Validated public lookup material"]
    Public --> Worker["Network Worker"]
    Worker --> Providers["Blockchain data providers"]
    Providers --> Worker
    Worker --> Results["Discovery results"]

    Known["Known public address,<br/>Identity, or viewing capability"] --> Viewer["Connected Viewer"]
    Viewer --> Providers

    Psbt["PSBT / script / descriptor"] --> Inspector["Offline Inspector"]
```

| Tool                                                         | What you enter                                       | What leaves the device                                                                                      |
| ------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [Derivation Tool](../derivation-tool/README.md#how-it-works) | A phrase, key or backup                              | No network requests. You control what you copy or export.                                                   |
| [Inspector](../psbt-inspector/README.md#how-it-works)        | A transaction, script or wallet policy               | No network requests. The Inspector cannot check whether an output is still unspent.                         |
| [Viewer](../activity-viewer/README.md#how-it-works)          | A known address, identifier or supported viewing key | The requested public identifiers or a range of encrypted records. The viewing key stays local.              |
| [Scanner](../discovery-scanner/README.md#how-it-works)       | A public account key, descriptor or recovery phrase  | The worker sends public queries derived in the isolated frame. It never needs the phrase or its passphrase. |

**What a provider can learn.** A service can associate requests by IP address and timing.
A batch can reveal that addresses belong together. When an API requires a key, the provider
also receives that credential.

**What isolation covers.** The Scanner's input frame has no direct network access. It can ask
the worker for a fixed set of lookups. In the Viewer, an isolated frame checks encrypted Dash
Orchard records locally. Neither boundary protects against a compromised browser or operating
system. See [Scanner isolation](../discovery-scanner/SECURITY.md) and
[Viewer privacy](../activity-viewer/SECURITY.md).

## Source map

### Derivation Tool

The page lives in [the Derivation Tool source folder](../../apps/key-derivation/src). It calls reusable code
in [packages](../../packages). A shared package is a library that the build includes in the page.

| Step         | Code                                                                                                                                                                                                                                 | Responsibility                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Input        | [Diagnostic panel](../../apps/key-derivation/src/ui/mnemonic-diagnostic-feature.ts) → [MnemonicInspection](../../packages/crypto-core/src/mnemonic-inspection.ts)                                                                    | Checks the phrase and gives the panel its diagnostic data.                |
| Calculation  | [Main wallet](../../apps/key-derivation/src/ui/main-derivation.ts) and [child wallet](../../apps/key-derivation/src/ui/bip85-child-derivation.ts) → [DerivationStream](../../packages/coin-protocols/src/coins/derivation-stream.ts) | Requests batches from the worker and discards undelivered rows.           |
| Results      | [DerivationResults](../../packages/shared-ui/src/derivation-results.ts)                                                                                                                                                              | Keeps each result set and its selected rows.                              |
| Private data | [DerivationSecrets](../../packages/crypto-core/src/secrets.ts)                                                                                                                                                                       | Holds private fields and invalidates access when the result is discarded. |
| Display      | [RenderedSecrets](../../apps/key-derivation/src/ui/secrets.ts)                                                                                                                                                                       | Controls the copy of a secret shown in the page.                          |

### Activity Viewer

The [public address interface](../../apps/activity-viewer/src/external-activity.ts) uses the
[provider clients](../../packages/public-data-providers/src). The
[Dash controller](../../apps/activity-viewer/src/controller.ts)
coordinates [Dash requests](../../packages/dash-network/src) and the
[isolated Orchard frame](../../apps/activity-viewer/src/orchard-boundary-frame.ts).

### Discovery Scanner

The [outer page](../../apps/discovery-scanner/src/shell.ts) starts the
[input frame](../../apps/discovery-scanner/src/index.html) and network worker.
The [gateway](../../apps/discovery-scanner/src/network-gateway.ts) passes requests to the
[worker](../../apps/discovery-scanner/src/network-service.ts) through a
[fixed set of messages](../../packages/network-boundary/src).

### PSBT Inspector

The [application](../../apps/psbt-inspector/src/app.ts) connects the controls to the
[PSBT parser](../../apps/psbt-inspector/src/psbt.ts) and the
[coin-specific implementations](../../apps/psbt-inspector/src/coins).

[Bitcoin Core test vectors](../../apps/psbt-inspector/tests/upstream/bitcoin-core-rpc-psbt.json)

## How the files are built

The [build profile](../../tooling/build-profiles.mjs) selects Multi-Chain or Dash Community.
The [tool manifest](../../tooling/tool-manifests.mjs) lists the coins and features each tool can
include. The builder combines the application's page with the selected libraries. A full build
produces four files per edition. A [custom build](RELEASING.md#custom-builds) can leave out features.

[Adding a coin](EXTENDING.md) · [Security model](../../SECURITY.md#security-model) · [Verification](VERIFICATION.md)
