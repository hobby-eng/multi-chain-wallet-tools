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
  [configured provider](../../docs/PROVIDERS.md). It receives no recovery phrase, seed, private key,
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
- Wallet-wide totals are supplied by the Dash adapter with explicit Duff/credit conversion. Fixed
  mainnet/testnet DIP13 vectors pin the identity path, private key, compressed public key, and
  HASH160; an independent `dashhd` implementation reproduces them during release verification.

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

- Dash Core is a top-level selectable component. When selected, it scans both receive `/0` and
  change `/1` branches. Each branch has independent discovery/gap state and extends through 20
  addresses following its own last used address; the optional change-display setting in the offline
  derivation application has no effect on recovery. Turning Dash Core off also hides and disables
  all subordinate Core-family scans. Platform scans both DIP17 hardened classes 0' (receive) and 1'
  (internal/change), with the configured minimum and a separate post-use gap for each. A public
  class xpub cannot cross to the other hardened class. No convenience maximum is imposed; very
  large scans can exhaust resources and reveal a distinctive query pattern.
- Extra Dash Core-chain balance families are opt-in: legacy mobile Core, Dash Mobile CoinJoin ·
  DIP9 external/internal, and masternode holdings. Identity funding is a separate enrichment step
  for identities already discovered: it retrieves the reported asset-lock transaction and compares
  its credit-key HASH160 with locally derived registration funding keys. It does not discover
  orphaned/unconsumed asset locks or scan bound/unbound top-up, invitation, or address/shielded
  top-up branches. Provider auth keys are excluded because they are credentials rather than balance
  paths; contact-payment paths require additional identity/contact metadata. Unsupported paths
  inferred from enum discriminants are not scanned.
- Historical zero-balance Core/Platform rows and spent/outgoing Orchard activity are off by
  default. FVK scans process spent records internally to reconstruct nullifier state and balance
  after complete traversal. IVK-only scans cannot derive spend nullifiers or prove a spendable
  balance; OVK-only scans cannot recover an owned balance. Enabling history can be extremely slow
  and privacy-revealing for CoinJoin-heavy wallets.
- Orchard lifetime figures are locally reconstructed note/output aggregates. They distinguish
  external received, external sent and self/change values and expose proof-verified pool positions,
  but must not be interpreted as transaction counts, transaction fees, block times or transaction
  timestamps.
- Platform payment-address and identity balances remain proof-verified through DAPI. Lifetime
  totals, event counts and first/last-seen timestamps are auxiliary Platform Explorer metadata: the
  Network Worker requires a synchronized network-matching index, validates the response shape and
  resource identifier, and the vault rejects the metadata unless its balance exactly equals the
  DAPI-proof-verified balance. History failure never becomes a zero balance and does not invalidate
  an otherwise authoritative discovery result.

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
- Core balances come only from DashScan after its synchronization check and indexed-tip query. This
  avoids an optional provider making recovery unavailable or throttling a large scan, but DashScan
  remains an external index rather than a consensus proof. The section always discloses its
  single-source status, and every funded address/path must be verified with a standard Dash wallet
  before funds are moved.
- The application does not sign or broadcast transactions. Use a standard Dash wallet for the
  actual recovery.

## Embedding the page

- A `<meta>` CSP cannot enforce `frame-ancestors`. The shell therefore starts only as the top
  document: inside another page's frame it shows a short message and creates neither the vault nor
  the Network Worker. Direct `file://` use has no hosting response to configure; if this artifact
  is served over HTTP, the server must add `Content-Security-Policy: frame-ancestors 'none'` (and
  preferably `X-Frame-Options: DENY`) to prevent clickjacking.

See the root [security model](../../docs/SECURITY_AUDIT.md) for the complete threat model.
