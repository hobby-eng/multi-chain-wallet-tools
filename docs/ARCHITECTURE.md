# How the four tools handle wallet data

Each tool is a separate HTML file. Opening one doesn't open the others. To check an address
from the Deriver in the Viewer, copy the address yourself. Both editions work this way.

## Data flow and trust boundaries

The arrows show what each tool can send and where. Only the Viewer and Scanner contact
[network providers](PROVIDERS.md). Click a tool name below the diagram for its
code and processing steps.

```mermaid
flowchart LR
    Seed["BIP39 seed phrase"] --> Offline["Offline Deriver"]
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

| Tool                                                        | What you enter                                       | What leaves the device                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [Deriver](../apps/key-derivation/README.md#how-it-works)    | A phrase, key or backup                              | No network requests. You control what you copy or export.                                                   |
| [Inspector](../apps/psbt-inspector/README.md#how-it-works)  | A transaction, script or wallet policy               | No network requests. The Inspector cannot check whether an output is still unspent.                         |
| [Viewer](../apps/activity-viewer/README.md#how-it-works)    | A known address, identifier or supported viewing key | The requested public identifiers or a range of encrypted records. The viewing key stays local.              |
| [Scanner](../apps/discovery-scanner/README.md#how-it-works) | A public account key, descriptor or recovery phrase  | The worker sends public queries derived in the isolated frame. It never needs the phrase or its passphrase. |

**What a provider can learn.** A service can associate requests by IP address and timing.
A batch can reveal that addresses belong together. When an API requires a key, the provider
also receives that credential.

**What isolation covers.** The Scanner's input frame has no direct network access. It can ask
the worker for a fixed set of lookups. In the Viewer, an isolated frame checks encrypted Dash
Orchard records locally. Neither boundary protects against a compromised browser or operating
system. See [Scanner isolation](../apps/discovery-scanner/SECURITY.md) and
[Viewer privacy](../apps/activity-viewer/SECURITY.md).

## How the files are built

The [build profile](../tooling/build-profiles.mjs) selects Multi-Chain or Dash Community.
The [tool manifest](../tooling/tool-manifests.mjs) lists the coins and features each tool can
include. The builder combines the application's page with the selected libraries. A full build
produces four files per edition. A [custom build](BUILD_MODULES.md) can leave out features.

[Adding a coin](EXTENDING.md) · [Security model](SECURITY_AUDIT.md) · [Verification](VERIFICATION.md)
