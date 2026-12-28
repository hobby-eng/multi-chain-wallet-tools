# How the four tools handle wallet data

Each tool is a separate HTML file. Opening one doesn't open the others. To check an address
from the Derivation Tool in the Viewer, copy the address yourself. Both editions work this way.

## Data flow and trust boundaries

The arrows show what each tool can send and where. Only the Viewer and Scanner contact
[network providers](PROVIDERS.md). The [source map](#source-map) links to each tool's entry points.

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

See the [security policy](../../SECURITY.md#network-access-and-isolation) for privacy risks,
browser permissions and the limits of isolation.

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

The [desktop launcher](../../apps/key-derivation/launcher) checks the embedded page's SHA-256
and binds a system-assigned port on `127.0.0.1`. It accepts only `GET` and `HEAD` for `/` with
the expected `Host`. Requests and responses have ten-second deadlines and the server accepts up
to 16 connections.

Changing the wallet or range or pressing **Clear** terminates a known-address search. The
page clears its retained seed buffer and ignores late replies. The worker's Blob URL
stays available until startup succeeds, fails or times out.

### Activity Viewer

The [public address interface](../../apps/activity-viewer/src/external-activity.ts) uses
[provider clients](../../packages/public-data-providers/src). The
[controller](../../apps/activity-viewer/src/controller.ts) coordinates
[Dash requests](../../packages/dash-network/src) and the
[isolated Orchard frame](../../apps/activity-viewer/src/orchard-boundary-frame.ts).

In builds with Orchard, the frame owns both input modes, the key decoder and trial decryption.
Its policy blocks network requests, workers and child frames. It removes WebRTC in its own
environment. The outer page receives validated public inputs, pool ranges, progress and
matching records. Editing the input or cancelling a query invalidates outstanding results.

### Discovery Scanner

The [outer page](../../apps/discovery-scanner/src/shell.ts) starts the
[Secret Vault](../../apps/discovery-scanner/src/index.html) and the Network Worker. Inside another
frame it starts neither. The vault runs in an opaque-origin `srcdoc` frame without same-origin
or download permissions. Its policy denies connections and workers. It asks the outer page to
copy public results to the clipboard.

#### Request validation

The [gateway](../../apps/discovery-scanner/src/network-gateway.ts) and
[worker](../../apps/discovery-scanner/src/network-service.ts) use a message port that accepts
only 18 fixed read operations. The [protocol](../../packages/network-boundary/src) carries no
arbitrary URL or derivation callback. The worker validates the network, address type, checksum
and batch size. Separate protocol checks apply to pool ranges.

The vault checks public requests against registered secret values. A request made entirely of
protocol constants and a cursor needs [a different check](EXTENDING.md#discovery-scanner-coin-adapters).
These filters assume trusted vault code. An opaque field such as a 20-byte identity hash cannot
establish how its sender constructed the bytes.

For Cardano the worker holds a redacted `ProviderKey`. Only two permitted reads attach
`project_id`. The vault checks the order of stake accounts, ownership of each address and
unspent output, and rejects duplicates.

#### Request limits and cancellation

Each phrase has its own seed, checks and results. A shared queue limits the batch to five
concurrent network operations and observes cancellation while waiting. Results retain input
order. Orchard reads each page once across the batch. The vault processes it with each
wallet's viewing key and clears the byte arrays before advancing. A trapped scan cannot export
a report. See [WASM memory limits](../../SECURITY.md#secret-handling-and-memory).

[Platform queries](../../apps/discovery-scanner/src/dash-platform-network.ts) use separate SDK
connections for addresses, identities and shielded records. The SDK has an eight-second connection
timeout and a ten-second request timeout. The worker makes at most three attempts with fresh
connections and a delay between attempts. It disables SDK retries and stops on cancellation
or an invalid argument. A failed proof leaves that section unavailable.

#### Export checks

Before caching CSV or JSON the vault checks individual values for registered secrets, including
hexadecimal, Base64, percent-encoded and separator-obscured forms. It then clears the pattern
guard. A second port takes an approved report and format to the shell, which builds XLSX from
the JSON when requested. The shell chooses the filename and MIME type and creates a local Blob.
Both sides use the same [monotonic deadline](../../packages/network-boundary/src/iframe-protocol.ts).
[Late download messages](../discovery-scanner/HELP.md#export-scanner)

#### Build checks

The build rejects network SDK imports in the vault and secret derivation or guard code in
the Network Worker. The shell permits HTTPS and Blob workers. It revokes the worker URL after
the ready message. Startup checks the sandbox, the vault's policy, parent DOM isolation and
the worker handshake. Inline scripts and styles use SHA-256 hashes.

For builds with Evo, the verifier checks permitted SDK imports and rejects known write and
key-handling functions. The pinned worker bundle has two reviewed dynamic constructors in
generic or Node-only glue. A count change or a constructor in the shell or vault fails the build.
Browser policy denies `unsafe-eval`. These checks cover the reviewed SDK surface only.
The Orchard build remaps local paths and verification rejects known home-directory prefixes.

### PSBT Inspector

The [application](../../apps/psbt-inspector/src/app.ts) connects the controls to the
[PSBT parser](../../apps/psbt-inspector/src/psbt.ts) and the
[coin-specific implementations](../../apps/psbt-inspector/src/coins).

The parser rejects duplicate keys, non-minimal CompactSize encodings, trailing bytes and
unsupported versions. It bounds collection sizes and checks known fields, previous output
references and partial signature encodings. Editing an input invalidates its verification result.
The descriptor decoder checks origins, argument counts and multipath bounds before expanding
scripts. The compiler checks literal x-only points in custom Tapscript.

The Multi-Chain build embeds `btcutil-js` for BIP-322 message verification. The Dash Community
build omits it. Both work without network access, storage, child frames or external assets.

[Bitcoin Core test vectors](../../apps/psbt-inspector/tests/upstream/bitcoin-core-rpc-psbt.json)

## How the files are built

The [build profile](../../tooling/build-profiles.mjs) selects Multi-Chain or Dash Community.
The [tool manifest](../../tooling/tool-manifests.mjs) lists the coins and features each tool can
include. The builder combines the application's page with the selected libraries. A full build
produces four files per edition. A [custom build](RELEASING.md#custom-builds) can leave out features.

[Adding a coin](EXTENDING.md) · [Security model](../../SECURITY.md#security-model) · [Verification](VERIFICATION.md)
