# Multi-Chain Wallet Tools

Changes after the latest release, including security-related dependency replacements, are recorded in the [changelog](CHANGELOG.md).

[![CI](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/ci.yml)
[![Published vectors](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/vectors.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/vectors.yml)
[![RustSec audit](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/audit.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/audit.yml)
[![Release](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/release.yml/badge.svg)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Build provenance: GitHub attestations](https://img.shields.io/badge/build%20provenance-GitHub%20attestations-2ea44f)](https://github.com/hobby-eng/multi-chain-wallet-tools/attestations)

This documentation describes **v0.2.0**, which is in preparation. The latest stable release is v0.1.4; the release candidate v0.1.5-rc.1 is published, and its changes ship in v0.2.0. Both editions are built from the same tagged source revision.

**Version 0.2.0 includes a major refactoring of the codebase.** The applications now organize their functionality into separate modules with defined responsibilities and shared core packages. Optional features have independent modules that can be included or left out when building the standalone HTML files.

**Build only what you need:** use `--features` to select features, `--exclude` to remove features, `--coins` to select supported coins, and `--exclude-coins` to remove coins. You can build a tool with just the optional modules and coin support you want, leaving the other modules and their dependencies out of the resulting HTML. With no selection flags, each edition includes all of its available modules. See [Selective build modules](docs/BUILD_MODULES.md) for the available choices and example commands, and [Architecture](docs/ARCHITECTURE.md) for the code structure.

Multi-Chain Wallet Tools is a set of four portable wallet utilities delivered as standalone HTML files. Download the tool you need, verify its checksum, and open it in a current browser. No installation or server is required.

The same source tree produces two editions:

- **Multi-Chain Edition** supports Bitcoin, Dash, and Ethereum, and the further coins and networks in [Coins and networks of each tool](#coins-and-networks-of-each-tool).
- **Dash Community Edition** contains only Dash Core, Platform Payments, Identity, and Orchard features. Its visual design follows the official Dash BrandBook and Brand Guidelines. Its distribution documentation is generated from this repository and synchronized automatically; [details](RELEASING.md#dash-distribution-documentation).

This is an independent hobby project. It is not an official Dash product or a replacement for a hardware or standard wallet.

## Choose a tool

| Tool                           | Works                                    | Use it to                                                                                                                                                           |
| ------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wallet Key Derivation Tool** | Offline                                  | Generate or enter a 12-, 15-, 18-, 21-, or 24-word English BIP39 phrase, then derive addresses, public keys, account descriptors, and reveal-gated private material |
| **Wallet Activity Viewer**     | Connected                                | Inspect public address, Identity, or Orchard viewing activity without spending authority                                                                            |
| **Wallet Discovery Scanner**   | Connected, with an isolated Secret Vault | Find supported accounts and previously used addresses from BIP39 candidates or watch-only public keys/descriptors                                                   |
| **PSBT & Multisig Inspector**  | Offline                                  | Inspect PSBTs, scripts, descriptors, and test multisig policies without signing or broadcasting                                                                     |

### Coins and networks of each tool

The Multi-Chain Edition covers the coins below; the Dash Community Edition covers Dash alone, in all four tools. A dash means that the tool does not support the coin.

| Coin or network                                                  | Key Derivation Tool                                            | Activity Viewer                                                   | Discovery Scanner                           | PSBT Inspector |
| ---------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------- | -------------- |
| Bitcoin                                                          | Addresses and keys                                             | Balance and history                                               | Phrases and public keys                     | Yes            |
| Arbitrum One, Base, Gnosis, OP Mainnet                           | Under Ethereum, whose addresses they share                     | Balance                                                           | Phrases and public keys                     | –              |
| Avalanche C-Chain, BNB Smart Chain, Polygon                      | Addresses and keys                                             | Balance                                                           | Phrases and public keys                     | –              |
| Avalanche X-Chain and P-Chain                                    | Addresses and keys                                             | –                                                                 | –                                           | –              |
| Bitcoin Cash, Dogecoin, Litecoin                                 | Addresses and keys                                             | –                                                                 | –                                           | Yes            |
| Cardano                                                          | Addresses and keys                                             | Balance and newest transactions, with your own free Demeter key   | Phrases, with your own free Demeter key     | –              |
| Cosmos, Hedera, Injective, NEAR, Solana, Stellar, TON, Tron, XRP | Addresses and keys                                             | Balance                                                           | Phrases                                     | –              |
| Dash                                                             | Core, Platform, Identity, DashPay, masternode and Orchard keys | Core, Platform, Identity and Orchard records                      | Phrases and public keys                     | Core           |
| Ethereum, Ethereum Classic                                       | Addresses and keys                                             | Balance and history                                               | Phrases and public keys                     | –              |
| USDC, USDT (Tether)                                              | Addresses of the chosen network's coin                         | Balance, and transfers where a provider without a key serves them | Balance, within the scans of their networks | –              |
| Zcash                                                            | Transparent and shielded addresses                             | –                                                                 | –                                           | –              |

### Wallet Key Derivation Tool

Use the Deriver on a trusted offline computer whenever real seed phrases or private keys are involved.

- Derives the addresses and keys of every coin in [Supported standard derivation defaults](#supported-standard-derivation-defaults): Bitcoin, Dash and Ethereum, and in Multi-Chain Avalanche, Bitcoin Cash, BNB Smart Chain, Cardano, Cosmos, Dogecoin, Ethereum Classic, Hedera, Injective, Litecoin, NEAR, Polygon, Solana, Stellar, TON, Tron, XRP and Zcash.
- In Multi-Chain, offers the stablecoins USDT and USDC on the networks where Tether or Circle mints them, and Binance's bridged copies (Binance-Peg) on BNB Smart Chain. Choose the token and its network, and it shows the addresses of that network's coin, the token's contract or issuer, and the coin that pays the network's fees.
- Checks the entered phrase locally with Seed Diagnostic: word count, English BIP39 membership, checksum, NFKD normalization, entropy/checksum sizes, typo suggestions, and the passphrase-sensitive BIP32 master fingerprint. A reveal-gated construction view, modeled after Ian Coleman BIP39, lists numbered words, decimal/hex wordlist indexes, 11-bit groups, canonical entropy in hex/binary, and checksum bits; the pinned `@scure/bip39` library performs validation and entropy conversion.
- Shows receive and optional change/internal results in separate tabs with paging, selection, copy, and download controls.
- Derivation-result QR actions encode public payment addresses only. Secret backup records receive separate, explicitly labeled QR actions inside Recover & Back Up.
- Includes optional local signing and verification of any message with a derived key, in the coin's own message-signing standard, for the coins and formats listed in [the Deriver's README](apps/key-derivation/README.md#message-signing), using pinned and tested cryptographic libraries without importing the key into a wallet. Transaction signing and broadcasting are not implemented, which keeps spending operations outside the tool’s security boundary.
- Exports public or private Bitcoin/Dash Core account descriptors. Public descriptors are watch-only; private descriptors grant account spending access.
- Offers BIP38 encryption of compressed P2PKH private keys: Bitcoin, Dash, Litecoin, Dogecoin and Bitcoin Cash.
- Derives coin-independent BIP85 child BIP39 phrases in both editions, with every standard 12/15/18/21/24-word length. A child phrase opens as an in-memory wallet workspace with the edition’s supported coins, full key reveal, clipboard controls, and account descriptor export. The workspace leaves out the tabs that need more than the child's BIP39 seed or controls it lacks: TON's Telegram wallet, Cardano's Icarus tab, and Dash's legacy mobile and DashPay tabs; they open when the child phrase is entered in the main panel. Both editions also expose XPRV and hexadecimal applications; WIF choices follow the edition (Dash only in Dash Community, Bitcoin and Dash in Multi-Chain).
- In Multi-Chain, derives BIP352 Silent Payment addresses and their scan/spend paths. It does not scan the blockchain for Silent Payments.
- **Recover & Back Up** helps you prepare and restore wallet backups locally, without sending the recovery phrase to a server. Choose whether to split the secret between several cards, encrypt it in a container, or encode it for easier transfer. Encoding alone does not hide the secret.
- **Wallet Matcher** helps identify the right phrase, BIP39 passphrase, and derivation path when you know a wallet address. It checks the candidates you supply within the selected account, branch, and index ranges.
- **SLIP-39** splits the recovery phrase into word cards: for example, create three cards and require any two to restore it. Store the cards separately so one lost or stolen card is not enough to reconstruct the phrase. This tool restores the original BIP39 words; importing the cards directly into a native SLIP-39 wallet can produce a different wallet.
- **Shamir shares (SSKR)** split the phrase with Shamir secret sharing in Blockchain Commons' standard SSKR format, in groups; MnemoCode's WebAssembly makes and reads the shares. You can create several groups of cards, each with its own minimum number of cards, and choose how many complete groups recovery requires. Cards can be displayed as Compact UR text for QR transfer or full Bytewords for transcription.
- **Gordian Seed Envelope** puts the phrase into a backup container and encrypts it once you add a way to open it: a password, an authorized recipient's private key, or enough SSKR cards. You can add several, and any one of them opens the same container. With none of them the record is plain, and anyone who has it can read the phrase. It can also include the separate BIP39 passphrase; doing so puts both wallet secrets in one backup. A recipient key can be derived from a mnemonic and its BIP39 passphrase, but a key derived from the backed-up phrase cannot rescue you if that phrase is lost.
- **Codex32** makes a text backup with an error-detecting checksum, optionally split into several shares. Choose phrase backup to recover the original BIP39 words, or master-seed backup to preserve the wallet seed produced by the phrase and its BIP39 passphrase. Master-seed backup cannot recover the original words or passphrase. Codex32 encoding by itself is not encryption.
- **SeedQR** turns the recovery phrase into a QR code for offline transfer or printing. Standard mode represents word indexes as decimal digits; Compact mode stores the entropy bytes. Neither mode encrypts the phrase: anyone who reads the QR code can recover it. With MnemoCode in the build, as in both editions, a Standard SeedQR can also be hidden in a decoy QR, such as a contact card, that other scanners show instead; that is camouflage, not encryption, and only this tool or MnemoCode reads the SeedQR back.
- **MnemoCode 0.3.0** is an original development by the project's author, based on Seedshift and BIP39Colors and extended with checksum-valid transforms, recovery helpers, and versioned records. It converts phrases between English words, BIP39 word numbers, mapped Unicode code points, BIP39Colors-compatible references, and portable color Unicode code points. Dates remain external to its records, and every representation is recovery material rather than encryption. A backup in English words, word numbers or Unicode codes can carry 3 or 6 repair words after its codes, which put a few wrong or unreadable codes right without a search; the MNC2 record names them, and Decode asks whether typed codes end with them. Encode shows the fingerprints of the phrase and of its encoded words; Decode shows those of the codes you type and of the recovered phrase, so a miscopied code or a wrong date shows before the phrase is used. The color and Unicode representations can be saved as printable cards, as PDF or PNG: one A6, A5 or A4 sheet, or separate numbered business cards. Every card holds one code, and the cards end with random codes that belong to nothing; Decode asks how many words the phrase has, so that it reads only the phrase's own codes. Forgotten finds forgotten words, a missing word or forgotten dates, compares each candidate with the wallet (its fingerprint, an address of any coin, which MnemoCode reads the coin from, or a Bitcoin key, among its first 20 addresses or as many as you say), and can save an encrypted candidate list for the Discovery Scanner. With the SSKR module in the build, MnemoCode also splits a phrase, plain or masked with either Seedshift, into standard Shamir shares, restores it from shares, also saving the encrypted candidate list of its phrases on request, and repairs shares whose unreadable elements are marked with ?, without showing the phrase. After Encode or a split, a written backup typed again is checked against the result without showing it. The card export also prints shares written in colors or Unicode codes (one code a card, or one QR card each), saves JPEG images and lets you set the texts around the cards; a two-page sheet for heirs explains the restore without holding any secret. The Original Seedshift, for those who used the original Seedshift program, writes a last word that keeps the checksum and names the word the shift gave, to remember: Decode and Restore ask for it to give the phrase back exactly. A cross-stitch pattern made from your own picture, on the fabric and at the size you choose, can hold the phrase, masked with either Seedshift or with Direct itself, in its legend, which Decode reads back from the pattern's PDF or as typed; the legend does not say whether Seedshift was used, so Decode asks, and legends of patterns made before MnemoCode 0.2.0 without Seedshift or with the Original Seedshift no longer read. Encode can add a QR code of the codes, ordinary or hidden in a decoy QR whose visible text you choose, and the cards print the same choice; a Preview cards tab draws sample cards of every design. A word table and MnemoCode's full self-test, run only on request, complete the panel.
- **MHFE** is this project's experimental, memory-hard encryption construction. It turns any standard English BIP39 phrase into a checksum-valid encrypted container: 24 words, or on request as long as a 12- to 21-word phrase, which has no built-in check; supports an optional PIM work factor (0–1023), cancellation, and explicit recovery-verifier reporting. The MHFE panel neither shows a container as a plain-text QR code nor reads one from an image; once verified, a new container goes to MnemoCode, SeedQR, SLIP-39, SSKR, Seed Envelope or Codex32 as a linked phrase. Every MHFE tab that runs Argon2 offers memory levels 0 to 21 and shows the matching mhfe command (`encrypt`, `decrypt`, `check` or `rekey`) for a level above 0, which a browser cannot run, or for a PIM other than 0; the command carries settings only, never a secret. The MHFE panel offers every operation of the mhfe program: Encode and Decode, a Check that rehearses a recovery without showing the phrase, Change password, Hidden wallets, repair words with the repair of a damaged container phrase, a password generator with an optional check word, and the self-test, which runs only when you press its button. Every encryption decrypts the new container once more and reports it as verified only when it turns back into the original seed phrase. A new phrase, with or without MHFE's phrase + passphrase check, is drawn by the Deriver's own generator in Generate & Derive; MHFE draws none. Opened as a file, the page runs Argon2 on one thread; the executable version of the Deriver, for Linux, Windows and macOS, carries the same page and serves it from this computer so that Argon2's four lanes run in parallel: a recovery then takes about 1 to 2 minutes instead of 4 to 7. See the [specification](https://github.com/hobby-eng/mhfe-spec) and [reference implementation](https://github.com/hobby-eng/mhfe). It is experimental and not independently reviewed.
- A generated backup card or record that fits one QR code also shows it and saves it as a PNG image, so that you need not retype it when restoring. A longer one, such as a Seed Envelope with a note or several ways to open it, has its text alone, and an MHFE container is not shown as a plain-text QR code. The restore tabs can read QR image files offline; a QR code has the same secrecy requirements as the data it contains.
- You can use the original phrase or a BIP85 child phrase directly in the backup tabs without copying it to the clipboard. The link expires when the source phrase or passphrase changes. SLIP-39 and standalone SSKR back up the phrase's entropy, so keep its separate BIP39 passphrase safe as well.

The input is a BIP39 phrase, or in Multi-Chain also the TON phrase of the Telegram wallet; native Electrum seed phrases are not supported. The path follows the selected standard scheme. Account, branch, start index, and result count remain editable where that scheme defines them, while arbitrary custom path templates are deliberately excluded from the Deriver.

[Detailed Deriver instructions](apps/key-derivation/README.md)

### Wallet Activity Viewer

The Viewer accepts public or watch-only input and retrieves fresh public state without storing a wallet secret.

- Multi-Chain views Bitcoin and Ethereum public addresses plus Dash Core, Platform Payments, Identity, and Orchard records. It also shows the current balance and nonce of an address on the EVM networks Arbitrum One, Avalanche C-Chain, Base, BNB Chain, Ethereum Classic, Gnosis, OP Mainnet and Polygon, and the current balance of a Cosmos, Hedera, Injective, NEAR, Solana, Stellar, TON, Tron or XRP address on mainnet (with its sequence where the coin has one, and for Hedera the numbers of the accounts it finds); their transaction history is not read, except Ethereum Classic's, which comes from Blockscout as Ethereum's does. USDT and USDC have their own entries: one address is read on every network of the token whose address format it has, with the token balance and, where a provider without a key serves it, the transfer history (Routescan, Blockscout, NearBlocks or the network's own provider; Arbitrum One and Solana read balances only). Dash Community contains the same Dash workflows without other coins.
- Single and Batch modes show current balance/state, confirmed history, transaction counts, lifetime totals, and first/last activity when complete provider data is available.
- Dash Auto mode recognizes unambiguous Core, Platform, Identity, and Orchard formats, and Core transactions and masternodes written `txid:<hash>` and `protx:<hash>`; Advanced mode lets the user specify the record type.
- Identity results organize proof-verified state, names, registered keys and their actual roles, activity, documents, contracts, withdrawals, and tokens.
- Orchard FVK, IVK, and OVK modes decrypt the corresponding view of proof-verified encrypted-note pages locally. Viewing keys remain privacy-sensitive even though they cannot spend.
- Single and Batch results for every included coin adapter export to CSV, XLSX, or structured JSON without supplied Orchard viewing keys or other private input material. Exact large integer amounts remain text-safe.
- Incomplete histories and provider disagreements stay visible; the application does not turn a failed lookup into a zero balance.

Public lookups reveal the queried identifier and source IP to the selected provider. The Viewer rejects mnemonic, WIF, extended-private-key, raw-private-key, and structured private-material patterns before opening a request.

[Detailed Viewer instructions](apps/activity-viewer/README.md)

### Wallet Discovery Scanner

The Scanner searches supported standard wallet paths from one or many BIP39 candidates, public keys, or descriptors.

- Scans Bitcoin Legacy, Nested SegWit, Native SegWit, and Taproot receive/change chains; three common Ethereum EOA layouts; the same EOA layouts on the EVM networks Arbitrum One, Avalanche C-Chain, Base, BNB Chain, Ethereum Classic, Gnosis, OP Mainnet and Polygon, each its own coin with its own post-use gap (on Ethereum Classic also the BIP44 address index and Ledger Live's account index at its own coin type 61, which Trezor, Ledger Live and the Deriver use, and Ledger's legacy Ethereum Classic path `m/44'/60'/160720'/0'/i`); the wallet paths of Cosmos, Hedera, Injective, NEAR, Solana, Stellar, TON, Tron and XRP; and independently selected Dash Core, Platform Payment, Identity, and Orchard families.
- An EVM network scan reads the native asset (BNB, POL, ETH, AVAX, xDAI or ETC) of ordinary accounts derived from the phrase, and USDT and USDC where the build includes them: other tokens and contract wallets are not scanned, and the transaction history of networks other than Ethereum and Ethereum Classic is not read. Each network extends its own 20-address gap, so an account used only on another network does not extend it; an EOA address minimum of 100 still costs one lookup per profile. Every chosen network receives the same derived addresses, all but Ethereum Classic's through PublicNode, so one operator can link them: choose only the networks the wallet used.
- Cosmos, Hedera, Injective, NEAR, Solana, Stellar, TON, Tron and XRP (under **Other networks**) are scanned from a seed phrase on mainnet, from the addresses the Deriver derives: Solana's Phantom/Solflare and Ledger paths, Stellar's SEP-0005 accounts, NEAR's implicit accounts on its own and its Ledger path, Hedera's Ed25519 and ECDSA keys, TON's Trust Wallet and Ledger keys as v4R2 wallets, and for Cosmos, Injective, Tron and XRP the BIP44 address index and Ledger Live's account index. The scan reads each address's balance and whether its account exists on the network. Hedera numbers its accounts (0.0.N): a key finds every account that holds it, and an ECDSA key also the account of its EVM address alias; the result lists them by number with their balances, and an account that two keys reach counts once. Only each TON key's v4R2 wallet is read. A TON phrase's key is not scanned, since a TON phrase is not a BIP39 phrase; the Deriver derives that key, and the Activity Viewer reads its address. Telegram's own wallet uses its own contract (WalletTg), which the tools do not derive. Of tokens only USDT and USDC are read (next item); staking and transaction history are not read, and these coins have no custom paths or public-key scans (a single address is looked up in the Activity Viewer). Bitcoin Cash, Dogecoin, Litecoin and Zcash are not scanned: no public provider found for them answers a browser at a usable rate. Nor are Zcash's shielded Orchard and Sapling addresses: their payments are found only by trying the wallet's keys on every block since the wallet was made, and lightwalletd serves those blocks over gRPC, which a page can reach only through a gRPC-Web proxy, a further service this tool does not use. The Deriver still derives them. Cardano is scanned from Demeter's Blockfrost-compatible API with your own free Demeter key (below), not from Koios, which answers without an API key but sends no CORS header, so a page cannot read its answers. The Activity Viewer looks up a Cardano address or stake address from Demeter with the person's own Demeter key.
- USDT and USDC are read within the scans of their networks (the EVM networks, Tron, Solana, NEAR, TON, Hedera, Stellar, the XRP Ledger and Injective): an address that holds one, or still has a token account or trust line for it, counts as used for the 20-address gap, so a wallet that only received a stablecoin is not cut short, and an address holding one is shown with its token balance and counted in a located total.
- Cardano is scanned from a seed phrase on mainnet, read from Demeter's Blockfrost-compatible API with your own free Demeter key: sign up at demeter.run, create a Cardano mainnet port of the Blockfrost-compatible API on the Free tier, and enrol your Demeter project in the free-tier program within 30 days. The key is typed into a concealed field that shows while Cardano is chosen and is sent only to `cardano-mainnet.blockfrost-m1.dmtr.host` in the `project_id` header; it is never saved, exported or shown, and Clear all or reloading the page removes it. The scan reads the stake address of each account `m/1852'/1815'/i'/2/0` under the Icarus and Ledger roots (and Icarus-Trezor for a 24-word phrase) through a 20-account post-use gap, and under a used account its further stake keys `/2/1`, `/2/2`, … until six in a row are unused. For each stake key the chain has seen, it lists the addresses and unspent outputs under it: ADA at the phrase's own payment keys and withdrawable rewards count in the total, while ADA at script addresses and at other keys' addresses under the same stake key is shown apart. Enterprise and Byron addresses are not scanned. Cardano is never chosen by "All supported coins", since its scan needs your key; Demeter sees every stake address the scan looks up and can link them to your Demeter account.
- Can optionally include previously used, spent, outgoing-only, or zero-balance resources when the selected coin adapter and provider can identify them. The option is off by default because it may increase scan time and export size.
- Provides Single and Batch modes for both seed phrases and public keys. It refuses to guess the coin when extended-key encodings are shared.
- The multi-coin workflow checks either one BIP39 phrase or a prepared batch across selected coins in parallel, with one shared network-concurrency limit and summarizes which candidate/coin combinations contain funds or prior activity.
- Batch mode opens a MnemoCode candidate list, the encrypted file that MnemoCode or the Deriver saves for a forgotten word or date or from a share restore, and checks its candidates without showing them. The list is encrypted to the Scanner's one-time key, which the page shows and forgets when it closes, or under a list passphrase. The Scanner holds no recovery code of its own.
- An optional custom-path editor supports a fully editable path and inclusive account range for advanced recovery cases.
- Accepts supported Bitcoin and Dash Core public descriptors and labelled Dash legacy scan keys.
- Loads history details through coin adapters, displays incomplete coverage explicitly, and exports public findings as CSV, XLSX, or JSON without phrases, passphrases, extended public keys, or Orchard viewing keys.
- Every explicit scan requests fresh provider state; prior balance/history results are not reused as a cache.

**Why is it needed?**

MnemoCode can mask a seed phrase with dates; MHFE encrypts it with a password. Forgetting part of that information can make recovery difficult, as can losing words from an ordinary, unencrypted phrase. Recovery may leave dozens, hundreds, or more plausible candidates, depending on what is missing. A valid BIP39 checksum alone cannot tell which one is yours.

If you know an address or public key from your wallet, check candidates against it offline first. Without that reference, the Scanner can check ready BIP39 candidates for balances and, with the history option enabled, past activity. Import MnemoCode's encrypted candidate list or paste recovered phrases in Batch mode. For MHFE, recover and decrypt the container first: scanning its encrypted words searches the container's own wallet, not your original wallet.

The Scanner does not guess missing words or passwords. Supply the original BIP39 passphrase too, if the wallet used one. A balance or history finding helps identify a candidate; verify its address and path before restoring funds. No result does not rule a candidate out: coverage depends on supported coins, the selected network and paths, scan limits, and provider availability. Check manageable batches within the provider limits below.

Seed derivation runs in a network-denied Secret Vault. Only validated public lookup material crosses to the Network Worker. A public key covers only paths reachable below that key; a seed phrase and its passphrase provide the broadest supported search. The Scanner never creates, signs, or broadcasts transactions.

**Do not use the Scanner for mass scanning.** It asks free public blockchain services about every address it checks. These services limit how many requests one IP address may send. Too many requests can get your IP address slowed down, temporarily blocked, or banned, and the scan then ends with incomplete results. Check a few candidates at a time, not thousands.

What the Scanner already does to stay within these limits:

- It scans one seed phrase at a time. Batch mode can scan up to five at once, but one is the default.
- It runs at most five lookups at once, shared by all selected coins. You can lower this to one under **Network requests at once**.
- One lookup asks about up to 100 Bitcoin, Ethereum or other EVM network, Dash Core, or Dash Platform addresses together, or up to 10 Solana addresses. The Cosmos, Hedera, Injective, NEAR, Stellar, Tron and XRP providers are asked one address at a time, 20 addresses to a lookup. TON Center is asked one address at a time, 1.1 seconds after its previous answer, 10 addresses to a lookup, since it answers a client without a key about once a second; a rate-limited request is asked again once.
- If the Bitcoin batch services (Blockchain.com, BlockCypher) fail, the lookup asks Mempool.space and Blockstream.info one address at a time, at most three at a time. When one of them is busy or refuses (for example HTTP 429), it tries again after 0.35 and then 0.9 seconds, switching between the two. A failed Dash Platform proof query is retried after 0.4 and then 0.8 seconds. Both stop after three attempts.
- It does not pause between ordinary requests and does not slow down by itself during a long scan. For many candidates, set **Network requests at once** to 1 or 2, split the list into smaller batches, and take breaks between them.

[Detailed Scanner instructions](apps/discovery-scanner/README.md)

### PSBT & Multisig Inspector

The Inspector is an offline review and test-policy utility for Bitcoin, Bitcoin Cash, Dash Core, Dogecoin and Litecoin.

- Decodes supported Bitcoin PSBT v0/v2 and Bitcoin Cash, Dash, Dogecoin and Litecoin PSBT v0 fields, unknown/proprietary records, transactions, scripts, supplied input values, and fees when the required UTXOs are present.
- Shows a per-input verification matrix so structural checks are distinguishable from relationships the utility has not proven.
- Decodes raw Script, common descriptors, and supported Bitcoin Miniscript/Tapscript constructions into inspectable operations and policy summaries.
- Builds concrete or ranged public-key-only multisig/watch-only policies, addresses, scripts, checksummed descriptors, and Core import data for supported Bitcoin, Dash and Litecoin cases; Bitcoin Cash gets descriptors and addresses without an import command, and Dogecoin P2SH multisig is built in the policy builder.
- Builds timelock, hashlock and staged-recovery policies as P2SH on every network (on Dogecoin without relative locks) and also as P2WSH on Bitcoin and Litecoin; Taproot script-path and MuSig2 outputs are Bitcoin only.
- Verifies supported Bitcoin BIP322 proofs and the compact-message proofs of Bitcoin Cash, Dash, Dogecoin and Litecoin.
- Locally decrypts and encrypts BIP38 keys of Bitcoin, Dash, Litecoin, Dogecoin and Bitcoin Cash in batches; recovered and typed private material stays masked until revealed.

It does not sign, finalize, fund, query UTXOs, persist data, or broadcast transactions. This is the newest and most experimental tool. Use valueless examples or testnet funds until the complete wallet workflow and recovery procedure have been independently verified.

[Detailed Inspector instructions](apps/psbt-inspector/README.md)

## Safety boundaries

- Keep the Deriver and Inspector offline. Their Content Security Policy blocks the connections it governs and remote subresources, and each page removes WebRTC, which no directive covers, with the other transports before its own code runs; another realm's WebRTC, such as that of a frame without `src` that code in the page opened, and link hints (`dns-prefetch`, `preconnect`), which no directive names, stay open to that code, and the policy does not itself block top-level navigation or popups. The reviewed application code makes no secret-bearing navigation or popup requests.
- The Viewer accepts public/watch-only material and rejects private-material patterns before lookup.
- The Scanner is connected, but its Secret Vault cannot access the network. A compromised host or browser still remains outside this isolation boundary.
- None of the tools restores funds, signs recovery transactions, or broadcasts them. Verify findings and imports in a standard wallet.
- Exports containing private descriptors or private keys grant spending access. Treat them like the seed phrase.
- Every recovery share and restored master seed is secret. The backup workspace is offline and stores nothing, but clipboard history, screenshots, browser extensions, swap, and crash dumps remain outside its boundary.

The project has extensive automated checks but has not received an independent cryptography-specialist audit. See the [security policy and issue reporting instructions](SECURITY.md) and the [security model and current limitations](SECURITY_AUDIT.md).

For source reviewers, the applications depend on shared packages with one-way responsibilities: `crypto-core` and `coin-protocols` own cryptographic primitives and derivation; `secret-boundary`, `secret-vault`, and `network-boundary` own the connected-tool trust boundaries; `public-data-providers` owns Bitcoin, EVM network and account coin public reads, the EVM networks from one EVM network table and the nine account coins from one account coin table; and `wallet-recovery` owns reusable watch-only detection and bounded recovery searches. Build checks reject cross-app imports, package-to-application imports, package dependency cycles, and non-allowlisted modules in Dash Community artifacts. See [Architecture](docs/ARCHITECTURE.md) for the complete dependency and execution model. Selective standalone builds use `--coins`, `--features`, `--exclude-coins`, and `--exclude`; the exact modules and commands are documented in [Selective build modules](docs/BUILD_MODULES.md). A bounded smoke matrix covers every coin and optional feature (`pnpm build:matrix:smoke:plan` prints its current size), while the exhaustive matrix enumerates every valid interaction.

## Signs on the pages

The four tools use the same signs, in both editions, so that each means one thing everywhere.

| Sign                                         | Meaning                                                                                                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Network: blocked** in the top bar          | The page cannot open a network connection (the Deriver and the Inspector).                                                                                                      |
| **Network: public lookups** in the top bar   | The page sends public lookups, never a key or phrase, to the providers named in its help (the Viewer).                                                                          |
| **Network: isolated worker** in the top bar  | Network requests leave only from a separate worker; the phrase stays in the Secret Vault, which has no network (the Scanner).                                                   |
| A chip with a dot beside a heading           | Where that section's input is processed: **Local only** on this page, **Local secret operation** for a secret, or a public lookup that leaves the page.                         |
| A chip without a dot                         | A plain fact about the section, such as the order of a ledger.                                                                                                                  |
| **What is this?** beside a heading           | What the tab or step is for, with a link to its section of the help.                                                                                                            |
| **?** beside a field                         | What the field takes and what it changes, with a link to the help.                                                                                                              |
| **Show** and **Hide**                        | Reveal or conceal a secret field or a secret result; a secret is concealed until you press Show.                                                                                |
| **Clear tab** at the right of a heading      | Empties that tab alone and stops its work.                                                                                                                                      |
| **Clear all** in the top bar                 | Empties the whole page. The Deriver, the Inspector and the Viewer also stop the work that runs; in the Scanner, stop a scan with Cancel first.                                  |
| A magnifier on a button                      | The button sends network requests; it turns into a spinner while they run. Buttons that work locally have no icon.                                                              |
| **01**, **02**, **03** before headings       | The steps of a page, in order; a page with one step has no number. **BUILD** marks the release passport, **SIGN** the Deriver's message signing and **SP** its Silent Payments. |
| **Self-test passed** in the release passport | The startup checks with public test vectors passed; the actions of the tool open only then.                                                                                     |
| The amber box at the top                     | The page's safety notice. Warnings inside a form are framed bands under the field they concern.                                                                                 |

## Supported standard derivation defaults

The table lists every derivation type of the Key Derivation Tool with its mainnet path for receiving. A coin first opens with the type marked as its default. A coin's name links to its section of the help, which gives the wallets that use each type, the address formats and the standards. The Dash Community Edition has the Dash rows only.

| Coin                                                 | Derivation type                         | Path                                           | Result                                                         |
| ---------------------------------------------------- | --------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| [Bitcoin](docs/HELP.md#bitcoin)                      | Taproot · BIP86 (default)               | `m/86'/0'/account'/0/index`                    | P2TR, `bc1p…`                                                  |
| [Bitcoin](docs/HELP.md#bitcoin)                      | Native SegWit · BIP84                   | `m/84'/0'/account'/0/index`                    | P2WPKH, `bc1q…`                                                |
| [Bitcoin](docs/HELP.md#bitcoin)                      | Nested SegWit · BIP49                   | `m/49'/0'/account'/0/index`                    | P2SH-P2WPKH, `3…`                                              |
| [Bitcoin](docs/HELP.md#bitcoin)                      | Legacy · BIP44                          | `m/44'/0'/account'/0/index`                    | P2PKH, `1…`                                                    |
| [Avalanche](docs/HELP.md#avalanche)                  | C-Chain (default)                       | `m/44'/60'/account'/branch/index`              | The Ethereum address, `0x…`                                    |
| [Avalanche](docs/HELP.md#avalanche)                  | X-Chain, P-Chain                        | `m/44'/9000'/account'/0/index`                 | `X-avax1…`, `P-avax1…`                                         |
| [Bitcoin Cash](docs/HELP.md#bitcoin-cash)            | Coin type 145 (default)                 | `m/44'/145'/account'/0/index`                  | P2PKH, `bitcoincash:q…`                                        |
| [Bitcoin Cash](docs/HELP.md#bitcoin-cash)            | Coin type 0                             | `m/44'/0'/account'/0/index`                    | P2PKH, `bitcoincash:q…`                                        |
| [BNB Smart Chain](docs/HELP.md#bnb-smart-chain)      | BIP44                                   | `m/44'/60'/account'/branch/index`              | The Ethereum address, `0x…`                                    |
| [Cardano](docs/HELP.md#cardano)                      | Icarus (default), Ledger, Icarus-Trezor | `m/1852'/1815'/account'/role/index`            | `addr1…`, `stake1…`; each type has its own master key          |
| [Cosmos](docs/HELP.md#cosmos)                        | BIP44                                   | `m/44'/118'/account'/branch/index`             | `cosmos1…`                                                     |
| [Dash](docs/HELP.md#dash)                            | Core · BIP44 (default)                  | `m/44'/5'/account'/0/index`                    | P2PKH, `X…`                                                    |
| [Dash](docs/HELP.md#dash)                            | Legacy mobile Core                      | `m/account'/0/index`                           | P2PKH, `X…`                                                    |
| [Dash](docs/HELP.md#dash)                            | Mobile CoinJoin · DIP9                  | `m/9'/5'/4'/account'/0/index`                  | P2PKH, `X…`                                                    |
| [Dash](docs/HELP.md#dash)                            | Multisig cosigner · Purpose48           | `m/48'/5'/account'/0'/0/index`                 | Cosigner key of a P2SH wallet                                  |
| [Dash](docs/HELP.md#dash)                            | Multisig cosigner · Core pkh signer     | `m/44'/5'/account'/0/index`                    | Cosigner key of a P2SH wallet                                  |
| [Dash](docs/HELP.md#dash)                            | Platform payment · DIP17, DIP18         | `m/9'/5'/17'/account'/0'/index`                | `dash1…`                                                       |
| [Dash](docs/HELP.md#dash)                            | Identity · DIP13                        | `m/9'/5'/5'/0'/0'/identity_index'/key_id'`     | Four registration keys per identity                            |
| [Dash](docs/HELP.md#dash)                            | Identity funding · DIP13                | `m/9'/5'/5'/feature'/index`                    | P2PKH of an asset lock, `X…`                                   |
| [Dash](docs/HELP.md#dash)                            | DashPay · DIP15                         | `m/9'/5'/15'/account'/own_id/contact_id/index` | P2PKH on which the contact pays, `X…`                          |
| [Dash](docs/HELP.md#dash)                            | Masternode · DIP9                       | `m/9'/5'/3'/feature'/index`                    | Owner, voting, operator (BLS) and Platform node (Ed25519) keys |
| [Dash](docs/HELP.md#dash)                            | Shielded Orchard · ZIP-32               | `m/32'/5'/account'`                            | `dash1…`, one per diversifier index                            |
| [Dogecoin](docs/HELP.md#dogecoin)                    | BIP44                                   | `m/44'/3'/account'/0/index`                    | P2PKH, `D…`                                                    |
| [Ethereum](docs/HELP.md#ethereum)                    | EOA · BIP44                             | `m/44'/60'/account'/branch/index`              | EIP-55, `0x…`, the same on every EVM network                   |
| [Ethereum Classic](docs/HELP.md#ethereum-classic)    | BIP44                                   | `m/44'/61'/account'/branch/index`              | EIP-55, `0x…`                                                  |
| [Hedera](docs/HELP.md#hedera)                        | Ed25519 (default)                       | `m/44'/3030'/0'/0'/index'`                     | Account alias `0.0.(key)`                                      |
| [Hedera](docs/HELP.md#hedera)                        | ECDSA · BIP44                           | `m/44'/3030'/account'/branch/index`            | Account alias and EVM address `0x…`                            |
| [Injective](docs/HELP.md#injective)                  | BIP44                                   | `m/44'/60'/account'/branch/index`              | `inj1…` and its `0x…` form                                     |
| [Litecoin](docs/HELP.md#litecoin)                    | Native SegWit · BIP84 (default)         | `m/84'/2'/account'/0/index`                    | P2WPKH, `ltc1q…`                                               |
| [Litecoin](docs/HELP.md#litecoin)                    | Nested SegWit · BIP49                   | `m/49'/2'/account'/0/index`                    | P2SH-P2WPKH, `M…`                                              |
| [Litecoin](docs/HELP.md#litecoin)                    | Legacy · BIP44                          | `m/44'/2'/account'/0/index`                    | P2PKH, `L…`                                                    |
| [NEAR](docs/HELP.md#near)                            | `m/44'/397'/i'` (default)               | `m/44'/397'/index'`                            | Implicit account, 64 hex digits                                |
| [NEAR](docs/HELP.md#near)                            | Ledger                                  | `m/44'/397'/0'/0'/index'`                      | Implicit account, 64 hex digits                                |
| [Polygon](docs/HELP.md#polygon)                      | BIP44                                   | `m/44'/60'/account'/branch/index`              | The Ethereum address, `0x…`                                    |
| [Solana](docs/HELP.md#solana)                        | Phantom, Solflare (default)             | `m/44'/501'/index'/0'`                         | Base58 public key                                              |
| [Solana](docs/HELP.md#solana)                        | Ledger                                  | `m/44'/501'/index'`                            | Base58 public key                                              |
| [Stellar](docs/HELP.md#stellar)                      | SEP-0005                                | `m/44'/148'/index'`                            | `G…`                                                           |
| [TON](docs/HELP.md#ton)                              | Trust Wallet (default)                  | `m/44'/607'/index'`                            | W5, v4R2 and v3R2 wallets, `UQ…`                               |
| [TON](docs/HELP.md#ton)                              | Ledger                                  | `m/44'/607'/0'/0'/index'/0'`                   | W5, v4R2 and v3R2 wallets, `UQ…`                               |
| [TON](docs/HELP.md#ton)                              | Telegram wallet                         | –                                              | One key of a TON phrase, without a path                        |
| [Tron](docs/HELP.md#tron)                            | BIP44                                   | `m/44'/195'/account'/branch/index`             | `T…`                                                           |
| [USDC, USDT (Tether)](docs/HELP.md#tokens-and-coins) | The types of the chosen network's coin  | –                                              | The address of that coin, which holds the token                |
| [XRP](docs/HELP.md#xrp)                              | BIP44                                   | `m/44'/144'/account'/branch/index`             | `r…`                                                           |
| [Zcash](docs/HELP.md#zcash)                          | Transparent · BIP44 (default)           | `m/44'/133'/account'/0/index`                  | P2PKH, `t1…`                                                   |
| [Zcash](docs/HELP.md#zcash)                          | Shielded Orchard and Sapling · ZIP-32   | `m/32'/133'/account'`                          | `u1…`, `zs1…`, one per diversifier index                       |

In the paths, `'` marks a hardened level. `account`, `index` and the Dash `identity_index` start at 0. `branch` is the Address branch of the account-based coins: 0, the common path, or 1. Cardano's `role` is 0 for receive addresses, 1 for change and 2 for the stake key. Where the path ends in a hardened `index'`, or has it before a fixed `0'`, that level counts the wallet's accounts or keys.

Change addresses use branch `/1` in place of `/0` and are derived on request for Bitcoin, Bitcoin Cash, Dogecoin, Litecoin, Zcash's transparent type, Avalanche's X-Chain and P-Chain, and Dash's Core, legacy mobile and multisig types. Dash Platform's optional internal results use the separate hardened key class `1'`. Dash's CoinJoin type shows its external branch 0 and its internal branch 1 together.

Bitcoin and Dash also offer testnet, which uses coin type `1'` and its own address encoding; every other coin derives mainnet only. BIP85 child phrases, Silent Payments (BIP352) and multisig wallets have tabs or options of their own. Advanced Dash recovery families, exact semantics, and authoritative references are documented in [How Dash support works](docs/DASH.md) and the [detailed Dash reference](docs/reference/DASH_IMPLEMENTATION.md).

## Download and verify

Download the Multi-Chain files you need from [GitHub Releases](https://github.com/hobby-eng/multi-chain-wallet-tools/releases), together with `SHA256SUMS`, the release's one checksum file, which lists every other file of the release. [Dash Community releases](https://github.com/hobby-eng/dash-wallet-tools/releases) are built from this same canonical source tree and distributed separately.

The Key Derivation Tool comes in two forms. `Wallet_Key_Derivation_Tool.html` is the page, which you open as a file. `Wallet_Key_Derivation_Tool_Desktop-<platform>`, such as `Wallet_Key_Derivation_Tool_Desktop-linux-x86_64` or `Wallet_Key_Derivation_Tool_Desktop-windows-x86_64.exe`, is the whole Deriver as well: the same page inside a small program that serves it to this computer only, so that MHFE runs in fast mode. Take the one for your system (`linux-x86_64`, `linux-aarch64`, `windows-x86_64.exe`, `macos-aarch64` or `macos-x86_64`).

Check the files you downloaded in the folder that holds them together with `SHA256SUMS`. Each one must be reported `OK`; `--ignore-missing` skips the release files you did not download:

```bash
sha256sum -c SHA256SUMS --ignore-missing        # Linux
shasum -a 256 -c SHA256SUMS --ignore-missing    # macOS
```

On Windows, run `Get-FileHash <file>` in PowerShell and compare the hash with the file's line in `SHA256SUMS`; `Get-FileHash` prints upper-case hex, so compare without regard to case.

Then check that GitHub built the file from this repository. Run it on the computer that downloaded the file, because it needs the network:

```bash
gh attestation verify Wallet_Key_Derivation_Tool.html --repo hobby-eng/multi-chain-wallet-tools
gh attestation verify Wallet_Key_Derivation_Tool_Desktop-linux-x86_64 --repo hobby-eng/multi-chain-wallet-tools
```

On Linux and macOS, allow the Desktop file to run with `chmod +x`. The macOS versions are not signed by Apple: the first time, open them with a right click and **Open**. The Linux and Windows versions are built reproducibly in a pinned container (`Dockerfile.launchers`) around the canonical HTML page; the macOS versions are built by the release workflow on GitHub's macOS runners and are covered by the same `SHA256SUMS` and attestations.

The **Source/build fingerprint** inside an HTML Release passport identifies its source and embedded build inputs; it is not that HTML file's checksum. Release provenance attestations and `verification-record.json` connect the GitHub Actions build to its source revision and artifact hashes.

## Documentation map

Start with the document that matches what you need:

- [Help and technical details](docs/HELP.md) explains every field, option and result of the four tools, the backup methods, the coins, the standards, the curves and the key formats; the short help in the Deriver and the Inspector links to its section, and every field of the four tools has a section there.
- [Self-tests](docs/SELF_TESTS.md) lists every check of each tool's startup and full self-test, in both editions; `pnpm self-tests:doc` writes it from the built pages.
- [How Dash support works](docs/DASH.md) explains the four Dash resource models, tool roles, and data flow without implementation-level detail.
- [Dash implementation and verification reference](docs/reference/DASH_IMPLEMENTATION.md) records exact paths, encodings, upstream pins, trust boundaries, protocol behavior, and verification fixtures.
- [Architecture](docs/ARCHITECTURE.md) describes application/package ownership and the Scanner's Secret Vault boundary.
- [Account descriptor guide](docs/ACCOUNT_DESCRIPTORS.md) explains Bitcoin and Dash Core descriptor scope and import requirements.
- [Verification map](docs/VERIFICATION.md) lists the checks run locally and in CI.
- [Test coverage](docs/COVERAGE.md) records the measured line coverage per module, its scope and how to reproduce it.
- [Security audit](SECURITY_AUDIT.md), [audit records](docs/audits/README.md), [selective build modules](docs/BUILD_MODULES.md), and [roadmap](docs/ROADMAP.md) document reviewed risks, composition rules, evidence, and planned work.
- [Third-party notices](THIRD_PARTY_NOTICES.md) and [attribution](ATTRIBUTION.md) identify dependencies and upstream work.
- [v0.2.0 Multi-Chain notes](docs/releases/v0.2.0.md) and [v0.2.0 Dash Community notes](docs/releases/v0.2.0-dash-community.md) list the current release changes.
- Developers can use [EXTENDING.md](EXTENDING.md) and [RELEASING.md](RELEASING.md).

## Build from source

The canonical release build uses a pinned Linux/amd64 Docker environment and runs the complete verification suite before copying artifacts to `dist/`:

```bash
./tooling/build-reproducible.sh
```

Use `pnpm build:wasm` (or `./tooling/build-reproducible.sh --wasm`) only when intentionally regenerating the four committed browser WASM modules (Dash Orchard, Codex32, Gordian Envelope and Zcash Orchard; the MHFE package is vendored separately and is not rebuilt here; see its [current provenance](packages/recovery-mhfe-wasm/README.md)). This target builds the modules and records source and generated-file hashes; it does not run the full verification or build matrix. Run targeted checks after regeneration and the complete procedure before a release. Ordinary verification detects bytes that differ from that record; canonical origin is established by the container rebuild and byte comparison, not by the local record alone. Set `WALLET_TOOLS_BUILD_MEMORY_MIB` and `WALLET_TOOLS_BUILD_CPUS` to positive integers to cap each Docker build; the memory limit also caps combined memory and swap. Native development requires Node.js 26.15.0 or newer, pnpm 12.29.0, Rust/Cargo 1.100.1 with `wasm32-unknown-unknown`, `wasm-bindgen-cli` 0.2.130, and Python 3 whose `hashlib` offers RIPEMD-160 (OpenSSL 3.0.7 or newer): `pnpm test:vectors` and `pnpm verify` run the standard-library oracles in `test/oracles` through `tooling/verify-oracles.mjs`. The pinned build image has Python 3.12 with OpenSSL 3.0.13:

```bash
pnpm install --frozen-lockfile
RUSTUP_TOOLCHAIN=1.100.1 pnpm verify
```

Every supported build first checks the complete pnpm and Cargo lock closures: npm archives require SHA-512 integrity values, crates.io archives require SHA-256 checksums, and git dependencies require full commits. It records SHA-256 fingerprints for the local SeedQR, MnemoCode (with the SSKR panel), MHFE, SLIP-39, Codex32, Gordian Seed Envelope, Zcash Orchard key, QR rendering, and QR decoding sources and checks the exact reviewed GitHub commits when upstream is reachable. A returned mismatch stops the build; an unreachable upstream produces an explicit warning while package-manager integrity pins remain mandatory and the exact local source hashes remain recorded for review.

Generated editions appear under `dist/multi-chain-edition/` and `dist/dash-community-edition/`. Exact commands, toolchain rules, release contents, and GitHub provenance steps are documented in [RELEASING.md](RELEASING.md).

## Tests and coverage

Unit tests covered **81.66%** of the apps' and packages' lines (28,695 of 35,138) on Linux x86-64 on 2026-12-12 at `a5e64ff`, with all 6,471 unit tests passing; one statistical test file runs outside the measurement. The browser regression suite, the Rust crates and scripts that run as their own processes are not part of this figure. [Coverage by module, scope and command](docs/COVERAGE.md)

## Data sources and limitations

Connected Bitcoin workflows use public address/index services, Ethereum uses public JSON-RPC and indexed history providers, and Dash uses DashScan, proof-verified Dash Platform DAPI, compatible indexed metadata, and the pinned Dash Orchard implementation. Provider failures are reported explicitly rather than converted into a false zero balance.

Each EVM network has its own JSON-RPC endpoint, which must report the network's chain id before any balance is read: PublicNode's Ethereum `ethereum-rpc.publicnode.com` (Sepolia `ethereum-sepolia-rpc.publicnode.com`), BNB Chain `bsc-rpc.publicnode.com`, Polygon `polygon-bor.publicnode.com`, Arbitrum One `arbitrum-one-rpc.publicnode.com`, OP Mainnet `optimism-rpc.publicnode.com`, Base `base-rpc.publicnode.com`, Avalanche C-Chain `avalanche-c-chain-rpc.publicnode.com` and Gnosis `gnosis-rpc.publicnode.com`, and HebeBlock's Ethereum Classic `etc.etcdesktop.com`. Only Ethereum has a testnet (Sepolia). Ethereum and Ethereum Classic have a history provider, Blockscout (`eth.blockscout.com`, `etc.blockscout.com`).

The other networks' balances come from one public provider each, mainnet only: Solana `solana-rpc.publicnode.com` (PublicNode JSON-RPC), XRP `xrplcluster.com` (XRPL Labs' rippled cluster), Stellar `horizon.stellar.org` (the Stellar Development Foundation's Horizon), NEAR `free.rpc.fastnear.com` (FastNEAR's free RPC), Tron `api.trongrid.io` (TronGrid), Cosmos `cosmos-rest.publicnode.com` and Injective `injective-rest.publicnode.com` (PublicNode's Cosmos SDK REST gateways), Hedera `mainnet.mirrornode.hedera.com` (Hedera's public mainnet mirror node) and TON `toncenter.com` (TON Center's API v3, answering from a liteserver).

Providers and protocols can evolve. Exact supported behavior and pins live in the detailed reference documents, tests, and lockfiles. Test with an empty wallet first and independently verify valuable-wallet results in a standard wallet.

## License

Original project code is released under the [MIT License](LICENSE), copyright (c) 2026 hobby-eng. Third-party components retain their own licenses and copyright notices.
