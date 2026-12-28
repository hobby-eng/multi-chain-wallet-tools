# Wallet Discovery Scanner security boundary

- This application accepts a mnemonic while online and therefore has the highest host-risk profile
  in the suite. Prefer a clean dedicated device and move recovered funds to a new phrase.

## Isolation and public requests

- The mnemonic UI, BIP39/HD derivation and Orchard FVK scanner run inside a sandboxed `srcdoc`
  Secret Vault with an opaque origin (no `allow-same-origin`), no `allow-downloads`,
  `connect-src 'none'`, and `worker-src 'none'`. That realm has no Evo SDK, `fetch`,
  XMLHttpRequest, WebSocket, direct Blob-URL, or download code.
  The outer page starts the **Network Worker**. A message port accepts only 18 fixed read operations.
  The worker validates the coin, network, checksum, address type and batch size before calling a
  [configured provider](../dev/PROVIDERS.md). It receives no recovery phrase, seed, private key,
  viewing key or derivation callback.

For Cardano, the worker holds the Demeter key in a redacted `ProviderKey`. Only the two authorised
reads send it in the `project_id` header. The vault rechecks the order of the stake accounts and
verifies that each address and unspent output belongs to the requested stake key and appears once.

- Phrase, passphrase, seed, derived Orchard FVK, Cardano's CIP-3 roots and the person's Demeter API
  key are also registered with a last-boundary egress guard; Cardano's public request arguments are
  the stake addresses alone, and the key crosses only inside the payload field its two operations
  name. It checks the public RPC payload before it crosses the port, but is deliberately treated as
  a secondary tripwire rather than the security boundary. The one exception is the Orchard pool
  page request, which holds only the network, a pool position and the page size, none of them taken
  from a phrase: it is held to the Network Worker's own format check instead, so that a short
  passphrase equal to a position cannot stop every phrase's shared Orchard pass.

## Request limits and cancellation

- The guard cannot protect against a malicious browser, extension, modified HTML, compromised OS,
  screen capture or memory inspection.
- Each phrase owns independent seed, guard, accounting and result state. Batch phrases run
  sequentially by default; optional two-to-five phrase concurrency preserves ordered result slots
  but can increase DAPI tail latency. A shared abort-aware semaphore caps aggregate network work at
  five. Only public trusted Evo connection/quorum state exists in the Network Worker, with separate
  SDK instances for Platform addresses, identities, and Orchard. Batch Orchard uses a single page
  stream: each page is applied to every phrase-specific FVK and its byte arrays are wiped before
  the next page. No full-pool cache, seed, or FVK crosses the RPC channel.
- DAPI operations use a 10-second SDK timeout, disable nested SDK retries, and allow at most three
  explicit attempts through fresh purpose-specific SDK connections with a short bounded backoff.
  Identity discovery performs one unique-key proof lookup per standard ECDSA candidate and limits
  that shared SDK connection to two concurrent lookups. Invalid-argument failures are not retried.
  Retry exhaustion is represented as a failed, non-authoritative section; it is never converted
  into a zero balance. A progress heartbeat makes a pending proof/retry distinguishable from a
  stalled UI.

## Browser and build restrictions

- The outer shell CSP permits HTTPS and Blob workers because its isolated Network Worker and pinned
  Evo SDK require them. The Network Worker Blob URL is retained until an explicit ready message and
  then revoked. The inner vault denies all connections and workers. Both immutable inline scripts
  and both style elements are authorized by build-time SHA-256 CSP hashes rather than
  `unsafe-inline`; `'unsafe-eval'` remains forbidden. The SDK has no separate read-only browser
  entry point, so the release verifier applies the Evo SDK check that the
  [Viewer's security boundary](../activity-viewer/SECURITY.md) describes: an allowlist of value
  imports, and the refusal of the facade methods and WebAssembly functions that write or take key
  material. This remains a defense-in-depth check over the reviewed SDK surface, not a proof over
  future SDK APIs.
- The pinned Evo/wasm-bindgen Worker bundle contains exactly two known dynamic-code constructors in
  generic or Node-only glue. The browser CSP does not grant `'unsafe-eval'`, active Recovery read
  paths do not require them, and the build fails if their reviewed count changes or if any appears
  in the Secret Vault or shell.
- The build graph is a security gate: it rejects Evo/network-service inputs in the vault bundle and
  secret derivation/guard inputs in the Network Worker bundle. Artifact verification rechecks
  sandbox flags, both CSPs, the fixed RPC allowlist, response-boundary assumptions and the absence
  of arbitrary-URL RPC fields. Startup fails closed unless parent-DOM isolation, the vault CSP and
  the worker handshake are observed at runtime.
- The Orchard WASM build remaps private machine paths; release verification rejects common Unix and
  Windows user-profile path prefixes in the binary.
- A trapped Orchard WASM scan fails closed and cannot produce an export. The release profile uses
  `panic=abort`, so Rust destructors do not run after an internal panic and secret-derived bytes
  may remain in that module's linear memory until the instance is discarded. JavaScript callers
  still clear mutable viewing-key references in `finally`; adding destructor-only zeroization would
  not remove this residual panic path.

## Balance and history limits

A scan covers the selected paths and the responses the providers returned. Check the
[coverage settings](HELP.md#scan-coverage) and the last completed index for each branch.
A gap of unused addresses can stop discovery before a later account or address. A public key
for one branch cannot establish the contents of another hardened branch.

| Source of uncertainty | How it affects the result                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wallet format         | Bitcoin address families and EVM wallet paths can lead to different accounts from the same seed. Choose the wallet's original format.                                                           |
| Current balance only  | A provider without history can miss earlier use. Hiding spent resources also hides some zero-balance results.                                                                                   |
| Tokens                | A positive balance can identify an address with no native coins. An emptied token account can leave no evidence in a balance-only response.                                                     |
| Multiple identifiers  | Count a Hedera account once even when several keys resolve to it.                                                                                                                               |
| Indexed activity      | An index can lag behind the chain. A missing history response leaves activity unknown.                                                                                                          |
| Proof of a balance    | Dash Platform state proofs cover the requested balance. Explorer totals and dates come from a separate index. The Scanner rejects history when its balance disagrees with the verified value.   |
| Shielded activity     | A complete scan with a full viewing key can establish a spendable balance. Incoming or outgoing views alone cannot. Note counts and amounts do not establish transaction counts, fees or times. |

Very large ranges increase memory use and reveal a distinctive pattern of requests to providers.
Check the [data sources](../dev/PROVIDERS.md) before deciding how much of a wallet to scan at once.

## Clearing and exporting results

- Phrase fields remain visible-but-concealed by default so a changed configuration can be scanned
  again. Optional clear-on-start removes those controls and deliberately requires re-entry; there
  is no hidden phrase cache for a later scan.

### Which files can be saved

The vault renders CSV and JSON at scan completion. Before caching either report it checks
individual values for registered secrets, including hexadecimal, Base64, percent-encoded and
separator-obscured forms. It clears the pattern guard immediately after this check. The shell
generates XLSX from approved JSON and never receives the scan inputs.

A second `MessagePort` connects the original vault document to the shell's export handler.
Only a prevalidated report and the choice of CSV, JSON or XLSX cross this port. The shell chooses
the filename and MIME type and creates a local Blob. It accepts no arbitrary download URL.

**Timeouts.** Both sides use a shared monotonic deadline. The shell discards a file that
isn't ready after 15 seconds. The vault waits another two seconds for the reply. If the shell
saved the file just before the deadline and the vault was busy, the first message can say the
export failed. Check your downloads before retrying. A late reply can correct that message within
a minute unless you cleared the results or began a new scan.

### What the checks can miss

- The pattern guard does not detect every encoding or a secret split across multiple fields or
  messages. It is a tripwire; the network-denied vault and fixed RPC boundary provide the
  structural isolation.
- The identity lookup field is necessarily a 20-byte opaque HASH160. A compromised vault could
  misuse successive valid-looking identity hashes as a low-bandwidth covert channel; the isolation
  protects against a compromised network side, not arbitrary malicious code already executing
  inside the secret-bearing vault. Verify the artifact hash and use a clean browser/OS.
- A synchronized index can still give incorrect data. For example, Dash Core uses DashScan as
  its only balance source. Confirm the address, path and amount in a trusted wallet for that
  network before acting on a result. The Scanner cannot sign or broadcast a transaction.

## Embedding the page

- A `<meta>` CSP cannot enforce `frame-ancestors`. The shell therefore starts only as the top
  document: inside another page's frame it shows a short message and creates neither the vault nor
  the Network Worker. Direct `file://` use has no hosting response to configure; if this artifact
  is served over HTTP, the server must add `Content-Security-Policy: frame-ancestors 'none'` (and
  preferably `X-Frame-Options: DENY`) to prevent clickjacking.

See the root [security model](../../SECURITY.md#security-model) for the complete threat model.
