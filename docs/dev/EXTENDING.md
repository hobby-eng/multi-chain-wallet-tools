# Extending the wallet tools

[Developer documentation](README.md) · [Derivation Tool](#derivation-tool) · [Activity Viewer](#viewer-network-providers) · [Discovery Scanner](#discovery-scanner-coin-adapters) · [PSBT Inspector](#psbt-inspector) · [MnemoCode](#updating-mnemocode)

Start with the [source map](ARCHITECTURE.md#source-map) for the tool you want to change.
A new address format needs a derivation adapter. Looking up balances or history also requires a
provider and a way to translate its replies into the fields the tool displays.

## Derivation Tool

Implement a function that accepts one bounded internal derivation batch and returns
`DerivationResult`. A result contains protocol-neutral metadata, optional account-level
`basicSummary` and advanced `summary` fields, an optional privacy-sensitive `watchOnly` export,
sequential row objects, and basic/advanced `ResultField` arrays.

Every field declares a stable key, user-facing label, string value, and whether it is sensitive.
Account-scoped keys normally belong in a summary. If a recovery workflow explicitly repeats one
beside each address (as Dash Shielded Basic does), the label and description must state that it is
account-wide and identical across those rows.

Add metadata in a protocol-specific module under `packages/coin-protocols/src/coins/adapters/`,
then explicitly compose it into `registry.ts` and add its derivation implementation to
`runtime-registry.ts`. This split keeps cryptographic code and Orchard WASM out of the main UI
bundle while preserving one declarative adapter model.

Do not add a new adapter to `dash-registry.ts` or `dash-runtime-registry.ts` unless it is part of
Dash Core, Platform, Identity, or Orchard. Dash Community is an explicit allowlist: adding a future
coin to Multi-Chain must not change the Dash graph.

`assertDashOnlyGraph` in `tooling/build-profiles.mjs` enforces this rule over every esbuild
metafile. Any newly reachable coin module outside the Dash allowlist fails all Dash Community
builds until the boundary is reviewed and changed deliberately.

Each adapter declares the following fields.

- a unique ID, coin-family group, full label, and concise horizontal-tab `variantLabel`;
- network behavior (the UI consistently presents `Mainnet` / `Testnet`);
- defaults and optional numeric limits;
- an optional internal `batchSize` when the adapter needs less than the default 50 results per
  call; this is not a user-visible total limit;
- optional branch/key-class control metadata;
- optional standardized `addressBranches` metadata when the protocol has distinct external/receive
  and internal/change chains; this enables generic independent Receive/Change result tabs without
  coin-ID logic in the UI;
- a path preview function;
- field-role keys for address, public-key, and private/spending-key bulk actions;
- optional protocol-specific `addressesEqual` behavior when exact string equality is not correct;
- the derivation function.

The UI derives unique coin-dropdown entries from adapter groups and variant tabs from the adapters
inside the selected group. Set `defaultVariant: true` on at most one adapter per group; otherwise
the first registered variant is used.

Use `addressBranches` only when the protocol really defines standardized external/receive and
internal/change chains. The generic controller will run the same adapter for both branch numbers
using the same account, network, start index and count, then maintain independent
result/selection/paging/export state.

The adapter defines whether those selectors are hardened: DIP17 uses receive class `0'` and the
reserved optional internal/change class `1'`, whereas BIP44 uses non-hardened `/0` and `/1`. Supply
`addressBranches.help` when that distinction needs a short explanation.

Keep unrelated or arbitrary path components in `branchControl`; do not assign change semantics to
unknown classes or diversifier scopes. Rendering consumes field arrays. Export uses the declared
roles, current display mode, active branch, and selected indices. It never switches on adapter IDs.

### Addition checklist

1. Add the coin/network constants to a dedicated typed module; cite their authoritative source.
2. Reuse audited primitives. Do not implement low-level cryptography when a maintained library
   exists.
3. Add a derivation module under `packages/coin-protocols/src/coins/<family>/` returning generic
   results.
4. Keep per-address everyday values in `basic`; put per-address raw diagnostics and alternate
   encodings in `advanced`. Put account-scoped everyday material in `basicSummary` and additional
   root material in `summary`.
5. Mark every spending secret and privacy-sensitive viewing value with `secret: true`.
6. Add the adapter and role mappings to the registry. Only classify keys that actually match the
   action label; viewing keys are not spending/private keys.
7. If the protocol has a standardized watch-only representation, return it through `watchOnly` with
   a safe filename/MIME type, mark it privacy-sensitive, and test round-trip acceptance by its
   intended consumer.
8. Add authoritative fixed vectors and, where possible, an independent cross-library check. If
   `addressBranches` is declared, independently verify at least one `/0` and `/1` child for every
   affected address format.
9. Add malformed-input, network-separation, index-bound, representation, bounded address-search,
   and independent branch-state tests.
10. Run `pnpm verify`, inspect the generated checksum, and manually smoke-test the copied artifact
    offline.
11. Confirm that every added dependency's license is compatible with distribution, preserve its
    notices, and update README and dependency/license/Dash reports if standards or dependencies
    changed. The project's MIT license does not replace an upstream license.

If a future protocol needs a genuinely new control shape beyond network/account/branch/start/count,
extend the adapter metadata with a declarative control descriptor and keep the UI generic. Do not
add coin-ID conditionals to `apps/key-derivation/src/ui` or `packages/export-core`.

### Result-key stability

Field keys are an internal schema used by exports. Labels may improve without breaking role
mappings, but changing a key requires updating its adapter role and tests. Avoid overloading one
key with different semantics. Taproot child and tweaked secrets, for
example, deliberately have different keys.

## WASM protocols

Keep complex official Rust integrations behind a narrow adapter. Validate every value crossing the
WASM boundary (type, length, count, and sequential index), pin the upstream git commit in
`Cargo.lock`, embed the resulting bytes, and add a runtime vector test against the generated
WASM in addition to the native Rust tests.

## Updating MnemoCode

[MnemoCode](https://github.com/hobby-eng/mnemocode) maintains its formats and recovery rules.
Wallet Tools embeds the [published WASM files](../../packages/recovery-mnemocode-wasm/source.json)
and supplies the page controls, file handling and local worker. The
[profile selector](../../tooling/mnemocode-wasm-plugin.mjs) chooses one file per page.

| Page                               | Embedded profile                                    |
| ---------------------------------- | --------------------------------------------------- |
| Multi-Chain Derivation Tool        | `multi-chain/key-derivation`                        |
| Dash Community Derivation Tool     | `dash-community/key-derivation`                     |
| Discovery Scanner in both editions | `multi-chain/discovery-scanner` for candidate lists |

Custom builds keep the selected profile intact. Excluding `mnemocode-cards` removes the card
controls. To omit the whole module from the Derivation Tool, exclude `mnemocode`.

1. Follow [MnemoCode's download instructions](https://github.com/hobby-eng/mnemocode/blob/main/docs/CLI.md#download-verification)
   to verify the release and its signed `SHA256SUMS`. Use the same release tag for the archive
   and the Git checkout.
2. Compare `decoy-sample-data.ts` and `decoy-samples.ts` in
   [recovery-backup](../../packages/recovery-backup/src/) with `crates/mnemocode-cards/src/details.rs`
   at that tag. The binding doesn't export the sample card identities.
3. Set the paths, tag and verified signing fingerprint below. The
   [importer](../../tooling/sync-mnemocode-wasm.mjs) takes the licence files from the named commit.
   It checks the archive hash, each profile's files and the version across all three manifests.
4. Review the changes to `source.json` and the profile files. Run the offline check and the
   [browser checks](VERIFICATION.md#browser-checks) for both editions, including candidate import.

```sh
pnpm sync:mnemocode --archive "$ARCHIVE" --sums "$SUMS" --source "$MNEMOCODE_REPO" \
  --ref "$TAG" --signing-key "$FINGERPRINT"
pnpm verify:mnemocode
```

For local development, `--unreleased "reason"` records an unpublished revision. CI and the
reproducible build require a published release. A provenance warning about an unreachable upstream
leaves the tag and commit unconfirmed even if the local hashes match.

## Viewer network providers

Public-history services remain outside the UI. Bitcoin and Ethereum implement the common
`RecoveryHistory` contract through the Multi-Chain network service; Dash Core history implements
`CoreAddressProvider`, and Platform address history implements `PlatformHistoryProvider`. Every
replacement provider must:

1. expose separate, explicit Mainnet and Testnet endpoints;
2. support direct browser CORS requests from a standalone `file://` document;
3. preserve monetary values as exact atomic integers—satoshis, wei, duffs, or Platform
   credits—never floating-point coin amounts;
4. cap and validate pagination locally even if the server ignores its requested limit;
5. treat missing addresses as empty history, while treating malformed and incomplete responses as
   failures or explicit partial results;
6. receive mocked parser/pagination/failure tests and explicit live Mainnet/Testnet smoke tests.

When an index exposes synchronization and tip metadata, require and display it rather than assuming
freshness. Keep consensus-backed state separate from indexed history. The Platform adapter supplies
history and aggregates, while current balance/nonce continue to come from Evo SDK `getWithProof`;
the viewer compares them and gives the proof-verified values precedence.

New public-address adapters use the normalized `PublicActivityExport` contract in
`apps/activity-viewer/src/export-public.ts`. When changing detailed Dash result schemas, extend the
`ViewerExportState` discriminated union, CSV/JSON mappings, and XLSX worksheet routing.

Add exact-integer, empty-result, filename, worksheet-grouping, and spreadsheet-formula-injection
tests. Never pass the raw input control or a viewing/private key into export state.

## Discovery scanner coin adapters

The connected Wallet Discovery Scanner has a separate extension boundary from offline derivation.
Implement `RecoveryCoinAdapter` under `apps/discovery-scanner/src/coins/<family>/`. A coin enters a
build in two steps.

It must be in the Scanner's coin list in `tooling/tool-manifests.mjs`, from which a build's
`options.coins` come. Then `discoveryRegistrySource` in `tooling/discovery-composition.mjs`
composes each selected coin: an EVM network from its row of the EVM network table and an account
coin from its row of the account coin table, each inlined into its family's factory, and any other
coin from its own adapter modules, which `selectedAdapter` finds by name:
`apps/discovery-scanner/src/coins/<id>/index.ts` exporting `<ID>_RECOVERY_ADAPTER` for a build with
both scans, `seed.ts` exporting `<ID>_SEED_RECOVERY_ADAPTER` for seed discovery alone, and
`watch-adapter.ts` exporting `<ID>_WATCH_ONLY_RECOVERY_ADAPTER` for watch-only discovery alone.

Cardano, scanned from seed phrases only, always gets its seed adapter, and a stablecoin has no
adapter of its own: its networks' adapters read it. Besides these the composition names no coin,
and a coin missing from the manifest reaches no build.

A coin adapter receives one already-parsed seed input, a typed scan configuration, an abort signal,
a progress callback, and a live-finding callback. It returns protocol-neutral sections, exact
atomic balances, public discovery fields, and an internal locator that
is deliberately excluded from exports.

For a new recovery coin:

1. Derive all keys only inside the network-denied Secret Vault. Do not import a network SDK,
   `fetch`, XMLHttpRequest or WebSocket into a coin adapter or any file reachable from the vault
   bundle.
2. Add each required public read to the discriminated allowlist in
   `packages/network-boundary/src/protocol.ts` and its protocol modules, implement it in
   `apps/discovery-scanner/src/network-service.ts`, and call it through
   `RecoveryScanContext.networkApi` plus `RecoveryNetworkGateway`. Never add a generic URL, HTTP
   body, SDK-method name, executable callback or proxy-style operation to the protocol. Keep the
   Network Worker free of BIP39, seed and private/viewing/spending-key modules.
3. Register the mnemonic, BIP39 passphrase, seed bytes, extended private keys, private/spending
   keys, and privacy-sensitive viewing keys with `SecretEgressGuard`. Pass the minimum public RPC
   payload—individual addresses or public-key hashes/descriptors—to
   `RecoveryNetworkGateway.runPublic`, whose guard checks it immediately before port transfer. Do
   not give the guard a request made only of the network, a protocol cursor and constants, such as
   the Orchard pool page request (the network, a pool position and the page size): the guard cannot
   tell a short passphrase such as `0` from the position it equals. Hold such a request to an exact
   format check instead, in the vault (as
   `apps/discovery-scanner/src/coins/dash/shielded-stream.ts` does for the Orchard page) and in the
   Network Worker's payload validators (`apps/discovery-scanner/src/network-executor.ts`);
   `docs/discovery-scanner/SECURITY.md` names the exception. The guard is defense in depth;
   opaque-origin sandboxing and `connect-src 'none'` are the primary barrier.
4. Do not impose a convenience maximum on address counts. Validate against the protocol's actual
   index space, derive in bounded batches, emit progress/findings after each batch, and check
   cancellation while queued and between batches. Keep batch size and user total separate concepts.
   For HD account discovery, treat the configured count as a minimum and document/test the
   protocol's post-use gap rule; output filtering must never change discovery state.
5. Preserve atomic values as `bigint`; never parse cryptocurrency amounts through floating-point
   numbers.
6. Keep consensus/proof-verified state separate from third-party indexed history. Mark partial,
   failed, and provider-reported results explicitly.
7. Make exports a one-way public-data projection. Never export the internal locator or any phrase,
   seed, private/spending key, extended private key, or viewing key. Retain CSV formula hardening.
8. Add fixed derivation vectors, mocked multi-batch and secret-egress tests, malformed response
   tests, cancellation tests, concurrency-limit/order tests, Mainnet/Testnet separation, and
   explicit live smoke commands using only a documented public vector. Extend the artifact verifier
   so it fails if the vault bundle reaches the new network implementation or the worker reaches
   secret derivation code; validate every structured-clone response inside the vault before
   accounting.
9. Update `README.md`, `SECURITY.md`, `docs/dev/VERIFICATION.md` when relevant,
   `docs/THIRD_PARTY_NOTICES.md`, and `docs/dev/RELEASING.md` before publishing.

The current Dash implementation is split into `core-scanner.ts`, `platform-scanner.ts`,
`identity-scanner.ts`, and `shielded-scanner.ts`. Bitcoin variants share one Bitcoin family
adapter/configuration for Legacy, Nested SegWit, Native SegWit, and Taproot, while every build
composes Ethereum, as each EVM network, from its row of the EVM network table with the EVM family's
factory, which scans the three supported EOA layouts
(`apps/discovery-scanner/src/coins/ethereum/index.ts` builds the same adapter for the tests only).

The generic app (`apps/discovery-scanner/src/start.ts` and the controller it starts) owns ordered
batch scheduling and the shared request semaphore; coin modules own protocol discovery.

Adding another coin must not add coin-ID branches to the generic app, nor to the vault's entry,
which the build composes from the selected coins (`discoveryAppEntry` in
`tooling/discovery-composition.mjs`).

## PSBT Inspector

The fourth application is intentionally not part of the derivation or discovery adapter registries.
Adding a chain or transaction/policy feature to the Inspector is a cross-cutting parser change:
update the explicit `PsbtChain` and network model, transaction framing and field schema,
address/script rules, descriptor or policy context, UI controls, edition build substitutions, and
artifact gates together.

Do not make an unsupported chain appear available through a presentation-only selector.

Consume consensus and policy bounds from `apps/psbt-inspector/src/consensus-limits.ts`; do not
duplicate numeric limits in parsers or builders. New PSBT fields need exact key/value framing rules
plus any deterministic cross-field relationship checks the UI claims to verify.

Relationships outside the implementation's proof scope must remain visibly **not verified** rather
than being inferred from successful parsing.

Every extension requires official stored vectors where available, independent script/address
comparisons, malformed and boundary cases, both relevant edition profiles, and direct `file://`
Chromium/Firefox coverage. A Dash Community change must also update its counted shared-decoder
allowlist or forbidden markers deliberately and prove that Bitcoin-only
providers and controls remain absent.

## Document a control

Give the control a stable help tag. Write the field definition, limits and error messages once
in `docs/<tool>/HELP.md`, for example [Derivation Tool help](../derivation-tool/HELP.md). Put shared terms and
network formats in the [common reference](../HELP.md). An anchor belongs to exactly one file.
The build looks up that file when it adds the **More** link.

Run `pnpm help:stubs` to find missing tags. Move any new placeholder from the common reference
to its permanent section and replace it with the finished text. Add the task to `docs/<tool>/GUIDE.md`
only if the user needs new steps. The application README lists the capability and links to the guide.
