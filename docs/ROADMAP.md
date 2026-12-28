# Roadmap

This file tracks planned capabilities and upstream changes that require follow-up before support can be claimed.

## BIP39 generation with one chosen word

Implemented for v0.2.0 as "Generate with a chosen word" in Generate & Derive (`apps/key-derivation/src/ui/chosen-words-feature.ts`), with the generator in `packages/crypto-core/src/bip39-chosen-words.ts`. It draws a new phrase that holds a chosen word and never a ruled-out one, so a phrase can carry a word the person picks while its other words stay random and its checksum is calculated. Every item below is done.

- [x] An optional generation mode for every supported BIP39 word count: one word from the English BIP39 list, at a one-based position or anywhere, and one word never to use. It only draws new phrases; it never edits an existing recovery phrase or repairs it into a different wallet.
- [x] Fresh entropy from `crypto.getRandomValues()`, and the checksum calculated by BIP39's SHA-256 rule, never chosen. A word at a position other than the last sets its 11 entropy bits directly; a word in the last position sets its entropy bits and accepts only a draw whose checksum bits match; a word anywhere and the word never to use are met by rejection sampling. Every phrase that meets the wishes is equally likely.
- [x] The search runs locally and briefly: the allowed wishes need at most about 256 draws on average, so it runs in one go without progress, and a cancellation before it starts stops it. Discarded draws are wiped and never logged. The phrase then takes the ordinary generation and diagnostic flow, also with the generation options that check the phrase.
- [x] The page marks the mode "Not recommended" and states its cost: a word at a position takes about 11 random bits, a word anywhere about 7, and the panel shows the random bits left at every phrase length.
- [x] Fast tests cover word membership, position bounds, the supported lengths, checksum validity, the last-word case and the evenness of the draw (`packages/crypto-core/tests/bip39-chosen-words*.test.ts`); the startup self-test checks the bit placement, the checksum and known phrases (`packages/verification/src/bip39-self-test.ts`).

## Dash Platform asset-lock funding

- [ ] Add independent discovery of unused Identity registration/top-up asset-lock credits when Dash Platform and Evo SDK expose a proof-verifiable query for locating the relevant asset-lock outputs and determining their consumed state.

The current scanner only enriches a Dash Platform Identity that was already discovered. When Platform Explorer reports its Core funding transaction, the scanner loads that transaction and compares its asset-lock credit-key hash with locally derived registration funding keys. It does not currently claim that an empty Identity result proves there are no unused asset-lock credits.

Acceptance requires a regression fixture in which the funding resource exists without a discoverable Identity, plus an authoritative consumed/unconsumed result. Scanning an ordinary P2PKH address balance is insufficient because asset-lock credits are represented by the transaction payload and Platform state rather than by an unspent payment-address balance alone.

## Native Electrum seeds

- [ ] Consider a separate native Electrum seed-format mode with explicit seed-version detection, independent derivation vectors and clearly stated wallet/path coverage. Do not add it implicitly to BIP39 input. No native Electrum seed support is claimed today.
- [ ] Litecoin together with Bitcoin: Electrum-LTC uses Electrum's seed format unchanged (version prefixes `01` standard, `100` SegWit, `101` and `102` two-factor; PBKDF2-HMAC-SHA512, 2048 rounds, salt `"electrum"` plus the passphrase; pre-2.0 seeds too), derives at `m/` for standard and `m/0'` for SegWit wallets, and keeps Bitcoin's xpub, ypub and zpub headers; only the addresses are Litecoin's. Cake Wallet's Litecoin "Electrum" seeds are Electrum version 2 SegWit seeds, from which Cake also derives MWEB at `m/1000'`; compare Cake's text normalisation with Electrum's before claiming compatibility.

## Palette backup and recovery pipeline

- [ ] Add an optional, removable palette-backup module inspired by the open-source BIP39 Colors project. Preserve an explicitly labelled upstream-compatible BIP39 Colors mode, and define any broader CKD format separately rather than presenting an extension as the upstream format.
- [ ] Accept typed inputs from BIP39 mnemonics, raw BIP39 entropy, word-encoded entropy, SLIP-39, SSKR, Codex32 and Gordian Envelope. Preserve the exact source-format identifier, version, checksum and share boundaries so decoding can return the original records without ambiguity.
- [ ] Offer an optional password-protection stage before palette encoding. Treat encryption and palette representation as separate pipeline stages, use a reviewed authenticated-encryption container with a memory-hard KDF, and retain an unencrypted compatibility mode.
- [ ] Export exact textual `#RRGGBB` records as the authoritative recovery data, with colors as a visual representation rather than the sole copy. Provide several inconspicuous printable designs resembling interior, paint, textile or brand palettes, plus an optional QR representation and a plain emergency export.
- [ ] Add a one-button typed pipeline builder and reversible recipes such as `BIP39 -> encrypted container -> palette` and `secret -> SLIP-39/Codex32/SSKR -> generic palette transport`. Reject incompatible stage combinations instead of coercing unrelated formats.
- [ ] Document that palette output is obfuscation, not encryption; password protection is a distinct layer. Add deterministic upstream vectors, CKD format vectors, tamper and wrong-password rejection, print/transcription tests, complete encode/decode round trips for every accepted input type, dependency provenance and CC BY attribution where upstream BIP39 Colors material is used.

## Modular Activity Viewer extensions

These are future opt-in build modules. Single-address and batch queries remain part of the base Activity Viewer rather than separate features.

- [ ] **Watch-only activity (`watch-only-activity`).** Accept an xpub or descriptor and aggregate wallet activity without accepting a seed phrase or spending key. Reuse the public-input guard and watch-only detection packages, and keep the network boundary limited to derived public addresses.
- [ ] **Transaction details (`transaction-details`).** Expand discovered transactions into inputs, outputs, fees, confirmation state and coin-specific metadata, with exact integer amounts and links back to the queried address or wallet.
- [ ] **Snapshot comparison (`snapshot-compare`).** Export a public, versioned activity snapshot and compare it with a later snapshot locally to show new transactions, balance changes and confirmation changes without storing secrets.
- [ ] **Address labels (`address-labels`).** Let users attach local labels to public addresses and group results. Keep labels local to the page/export and never send them to providers.
- [ ] **Ethereum token activity (`ethereum-tokens`).** Add balances and transfer history of ERC-20 tokens other than USDT and USDC, which already ship, behind the Ethereum coin module, with contract-address validation, token decimals and explicit provider completeness limits.
- [ ] **Advanced activity export (`activity-export-advanced`).** Add optional detailed CSV/JSON/ledger exports if transaction-level records outgrow the base export, preserving amount units, provenance and completeness metadata.
- [ ] **Wallet summary (`wallet-summary`).** Combine multiple public addresses or watch-only branches into one deduplicated balance and history summary while retaining per-address evidence and avoiding double-counted transactions.

Each module requires its own UI fragment, entrypoint, tests and artifact markers so an excluded module contributes no button, handler, provider code or dependency to a feature-selective HTML build. Coin selection remains independent: choosing Dash includes all currently supported Dash address and activity types in the base viewer.

## Shared address-history modules

- [x] Public Bitcoin/Ethereum history providers now live in `packages/public-data-providers`; Activity Viewer no longer imports Discovery Scanner application code.

## Own decentralized block explorer with batch queries and GroveDB proofs

Idea recorded on 2026-10-05. Today the Discovery Scanner and Activity Viewer depend on free public explorers, which limit requests per IP address and can block or ban an address that sends too many. The plan is a block explorer built for these tools.

- [ ] Cover all popular coins, not only the ones the tools support today.
- [ ] Answer for single addresses and in batches of 50, 100, 200, 500 or 1,000 addresses per request.
- [ ] Return every answer with a cryptographic proof based on GroveDB, including proof that an address is absent: no balance and no history. GroveDB already proves the absence of a key and of further keys within a queried range, also on secondary indexes.
- [ ] Run as a decentralized network of independent nodes with different endpoints and addresses, so there is no single choke point for rate limits or denial of service.
- [ ] Make indexing deterministic, so that independent nodes reach the same GroveDB root hash at the same block height and a client can trust a proof by comparing that root across several nodes. A proof by itself only shows consistency with the root of the node that produced it.
- [ ] Open questions: who runs and pays for the nodes, and privacy, since a node that answers a batch learns that its addresses belong together.

## Dash address and descriptor evolution

- [ ] Monitor Dash Core releases, DIPs and descriptor/RPC documentation for new address/script types and corresponding descriptor expressions. Current account descriptor exports cover Core L1 P2PKH via `pkh(...)` only (BIP44, legacy mobile and mobile DIP9 CoinJoin paths). Do not assume a new Platform or Orchard address format is a Core descriptor.
- [ ] When upstream support is specified and available, verify mainnet/testnet address and key encodings, derivation paths, public/private descriptor syntax, checksum rules and minimum Core version. Add independent vectors and Core import/derive-address tests before enabling generation, scanner detection or export.

### Platform protocol 16: post-quantum addresses

Dash Platform v5.2-dev (protocol 16, not released on 2026-12-13; v5.1.1 is protocol 15) stops crediting P2PKH and P2SH Platform addresses. It adds post-quantum P2PQKH addresses (type byte `0x00`, `dash1q…`) and P2PQSH addresses (`0xd8`, `dash1m…`), according to the Platform book. The Deriver's DIP17/18 tab gives `dash1k…` P2PKH addresses.

- [ ] Check each Dash Platform release for protocol 16. When it ships, warn on the DIP17/18 results that Platform no longer credits these addresses.
- [ ] Add the new post-quantum address types to the Deriver, Scanner and Viewer once their key derivation and encoding are specified, with independent vectors from Platform's own code.

### DIP13 application keys (6' and 7')

DIP13 gained sub-features 6' (application session authentication) and 7' (application encryption) on 2026-12-09 (dips PR #191). Both need DIP14 256-bit hardened children.

- [ ] Consider 7' keys, which can be recovered from the phrase, the identity ID and the data contract ID: add `Dip14PrivateNode.hardenedChild` with the DIP14 hardened test vector, an independent oracle, and fields for the identity ID, the contract ID, the key purpose and the rotation. 6' is left out: its path needs the requesting app's public key, and DIP13 tells wallets not to recover or scan it.

References: [Dash Core releases](https://github.com/dashpay/dash/releases), [DIPs](https://github.com/dashpay/dips), [descriptor utilities](https://docs.dash.org/en/stable/docs/core/api/remote-procedure-calls-util.html#deriveaddresses), [importdescriptors](https://docs.dash.org/en/stable/docs/core/api/remote-procedure-calls-wallet.html#importdescriptors).

## Bitcoin P2MR addresses (BIP-360)

Pay-to-Merkle-Root is a proposed segwit version 2 output (`bc1z…`) that commits only to a script tree, without Taproot's key-path spend. BIP-360 is a draft since February 2026 (version 0.12.1) with no consensus and no activation. The BIP repository already holds a Python reference implementation and construction test vectors (`bip-0360/ref-impl`), so the address construction itself can be verified today; what is missing is a wallet standard and activation.

- [ ] Wait for a wallet standard before generating addresses: a descriptor (such as `mr()`), a derivation path or purpose number, and a single-signature tree template. A single-leaf tree is anyone-can-spend in P2MR, so a lone one-key leaf must never be generated. Until activation every segwit version 2 output is anyone-can-spend under current consensus: no mainnet address before activation, at most a clearly marked testnet or regtest preview.
- [ ] Then add an address module next to `taproot.ts` (tap leaf hashes, a TapBranch root without an internal key, bech32m version 2), a startup self-test from the BIP's construction vectors, the address type in the Deriver, `bc1z` recognition in the Discovery Scanner, the Activity Viewer and MnemoCode's wallet evidence, P2MR spends in the PSBT Inspector (control block of 1 + 32·m bytes), exclusion from the Dash Community edition, and a browser regression case.
- [ ] Protection when coins are spent needs a post-quantum signature opcode (proposals: ML-DSA, SLH-DSA, SHRINCS). Add its leaf types once a BIP for one is merged.

References: [BIP-360](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki), [reference implementation and vectors](https://github.com/bitcoin/bips/tree/master/bip-0360/ref-impl).

## PSBT & Multisig Inspector: more forms for its newer coins

The Inspector reads Litecoin, Bitcoin Cash and Dogecoin as their nodes do. Two things they lack in it are used by their wallets:

- [x] BIP38 decryption for Litecoin, Dogecoin and Bitcoin Cash, each with its own P2PKH address in the address hash (`L…`, `D…`, Bitcoin Cash's legacy form, shown beside its CashAddr) and its own WIF. No paper-wallet vectors of these coins were found published, so the vectors are computed: `test/oracles/bip38_oracle.py` reproduces BIP38's published vectors before it computes each coin's, and the PyPI package bip38 1.5.1 gave the same encrypted keys and addresses. Full self-test checks for each coin.
- [x] BIP38 encryption of the same coins' P2PKH keys in the Deriver: Litecoin Legacy, Dogecoin, and Bitcoin Cash under coin types 145 and 0, with the same computed vectors as known answers.
- [ ] Litecoin descriptors beyond Litecoin Core v0.21: `tr()`, `rawtr()`, `multi_a()`, `sortedmulti_a()`, miniscript and multipath `<0;1>/*`. Litecoin Core reads `pk`, `pkh`, `wpkh`, `sh`, `wsh`, `combo`, `multi`, `sortedmulti`, `addr`, `raw` and its own `mweb(KEY)` (`src/script/descriptor.cpp`); `mweb()` is planned under Litecoin MWEB below. The Inspector refuses these forms today with the reason.

## Litecoin MWEB (next version)

MWEB (MimbleWimble Extension Blocks) has been active on Litecoin since Litecoin Core 0.21.2 (May 2022). Its addresses are stealth addresses, `ltcmweb1…` in Bech32, 121 characters, carrying a scan and a spend public key.

- [ ] Deriver: MWEB receiving addresses from the BIP39 phrase as Cake Wallet and Sparrow-LTC derive them: scan secret at `m/1000'/0'`, spend secret at `m/1000'/1'`, each index's spend key `b_i = b + BLAKE3('A' ‖ u32le(i) ‖ a)` with Litecoin Core's retry of an invalid scalar, `B_i = b_i·G`, `A_i = a·B_i`; index 0 is the change address, receiving address n is index n + 1. No balance or history: that would need network access.
- [ ] Deriver: export of the view material, the scan secret and the spend public key, with a warning that the scan secret shows every incoming amount.
- [ ] Deriver: Litecoin's mainnet WIF version 0xB0 among the BIP85 WIF encodings, so that a BIP85 WIF given to `sethdseed` in Litecoin Core makes a legacy Core wallet, its MWEB keys at `m/0'/100'/0'` and `m/0'/100'/1'` included, that the phrase restores.
- [ ] Deriver: a Litecoin Core legacy HD seed mode. It takes a Core `hdseed` WIF (the key that `dumpwallet` marks `hdseed=1`), or makes one in the page, from the phrase as the BIP85 WIF at `m/83696968'/2'/{index}'` with version 0xB0 (recommended) or at random. From it come receiving addresses at `m/0'/0'/n'`, change at `m/0'/1'/n'`, and MWEB with the scan key at `m/0'/100'/0'` and the spend key at `m/0'/100'/1'` (MWEB index 0 change, 1 peg-in, 2 and up receiving). Known answers: Litecoin Core's `scriptpubkeyman_tests.cpp`, lines 100–145. The page explains the move into Litecoin Core:
  - a legacy wallet (`createwallet` with `descriptors=false`, since `sethdseed` works in legacy wallets only), unlocked;
  - `sethdseed true "<WIF>"`, then a new backup of the wallet;
  - the check: `dumpwallet` marks the key `hdseed=1`, and the first `getnewaddress "" mweb` equals the page's MWEB index 2;
  - the wallet keeps its old keys, and funds already on the new seed's addresses need `rescanblockchain`;
  - Litecoin Core reads only WIF version 0xB0, not Bitcoin's 0x80.
- [ ] No new dependency: `@noble/curves`, `@noble/hashes` (BLAKE3), `@scure/base` (Bech32 without the length limit) and `@scure/bip32` cover it.
- [ ] Release blocker: one independent vector from a BIP39 phrase to the `m/1000'` addresses, from Sparrow-LTC offline or a Go program on `ltcmweb/ltcd`, and a Python oracle with a pure-Python BLAKE3 checked against BLAKE3's official vectors. Litecoin Core's and ltcd's own MWEB vectors cover the per-index formula.
- Not supported: MWEB balances in the Activity Viewer. Litecoin nodes serve MWEB outputs only over their P2P protocol (LIP-0006), which a browser cannot reach, and `mwebd` scans on its server with the scan secret, so a local scan in the style of Orchard note recovery has no source.
- [ ] Inspector: Litecoin Core's `mweb(KEY)` descriptor read for its structure (key origin, path, checksum), saying that no address can be shown without the scan secret; Sparrow-LTC's `mweb(<scan WIF>,<spend public key>,<index>)` recognised as a separate, wallet-specific form.
- [ ] Inspector: Litecoin PSBT version 2, then the names of the MWEB fields that `ltcd`, `mwebd` and Sparrow-LTC write (global 0x90–0x92, input 0x90–0x9C, output 0x90–0x98, kernel records 0–8, `ltcutil/psbt/types.go` of `ltcmweb/ltcd`). Litecoin Core itself writes no MWEB data into a PSBT; wallets built on ltcd do.

## Tron account permissions and frozen TRX (next version)

A Tron account has an owner permission, an optional witness permission and up to eight active permissions, each a threshold and up to five weighted keys; an `AccountPermissionUpdateContract` replaces the whole set ([TRON multi-signature](https://developers.tron.network/docs/multi-signature)). A known theft puts a stranger's key into the owner permission: the account still receives TRX and tokens, but nothing leaves it without the stranger's signature ([imToken alert](https://support.token.im/hc/en-us/articles/12718931255193-Security-Alert-Beware-of-TRX-Multisig-Scams)). The `GET /v1/accounts/{T…}` answer the Viewer and the Scanner already read (`packages/public-data-providers/src/account-coins/trongrid.ts`) carries `owner_permission`, `active_permission` and `frozenV2` (see `test/fixtures/account-coins/tron-found.json`), so no new request or host is needed. TRX being unfrozen (`unfrozenV2`) is not in that fixture; confirm its form with a recorded answer first.

- [ ] Viewer: show each permission of an activated account: name, ID, threshold, keys with their weights, and for an active permission the contract types its 256-bit `operations` mask allows.
- [ ] Viewer and Scanner: a warning when the owner permission is anything other than the account's own address alone with weight 1 and threshold 1, and when an active permission names another address. It says what follows (another key must sign before anything can be sent) without assuming theft, since a multisig set up on purpose looks the same.
- [ ] Viewer: frozen TRX under Stake 2.0 (`frozenV2` by resource type, `unfrozenV2` with its unlock time) shown apart from the liquid balance, in sun; the summary keeps counting the liquid balance only, and says so.
- [ ] Known answers: the `operations` encoding from TRON's documentation (TransferContract 1, VoteWitnessContract 4 and FreezeBalanceV2Contract 54 give `120000000000400000…`), a recorded TronGrid answer of a public multisig account, and of an account with frozen and unfreezing TRX. Exports carry the permissions and the frozen amounts per address.
- [ ] HELP: the Tron section and "Account network address (Viewer)" describe the permissions, the warning and frozen TRX; the line "frozen (staked) TRX … are not read" changes.

## EIP-712 and TIP-712 typed data (next version)

[EIP-712](https://eips.ethereum.org/EIPS/eip-712) (Final) signs a typed structure instead of text: token permits, Safe confirmations, ERC-4337 user operations and registry entries are all EIP-712 signatures, and one of them can hand over tokens without a transaction. Tron signs the same structures under [TIP-104](https://github.com/tronprotocol/tips/blob/master/tip-104.md) with TronWeb's `signTypedData` and `verifyTypedData`. The Deriver offers only `personal_sign` and TIP-191 today.

- [ ] One typed-data module in `coin-protocols`: `encodeType`, `hashStruct`, the domain separator and the final `0x19 0x01` digest, with arrays, nested structs and `bytes`/`string` fields; a malformed type, a cycle or a missing field is refused with its reason.
- [ ] Deriver: an "EIP-712 typed data" format in the signing dialog of every EVM row, and "TIP-712" for Tron, taking the JSON that `eth_signTypedData_v4` receives. Before signing, the dialog shows the domain (name, version, chain ID, verifying contract) and every field by name and type, and warns when the chain ID differs from the row's network or when the primary type is a known permit (`Permit`, Permit2 `PermitSingle`/`PermitBatch`) with its spender, amount and deadline.
- [ ] Inspector: a typed-data mode in Verify message for EVM and Tron addresses, showing the same field view, the digest and the recovered signer. Tron's recovery byte `00`/`01` is read as `1b`/`1c`, as TronWeb does.
- [ ] No new dependency: `@noble/hashes` (Keccak-256) and `@noble/curves` (secp256k1). Known answers: the EIP's `Mail` example; `ethers` 6.18.0, already a development dependency, as the independent oracle for the digest and the signer; TronWeb's documented example for TIP-712.

## Ethereum keystore files in the Inspector (next version)

A keystore file (`UTC--…` JSON, [Web3 Secret Storage](https://ethereum.org/developers/docs/data-structures-and-encoding/web3-secret-storage/)), as geth, MyEtherWallet and older MetaMask exports write it, keeps one private key encrypted with a password: scrypt or PBKDF2, AES-128-CTR and a Keccak-256 MAC. It is the Ethereum counterpart of BIP38, which the Inspector already decrypts.

- [ ] Inspector: read the file pasted or picked and show, before any password, what it holds: version, the address it names (if any), the KDF and its parameters, the cipher, the ID. Refuse unknown versions, KDFs and ciphers, and parameters beyond a stated memory limit, with the reason.
- [ ] With the password: check the MAC first ("wrong password or damaged file"), then decrypt, derive the address from the key and compare it with the one the file names; the private key is concealed until Show, as BIP38's results are, and cleared by Clear.
- [ ] Also ERC-2335 validator keystores (version 4, BLS12-381) for the same view of their contents; their decryption follows with validator keys, if those are planned.
- [ ] No new dependency: `@noble/hashes` (scrypt, PBKDF2, Keccak-256), `@noble/ciphers` (AES-CTR), `@noble/curves`. Known answers: the test vectors of Web3 Secret Storage and ERC-2335, and `ethers.Wallet.fromEncryptedJson` as the oracle.

## Signing Inspector for account chains (next version)

The PSBT & Multisig Inspector reads only UTXO coins. Users of EVM networks, Tron, Solana and Cosmos also sign transactions and multisig approvals that a hardware wallet shows only as a hash or raw bytes. A Signing Inspector reads what the user pastes, never signs or broadcasts, and sends nothing, under the Inspector's network policy. It reuses the typed-data module above.

- [ ] EVM transactions: unsigned and signed transactions of types 0 to 4 (RLP, EIP-2718): chain ID, recipient, value, fee caps, nonce, the recovered signer, and calldata decoded for ERC-20 `transfer`/`approve`/`transferFrom`, with a warning on unlimited approvals. Type 4 ([EIP-7702](https://eips.ethereum.org/EIPS/eip-7702)) lists each authorization's delegation target and signer, and warns that chain ID 0 makes it valid on every chain.
- [ ] Safe multisig: the domain hash, message hash and `safeTxHash` from the Safe address, chain ID, Safe version and the transaction fields, to compare with the hash a hardware wallet shows ([Safe help](https://help.safe.global/en/articles/276344-how-to-verify-safe-txs-trustlessly-on-a-hardware-wallet)); calldata decoded for owner and threshold changes and `MultiSend`; a strong warning for `operation = 1` (delegatecall). Oracle: `safe_hashes --offline` ([safe-tx-hashes-util](https://github.com/pcaversaccio/safe-tx-hashes-util)) and `ethers`.
- [ ] Tron transactions: `raw_data` decoded from protobuf: contract type, `Permission_id`, expiration and reference block, TRC-20 calldata; `AccountPermissionUpdateContract` shown with every new permission and marked as able to hand the account to other keys ([TRON multi-signature](https://developers.tron.network/docs/multi-signature)). Oracle: TronWeb, test only.
- [ ] Solana messages: legacy and v0 messages, with lookup-table entries shown as unresolved; System, SPL Token, Token-2022, Stake and Compute Budget instructions decoded; a durable-nonce transaction marked, since durable nonces are announced for removal ([Solana](https://solana.com/ar/upgrades/durable-nonce-deprecation)). Oracle: `solana decode-transaction`.
- [ ] Cosmos sign documents: `SIGN_MODE_DIRECT` `SignDoc`/`TxRaw` and Amino JSON `StdSignDoc` ([ADR-020](https://docs.cosmos.network/main/build/architecture/adr-020-protobuf-transaction-encoding)): chain ID, account number, sequence, fee, memo and messages, with a warning on authz `MsgGrant` of a `GenericAuthorization`; unknown messages shown raw. Oracle: `gaiad tx decode`.
- [ ] Multisig accounts from public keys: Cosmos `LegacyAminoPubKey` addresses from a threshold and keys ([multisig keys](https://pkg.go.dev/github.com/cosmos/cosmos-sdk/crypto/keys/multisig)); Squads v4 multisig and vault addresses on Solana from the create key and vault index, saying that funds go to the vault ([Squads v4](https://github.com/Squads-Protocol/v4)); Safe owners and threshold read from a Safe setup call. Squads' seeds are checked against its SDK before use.
- [ ] No new runtime dependency: protobuf and RLP readers of the needed size are written in the repository; Base58, Bech32 and the curves come from `@scure`/`@noble`. Each family is a build module of its own, as the Activity Viewer's are, with its own self-test and browser case, and each lands with its HELP section.
- Not in this tool: smart-account signatures (ERC-1271, ERC-6492), which need a contract call to verify.

## MHFE address search for every Deriver coin

MHFE compares an address only for its own coins (`src/wallet.rs` `Coin` in mhfe: Bitcoin, Ethereum and the EVM networks, XRP, Tron, transparent Zcash, Dogecoin, Bitcoin Cash, Litecoin, Ethereum Classic, Cosmos, Injective, Dash). Check and Change password reach every Deriver coin anyway: MHFE recovers the phrase, and the page compares it with the Wallet Matcher. The search for missing container words (`searchDecoy`, `searchWallet`) cannot, since `searchCandidates` returns only the number of candidates, so an address of another coin, such as a Hedera alias, is refused there. MHFE has been asked to compare every coin and derivation type of the Deriver, or to return the candidate container phrases so that the page can compare them itself.

- [x] Until then, refuse an address of a coin that MHFE's search does not compare in plain words, name the coins it does, and point to the container's master key fingerprint, which serves any coin (`recovery-mhfe-address-refusal.ts`, by the Wallet Matcher's target detection).
- [ ] At the MHFE 0.9.0 intake, take MHFE's new coins and route the rest through the Wallet Matcher, in Decode, Check, Change password, Hidden wallets and Repair. Remove the refusal for every coin that then works, and add a browser case with a Hedera, Solana and Cardano address of a public vector.

MHFE's plan for 0.9.0, subject to its API reference and release notes:

- Its own comparison gains Avalanche X-Chain and P-Chain, Hedera (ECDSA and Ed25519), Solana (Phantom/Solflare and Ledger), NEAR (both paths), Stellar, and more Dash paths: CoinJoin, identity funding, legacy mobile, masternode owner and voting, and Platform key class 1'. Cardano and TON follow if they fit without heavy dependencies.
- For Zcash and Dash shielded addresses, masternode operator and Evonode keys, DashPay, identity key hashes and multisig, it streams the container's own wallet's candidates through `searchDecoyCandidates({ container, onCandidates, onProgress })`. `onCandidates` receives batches of container phrases and returns the index of a match or null; the page compares them with the Matcher. Recovered original phrases are never streamed.

## September 2026 audit follow-up

See [the detailed review](audits/0.1.4.md#aud-006) for public reproductions and priorities.

- [x] Fix MuSig descriptor multipath validation before branch substitution, preserving original grammar and origins through script-tree parsing. Add valid aggregate and invalid participant/aggregate combinations.
- [x] Validate BIP174 hash-preimage field widths and commitments; define which remaining known fields are structurally or semantically verified.
- [x] Cover valid legacy uncompressed `sh(pkh(KEY))` compilation and distinguish recognized-only descriptor forms from validated forms.
- [x] Recover missing earlier pagination/network/copy-out regression cases against current modules; add Docker failure-cleanup simulation without invoking Docker.
- [x] Replace the premature Blob Worker teardown with one shared readiness contract, keep controls in an explicit cryptography-initialisation state, and cover immediate Clear, Cancel, and protocol changes in Chromium and Firefox. Keep the Inspector badge explicitly limited to parser boundary checks rather than implying a cryptographic startup self-test.
- [x] Give every tool known-answer self-tests for each feature and coin of its build: at start before any control opens (the Inspector's former parser-boundary badge included), a full self-test on request with the slower vectors, and a browser regression case (`self-tests`) for both editions.
- [x] Consolidate descriptor checksum and balanced grammar helpers; split Inspector workflows and Deriver BIP85/BIP38/signing, streamed derivation, large-request policy, and export controllers along their state boundaries while preserving compile-time edition isolation.
