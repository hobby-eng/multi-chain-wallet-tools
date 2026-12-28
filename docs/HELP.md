# Help and technical details

This document explains the fields, options, results and methods of the four HTML tools of this repository: the Key Derivation tool (the Deriver), the Discovery Scanner, the Activity Viewer and the PSBT & Multisig Inspector, in the Multi-Chain Edition and the Dash Community Edition. The short help beside a field in a tool ends with a "More" link to its section here. For what the tools are and how to get them, read the [README](../README.md); for the security model, [SECURITY.md](../SECURITY.md).

The tools' "More" links lead to fixed anchors placed before the headings, so they keep working when a heading changes; the links inside this document lead to the headings themselves. Where the Dash Community Edition differs, the section says so: that edition offers Dash only, has no TON or Silent Payments, and its Inspector reads Dash P2SH scripts only. MHFE and MnemoCode have documentation of their own, which the sections on their panels link instead of repeating.

**⚠ These tools keep no copy of what you type. A lost recovery phrase, BIP39 passphrase, private key or MHFE password cannot be restored from them, and no wallet maker holds a copy either. Back up each secret as its section describes before you move funds to it.**

## Contents

- [Key Derivation tool](#key-derivation-tool)
  - [Backup and recovery methods](#backup-and-recovery-methods)
    - [BIP38 encryption of private keys](#bip38-encryption-of-private-keys)
    - [BIP85 child seeds](#bip85-child-seeds)
    - [Codex32 shares](#codex32-shares)
    - [Controls shared by the backup panels](#controls-shared-by-the-backup-panels)
    - [Gordian Seed Envelope](#gordian-seed-envelope)
    - [MHFE encrypted backup](#mhfe-encrypted-backup)
    - [MnemoCode](#mnemocode)
    - [SeedQR](#seedqr)
    - [Shamir secret sharing](#shamir-secret-sharing)
    - [SLIP-39 shares](#slip-39-shares)
    - [SSKR shares](#sskr-shares)
  - [Clear and Clear all](#clear-and-clear-all)
  - [Colour theme switch](#colour-theme-switch)
  - [Desktop version](#desktop-version)
  - [Generate & Derive](#generate--derive)
  - [Message signing and verification](#message-signing-and-verification)
  - [Multisig wallet from recovery phrases](#multisig-wallet-from-recovery-phrases)
  - [Release passport (Deriver)](#release-passport-deriver)
  - [Silent Payments](#silent-payments)
  - [Wallet Matcher](#wallet-matcher)
- [Discovery Scanner](#discovery-scanner)
  - [Custom derivation path](#custom-derivation-path)
  - [Discovery map](#discovery-map)
  - [Public key search](#public-key-search)
  - [Recovery source](#recovery-source)
  - [Release passport (Scanner)](#release-passport-scanner)
  - [Running a scan](#running-a-scan)
  - [Scan coverage](#scan-coverage)
  - [Seed phrase search](#seed-phrase-search)
  - [What stays local and what the Scanner sends](#what-stays-local-and-what-the-scanner-sends)
- [Activity Viewer](#activity-viewer)
  - [Dash: proof-verified Platform reads and local Orchard recovery](#dash-proof-verified-platform-reads-and-local-orchard-recovery)
  - [Lookup field](#lookup-field)
  - [Query and scan diagnostics](#query-and-scan-diagnostics)
  - [Query settings](#query-settings)
  - [Release passport (Viewer)](#release-passport-viewer)
  - [Results (Viewer)](#results-viewer)
  - [What stays local and what the Viewer sends](#what-stays-local-and-what-the-viewer-sends)
- [PSBT & Multisig Inspector](#psbt--multisig-inspector)
  - [Build multisig policy](#build-multisig-policy)
  - [Decode script or descriptor](#decode-script-or-descriptor)
  - [BIP38 keys](#bip38-keys)
  - [Inspect PSBT](#inspect-psbt)
  - [Multisig wallet from public keys](#multisig-wallet-from-public-keys)
  - [Release passport (Inspector)](#release-passport-inspector)
  - [Verify message](#verify-message)
  - [What the Inspector reads](#what-the-inspector-reads)
- [Standards](#standards)
  - [ADR-036: Cosmos arbitrary message signing](#adr-036-cosmos-arbitrary-message-signing)
  - [BIP16: Pay to script hash](#bip16-pay-to-script-hash)
  - [BIP21: Payment URIs](#bip21-payment-uris)
  - [BIP32: Hierarchical deterministic wallets](#bip32-hierarchical-deterministic-wallets)
  - [BIP38: Passphrase-protected private key](#bip38-passphrase-protected-private-key)
  - [BIP39: Recovery phrases](#bip39-recovery-phrases)
  - [BIP43: Purpose field](#bip43-purpose-field)
  - [BIP44: Multi-account hierarchy](#bip44-multi-account-hierarchy)
  - [BIP45: P2SH multisig hierarchy](#bip45-p2sh-multisig-hierarchy)
  - [BIP48: Multi-script multisig hierarchy](#bip48-multi-script-multisig-hierarchy)
  - [BIP49: Nested SegWit accounts](#bip49-nested-segwit-accounts)
  - [BIP65, BIP68 and BIP112: Timelocks](#bip65-bip68-and-bip112-timelocks)
  - [BIP67: Sorted multisig keys](#bip67-sorted-multisig-keys)
  - [BIP84: Native SegWit accounts](#bip84-native-segwit-accounts)
  - [BIP85: Deterministic entropy](#bip85-deterministic-entropy)
  - [BIP86: Single-key Taproot accounts](#bip86-single-key-taproot-accounts)
  - [BIP87: Generic multisig hierarchy](#bip87-generic-multisig-hierarchy)
  - [BIP93: Codex32](#bip93-codex32)
  - [BIP137: Compact message signatures](#bip137-compact-message-signatures)
  - [BIP141: Segregated Witness](#bip141-segregated-witness)
  - [BIP173 and BIP350: Bech32 and Bech32m](#bip173-and-bip350-bech32-and-bech32m)
  - [BIP174 and BIP370: Partially signed transactions](#bip174-and-bip370-partially-signed-transactions)
  - [BIP322: Generic signed messages](#bip322-generic-signed-messages)
  - [BIP327: MuSig2](#bip327-musig2)
  - [BIP340: Schnorr signatures](#bip340-schnorr-signatures)
  - [BIP341: Taproot](#bip341-taproot)
  - [BIP352: Silent Payments](#bip352-silent-payments)
  - [BIP380 to BIP394: Output script descriptors](#bip380-to-bip394-output-script-descriptors)
  - [CIP-3: Cardano wallet key generation](#cip-3-cardano-wallet-key-generation)
  - [CIP-5: Bech32 prefixes for Cardano](#cip-5-bech32-prefixes-for-cardano)
  - [CIP-8 and CIP-30: Cardano message signing](#cip-8-and-cip-30-cardano-message-signing)
  - [CIP-11 and CIP-1852: Cardano HD wallets and the stake key](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)
  - [CIP-19: Cardano addresses](#cip-19-cardano-addresses)
  - [DIP2: Special transactions](#dip2-special-transactions)
  - [DIP9: Feature derivation paths](#dip9-feature-derivation-paths)
  - [DIP13: Identities in HD wallets](#dip13-identities-in-hd-wallets)
  - [DIP14 and DIP15: DashPay and 256-bit child indexes](#dip14-and-dip15-dashpay-and-256-bit-child-indexes)
  - [DIP17 and DIP18: Dash Platform payment keys and addresses](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)
  - [DIP28: Evolution masternodes](#dip28-evolution-masternodes)
  - [EIP-55: Checksummed Ethereum addresses](#eip-55-checksummed-ethereum-addresses)
  - [EIP-155: Chain IDs](#eip-155-chain-ids)
  - [EIP-191: Signed data](#eip-191-signed-data)
  - [HIP-820: Hedera message signing](#hip-820-hedera-message-signing)
  - [NEP-413: NEAR message signing](#nep-413-near-message-signing)
  - [SEP-5: Stellar key derivation](#sep-5-stellar-key-derivation)
  - [SEP-23: Stellar StrKey](#sep-23-stellar-strkey)
  - [SEP-53: Stellar message signing](#sep-53-stellar-message-signing)
  - [SLIP-10: Key derivation on other curves](#slip-10-key-derivation-on-other-curves)
  - [SLIP-39: Shamir's secret sharing for mnemonic codes](#slip-39-shamirs-secret-sharing-for-mnemonic-codes)
  - [SLIP-44: Registered coin types](#slip-44-registered-coin-types)
  - [SLIP-132: Extended key version bytes](#slip-132-extended-key-version-bytes)
  - [TIP-191: Tron signed messages](#tip-191-tron-signed-messages)
  - [TON phrase (ton-crypto)](#ton-phrase-ton-crypto)
  - [ZIP-32: Shielded HD wallets](#zip-32-shielded-hd-wallets)
  - [ZIP-173: Bech32 for Zcash](#zip-173-bech32-for-zcash)
  - [ZIP-316: Unified addresses and viewing keys](#zip-316-unified-addresses-and-viewing-keys)
- [Elliptic curves](#elliptic-curves)
  - [BLS12-381](#bls12-381)
  - [Curves, signatures and addresses by coin](#curves-signatures-and-addresses-by-coin)
  - [Ed25519](#ed25519)
  - [Jubjub](#jubjub)
  - [Pallas and Vesta](#pallas-and-vesta)
  - [secp256k1](#secp256k1)
- [Keys and formats](#keys-and-formats)
  - [Avalanche X-Chain and P-Chain addresses](#avalanche-x-chain-and-p-chain-addresses)
  - [Base58Check](#base58check)
  - [Cardano addresses and keys](#cardano-addresses-and-keys)
  - [CashAddr](#cashaddr)
  - [Checksums](#checksums)
  - [Cosmos and Injective addresses](#cosmos-and-injective-addresses)
  - [Dash masternode key forms](#dash-masternode-key-forms)
  - [Dash Platform address](#dash-platform-address)
  - [Dash shielded address](#dash-shielded-address)
  - [Derivation path](#derivation-path)
  - [Extended keys](#extended-keys)
  - [Hardened and normal derivation](#hardened-and-normal-derivation)
  - [Hedera keys and account alias](#hedera-keys-and-account-alias)
  - [Hex](#hex)
  - [Key fingerprint](#key-fingerprint)
  - [NEAR implicit account and keys](#near-implicit-account-and-keys)
  - [Output descriptor and account export](#output-descriptor-and-account-export)
  - [Private key](#private-key)
  - [Public key](#public-key)
  - [Receive and change addresses](#receive-and-change-addresses)
  - [Seed, master key and account keys](#seed-master-key-and-account-keys)
  - [Solana address and key](#solana-address-and-key)
  - [Tokens and coins](#tokens-and-coins)
  - [TON address](#ton-address)
  - [Tron address](#tron-address)
  - [WIF (Wallet Import Format)](#wif-wallet-import-format)
  - [XRP classic address](#xrp-classic-address)
  - [Zcash address and key forms](#zcash-address-and-key-forms)
- [The recovery phrase](#the-recovery-phrase)
  - [What a recovery phrase is](#what-a-recovery-phrase-is)
  - [From random bits to words](#from-random-bits-to-words)
  - [Why the last word is constrained](#why-the-last-word-is-constrained)
  - [The word list](#the-word-list)
  - [From words to the seed](#from-words-to-the-seed)
  - [12 or 24 words](#12-or-24-words)
  - [Mistakes in the words and what they do](#mistakes-in-the-words-and-what-they-do)
- [Coins and networks](#coins-and-networks)
  - [Arbitrum One](#arbitrum-one)
  - [Avalanche](#avalanche)
  - [Base](#base)
  - [Bitcoin](#bitcoin)
  - [Bitcoin Cash](#bitcoin-cash)
  - [BNB Smart Chain](#bnb-smart-chain)
  - [Cardano](#cardano)
  - [Cosmos](#cosmos)
  - [Dash](#dash)
  - [Dogecoin](#dogecoin)
  - [Ethereum](#ethereum)
  - [Ethereum Classic](#ethereum-classic)
  - [Gnosis](#gnosis)
  - [Hedera](#hedera)
  - [Injective](#injective)
  - [Litecoin](#litecoin)
  - [NEAR](#near)
  - [OP Mainnet](#op-mainnet)
  - [Polygon](#polygon)
  - [Solana](#solana)
  - [Stellar](#stellar)
  - [TON](#ton)
  - [Tron](#tron)
  - [USDC](#usdc)
  - [USDT (Tether)](#usdt-tether)
  - [XRP](#xrp)
  - [Zcash](#zcash)

## Key Derivation tool

The Key Derivation tool, the Deriver, turns an English BIP39 recovery phrase and its optional passphrase into the keys and addresses that wallets of the supported coins derive from it. It runs offline in one HTML file; no phrase, key or passphrase leaves the page. Its Generate & Derive mode draws phrases and derives addresses, and its Recover & Back Up mode splits, encrypts, encodes and restores phrases with the [backup and recovery methods](#backup-and-recovery-methods). A build can leave panels out, so a page may show fewer than this chapter lists.

<a id="deriver-recover-and-back-up"></a>

<a id="method-overview"></a>

### Backup and recovery methods

Recover & Back Up is the Deriver's second mode, beside [Generate & Derive](#generate--derive). Its row of tabs opens one panel at a time: Wallet Matcher, Multisig wallet, SeedQR, MHFE, SLIP-39 shares, Shamir shares (SSKR), Seed Envelope, Codex32 and MnemoCode. A build shows only the panels it was built with, and leaves the mode out if it has none. Everything runs inside this page; nothing is sent over the network. The [Wallet Matcher](#wallet-matcher), [Multisig wallet](#multisig-wallet-from-recovery-phrases), [message signing](#message-signing-and-verification) and [Silent Payments](#silent-payments) have their own sections. This one covers the backup panels and two Deriver features that also serve as backups, BIP85 child seeds and BIP38 encryption of derived keys.

The backup panels take a BIP39 phrase typed in or [linked](#linked-phrase-from-generate--derive) from Generate & Derive; most write a backup on an Encode tab and read it back on a Decode tab.

**⚠ Every panel here handles complete wallet secrets. Use an offline, trusted computer, and keep phrases, shares and records concealed while others can see the screen.**

| Method                                          | Splits                                 | Encrypts                                   | Checkable by hand                                     | Also read by                                                          |
| ----------------------------------------------- | -------------------------------------- | ------------------------------------------ | ----------------------------------------------------- | --------------------------------------------------------------------- |
| [BIP38 keys](#bip38-encryption-of-private-keys) | No                                     | Yes: scrypt and AES-256, one key at a time | No                                                    | BIP38 importers; the Inspector                                        |
| [BIP85 child seeds](#bip85-child-seeds)         | No                                     | No                                         | No                                                    | BIP85 wallets such as COLDCARD                                        |
| [Codex32](#codex32-shares)                      | Yes: threshold 2 to 9, up to 31 shares | No                                         | Yes: checksum, split and recovery on paper            | BIP93 software, as another wallet in BIP39-entropy mode               |
| [Gordian Seed Envelope](#gordian-seed-envelope) | Through an SSKR permit                 | Yes: ChaCha20-Poly1305 under permits       | No                                                    | Blockchain Commons tools, which do not apply the passphrase assertion |
| [MHFE](#mhfe-encrypted-backup) (experimental)   | No                                     | Yes: password, Argon2id at 2 GiB per round | No                                                    | The mhfe program; other BIP39 wallets see an unrelated wallet         |
| [MnemoCode](#mnemocode) (own format)            | Optional SSKR shares                   | No: masking with dates                     | Partly: codes map to words with the public word table | MnemoCode; SSKR tools read its shares without Seedshift               |
| [SeedQR](#seedqr)                               | No                                     | No                                         | Standard form: digits map to words                    | SeedSigner-style camera signers; 12 and 24 words only by the spec     |
| [SLIP-39 shares](#slip-39-shares)               | Yes: one group here, up to 16 shares   | Optional SLIP-39 passphrase                | No                                                    | Trezor, as a different wallet                                         |
| [SSKR shares](#sskr-shares)                     | Yes: up to 16 groups of up to 16       | No                                         | No                                                    | Blockchain Commons tools, MnemoCode                                   |

Some rules hold for every method. Except in Seed Envelope and Codex32's master-seed mode, the BIP39 passphrase is left out and needs a backup of its own. Compare every result with the original wallet by the [fingerprint](#key-fingerprint) that the Seed Diagnostic shows for the source and every restored phrase. Fingerprints can be shown openly. They do not reveal the phrase. A backup never restored is untested, so rehearse the restore. The panels keep nothing after the page closes, but the browser cannot guarantee that its memory is erased, so use an offline computer you trust. Both editions include every method here.

<a id="feature-bip38-encrypt"></a>

#### BIP38 encryption of private keys

This option encrypts the private keys shown in the derivation results under a password, as [BIP38](#bip38-passphrase-protected-private-key) strings (`6P…`) of the non-EC-multiplied kind with a compressed public key (flag 0xE0). It applies to the P2PKH results: Bitcoin Legacy, Dash Core, legacy mobile and Dash Mobile CoinJoin, Litecoin Legacy, Dogecoin, and Bitcoin Cash under coin type 145 or 0; it is hidden for others. BIP38 hashes the key's P2PKH address into the string, so each coin's string differs; for Bitcoin Cash that is the legacy form of the address, which is Bitcoin's, as Bitcoin Cash wallets with BIP38 read it. The derivation worker computes each displayed key again and encrypts it, with a visible count; nothing is stored. Copy selected, Copy all displayed fields and Save selected write each encrypted string where the page shows it, after the address in Simple mode and after the Basic fields in Advanced mode, together with the row's unencrypted private key: such a file is no encrypted backup.

BIP38 suits single keys: a paper wallet, a key for a BIP38 importer, a sweep key kept apart from the phrase, which itself gets no protection. scrypt slows each guess but cannot save a weak password. The string's 4-byte address hash lets anyone check, without the password, whether it belongs to a given address and then look up that address's balance. A forgotten password loses that copy of the key, which the phrase can still derive again. The Inspector's [BIP38 decryption](#bip38-keys) and other importers of non-EC-multiplied BIP38 keys read the strings. A tool that switches to uncompressed keys in its BIP38 mode, such as Ian Coleman's BIP39 tool, shows different Legacy P2PKH addresses for the same key.

<a id="deriver-bip38-enable"></a>

##### Encrypt private keys using BIP38 and this password

Turns encryption on for the current result and shows the password field; turning it off stops a running encryption. It is offered only for P2PKH keys: Bitcoin Legacy, the Dash Core P2PKH families, Litecoin Legacy, Dogecoin and Bitcoin Cash under both of its coin types, on the networks each derives.

<a id="deriver-bip38-passphrase"></a>

<a id="deriver-bip38-show-passphrase"></a>

##### BIP38 password and Show

Encryption starts when you leave the field or press Enter. The password is normalised to Unicode NFC, so visually equal spellings give the same result. Make it long: one scrypt run per guess does not save a short password. Show reveals or hides it for checking first, since after a typo the intended password decrypts none of the keys.

<a id="deriver-bip38-status"></a>

<a id="deriver-bip38-error"></a>

##### BIP38 status and error lines

The status line shows "Encrypting n of N…", then "Encrypted N generated private keys. Press Show private keys to view or copy them." A change of the results or the password discards the encrypted keys and starts again. So does another result tab, such as Change: the keys encrypted are always those of the rows shown. The error line says why encryption stopped: the self-test has not passed, the address branch is no longer available, or the worker failed; keys encrypted before the failure stay in the results until the next attempt or a change of the results or the password. With an empty password, or a result type that has no BIP38 encoding, nothing starts.

<a id="feature-bip85"></a>

<a id="deriver-bip85-fields"></a>

#### BIP85 child seeds

[BIP85](#bip85-deterministic-entropy) derives independent secrets from one wallet: another wallet's recovery phrase, a WIF private key, a root xprv or raw hex entropy. In both editions, the "Child seeds · BIP85" switch has its own row between steps 01 and 02 and opens the Child seeds block under it. Steps 02 and 03 stay visible and keep working while the block is open. The parent is the phrase and BIP39 passphrase of Generate & Derive. Opening the block derives the child at once when the phrase is complete; after that, an edit of the phrase, the passphrase or a field of the block derives it again after 300 ms in the derivation worker, and Enter in a field of the block derives it at once. Nothing is stored. Unticking the switch closes the block and, as Clear does, empties the child secret, the child wallet's rows and its passphrase, and revokes the child phrase's link to Recover & Back Up.

One parent backup restores every child, such as a hot wallet or a device's phrase, given a note of each child's application, length and index. A child reveals neither the parent nor its siblings, since each comes from a hardened key through HMAC-SHA512. The parent is a single point of failure: it recomputes every child, no child restores it, and another parent passphrase gives other children. For a forgotten index, try from 0 upward; the [Wallet Matcher](#wallet-matcher) can test candidate child phrases against a known address. BIP85 wallets such as [COLDCARD](https://coldcard.com/docs/bip85/) derive the same children, and a child phrase opens in any BIP39 wallet.

<a id="deriver-bip85-application"></a>

##### Application (BIP85)

Each application has its own path under `m/83696968'`, so one index gives unrelated secrets: "BIP39 mnemonic" an English phrase, "WIF private key" a secp256k1 key from the first 32 bytes, "Root XPRV" a master xprv at `m/83696968'/32'/index'` (first 32 bytes the chain code, last 32 the key), and "Hex entropy" raw bytes.

<a id="deriver-bip85-index"></a>

##### Index (BIP85)

From 0 to 2,147,483,647 (2^31 − 1), the path's last hardened step, so index 0 and 1 give unrelated children. Record it with the application and its parameters. In the rare case that an index derives an invalid secp256k1 key, the panel refuses it and asks for the next index. The parent phrase, its BIP39 passphrase and the index together make the child: change any of the three and you get another child.

<a id="deriver-bip85-words"></a>

##### Mnemonic words (BIP85)

12, 15, 18, 21 or 24 words, from 16, 20, 24, 28 or 32 bytes. The count is in the path `m/83696968'/39'/0'/words'/index'` (`0'` is English), so 12- and 24-word children at one index are unrelated wallets.

<a id="deriver-bip85-wif-encoding"></a>

##### WIF encoding (BIP85)

The [WIF](#wif-wallet-import-format) version byte: Bitcoin mainnet 0x80, Bitcoin testnet 0xEF, Dash mainnet 0xCC or Dash testnet 0xEF. The path `m/83696968'/2'/index'` and the compressed key stay the same, so the key can be imported into either coin. The Dash Community Edition offers the Dash versions only. Only the version byte differs between the strings, so record which one you exported: a wallet of another coin or network expects its own.

<a id="deriver-bip85-bytes"></a>

##### Entropy bytes (BIP85)

16 to 64 bytes (default 32), for programs that take a hexadecimal secret such as a key or password seed. The length is in the path `m/83696968'/128169'/bytes'/index'`, so 32 bytes are not the first half of 64 at one index.

<a id="deriver-bip85-derive"></a>

<a id="deriver-bip85-error"></a>

##### Derive child secret and its errors

Derives the child at once instead of waiting for the automatic refresh, once the startup self-test has passed; a newer request, an edit of a parent field or Clear cancels a derivation still in progress. The error line says why no child was made: an index outside 0 to 2^31 − 1, an unsupported word count or byte length, a WIF version that is not one byte, a key that secp256k1 refuses, or an incomplete parent phrase. A failure also closes the derived wallet workspace.

<a id="deriver-bip85-path"></a>

##### Application path (BIP85)

The result's full path, such as `m/83696968'/39'/0'/12'/0'` for the first 12-word English child. Not secret alone, it locates the child with the parent phrase; record it so that another BIP85 implementation can reproduce the child.

<a id="deriver-bip85-result"></a>

<a id="deriver-bip85-output"></a>

<a id="deriver-bip85-show-secret"></a>

##### Derived secret (BIP85)

The child secret beside its path: an English phrase, a WIF key or xprv in Base58Check, or lower-case hex. Whoever reads it controls the child wallet. It stays concealed until "Show secret" (then "Hide secret") or the derivation panel's "Show private keys" reveals it; Clear, a new source or a reset of the page's shared reveal state conceals it again.

**⚠ A child secret is a full wallet secret, and the parent phrase and passphrase derive it again: the parent backup protects every child.**

<a id="deriver-bip85-recovery-source-menu"></a>

##### Use in Recover & Back Up (child phrase)

For a BIP39 child only: sends it as a [linked phrase](#linked-phrase-from-generate--derive), by the same in-memory reference as the main phrase, to a panel of the build (Wallet Matcher, SeedQR, MHFE, SLIP-39 shares, SSKR, Seed Envelope, Codex32 or MnemoCode).

<a id="deriver-bip85-open-wallet"></a>

##### Show derived wallet

For a BIP39 child only: opens or closes a workspace below that derives addresses and keys from the child phrase, with its own optional passphrase, and leaves the parent phrase in Generate & Derive in place.

<a id="deriver-bip85-child-passphrase"></a>

###### Child-wallet BIP39 passphrase

An optional second BIP39 passphrase, for the child wallet. It changes the child seed and everything derived from it, not the child's words. It is case-sensitive, hidden until shown, and follows the [BIP39 passphrase](#bip39-passphrase) rules. It is the second level: BIP85 first makes the child phrase from the parent phrase, its passphrase and the index, and this passphrase then applies to the child phrase as any BIP39 passphrase applies to its phrase.

<a id="deriver-bip85-wallet-controls"></a>

###### Derived wallet settings

The edition's coins with the main panel's Coin, Network, Derivation type, Account, Branch, Start index and Number of results (at most 200 per branch, and fewer where the range would pass the type's last index), and change and CoinJoin where the coin has them. USDT (Tether) and USDC come with the same [Network picker](#network-of-a-stablecoin) and fee note as in the main panel, and their tabs are those of the chosen network's coin. From a BIP39 seed the child wallet omits TON's Telegram wallet tab and offers only Cardano's Ledger tab, as a note says. Dash has eight of its ten tabs here: Legacy mobile is missing because the panel has no [Show legacy mobile Core addresses](#show-legacy-mobile-core-addresses) box, and DashPay because it has no [identity ID fields](#identity-id-fields). For those two, enter the child phrase as the [recovery phrase](#bip39-recovery-phrase) in Generate & Derive and the child-wallet passphrase as its [BIP39 passphrase](#bip39-passphrase): the main panel then derives the same child wallet and offers both tabs, Legacy mobile once its box is ticked. The child phrase replaces the parent phrase in that field. Bitcoin offers Silent Payments; no coin offers Child seeds.

<a id="deriver-bip85-wallet-results"></a>

###### Derived wallet results

Derive child wallet addresses fills it like the main [results](#derived-results): Simple and Advanced modes, Show private keys, receive, change and CoinJoin tabs, row selection, clipboard export, Save selected and a descriptor export where the coin has one. Sensitive exports wait for Show private keys.

<a id="feature-codex32"></a>

#### Codex32 shares

The Codex32 panel writes a secret as a [BIP93](#bip93-codex32) string: Bech32-style text under the prefix `ms` whose long checksum, as BIP93 states, detects any error of up to 8 characters and corrects up to 4 substituted or 8 unreadable characters. The secret stays unsplit or is split with [Shamir sharing](#shamir-secret-sharing) over GF(32), threshold 2 to 9, up to 31 shares. The code is [rust-codex32](https://github.com/apoelstra/rust-codex32) in WebAssembly, checked with the BIP93 vectors; nothing is stored.

Every step also works by hand: the booklet [Codex32: An Illustrated Secret Sharing Guide](https://secretcodex32.com/) has paper volvelles (rotating wheels such as the Recovery Wheel) and worksheets, so a share set can be checked years later without trusting any computer, though the person computing sees the secret.

The panel stores BIP39 entropy (16, 20, 24, 28 or 32 bytes), which restores the words without the BIP39 passphrase, or the 64-byte BIP32 master seed, which restores the wallet but not the words. A string does not say which it holds.

**⚠ BIP93 defines the secret as the BIP32 master seed itself, so other BIP93 software uses a 16- to 32-byte "BIP39 entropy" string from here directly as its seed and opens a different wallet. For a string that such software should open as the same wallet, use "BIP32 master seed" (64 bytes); BIP93 calls itself "semi-convertible" with BIP39's 512-bit seeds for this reason.**

Codex32 guards against the loss or theft of single places, like other Shamir schemes, and against copying errors better than any other method here; it does not encrypt. A string damaged beyond the correction bound is lost, and a wrong content choice on restore silently gives the wrong wallet. The booklet's site noted in 2022 that no Bitcoin wallet imported Codex32 yet, so count on this tool, rust-codex32 and paper as readers. The shares do not combine with SLIP-39 or SSKR shares.

<a id="deriver-codex32-source"></a>

##### BIP39 recovery phrase (Codex32)

The English BIP39 phrase to back up, 12 to 24 words, or a [linked phrase](#linked-phrase-from-generate--derive) with its own passphrase. Codex32 encodes its entropy or its seed, as Backup content chooses.

<a id="deriver-codex32-secret-type"></a>

##### Backup content (Codex32)

"BIP39 entropy · restores the recovery phrase" leaves the BIP39 passphrase out. "BIP32 master seed · includes the BIP39 passphrase" applies it exactly and stores the 64-byte seed; PBKDF2 cannot be reversed, so neither words nor passphrase come back. With the entropy, the backup holds the phrase's entropy and checksum length, and the separate BIP39 passphrase must be kept apart. With the master seed, the exact Unicode passphrase is applied first and the resulting 64-byte wallet seed is stored.

<a id="deriver-codex32-passphrase"></a>

##### BIP39 passphrase (Codex32)

The [BIP39 passphrase](#bip39-passphrase) that makes the 64-byte master seed, case-sensitive and taken exactly as typed. It is disabled for "BIP39 entropy", which does not include a passphrase.

<a id="deriver-codex32-identifier"></a>

##### Four-character identifier (Codex32)

Four Bech32 characters (no `b`, `i`, `o` or `1`), `safe` by default, in every string of the set. It ties a set's records together and tells sets apart; BIP93 asks for a distinct one per secret and share set. It is visible, not secret. Examples: `safe`, `fund`, `cash`, `2026`. Every share of one set takes the same identifier, and each new set a new one.

<a id="deriver-codex32-threshold"></a>

<a id="deriver-codex32-count"></a>

##### Shares required and created (Codex32)

"Shares required", from 2 to 9, is written into each share as its threshold character. "Shares created" runs from the threshold up to 31, the number of share indices BIP93 has besides `s`, and the shares get the indices `a`, `c`, `d` and so on. The page draws threshold − 1 shares at random and interpolates the rest. Both fields are disabled for an unsplit secret.

<a id="deriver-codex32-unsplit"></a>

##### One unsplit Codex32 secret

"Create one unsplit Codex32 secret" writes the whole secret as one string with threshold `0` and share index `s`, and disables the two share fields. Its checksum reveals and can correct miscopied characters, which makes the string a sturdier transcription than the words alone. Nothing is split, though: anyone who reads it has the wallet, as with the phrase. Use shares when no single place should hold the whole secret.

<a id="deriver-codex32-content-warning"></a>

##### Codex32 content warning

For BIP39 entropy, "Recovery-phrase backup": the original words come back, and any BIP39 passphrase must be kept separately. For the master seed, "One-way source conversion": the wallet seed comes back, not the words or passphrase.

<a id="deriver-codex32-create"></a>

<a id="deriver-codex32-show-records"></a>

<a id="deriver-codex32-create-result"></a>

##### Create records (Codex32)

Checks the identifier, makes one unsplit record or the shares, and says "One unsplit Codex32 … record created." or "t-of-n Codex32 … shares created. Store the complete shares separately." Each record is a concealed card ("Share 1" …) holding an `ms1…` string and its QR code with Copy and Save PNG, plus "Copy all"; strings are 48 to 74 characters for 16 to 32 bytes and 127 for a 64-byte seed. "Show records" or "Hide records" toggles them. Write each share by hand in full: the checksum corrects a missing character only within its limits. Two runs give incompatible random sets.

<a id="deriver-codex32-shares"></a>

##### Codex32 secret or shares

One complete `ms1…` string per line: one unsplit secret (index `s`) or at least threshold-many shares of one set, with the same identifier, threshold and length and different indices. "Import QR images" reads them from images.

<a id="deriver-codex32-restore-type"></a>

##### Interpret decoded content as

Shows the restored bytes as BIP39 entropy, turned into the English phrase, or as a BIP32 master seed in hexadecimal; choose the type used for the backup. BIP93 software always reads a master seed, so records made here as entropy open another wallet there, and its records read here as entropy give another wallet's phrase, as the warning under the choice says.

<a id="deriver-codex32-restore"></a>

<a id="deriver-codex32-restore-result"></a>

##### Restore (Codex32)

Checks every checksum, interpolates the shares back to the secret `s` (or reads one unsplit record) and decodes it: BIP39 entropy into the [restored phrase](#restored-phrase), a master seed into hexadecimal with "Show seed", Copy and a note that it is not the original BIP39 phrase. Mismatched identifiers, repeated indices, too few shares or a bad checksum are refused without quoting any character of the records. Shares beyond the threshold must fit the others: a share of another set with the same identifier and threshold is refused with "the shares do not all belong to one Codex32 set". Exactly threshold-many shares of two such sets cannot be told apart and give a wrong secret, so compare the fingerprint.

#### Controls shared by the backup panels

The SeedQR, SLIP-39, SSKR, Seed Envelope and Codex32 panels share these controls. The long operation line also covers MHFE, and the linked phrase also serves the Wallet Matcher, [MHFE](#mhfe-encrypted-backup) and [MnemoCode](#mnemocode).

<a id="deriver-recovery-busy"></a>

##### Long operation line

Above the panels, names a long operation while it runs, such as a SLIP-39 restore or an MHFE job: "… is running. Other long operations wait until it ends or you press Cancel there." Their buttons stay disabled until it ends or is cancelled.

<a id="deriver-recovery-operation-tabs"></a>

##### Encode and Decode tabs

Encode turns a BIP39 phrase into the panel's backup form; Decode reads that form back into the phrase. Each tab keeps its own fields and results; editing a result's inputs, Clear or leaving the page removes it.

<a id="deriver-recovery-secret-toggles"></a>

##### Show and Hide buttons

Phrase fields, share fields and created records start concealed, each with its own Show button that toggles it. Copy and Save PNG are disabled, and QR codes hidden, while a result is concealed. Resetting the page's shared reveal state conceals everything again.

<a id="deriver-recovery-seed-diagnostic"></a>

##### Seed Diagnostic of a source phrase

While the source phrase is shown and the self-test has passed, a [Seed Diagnostic](#seed-diagnostic) checks the words and checksum locally and shows the wallet's [fingerprint](#key-fingerprint) to match the backup to its wallet. In Seed Envelope and Codex32 its label says which wallet the backup restores: the one without a BIP39 passphrase, or the one with the passphrase that goes into the backup. Fingerprints can be shown openly. They do not reveal the phrase.

<a id="deriver-recovery-share-cards"></a>

##### Created shares and records

Encode shows each share or record as a card with its label, its concealed text and QR code, Copy and Save PNG; Show reveals the text and the QR code together. "Copy all" copies several cards one per line, only while all are shown. New inputs empty the cards, so no old set stays beside new fields.

**⚠ Clipboard contents and on-screen QR codes can be read by other programs or cameras. Prefer writing shares by hand on an offline computer.**

<a id="deriver-slip39-qr-form"></a>

<a id="deriver-sskr-qr-form"></a>

<a id="deriver-codex32-qr-form"></a>

<a id="deriver-envelope-qr-form"></a>

##### QR codes of shares and records

"Ordinary QR codes" puts each share's or record's own QR code in its card, in SLIP-39, Shamir shares (SSKR), Codex32 and Seed Envelope. "Hidden in decoy QR codes", only in builds with [MnemoCode](#mnemocode), keeps each one as the hidden record of its own MnemoCode QR showing a decoy, as the [hidden SeedQR](#qr-form-seedqr) does: scanners show the decoy, and this Deriver, or MnemoCode's `qr-open`, reads the share. Its card then shows that decoy QR in place of its own QR code, and Save PNG saves the PNG as MnemoCode made it. **Import QR images** under a restore field reads the hidden share of such a PNG. It is camouflage, not encryption: anyone who knows the format reads each share. Put nothing private in the decoys, and print each saved PNG at actual size: a QR rebuilt from the visible text loses the share.

<a id="deriver-slip39-decoy"></a>

<a id="deriver-sskr-decoy"></a>

<a id="deriver-codex32-decoy"></a>

<a id="deriver-envelope-decoy"></a>

##### Decoys of shares and records

The decoy's kind and fields, as for the [hidden SeedQR](#decoy-seedqr): contact card, website, plain text, Wi-Fi network, email, phone number or location. **Generate** fills the fields with invented values and gives every other share its own invented values of the same kind, so that the QR codes differ. A kind repeats a value only when a set has more shares than it has values: plain text, with its 20 notes, beyond 20 shares, Location, with its 29 landmarks, beyond 29, a website beyond about 100 and an email beyond about 160 (an SSKR set may have 256 shares, a Codex32 set 31); the other kinds draw from far more values. Values you type are the decoy of every share. Each decoy and its share must fit one QR code (at most 2,324 bytes at version 40-M), which a long Seed Envelope record may not.

<a id="deriver-recovery-qr-import"></a>

##### Import QR images

On Decode tabs, "Import QR images" ("Import QR image" in SeedQR) reads QR codes from image files chosen on this computer, decodes them locally and fills the field, one share or record per line. It takes JPEG, WebP, GIF and BMP files of up to 20 MiB and 4,096 pixels a side, which it reads from the file's header before the browser decodes the picture, and PNG files of up to 16 MiB, 4,096 pixels a side and 8 megapixels; scale a larger photo down first. A refusal, such as a file without a QR code, appears in the result area.

<a id="deriver-recovery-restored-phrase"></a>

##### Restored phrase

Decode shows the restored BIP39 phrase concealed, with "Show phrase", Copy and "Use in Generate & Derive", which moves it there to check its addresses. While shown, a Seed Diagnostic gives its fingerprint to compare with the original wallet. They do not reveal the phrase. A passphrase stored in a Seed Envelope appears below with its own Show and Copy.

<a id="deriver-linked-phrase"></a>

##### Linked phrase from Generate & Derive

When Generate & Derive holds a phrase, the phrase fields of the recovery panels (Wallet Matcher, SeedQR, MHFE, SLIP-39, SSKR, Seed Envelope, Codex32 and MnemoCode, as far as the build has them) offer "Import from Generate & Derive"; Generate & Derive offers the same link as "Use in Recover & Back Up" beside the phrase and a BIP85 child phrase. A card titled "Using …" then replaces the field and refers to the phrase held in the page, without copying it. The card of a new MHFE container sends its container phrase the same way, with [Use in Recover & Back Up](#use-in-recover--back-up-new-container).

As the card's "?" explains, the phrase and its passphrase stay inside this page: nothing goes to the operating system's clipboard or over the network. "Show phrase" puts the words in a read-only field in the card, hidden again when the source changes, the card is replaced or the window loses focus. "Enter another phrase" restores the ordinary field; a change or clear of the source also ends the link and asks for the source again.

Each card says what the panel takes: MHFE and MnemoCode back up only the mnemonic entropy, not the BIP39 passphrase. A linked phrase is no safer than typed text, since both live in page memory, which the browser cannot guarantee to erase.

<a id="feature-gordian-envelope"></a>

#### Gordian Seed Envelope

The Seed Envelope panel stores the entropy of a BIP39 phrase in a [Gordian Envelope](https://datatracker.ietf.org/doc/draft-mcnally-envelope/), Blockchain Commons' deterministic CBOR container carried as `ur:envelope/…`, in its Seed Envelope profile: the type "seed", an optional name and note, and optionally the BIP39 passphrase. Any one of several permits opens it: a password, a recipient private key or a quorum of SSKR shares. It is the only method here that encrypts and can also split. The code is Blockchain Commons [bc-envelope-rust](https://github.com/BlockchainCommons/bc-envelope-rust) and [bc-components-rust](https://github.com/BlockchainCommons/bc-components-rust) in WebAssembly.

With a permit, a random 32-byte content key encrypts the wrapped envelope as one subject with IETF ChaCha20-Poly1305 ([RFC 8439](https://www.rfc-editor.org/rfc/rfc8439)), the name, note and passphrase included. A password permit wraps that key under a 32-byte key from Argon2id at the Blockchain Commons defaults (19 MiB, 2 iterations, 1 lane, a 16-byte random salt per permit); a recipient permit uses X25519 key agreement; an SSKR permit splits the content key into one envelope record per share. Without a permit the envelope is plain, unencrypted CBOR, and the panel refuses to include the passphrase.

Entropy and passphrase stay together, and permits give independent ways in, such as a password for yourself, a key for an heir and shares for trustees; a finder without a permit sees only the encrypted envelope and its permits. One satisfied permit opens everything. Argon2id at 19 MiB and 2 iterations, fixed for interoperability, costs an attacker little per guess, so the password must itself be long and random. A lost password, key or SSKR quorum with no other permit loses the wallet, with no hint or partial recovery; records of different envelopes do not combine.

Blockchain Commons tools such as [seedtool-cli](https://github.com/BlockchainCommons/seedtool-cli-rust) read the envelope, though this tool's tests do not include seedtool's envelopes. Other software keeps this tool's own passphrase assertion, `ckd-bip39-passphrase`, as an unknown assertion and does not apply it.

<a id="deriver-envelope-source"></a>

##### BIP39 recovery phrase (Seed Envelope)

The English BIP39 phrase whose entropy goes into the envelope, 12 to 24 words, which is 16, 20, 24, 28 or 32 bytes. A [linked phrase](#linked-phrase-from-generate--derive) with its passphrase can take its place.

<a id="deriver-envelope-name"></a>

<a id="deriver-envelope-note"></a>

##### Name and note (Seed Envelope)

Optional `name` and `note` assertions, such as "Savings 2026" and where the other parts are kept. Both are encrypted with the seed when a permit is used and readable by anyone otherwise. Leading and trailing spaces are dropped, an empty field adds nothing, and the passphrase never belongs in the note.

<a id="deriver-envelope-password"></a>

##### Container password (Seed Envelope)

Adds a password permit, keyed by Argon2id (19 MiB, 2 iterations, 1 lane, random salt). Those parameters are fixed for compatibility, so offline guessing can find a short or guessable password; use a long random one.

<a id="deriver-envelope-public-keys"></a>

##### Recipient public keys

Optional X25519 public keys, one `ur:` key per line, each adding a recipient permit that its private key opens. Keys without a contributory agreement, such as low-order points, are refused. "Derive recipient key pair" can fill one in.

<a id="deriver-envelope-group-threshold"></a>

<a id="deriver-envelope-sskr-groups"></a>

##### SSKR permit groups

Optional groups for an SSKR permit, each with "Shares required" and "Shares created" (1 to 16) and Remove; "Add group" adds a 2-of-3 group, up to 16. "SSKR groups required", from 1 to 16, sets how many completed groups open the envelope; [How SSKR groups work](#how-sskr-groups-work) explains the two thresholds. Each share becomes a record, and any quorum of records opens the envelope without password or key.

<a id="deriver-envelope-recipient-section"></a>

##### Recipient key derivation

The folded section "Derive recipient key pair" derives an X25519 key pair from a BIP39 wallet's full 64-byte seed by Blockchain Commons `PrivateKeyBase`. A key from the protected wallet itself is convenient access control, not an independent backup: losing the wallet loses the key.

<a id="deriver-envelope-recipient-source"></a>

<a id="deriver-envelope-bip39-passphrase"></a>

###### Key source and its passphrase (recipient key)

"Current or linked wallet" uses the phrase above with the BIP39 passphrase field below it, or the linked phrase with its own passphrase. "Manually entered BIP39 phrase" uses another wallet typed in here, for example that of the person who will open the envelope. The key depends on the 64-byte seed, so another passphrase gives another key pair; the passphrase serves only this derivation and is not stored in the envelope.

<a id="deriver-envelope-recipient-mnemonic"></a>

<a id="deriver-envelope-recipient-manual-passphrase"></a>

###### Manual recipient phrase and passphrase

The phrase and BIP39 passphrase of another wallet, which together form the 64-byte seed of the X25519 key pair. The phrase is concealed until shown with its Show button; leave the passphrase empty if that wallet has none. Neither is stored in the envelope.

<a id="deriver-envelope-derive-recipient"></a>

<a id="deriver-envelope-show-recipient-keys"></a>

<a id="deriver-envelope-recipient-result"></a>

###### Derive recipient key pair

Derives the X25519 key pair from the chosen source as two concealed cards, "Recipient private key" and "Recipient public key", UR strings with their QR codes, Copy and Save PNG, and adds the public key to "Recipient public keys" if missing. "Show keys" or "Hide keys" toggles them. Only a new key source, phrase or passphrase derives the pair again. The private key opens every envelope made for this recipient, so keep it as secret as a recovery phrase; the public key can go to whoever makes envelopes for you.

<a id="deriver-envelope-include-passphrase"></a>

<a id="deriver-envelope-included-passphrase"></a>

##### Include the BIP39 passphrase in encrypted content

Stores the passphrase typed in "BIP39 passphrase to protect" as an extra assertion inside the encrypted content, so the envelope restores both recovery factors; a linked phrase brings its own passphrase instead. It needs at least one permit, and anyone who satisfies any permit obtains both. Check the passphrase with care: the envelope stores exactly what is typed.

<a id="deriver-envelope-create"></a>

<a id="deriver-envelope-show-records"></a>

<a id="deriver-envelope-create-result"></a>

##### Create envelope

Builds the envelope: without a permit a plain, unencrypted Seed Envelope; with permits the seed encrypted once and the content key wrapped by each permit. The result is one concealed card "Seed Envelope record", or with SSKR groups one "SSKR Envelope record n" per share, each a `ur:envelope/…` string and its QR code with Copy and Save PNG; keep SSKR records apart like shares. "Show records" or "Hide records" toggles them, and a record is only as safe to show as its permits are strong. Errors appear here instead.

<a id="deriver-envelope-records"></a>

<a id="deriver-envelope-unlock-password"></a>

<a id="deriver-envelope-private-key"></a>

##### Records and permit to open the envelope

The record to open, or several SSKR Envelope records, one per line, which "Import QR images" can read from images. A password permit needs the container password, and a wrong one is reported as "This password does not unlock the envelope."; a recipient permit needs the recipient's X25519 private key as a `ur:` string, and a key that is not one of the recipients is reported as not unlocking it. Each permit given is tried on its own, the recipient key first, then the password, then the records alone, and the first that opens the envelope wins: a stale recipient key or an unrelated password does not stop a valid one. Every line must belong to one envelope: a record of another envelope, before or after, is refused with "The records do not all belong to one envelope. Restore one envelope at a time: its record, or its SSKR shares." Two envelopes of the same seed and passphrase give the same wallet and are accepted together. When none opens it, the message is that of the first permit tried. The records and the private key are concealed together and shown with one Show button.

<a id="deriver-envelope-restore"></a>

<a id="deriver-envelope-restore-result"></a>

##### Restore phrase (Seed Envelope)

Opens the envelope with the given records and permit and checks that its content is a seed of 16 to 32 bytes. The [restored phrase](#restored-phrase) appears concealed and, if the envelope held one, the BIP39 passphrase with "Show passphrase", Copy and the note "This passphrase was stored inside the encrypted Seed Envelope content." "Use in Generate & Derive" then brings both.

<a id="feature-mhfe"></a>

#### MHFE encrypted backup

MHFE (Memory-Hard Feistel Encryption) encrypts an English BIP39 seed phrase under a password into a container phrase that is itself a valid BIP39 phrase; the right password gives back the exact phrase. This panel runs MHFE's own browser package, with a tab for each task of the mhfe program; [MHFE's documentation](https://github.com/hobby-eng/mhfe/blob/main/docs/README.md) explains the formats, checks and settings, and the [specification](https://github.com/hobby-eng/mhfe-spec) defines them. MHFE is an experimental construction by this project's author, not reviewed by independent cryptographers.

The security results of MHFE's specification are proved in EasyCrypt and in Lean 4 for an idealized model, and a Lean proof shows that the Rust cipher code of a development commit computes what the specification says.

Both editions embed MHFE's 0.8.0 browser package unchanged (release [v0.8.0](https://github.com/hobby-eng/mhfe/releases/tag/v0.8.0), checked against its signed `SHA256SUMS`; see [the vendored package](../packages/recovery-mhfe-wasm/README.md)). MHFE makes no seed phrases; Generate & Derive draws them, with or without the [MHFE wallet check](#generate-with-the-mhfe-wallet-check). Without [the native program's protections](https://github.com/hobby-eng/mhfe/blob/main/docs/BROWSER-PACKAGE.md#what-the-command-line-tool-has-and-the-browser-does-not), the page conceals secrets, empties password fields as an operation starts, stores nothing and ends each worker after its operation, but the browser cannot guarantee that typed and shown text is erased. Close the tab when done.

**⚠ Keep the original backup until a rehearsal in [Check](#mhfe-check), from the container you wrote down, matches your wallet.**

<a id="deriver-mhfe-self-check-status"></a>

##### Startup check of MHFE

When the panel first opens, it stays inert and shows "Checking MHFE before its fields open…" while the quick self-check of every class of MHFE's browser package runs on public test data. A wrong answer keeps the panel closed for the rest of the session, and the line names the failed part; a worker that could not start is tried again at the next opening.

<a id="deriver-mhfe-mode-notice"></a>

##### Recovery and speed notice

Says that a recovery needs the password, plus the PIM and memory level if they were changed. It names the mode, as the [build passport](#release-passport-deriver) does: "Slow mode" in a page opened as a file, which cannot be cross-origin isolated, so the four Argon2 lanes run one after another, about 4 to 7 minutes per recovery. The executable version, `Wallet_Key_Derivation_Tool_Desktop-<platform>` (`Dash_Community_Key_Derivation_Tool_Desktop-<platform>` in the Dash Community Edition), serves the page with the headers four threads need, as `mhfe serve` does: "Fast mode", about 1 to 2 minutes. An encryption takes about twice as long.

<a id="deriver-mhfe-encode"></a>

##### MHFE: Encrypt

Encrypts a BIP39 phrase into a container, as [`mhfe encrypt`](https://github.com/hobby-eng/mhfe#mhfe-encrypt) does: 12 rounds, then 12 more that recover the new container to make sure no memory error or other fault changed it. Once the container is checked, its card lists what to keep. Then rehearse the recovery in Check, typing the container from your written copy rather than from the screen.

<a id="deriver-mhfe-source"></a>

###### BIP39 recovery phrase to encrypt

12, 15, 18, 21 or 24 English BIP39 words with a valid checksum. Show reveals them while you check, and hints below help with spelling. A phrase from Generate & Derive can be [linked](#linked-phrase-from-generate--derive) instead of typed. Only the mnemonic is encrypted, never a BIP39 passphrase.

<a id="deriver-mhfe-container-length"></a>

###### Container length: 24 words or the same length

A list beside Repair words and Password. A 12- to 21-word phrase can use either format; for a typed 24-word phrase the list shows 24 words, locked, since such a phrase always gives 24 words. **Same length (12–21 words)** (`MHFE-BIP39-LP-EXPERIMENTAL-4`), selected at first, fits a plate with room for only 12 to 21 words, but shows the length, catches fewer copying errors and gives any password a valid phrase, shown as not verified: confirm it by address or fingerprint. **24 words** (`MHFE-BIP39-256-EXPERIMENTAL-3`) hides the phrase's length, and the built-in check it carries for such a phrase reports a wrong password, though not a wrong wallet. More: [24 words or the same length](https://github.com/hobby-eng/mhfe#24-words-or-the-same-length).

<a id="deriver-mhfe-repair-words"></a>

###### Repair words for the container phrase

Extra BIP39 words, computed from the finished container and kept on a separate card, that mend its unreadable or miscopied words without the password. Encrypt and Change password list "No repair words", selected at first, then 2, 4, 6 or 8, each with how many unreadable or wrong words it repairs; Repair starts at four. The card appears only after the creation check passes, headed `MHFE-REPAIR-1` with cells numbered `1/4` to `4/4`. Guard it like the container, apart from it; a new password or new settings need a new card. How many words each count repairs: [`mhfe repair`](https://github.com/hobby-eng/mhfe#mhfe-repair).

<a id="deriver-mhfe-encrypt-password-kind"></a>

###### The container password: type your own, or let MHFE make one

A list: **Type my own** (typed twice, selected at first), **Five dice words**, **Five words and a check word**, or **Random characters**. A made kind turns the password field read-only and puts **Generate** beside it. MHFE makes the words with the browser's cryptographic generator inside its worker. This page makes random characters itself, with the same generator, from the length and kinds of characters chosen below the list (see [Random characters: length and kinds](#random-characters-length-and-kinds)). See [Kinds of password](#kinds-of-password).

<a id="deriver-mhfe-encrypt-password"></a>

###### MHFE password and Confirm password

The password that locks the container. It is not the wallet's BIP39 passphrase: choose a different one, never the same text, so that knowing one does not give the other. One line of text in any language, 1 to 1,024 bytes after Unicode NFKD normalisation; tabs, line breaks and other control characters are refused. Case and spaces count, so lowercase words with single spaces are easiest to retype. One **Show** at the end of the second field's title shows both fields, and **Hide** conceals both; leaving the page or Clear conceals them too. The note below rates a password under about 50 bits as weak; four, better five, dice words make a strong one. The field comes after the PIM and memory level, at the bottom of the tab. This is not the wallet's BIP39 passphrase: never use one text for both.

<a id="deriver-mhfe-made-password"></a>

###### Generated password

**Generate** makes a password of the kind chosen and puts it into the password field, read-only and concealed until **Show**. The field's "?" says what was made, such as "5 words from the EFF list, about 64.6 bits" or "16 characters (a–z, A–Z, 0–9, symbols, no look-alikes), about 102.5 bits", and that it is never stored: write it down apart from the container, then type it back from that copy into "Type the generated password back", as mhfe asks. The page uses the password only once the copy matches exactly, and empties a wrong copy. Generate again replaces it, shown at once if you pressed **Show**; another kind, another length, kind of character or look-alike choice, Clear, or a memory level the page does not run drops it. The result card says who made the password, MHFE or this page, and how, never the password itself. Change password works the same way for its new password.

<a id="deriver-mhfe-character-options"></a>

###### Random characters: length and kinds

For **Random characters**, a row under the kind of password holds **Length**, four checkboxes, **a–z**, **A–Z**, **0–9** and **symbols**, and **Avoid look-alike characters**, all ticked at first. The symbols are the 32 punctuation characters of printable ASCII, ``!"#$%&'()*+,-./:;<=>?@[\]^_`{|}~``, without the space. **Avoid look-alike characters** leaves out those easily confused when the password is read back from paper: `0`, `O`, `1`, `l` and `I`, as mhfe leaves them out, and of the symbols `|`, which reads as `l`, `1` or `I`, `` ` ``, which reads as `'`, and `"`, which reads as two `'`. With only **a–z**, **A–Z** and **0–9** ticked and look-alikes avoided, the characters are exactly the 57 of `mhfe password --chars`. Length lists only the lengths that give at least 64 bits with the characters chosen, about as strong as five dice words, up to 64 characters; it starts at 16. Unticking a kind or avoiding look-alikes can raise the shortest length, and a length below it moves up: digits alone start at 22 without look-alikes, at 20 with them. One kind always stays ticked. Every kind ticked appears at least once in the password, and the bits shown count only such passwords; the summary adds "no look-alikes" when they are avoided. Some symbols are hard to type on other keyboard layouts: leave them out if you may type the password elsewhere. This page makes the password with the browser's cryptographic generator, drawing each character without bias, not MHFE. The Password tab has the same row.

<a id="deriver-mhfe-password-review"></a>

###### Repair the password with its check word?

The MHFE password of a tab that opens a container is the container's own password, not the wallet's BIP39 passphrase. A check-word repair is asked in any tab when six typed words do not fit their check word, or one of them is `?`. It offers the possible repairs, and a form in lowercase words with single spaces, beside the password as typed; **Show words** reveals them. Nothing changes until you choose (see [a check word](https://github.com/hobby-eng/mhfe#a-check-word)). When you forget a word of a check-word password, type `?` in its place in the password field, and the review offers the words that fit.

<a id="deriver-mhfe-pim"></a>

###### PIM (custom pass multiplier)

A list beside the memory level: 0, the default, then 1, 2, 3, 5, 10, 20, 50, 100, 200 and 500, each with the time it gives, and **Another…**, which shows a field for any whole number up to 1023. A PIM multiplies the time of every encryption and recovery, yours included, by PIM + 1: a recovery here takes about 8 to 14 minutes at PIM 1 in slow mode (2 to 4 in fast mode) and about 2 to 4 days at PIM 1023 (17 to 34 hours in fast mode). The PIM's "?" shows the figure for the highest PIM in the page's mode. The container does not record the PIM: write it down with the password. Whether a PIM is worth it: [Settings: PIM and memory level](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level).

<a id="deriver-mhfe-memory-level"></a>

###### Memory level (MEM)

The memory of each Argon2id call: 2 GiB at level 0, the default, growing to 3 TiB at level 21, with the time. This page runs level 0 only, as [explained below](#why-the-page-runs-memory-level-0-only). A container opens only at its own level, which it does not record: write the level down with the password, and pick one the computer you will recover on can provide. Every level: [Settings: PIM and memory level](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level).

<a id="deriver-mhfe-memory-note"></a>

###### Why the page runs memory level 0 only

The memory level's "?" in each tab says it: a browser gives WebAssembly at most 4 GiB, and the reference Argon2 code allows at most 2 GiB in such 32-bit builds. Above level 0 each tab's heavy button is off and its work refuses the level before reading any secret, since a page that passed no level would use level 0 and give another phrase.

<a id="deriver-mhfe-command"></a>

###### The mhfe command with these settings

Encrypt, Decrypt, Check, Change password and Hidden wallets show it once the PIM or the memory level is above 0: the [mhfe program's](https://github.com/hobby-eng/mhfe#getting-started) command for the tab's settings, such as `mhfe encrypt --pim 1 --mem 0 --new-password words --repair-words 4`, with **Copy**; the "?" beside its title says what mhfe will ask, with the tab's notes. With random characters chosen, the "?" adds that mhfe makes its own sixteen characters, letters and digits without look-alike characters, since it has no option for the length and kinds chosen here; with only **a–z**, **A–Z** and **0–9** ticked and **Avoid look-alike characters** on, the page uses the same characters. It carries settings only, since mhfe asks for the phrase, container, password, passphrase, address or fingerprint at its own prompts; the command itself, with its PIM and MEM, does stay in the shell history. In mhfe 0.8.0, hidden wallets are part of `mhfe decrypt`. Run it as mhfe recommends: on a trusted, non-persistent live system from a USB stick, network disconnected.

<a id="deriver-mhfe-encrypt"></a>

###### Encrypt and Cancel

**Encrypt** starts only when pressed and empties the password fields as it starts; the status line counts 12 rounds to encrypt and 12 to check. **Cancel** stops the worker at once, and a container whose check did not finish is marked not verified: do not use it. Like every heavy button of the panel, it is off while another long operation runs.

<a id="deriver-mhfe-encrypt-result"></a>

###### Encrypt result: container, check, what to keep

After 12 rounds the container appears concealed, "Checking the container…", so you can copy it by hand during the check; Copy, copying from its field and [Use in Recover & Back Up](#use-in-recover--back-up-new-container) wait for the check. The card shows no QR code of the container or of the repair words. Then it shows the suite, what to keep (container, password, any wallet BIP39 passphrase, repair words, changed settings or word count), the next step and the repair card. Its fingerprint is the container's own, not your wallet's; Decrypt shows the fingerprint of the words you type, so a miscopied word shows before the long recovery. A failed check marks the container WRONG: cross it out.

<a id="deriver-mhfe-container-source-menu"></a>

###### Use in Recover & Back Up (new container)

On the card of a new container, in Encrypt and Change password. It sends the container phrase as a [linked phrase](#linked-phrase-from-generate--derive) to MnemoCode, SeedQR, SLIP-39 shares, SSKR, Seed Envelope or Codex32, as far as the build has them, without using the clipboard. It opens with Copy, once the container is verified, and works while the container is concealed. The Wallet Matcher and MHFE are left out: the container is not the wallet's phrase, and it is already encrypted. A backup made from it opens the wallet only with the MHFE password. The link ends when the card goes: on a new run, an edit of the tab's fields, Clear or leaving the page.

<a id="deriver-mhfe-decode"></a>

##### MHFE: Decrypt

Turns a container back into its seed phrase with its password and settings, as [`mhfe decrypt`](https://github.com/hobby-eng/mhfe#mhfe-decrypt) does; 24 words mean the default format, 12 to 21 a same-length one. Only a passing built-in check marks a reading verified; compare any other with your wallet. All questions come before the work, and the phrase is shown: recover on a trusted offline computer.

<a id="deriver-mhfe-container"></a>

###### Encrypted MHFE container

The container as written, 12 to 24 words, pasted or typed; no tab of the panel reads a QR image. Four letters of a word are enough, and `?` marks a word that cannot be read. Before the long work the tab shows the words in full where they differ from the typing, the suite and the container's own fingerprint. Check, Change password ("Old MHFE container") and Hidden wallets ("MHFE container, 24 words") have the same field.

<a id="deriver-mhfe-marked-container"></a>

###### Words marked ? in a container

For words marked `?` the tab asks for the repair words: type them as written on the card, with `?` for a word you cannot read, and press **Use the words above**. They repair the container phrase without the password. If you have none, or lost or forgot them, **No repair words** opens [the search for the missing words](#no-repair-words-searching-for-the-missing-words) in their place. For words that are not a container phrase the tab offers **Type it again** or **Repair it with its repair words**. A repaired or found container phrase is used only after **Use it**. To go back to the repair words, edit the container phrase.

<a id="deriver-mhfe-missing-words"></a>

###### No repair words: searching for the missing words

MHFE tries each word the checksum allows at each `?` and asks what you know to pick the candidate: an address or the master key fingerprint of the container's own wallet, an address or the fingerprint of your wallet (the original seed phrase's), the original seed phrase's passphrase, or nothing. The field after it takes only the form you chose. The container's own wallet is the wallet of the container phrase itself, read as an ordinary BIP39 phrase, not the wallet you encrypted: its fingerprint, taken without a BIP39 passphrase, is on the container's card from Encrypt, and an address of it is one you derived from the container phrase earlier. An address or the fingerprint of your original wallet never matches it. It is compared without the password, fast, for one or two missing words. The other answers cost a full recovery per candidate and find one word: the tab asks for the password, PIM and memory level, and states the candidates and the time first. For two missing words an address is searched in the first account's first 50 receiving and change addresses, or as many as you type. MHFE compares addresses of its own coins only; for any other coin, such as Hedera or Solana, the tab names the coins it compares, and the master key fingerprint works for every coin. While the search runs, its line shows the candidates tried, the time elapsed and an estimate of the time left.

While the search is open the tab shows only what the chosen answer needs, and nothing of the restore. A refusal, a search that finds nothing, **Cancel** or **Not now**, which withdraws the time stated for a long search, keeps your answers. Editing the container phrase closes the search. Decrypt, Check, Change password, Hidden wallets and [Repair](#mhfe-repair) offer the same search. More: [without the repair words](https://github.com/hobby-eng/mhfe#without-the-repair-words).

<a id="deriver-mhfe-decrypt-password"></a>

###### MHFE password (Decrypt)

The password the container was made with, emptied as the recovery starts. A forgotten word of a check-word password can be typed as `?` for the [check word review](#repair-the-password-with-its-check-word) to restore. Without a built-in check, a wrong password gives another phrase, shown as not verified.

<a id="deriver-mhfe-decrypt-more-passwords"></a>

###### Add another password

Decodes the container with several passwords in one run, as mhfe's private prompt does. Each has its own field, check word review and PIM (the first password's until changed; the memory level stays 0), and its phrase appears under it when ready. Every other password opens a wallet of its own, such as a hidden wallet. A stated 12- to 21-word length allows the container's own password only.

<a id="deriver-mhfe-decrypt-source-words"></a>

###### How many words does your original seed phrase have?

"Detect automatically", the default, tries the built-in checks of 12, 15, 18 and 21 words in a 24-word container, otherwise returning the 24-word reading. Choose the length for a 24-word original, or when Encrypt told you to note it; a same-length container allows only its own. If several lengths pass by chance, about one container in four billion, every candidate is shown.

<a id="deriver-mhfe-decrypt-check-passphrase"></a>

###### BIP39 passphrase of the original seed phrase, for the 16-bit check

Every 24-word reading is tested against the [MHFE wallet check](#generate-with-the-mhfe-wallet-check) with this passphrase, or none, as the container cannot show whether the phrase was drawn with it. A pass makes the password very likely right but does not identify the wallet. A failure matters only for a phrase made with the check. The passphrase serves this test only and is not kept.

<a id="deriver-mhfe-decrypt"></a>

###### Restore phrase and Cancel

**Restore phrase** runs 12 rounds per password, each a 2 GiB Argon2id call; the status line shows the round, the time and a line per password. **Cancel** stops the worker at once.

<a id="deriver-mhfe-decrypt-result"></a>

###### Decrypt result

Each phrase appears concealed, with its status (verified or not verified), its fingerprint computed without a BIP39 passphrase and, for a 24-word reading, the 16-bit check. To test another passphrase, change it above and recover again. A 24-word reading that passes the 16-bit check is shown as recovered, not as not verified: a wrong password passes it only about 1 time in 65,536. The check does not show which wallet it is, so compare the fingerprint or a receiving address. **Done: remove the phrase from the screen** clears them; then close the page.

<a id="deriver-mhfe-check"></a>

##### MHFE: Check

Rehearses a recovery against your wallet without showing the phrase, as [`mhfe check`](https://github.com/hobby-eng/mhfe#mhfe-check) does; type the container from your written copy. It takes as long as a recovery and starts only when you press the button. The answer is **matches**, **does not match** or **not verified**, and a mismatch cannot say which input was wrong. Keep the reference apart from the container.

<a id="deriver-mhfe-check-passphrase"></a>

###### BIP39 passphrase of the wallet (Check)

The wallet's own BIP39 passphrase, or empty if it has none. The tab compares the wallet with it first, then without it; a match without it confirms the phrase only and says that the passphrase is not confirmed. Change password takes only a reference of the wallet with its passphrase. The passphrase is part of the wallet, not the container password. Keep the address or fingerprint you compare with apart from the container.

<a id="deriver-mhfe-check-reference"></a>

###### What should the recovered seed phrase be compared with?

- **A receiving address** (recommended) checks the wallet and its passphrase.
- **The master key fingerprint**, eight hex digits, is quick but only 32 bits.
- **The container's built-in check** confirms the password, not the wallet, for a 12- to 21-word phrase.
- **The phrase + passphrase check**, for a phrase drawn with the MHFE wallet check, is evidence; the result stays not verified.

The last two need a 24-word container.

<a id="deriver-mhfe-check-words"></a>

###### How many words does the original seed phrase have? (built-in check)

The length whose built-in check is tested, or detection; a matching length takes precedence over a stated one. When none matches, the tab asks during the work for an address or fingerprint of a 24-word original and offers **Compare**, while **It has fewer words** ends the check as not matching. Change password asks the same for the old container.

<a id="deriver-mhfe-address-reference"></a>

###### Which coin, receiving address, and the exact derivation path

Used by Check, Change password and the missing-word search. **Autodetect**, the first choice, reads the coin from the address's form and searches every coin that has it, such as each EVM coin for `0x…`; choosing a coin narrows the search. **I know the exact derivation path** searches only the path you type, such as `m/84'/0'/0'/0/5`, instead of the usual range of accounts 0 to 9 and the first 100 receiving and change addresses. The tab states the coins and range first. The Dash Community Edition offers Dash only. More: [supported wallet references](https://github.com/hobby-eng/mhfe/blob/main/docs/CLI.md#supported-wallet-references).

Check and Change password list every coin of the [Wallet Matcher](#wallet-matcher), USDT and USDC included. MHFE compares an address it reads inside its WebAssembly, as `mhfe check` does, and the phrase never leaves it. Any other address, such as a Solana, Cardano or TON address, a shielded Zcash or Dash address or a 0x address chosen as BNB Smart Chain or USDT, is compared after the recovery: MHFE recovers the phrase as Decrypt does, and the derivation worker searches the address as the Matcher does, in MHFE's range of accounts 0 to 9 and the first 100 receiving and change addresses. The result names the path and the variant but never shows the phrase. The page wipes its copy of the phrase and the seeds when the search ends, on Cancel and on an error too, as far as a browser allows. Such an address takes no single path, and the mhfe command cannot name it: its "?" suggests the fingerprint, or `mhfe decrypt` and the Wallet Matcher. In Change password the search takes the place of the owner's comparison that MHFE offers there. Where MHFE offers none (`LENGTH_DIFFERS` with no length to compare), confirm by an address of a coin MHFE compares or by the fingerprint.

<a id="deriver-mhfe-fingerprint-reference"></a>

###### Master key fingerprint, eight hex digits

The wallet's BIP32 [master key fingerprint](#key-fingerprint), for Check and Change password. It depends on the passphrase typed with it, and a wrong phrase matches about once in four billion, so an address is stronger. Fingerprints may be noted openly. They do not reveal the phrase.

<a id="deriver-mhfe-check-run"></a>

###### Rehearse the recovery

Runs 12 rounds and the comparison after emptying the password field; **Cancel** stops it. The result gives the verdict, the path where an address was found and the original phrase's own checks that passed, but never the phrase.

<a id="deriver-mhfe-rekey"></a>

##### MHFE: Change password

Puts the same phrase into a new container with a new password, new settings or both, as [`mhfe rekey`](https://github.com/hobby-eng/mhfe#mhfe-rekey) does: recovery, confirmation, encryption and check, 36 rounds. The format stays the same.

**⚠ The old container still opens the wallet with the old password until every copy of it is destroyed. Other passwords of the old container open different wallets on the new one: keep the old container and those passwords until you have moved their funds.**

<a id="deriver-mhfe-rekey-old"></a>

###### Old container, its words and its password

The old container (with `?` marks, repair words or the search, as in Decrypt), the original phrase's length or detection, the old password, and the old container's PIM and memory level.

<a id="deriver-mhfe-rekey-reference"></a>

###### How should the recovered seed phrase be confirmed?

By **a receiving address** (recommended), **the master key fingerprint**, or **Show me the phrase**, which compares it with a written record, not memory. The tab asks whether the wallet has a BIP39 passphrase only to complete the list of what to keep, and the passphrase is typed before an address or fingerprint. An address or fingerprint is compared with the wallet with that passphrase only; a match of the wallet without it would say nothing of funds under the passphrase. An address of a coin that MHFE does not compare is searched by this page, as [the coin choice](#which-coin-receiving-address-and-the-exact-derivation-path) explains.

<a id="deriver-mhfe-rekey-new"></a>

###### New container password, PIM, memory level and repair words

The new password comes the same four ways as in Encrypt and must differ from the old one. The new PIM and memory level are chosen apart from the old ones, and the new container gets new repair words, since the old card does not fit it.

<a id="deriver-mhfe-rekey-run"></a>

###### Change the password, and the result

**Change the password** runs the 36 rounds; **Cancel** stops them. "Show me the phrase" pauses after recovery for the comparison. The result is a card like Encrypt's, with a note on the old backup, a fingerprint for rehearsing the new container, its repair card and [Use in Recover & Back Up](#use-in-recover--back-up-new-container).

<a id="deriver-mhfe-wallets"></a>

##### MHFE: Hidden wallets

On a 24-word container every other password opens another valid 24-word wallet. This tab shows the wallet a password opens, to keep as a hidden wallet behind one you could disclose; nothing is stored, as the same inputs always give the same wallet. A same-length container opens no hidden wallets. What can stay hidden: [hidden wallets and decoys](https://github.com/hobby-eng/mhfe/blob/main/docs/HOW-IT-WORKS.md#hidden-wallets-and-decoys).

**⚠ Fund a hidden wallet only from sources linked neither to you nor to the main wallet. Change password or new settings change every hidden wallet. Run the Self-test with the published vectors on this computer before funding one.**

<a id="deriver-mhfe-wallets-main-passphrase"></a>

###### BIP39 passphrase of the main wallet

The main wallet's BIP39 passphrase, or empty, asked at each session start. It serves only to refuse a password whose wallet would pass the main wallet's checks: a shorter phrase's built-in check, or by chance (once in 65,536) the 16-bit check with this passphrase. Choose another password then. It belongs to the main wallet and is not the container password; leave the field empty if the main wallet has no passphrase.

<a id="deriver-mhfe-wallets-session"></a>

###### Start session and Close session

**Start session** reads the container and settings and reserves 2 GiB of Argon2 memory in a worker. That memory and the passwords used stay in the session until **Close session** discards them; after 10 minutes without use the session closes itself. Nothing in it is listed or counted, on screen or in a status line.

<a id="deriver-mhfe-wallets-password"></a>

###### Hidden wallet password and Open wallet

A password typed twice, with its strength note and check word review; one **Show** reveals both fields. **Open wallet** recovers its wallet in 12 rounds and shows the phrase and its fingerprint. There is no need to write the phrase down, since the container and this password give it again. Use a separate strong password for each wallet. Every password other than the container's own opens a hidden wallet of its own, so a mistyped password opens another wallet instead of failing.

<a id="deriver-mhfe-repair"></a>

##### MHFE: Repair

The Repair tab repairs the words of a container phrase from its repair words, and makes repair words for a container you already have, as [`mhfe repair`](https://github.com/hobby-eng/mhfe#mhfe-repair) and `mhfe repair-words` do. Both are quick and need no Argon2 and no password. Without repair words, the tab searches for the words marked `?` itself, as `mhfe repair` does, by what you know of the wallet: see [the missing-word search](#no-repair-words-searching-for-the-missing-words), which Decrypt offers too. Its result is the container phrase found, never the seed phrase.

<a id="deriver-mhfe-repair-container"></a>

###### Repair a container phrase

Type the container with `?` for unreadable words, and the card as written (`MHFE-REPAIR-1 1/4 …` or the words alone, `?` where needed). **Repair the container phrase** shows the result, every change and its fingerprint, with **Use in Decrypt**. With the repair words left empty, it opens the search for the words marked `?` instead. The search shows the container phrase it finds, each word found and the container's fingerprint, with **Use in Decrypt** to restore it there; typing repair words closes the search. Neither a repair nor a search confirms the wallet: correct the written copy, then rehearse.

<a id="deriver-mhfe-repair-make"></a>

###### Make repair words

Type a container and press **Make repair words** for 2, 4, 6 or 8 words, four recommended, to keep on a card apart from the container phrase. They fit only this container (see [repair words](#repair-words-for-the-container-phrase)). Making them takes no Argon2 work and no password. The card repairs this container phrase without the password, so keep it as carefully as the container, in another place.

<a id="deriver-mhfe-password"></a>

##### MHFE: Password

Makes a password from the EFF list of 7,776 words, as [`mhfe password`](https://github.com/hobby-eng/mhfe#mhfe-password) does, with the browser's cryptographic generator in the MHFE worker or real dice, or of random characters, which this page makes with the same browser generator. Nothing is stored: write it down apart from the container. Choose dice words and how many, words with a check word, which have a fixed length, or random characters with their [length and kinds](#random-characters-length-and-kinds).

<a id="deriver-mhfe-password-kinds"></a>

###### Kinds of password

**Dice words** from the [EFF large wordlist](https://www.eff.org/dice) give about 64.6 bits for five and are easy to type years later. **Words and a check word** add a sixth word computed from five, which lets MHFE repair one mistyped word or restore one forgotten word typed as `?`; it adds no strength and is as secret as the rest. **Random characters** use the kinds of characters you tick, without look-alike characters unless you allow them, at a length of at least 64 bits; this page makes them, and with letters and digits only and look-alikes avoided it uses the alphabet of `mhfe password --chars`. MHFE rates a password below about 50 bits as weak. More: [`mhfe password`](https://github.com/hobby-eng/mhfe#mhfe-password).

<a id="deriver-mhfe-password-count"></a>

###### Number of words

1 to 32 dice words, 5 by default. A password with a check word always has five words and the check word, so the field is hidden for it; random characters take their [length and kinds](#random-characters-length-and-kinds) instead. A count rated weak brings a warning with its bits.

<a id="deriver-mhfe-password-dice"></a>

###### Roll real dice

Ticked, dice replace the computer's generator entirely: for each word, roll five six-sided dice and type the numbers from 1 to 6 (such as `41356`), separating the groups with spaces. Dice make words only, not random characters. The computer's random generator is then not used at all: the page only turns each group of five rolls into its word of the EFF list.

<a id="deriver-mhfe-password-make"></a>

###### Make a password

Makes a password of the chosen kind and count and shows it, concealed until shown, with its strength; with a check word, the last word is the check word. Each press replaces the previous password, shown at once if the previous one was shown, and nothing is stored or sent.

<a id="deriver-mhfe-selftest"></a>

##### MHFE: Self-test

Compares every part of MHFE in this browser with known answers, Argon2id at 1, 64 and 256 MiB with both builds included, as [`mhfe self-test`](https://github.com/hobby-eng/mhfe#mhfe-self-test) does; [the full self-test](https://github.com/hobby-eng/mhfe/blob/main/docs/BROWSER-PACKAGE.md#the-full-self-test) lists the parts. It takes a few seconds and up to 256 MiB, uses no secret and starts only on request. What a page cannot check, such as locked memory, is listed as not available. Passing tests do not establish cryptographic security.

<a id="deriver-mhfe-selftest-vectors"></a>

###### Also run the published vectors

Encrypts the suite 3 vector `zero-12` and recovers the suite 4 vector `same-length-zero-12` at the full 2 GiB cost, about three minutes in fast mode and eight in slow mode. They catch faults that show only at full size, and the report names the first round where the computation differed. Run them before you fund a hidden wallet. The self-test without them takes seconds and up to 256 MiB.

<a id="deriver-mhfe-selftest-run"></a>

###### Run MHFE self-test

Lists each part as passed, a warning, not available in a browser, or FAILED; **Cancel** stops it. After any failure, use neither this browser nor this computer for a real phrase: verify the download, try another computer and report the failure. The page's [full self-test](#full-self-test) runs the same check without the published vectors.

<a id="feature-mnemocode"></a>

#### MnemoCode

[MnemoCode](https://github.com/hobby-eng/mnemocode), a separate program by this project's author, writes a BIP39 seed phrase as word numbers, Unicode codes, colours or a cross-stitch legend, optionally masked with dates (Seedshift); its [documentation](https://github.com/hobby-eng/mnemocode/blob/main/docs/README.md) explains the formats, shares and searches. The panel runs MnemoCode's WebAssembly, release 0.3.0, vendored byte for byte and checked against its signed release ([MnemoCode source](MNEMOCODE_SOURCE.md)); the page adds no network behaviour. Shares also need the `sskr` feature, cards and the heirs' sheet the `mnemocode-cards` feature. Both editions include the panel.

**⚠ Representations and date shifts are obfuscation, not encryption, and not authenticated: a backup can reveal the wallet. A wrong date can give another valid phrase without any error, so keep every date separately in exact `DD-MM-YYYY` form, with a fingerprint or address of the original wallet.**

<a id="deriver-mnemocode-encode"></a>

##### MnemoCode: Encode

Encode is one pipeline in seven stages: the seed phrase, the Seedshift, the form (five kinds of codes or Embroidery), the split, the form's details (repair words, cards or the pattern's picture), the extras (the masked phrase, the sheet for heirs) and last the dates, as MnemoCode asks them, with one **Encode**. Stage 5 also offers a QR code of the backup, ordinary or hidden in a decoy QR, and the result ends with a check of the written copy. See MnemoCode's [Encode](https://github.com/hobby-eng/mnemocode#1-encode).

<a id="deriver-mnemocode-source"></a>

###### BIP39 recovery phrase to encode

12, 15, 18, 21 or 24 English BIP39 words with a valid checksum, typed, imported from a text file or QR image, or [linked from Generate & Derive](#linked-phrase-from-generate--derive). Show reveals it. A BIP39 passphrase is not backed up.

<a id="deriver-mnemocode-mode"></a>

###### Transformation mode

**Direct** writes the phrase as it is, without dates. **MnemoCode Seedshift** shifts every word by the dates and recalculates the checksum, giving a valid phrase of another wallet. **Original Seedshift** shifts every whole word as the original program did; MnemoCode adds a checksum-valid last word and shows the original one to remember. Seedshift takes up to one date per three words. The "?" beside the field leads to MnemoCode's README. See [Transformation modes](https://github.com/hobby-eng/mnemocode#transformation-modes).

<a id="deriver-mnemocode-representation"></a>

###### Representation

1 English BIP39 words, 2 BIP39 word numbers, 3 mapped Unicode code points, 4 colour Unicode code points, or 5 `#RRGGBB` colours. Encode offers 1 and 2 only with Seedshift; 3 to 5 print as cards, and 3 is shown as codes, never characters. Encode also offers 6 **Embroidery**, a [cross-stitch pattern](#cross-stitch-pattern-pdf) whose legend holds the phrase. Decode's **Auto-detect** reads a record's header, or accepts other input only when exactly one representation gives a complete 12- to 24-word phrase. See [Backup formats](https://github.com/hobby-eng/mnemocode#backup-formats).

<a id="deriver-mnemocode-repair-select"></a>

###### Add repair words? Do the codes end with repair words?

Encode can add 3 or 6 repair words to English words, word numbers or Unicode codes made with Direct or MnemoCode Seedshift; the Original Seedshift, colours, shares, cards and patterns take none. Decode, Re-encode and Forgotten's date search ask whether raw codes end with them; an MNC2 record says so. They are as secret as the codes. See [Repair words](https://github.com/hobby-eng/mnemocode#repair-words).

<a id="deriver-mnemocode-show-masked-words"></a>

###### Also show the masked phrase after Seedshift as English words

Off by default, for Seedshift. Ticked, the result also shows the masked phrase as English words, beside one copy, the shares or a pattern alike: the valid phrase of a decoy wallet, which still needs the dates. It is never written to a record or share file. Where the codes are English words already, they are not shown twice. Keep the words apart from the dates.

<a id="deriver-mnemocode-dates"></a>

###### Seedshift dates

`DD-MM-YYYY` dates (`23-09-2026`), separated by spaces or new lines, in any order, up to one per three words; Encode's split, cards, pattern and heirs' sheet reuse them. In Restore and Forgotten, `?` marks what is forgotten: `?3-09-2026`, `15-?-2025`, `05|15-09-2026`, or `?` for a whole date. No record or share stores them. Wrong dates give no error, only another valid phrase, so keep them exactly.

<a id="deriver-mnemocode-encode-run"></a>

###### Encode and its result

The summary line above the button names what the choices make, such as `Phrase → MnemoCode Seedshift → #RRGGBB colors → QR code → cards (PDF)`. **Encode** makes all of it in one go, and the result comes in blocks, each with its title and its buttons on one row. The first says `Backup made`, with the Seedshift, the form and the number of words, and saves a backup without a split as one ZIP (`backup.zip`), with a line listing what it holds; the shares of a split each get their own Save button. **What to write down** shows the codes of the chosen form, hidden until **Show**, repair words last; colours come with swatches labelled the same way as the codes, and the Original Seedshift adds its word to remember. **Copy** copies the codes as one line and **Save record** saves the MNC1 or MNC2 record, which holds no dates. **Fingerprints** gives the original and the encoded fingerprint (empty BIP39 passphrase). Then come the masked phrase, if you asked for it, the QR code, if you chose one, and the check of your written copy.

<a id="deriver-mnemocode-encode-fingerprints"></a>

###### Fingerprints of a new backup

The original fingerprint is that of your wallet: the BIP32 master key fingerprint of the seed phrase with an empty BIP39 passphrase. The encoded one is that of the codes read as a phrase; with Seedshift that is the masked phrase, a decoy that no wallet check matches. Note the encoded one beside the written codes: Decode shows the fingerprint of the codes you type, so a miscopied code shows at once. Neither reveals the phrase. Where the codes fail the BIP39 checksum, there is no encoded fingerprint.

<a id="deriver-mnemocode-backup-check"></a>

###### Check what you wrote down

Folded under the result. After a record or split, type the codes, record or shares again from paper, not the screen, with the dates, and press **Check backup**. It says whether they restore this phrase, without showing it, and names each code repair words put right, a miswritten repair word too. It checks the transcription, not the wallet. A split's shares are checked in the same way, as many as restore the phrase.

<a id="deriver-mnemocode-split"></a>

###### Split into Shamir shares

Splits the phrase, with the mode and dates above, into standard [SSKR shares](#sskr-shares): 2 of 3, 2 of 4, 3 of 4, 3 of 5, 4 of 6, 5 of 7, or **Other**, any threshold from 2 to 16 shares. Without Seedshift, other SSKR tools restore them too. With Seedshift the shares hold the masked phrase, so they still need the dates. A build without the `sskr` feature has no split.

<a id="deriver-mnemocode-shamir-shares"></a>

###### How should each share be written? (Shamir shares)

Bytewords and Compact UR (`ur:sskr/…`) are the standard forms other SSKR tools read; word numbers, Unicode codes, `#RRGGBB` colours and colour Unicode codes write a share as Encode writes a phrase, for this page and MnemoCode. With Seedshift the shares hold the masked phrase; none stores the mode, dates or BIP39 passphrase. Each share shows the set identifier, thresholds and phrase length, so keep shares private and apart. See [Share formats](https://github.com/hobby-eng/mnemocode/blob/main/docs/SSKR.md#share-formats) and [Shamir secret sharing](#shamir-secret-sharing).

<a id="deriver-mnemocode-split-extras"></a>

###### Show the original phrase, or the complete backup, beside the shares

"Also show the original wallet seed phrase before Seedshift" shows a copy needing no shares or dates (only any BIP39 passphrase); "Also show the complete backup in the selected representation" shows the masked backup that was split. Both are off by default and never in a share file; keep them apart from the shares. With Direct the complete backup is the phrase itself in that representation.

<a id="deriver-mnemocode-split-run"></a>

###### The shares of a split

With a share set chosen in **Shamir shares**, **Encode** makes the shares and checks that they restore the phrase; **Show shares** reveals each with its number and contents. Each share has its own Save button and its own text file (`share-1.txt`, `share-2.txt` …), so that the shares are stored apart from the start, and the sheet for heirs, where it is asked for, is saved on its own too. Printed cards of shares are one file of every share's sheets, as MnemoCode draws them: keep that file apart from the shares as well.

<a id="feature-mnemocode-cards"></a>

###### Printable cards (PDF, PNG or JPEG)

The `mnemocode-cards` feature has MnemoCode draw cards that look like design samples: the encoded phrase in representation 3, 4 or 5, the shares of a split, or the shares that [Forgotten](#repairing-shares) wrote again. Card files keep the codes in XMP metadata, which Decode, Re-encode and Restore read; a photograph or scan is not read. Builds without the feature lack card and heirs controls; MnemoCode's file keeps its card module.

**⚠ The cards are not Shamir shares: every real card is needed, and without Seedshift anyone who knows MnemoCode reads the phrase from them.** Print at actual size. See [Cards and QR codes](https://github.com/hobby-eng/mnemocode#cards-and-qr-codes).

<a id="deriver-mnemocode-encode-qr"></a>

###### QR code of the backup

**No QR code**, an **Ordinary QR code**, or **Hidden in a decoy QR**, as MnemoCode's Encode asks it. The QR code holds the codes as written, or one share each with a split; a cross-stitch pattern has its legend's QR code instead. A decoy QR shows ordinary scanners only the text you choose, a contact card, website, plain text, Wi-Fi network, email, phone number or place, and this page and MnemoCode read the codes hidden behind it. That is camouflage, not encryption: see [hidden QR records](https://github.com/hobby-eng/mnemocode/blob/main/docs/HIDDEN_QR.md). Cards print the same choice on their sheets, but a hidden one there shows the contact printed on the cards, as MnemoCode makes it, and separate business cards print none. The result's **QR code** block shows each image hidden until **Show**, with **Save as PNG** while shown; a backup's ZIP holds it as `qr-code.png`.

**Generate**, beside the decoy's kind, fills its fields with invented values, a new set on each click: names and companies from fixed lists, `.example` addresses and phone numbers reserved for TV and radio drama, as [Decoy (SeedQR)](#decoy-seedqr) describes. The lists ship with this tool, so change at least one field.

<a id="deriver-mnemocode-card-source"></a>

###### Print as cards

Offered where the backup prints as cards: one copy in Unicode codes or colours, or shares written in them. Choose PDF, PNG or JPEG, and **Encode** prints the backup it makes: one copy's codes, or one sheet per share of the split, or with **One QR card for each share** each share as a QR code. The cards' file goes into the backup's ZIP, or gets its own Save button beside the shares.

<a id="deriver-mnemocode-card-layout"></a>

###### File format, page size, orientation, template and title

PDF, PNG or JPEG; an A6, A5 or A4 collection sheet or separate 90 × 50 mm business cards; landscape, portrait or the best fit; one of MnemoCode's 13 designs; and a sheet title, by default the invented studio name. The "?" beside the file format says what the choice saves: one sheet, or a numbered file for each card in one ZIP file. Separate cards print no QR code.

<a id="deriver-mnemocode-card-qr"></a>

###### QR code on sample cards

[Preview cards](#mnemocode-preview-cards) offers no QR code or an ordinary one in the cards, as MnemoCode's preview does; it holds the sample's codes without the extra cards. Separate business cards print none. Encode's cards have no list of their own: they print the QR code of [Encode's QR choice](#qr-code-of-the-backup), and a hidden one there shows the contact printed on the cards.

<a id="deriver-mnemocode-card-details"></a>

###### Print my own details, and the texts around the cards

Unticked, the cards show an invented person and company, kept until the phrase changes or the page reloads. Ticked, you enter a name, company, role, email, phone, website, location and the printed texts (studio name, slogan, subtitle, footer, code label). An empty field keeps the invented value; `-` leaves the text off. The details are decoration: the printed codes are the recovery data.

<a id="deriver-mnemocode-stitch"></a>

###### Cross-stitch pattern (PDF)

Choose **6 · Embroidery** as Encode's Representation: its picture, fabric and size come before the dates, and **Encode** makes a pattern in place of the codes. It hides the phrase, masked with the dates or, with Direct, as it is, in the legend of a cross-stitch pattern made from your picture (PNG, JPEG or WebP, up to 40 MiB and 60 megapixels); the legend does not say which. Choose the fabric (Aida 11, 14, 16 or 18, or linen 28) and the size (a sheet from A6 to A2, or a width), up to 800 stitches high; a flat picture of a few colours cannot hold a phrase. A share set chosen in **Shamir shares** makes one pattern per share, 2 to 16. The pattern is made in a worker, which **Cancel** stops. The result saves the PDF, the legend line as text and as a QR code image (`cross-stitch-legend.png`, or `share-N-pattern.pdf` and `share-N-qr.png` for each share). See [Embroidery](https://github.com/hobby-eng/mnemocode#embroidery).

<a id="deriver-mnemocode-heirs"></a>

###### Instructions for heirs (PDF)

A sheet telling heirs how to restore the backup with this page: what they need, the steps and wallet basics. It holds no codes, dates or fingerprint. Tick it and choose A5 (148 × 210 mm) or A6 (105 × 148 mm); it fills itself in from the choices above (one encoded copy, Shamir shares, a pattern, or patterns of shares, the Seedshift, how many dates, the phrase's length, also of a phrase linked from Generate & Derive), as its line under the size says, and **Encode** makes it with the backup. Keep it apart from the backup. See [A guide for heirs](https://github.com/hobby-eng/mnemocode/blob/main/docs/HEIRS.md).

<a id="deriver-mnemocode-reencode"></a>

##### MnemoCode: Re-encode

Re-encode makes a new backup from an old one without typing the seed phrase: it restores the original phrase, asks you to confirm it, and hands it to Encode. The old backup remains usable. See MnemoCode's [Re-encode](https://github.com/hobby-eng/mnemocode#2-re-encode).

<a id="deriver-mnemocode-reencode-input"></a>

###### Old record or raw representation

A record names its mode and representation (an MNC2 record also its repair words); raw codes take the old mode, representation, word count, repair words and dates below. Shares, one per line, are first restored as in Restore; if several phrases result, choose one by fingerprint. Once its phrase is confirmed, Encode takes it with the same options as a new backup.

<a id="deriver-mnemocode-files"></a>

###### From files or a folder

Decode, Re-encode and Restore read files or a folder as MnemoCode's Autodetect does: only .pdf, .png, .jpg and .jpeg files, at most 1,024, up to 6 folders deep, 64 MiB each. The backups and share sets found are listed, nothing secret, and the chosen one fills the tab. **Cancel** stops between files. A file over 64 MiB is named and set aside.

<a id="deriver-mnemocode-word-count"></a>

###### How many words does the seed phrase have?

"Read every code typed", the default, reads all the codes. Cards end with random decoy codes: when typing codes from cards, choose the phrase's word count to leave them out. Records, QR codes and other files are read whole. Asked in Re-encode, Decode and Forgotten's date search. An MNC2 record is refused where the count chosen differs from its own.

<a id="deriver-mnemocode-last-word"></a>

###### The last word Encode asked you to remember

Shown, concealed, for the Original Seedshift in Decode, Re-encode and Restore. With it the phrase comes back exactly; without it, codes whose last word keeps the checksum give one or two phrases with their fingerprints, and the wallet tells which. Codes of the original Seedshift program decode exactly without it. Encode, Split and Embroidery name the word when they make an Original Seedshift backup.

<a id="deriver-mnemocode-reencode-read"></a>

###### Read old backup

Reads the old backup and shows the restored phrase's original fingerprint; shares are restored in a worker with progress and **Cancel**. A valid checksum is no confirmation: the next step asks for one.

<a id="deriver-mnemocode-reencode-confirm"></a>

###### Confirm the old phrase

Tick **I recognise this seed phrase or its fingerprint** (fingerprint for an empty BIP39 passphrase), or open "Or compare the phrase with the wallet" and **Check the wallet** with a fingerprint, address or key. Only then is **Continue with stages 2 to 7 in Encode** enabled; it fills Encode without showing the phrase and opens it. A valid checksum alone confirms nothing: wrong dates also give a valid phrase.

<a id="deriver-mnemocode-recognise-wallet"></a>

###### How can MnemoCode recognise the wallet?

Only the wallet tells which of several candidates is yours; Re-encode, Decode's code search, Restore, share repair and Forgotten ask how to recognise it. Each check computes a candidate's BIP39 seed (PBKDF2, 2,048 iterations), slowing a search.

- **Fingerprint**: the BIP32 master key fingerprint, eight hex digits such as `73c5da0a`; with Seedshift the original one, never the encoded one. Its 32 bits make it a filter, not proof: a wrong candidate passes about once in four billion.
- **Address**: it names its coin and is looked for on that coin's wallet paths, from the place below.
- **Another key of the wallet**: a master or account extended public key (xpub, ypub, zpub, tpub…), a compressed public key in hex, or a WIF private key.
- **It cannot**: every candidate is listed (in share repair, each fitting set with its fingerprint).

An address, public key or WIF identifies the wallet far more firmly. A WIF can spend the funds; it stays in this offline page's search worker. The Dash Community Edition offers the fingerprint and a Dash address only. See [Exact local recovery checks](https://github.com/hobby-eng/mnemocode#exact-local-recovery-checks).

<a id="deriver-mnemocode-wallet-location"></a>

###### Account, branch, index and how many addresses

Where an address, public key or WIF is looked for: account and index (0 by default) and branch (0 receiving, 1 change, or another normal BIP32 branch). "Compare with how many addresses from this place" takes 20 by default, at most 1,000 or the addresses left to the final index, for a wallet that skipped addresses.

<a id="deriver-mnemocode-wallet-network"></a>

###### Network (MnemoCode)

Mainnet, the default, or Testnet for a test wallet, for an extended key, public key or WIF, which may not name their network as an address does. It changes the addresses compared, not the candidates.

<a id="deriver-mnemocode-wallet-passphrase"></a>

###### BIP39 passphrase, if the wallet has one

The wallet's BIP39 passphrase, on one line and at most 256 bytes, separate from the Seedshift dates. A passphrase with a line break is refused, because Generate & Derive, where a found wallet opens, takes it on one line. Every candidate check uses it, so a wallet with one is never found without it. A candidate list for the Discovery Scanner stores it. Leave it empty for a wallet without one. It stays in this page and leaves it only inside such a list, which the Scanner opens.

<a id="deriver-mnemocode-decode"></a>

##### MnemoCode: Decode

Decode reads a record, raw codes, a QR image, a cross-stitch legend or its PDF, or card files back into the seed phrase with the mode, representation and dates used. Repair words or a search fill codes marked `?`; shares go to Restore. See MnemoCode's [Decode](https://github.com/hobby-eng/mnemocode#3-decode).

<a id="deriver-mnemocode-decode-input"></a>

###### Record or raw representation

Paste a record or raw codes, or import a local QR image. A record names its mode and representation (MNC2 also its repair words), never the dates; enter them below for Seedshift. Raw codes take the choices below, and the line under the field names the form they most look like. Type `?` for each unreadable code. It also reads a cross-stitch legend line, typed, from the pattern's PDF or from its QR code, and a share's legend, which goes to Restore.

<a id="deriver-mnemocode-decode-input-kind"></a>

###### Share or encoded seed phrase?

Asked when Decode is pressed for marked text that could be either, as MnemoCode cannot tell from the text, in the select **Are these the codes of a share?**. **A Shamir share** opens Restore with it as the first share; **The encoded seed phrase** keeps it in Decode, which searches its `?` codes. Text that is certainly a share goes to Restore by itself, without the question, and so does a share's QR image or a share pattern's legend.

<a id="deriver-mnemocode-decode-run"></a>

###### Restore phrase (Decode) and its result

**Restore phrase** shows the phrase concealed, its original fingerprint for an empty BIP39 passphrase (they do not reveal the phrase), the places repair words replaced or filled, and a warning if the checksum fails. If the first codes already form a valid phrase, it notes that cards end with decoys. Original Seedshift without the last word gives one or two phrases.

<a id="deriver-mnemocode-missing-codes"></a>

###### Codes that cannot be read

"How can MnemoCode tell the right codes?" offers the **encoded fingerprint** noted with the record, checked before the dates are undone; the **wallet**, checked after, which also searches a `?` in a date; or a list. Optional limits apply when a long search asks first; **Search** and **Cancel** run it in a worker.

<a id="deriver-mnemocode-restore"></a>

##### MnemoCode: Restore

Restore combines Shamir shares from Split or another SSKR tool into the seed phrase and undoes any Seedshift used before the split. Shares may be typed in mixed forms or read from QR images, cards, patterns, files and folders, and damaged ones marked. It needs the `sskr` feature. See MnemoCode's [Restore from shares](https://github.com/hobby-eng/mnemocode#5-restore-from-shares).

<a id="deriver-mnemocode-restore-mode"></a>

###### Was Seedshift used before it was split?

**No Seedshift** for standard shares; **MnemoCode Seedshift** asks for its dates, **Original Seedshift** for its dates and the word to remember. Shares store neither, and with a wrong answer they still combine, into another valid phrase, so **Restore phrase** waits until you choose. Compare the restored phrase's original fingerprint with your wallet's.

<a id="deriver-mnemocode-restore-shares"></a>

###### Shamir shares (Restore)

Type at least the threshold of shares, one per line, in any form: Bytewords, `ur:sskr/…`, word numbers, Unicode codes or colours; a duplicate counts once. Mark an unreadable element with a lone `?`, or each unreadable digit of a colour or word Unicode code, as in `#B5?0??` or `4E?0`; colour Unicode codes, word numbers and Bytewords take only whole-element marks. A share from another set is named.

Marked shares are searched together, at most 2^40 (about a trillion) combinations; up to 12 hours on this computer starts at once and can be stopped, longer only if you agree. Several fitting sets each show a fingerprint. The help beside the field gives MnemoCode's measured repair times (Intel Core i7-1260P). See [Damaged shares](https://github.com/hobby-eng/mnemocode/blob/main/docs/SSKR.md#damaged-shares).

<a id="deriver-mnemocode-candidate-list"></a>

###### Save the candidates for the Discovery Scanner

Without a wallet reference, Restore and Forgotten can save the candidates for the [Discovery Scanner](#seed-phrase-search) to [import](#import-a-mnemocode-candidate-list) and check online, encrypted to its one-time `age1…` key or with a passphrase of at least 12 characters (scrypt, work factor 2^18, about 256 MiB and a few seconds), or under Advanced unencrypted after a second confirmation.

**⚠ The file holds real seed phrases, your wallet's own if the recovery is right, with any BIP39 passphrase given. Keep an unencrypted list only on this offline computer and delete it after use.**

<a id="deriver-mnemocode-search-settings"></a>

###### Search limits

Optional limits, as MnemoCode's command line takes them: the combinations tried before asking and, for a date search, the candidates shown and the progress interval. Left blank, a search asks first above 12 hours; a smaller allowance asks sooner, still covering every combination. Candidates shown changes only what is displayed: the wallet comparison and a candidate file still cover the whole search. A restore or repair of shares also takes the share combinations tried before asking.

<a id="deriver-mnemocode-restore-run"></a>

###### Restore phrase (Restore) and its result

A live line under the shares says how many of the shares their set needs are there, as MnemoCode reads each share. Once complete shares of one set are enough, the Seedshift question is answered and, for MnemoCode Seedshift, the dates are typed and left, the restore starts by itself. **Restore phrase** starts it for the Original Seedshift, whose last word it asks for, and for shares or dates marked with `?`, `*` or `|`. It combines the shares in a worker with progress, elapsed time and **Cancel**, and shows the phrase concealed with its original fingerprint, the repaired shares and, without a wallet reference, every fitting phrase. Shares and dates giving no checksum-valid phrase are refused, naming the fields to check.

<a id="deriver-mnemocode-forgotten"></a>

##### MnemoCode: Forgotten

Forgotten searches, in the order of MnemoCode's recovery menu, for a word of the phrase, a code of the encoded phrase, a digit of a Seedshift date or a code of a share, in a worker with progress and Cancel. See MnemoCode's [Recovery](https://github.com/hobby-eng/mnemocode#6-recovery).

<a id="deriver-mnemocode-forgotten-kind"></a>

###### What is forgotten?

**A word of the seed phrase** searches forgotten or missing words; **A code of the encoded seed phrase** opens Decode (**Open Decode**); **A digit of a date** searches Seedshift dates of codes; **A code of a Shamir share** repairs marked shares, with the `sskr` feature only. Each answer shows only the fields it needs, with its own "?" where a field needs one.

<a id="deriver-mnemocode-forgotten-words"></a>

###### Forgotten words

Type the phrase with `?` for each forgotten word, `ab*` for one that began with ab, or `rich|rice` for one of a few. If you do not know where a word is missing, choose "No" and type the rest: every place and word is tried. Only phrases with a valid [checksum](#why-the-last-word-is-constrained) count: about 128 for one forgotten word of 12, about 8 of 24, about 262,144 for two, and about 1,500 for one missing word of 12 at an unknown place. At most 16,777,216 (2^24) combinations are searched; known first letters narrow a larger search. The checksum does not identify the wallet: [recognise it](#how-can-mnemocode-recognise-the-wallet) or save the candidates.

<a id="deriver-mnemocode-forgotten-date"></a>

###### A digit of a date

Paste the record or codes, choose the Seedshift mode and, for raw codes, the representation, word count and repair words, and mark the forgotten parts of the dates with `?` (see [Seedshift dates](#seedshift-dates)). Every date search needs a wallet reference, as wrong dates give valid phrases; none exceeds 2,147,483,648 attempts. A record names its own mode and representation; the selectors are for raw codes.

<a id="deriver-mnemocode-repair-shares"></a>

###### Repairing shares

Type the shares with `?` for unreadable codes or digits, as in Restore. They come back whole, in their own form or the one under "Write the shares as", without showing the phrase. Shares written as Unicode codes or colors can be printed under the result: choose a file format in **Print these shares as cards**, then the sheet and design, and press **Save cards**. Several shares are saved as one ZIP with a folder for each, numbered as on the page. The cards hold the repaired shares themselves, not a new split, so each belongs to the same set as your other shares. Below the threshold each share is repaired from its own checks, and one that fits several ways is shown in each; several fitting sets each show their phrase's fingerprint, and none is chosen. A share whose mark nothing settles is left out, not guessed.

For a Seedshift-masked phrase, give the mode and dates: the wallet is checked after unmasking, but the repaired shares still hold the masked phrase. **Repair the shares** tries at most 2^40 combinations, asking first above 12 hours; **Cancel** stops it. See [Checking and rewriting repaired shares](https://github.com/hobby-eng/mnemocode/blob/main/docs/SSKR.md#checking-and-rewriting-repaired-shares).

<a id="deriver-mnemocode-forgotten-search"></a>

###### Search (Forgotten) and its result

**Search** runs the word or date search with the wallet question and limits above, in a worker with progress and **Cancel**, and lists the fitting candidates with fingerprints, or the wallet's match with any dates found. Correct the written copy, then check the wallet.

<a id="deriver-mnemocode-preview"></a>

##### MnemoCode: Preview cards

Preview cards draws MnemoCode's card designs with a random sample phrase, so that you can compare them before Encode prints your own. It never reads your seed phrase: each file gets a new sample phrase, masked with fixed public dates, and what it saves is a sample, not a backup. Choose the phrase's length (12 to 24 words), then the sheet and orientation, one design or **Every design, on sheets**, the title, no QR code or an ordinary one in the cards, your own details, and PDF, PNG or JPEG. These settings work as they do for Encode's cards; every design needs a sheet size, since separate business cards come in the business designs only. **Save preview** saves one file, or a ZIP of images where there are several pages. See MnemoCode's [Preview cards](https://github.com/hobby-eng/mnemocode#7-preview-cards).

<a id="deriver-mnemocode-table"></a>

##### MnemoCode: Word table

The Word table looks up the public mapping of each BIP39 word to its number, 1 to 2,048, and the Unicode code of representation 3, and exports dictionaries and MnemoCode's English manual recovery guide for use without MnemoCode. See MnemoCode's [Word lookup](https://github.com/hobby-eng/mnemocode#8-word-lookup).

<a id="deriver-mnemocode-table-lookup"></a>

###### Look up (Word table)

Choose a word (abandon), a word number from 1 to 2,048 or a four-digit hexadecimal Unicode code (`5BF6`), type it and press **Look up**: the row shows the number, the English word and the code. A lookup reveals nothing of your phrase. The table is public: every BIP39 word with its number and the character MnemoCode's Unicode form writes for it.

<a id="deriver-mnemocode-table-export"></a>

###### Public dictionary export

**Save selected dictionary** saves the original tab-separated table (English words and Unicode codes) or a numbered MnemoCode dictionary as text; **Save manual recovery guide** saves MnemoCode's [recovery guide](https://github.com/hobby-eng/mnemocode/blob/main/docs/MANUAL_RECOVERY.md); **Save full recovery set (.zip)** saves all of them in one ZIP file. They hold only public reference material for a recovery without this page; keep your dates and any BIP39 passphrase apart from them.

<a id="deriver-mnemocode-self-test"></a>

##### MnemoCode: Self-test

Checks this copy of MnemoCode before you trust it with a seed phrase: word lists, published vectors in every form, round trips, dates, candidate lists (MNCL, age and scrypt) and the backup check, with shares and cards where the build has them. It uses only public test data, runs only on **Run the self-test**, and lists each part. The page's full self-test runs these checks too.

<a id="feature-seedqr"></a>

#### SeedQR

The SeedQR panel converts an English BIP39 phrase into the QR payload of [SeedSigner's SeedQR](https://github.com/SeedSigner/seedsigner/blob/dev/docs/seed_qr/README.md) and back, so that an air-gapped signing device can read the phrase from paper with its camera. Standard SeedQR writes each word's index in the English list as four digits (`abandon` is `0000`) in numeric mode, 48 digits for 12 words and 96 for 24. CompactSeedQR stores the entropy without the checksum (16 bytes for 12 words, 32 for 24) in byte mode. Codes use error-correction level L; nothing is stored. The page draws codes with [uqr](https://github.com/unjs/uqr) and reads QR images with [paulmillr/qr](https://github.com/paulmillr/qr).

A QR reads in one step, completely or not at all, which avoids typing errors and keypad entry. It is a transcription, not a protection: no encryption, passphrase or split. Phone cameras decode the Standard form into digits that map to words with the public list, so whoever sees or photographs the QR has the wallet; do not photograph, upload or print it on a networked printer, or show it near cameras. When no single sheet should hold the wallet, use a [split](#shamir-secret-sharing) or an encrypted form such as [MHFE](#mhfe-encrypted-backup) or Seed Envelope.

SeedSigner's specification documents 12 and 24 words only (Standard 25×25 and 29×29 modules, Compact 21×21 and 25×25). This tool also writes 15, 18 and 21 words (60 to 84 digits, or 20, 24 and 28 bytes), which a device may refuse, or misread as a compact payload of unexpected length. SeedQR has no field for a language. Level L restores only about 7 % of damaged modules, so printed digits or written words are the fallback for a creased or faded print.

<a id="deriver-seedqr-source"></a>

##### BIP39 recovery phrase (SeedQR)

The English BIP39 phrase to encode, 12, 15, 18, 21 or 24 words, or a [linked phrase](#linked-phrase-from-generate--derive). Its checksum is checked first. The BIP39 passphrase is never part of a SeedQR.

<a id="deriver-seedqr-qr-form"></a>

##### QR form (SeedQR)

"Ordinary SeedQR" makes a normal SeedQR. "Hidden in a decoy QR", only in builds with [MnemoCode](#mnemocode), keeps a Standard SeedQR as the hidden record of a MnemoCode QR showing a decoy. Scanners and wallets such as SeedSigner see the decoy; this Deriver, or MnemoCode's `qr-open` and then SeedQR decoding, reads the record. It is camouflage, not encryption: anyone who knows the format reads the phrase, so protect it first, for example by encoding the container phrase of an MHFE backup instead of the seed phrase. Put nothing private in the decoy, and print the saved PNG at actual size.

<a id="deriver-seedqr-format"></a>

##### SeedQR format

"Standard SeedQR · numeric" (four digits per word) and "CompactSeedQR · binary" (the entropy bytes) restore the same phrase. Standard is easier to check by eye but needs a larger QR; some readers handle Compact's raw bytes badly. Only Standard can be hidden in a decoy, so Compact is disabled for that form.

<a id="deriver-seedqr-decoy"></a>

##### Decoy (SeedQR)

The visible text of a hidden SeedQR: contact card, website, plain text, Wi-Fi network, email, phone number or location, each with its fields. Decoy and record must fit one QR code (at most 2,324 bytes at version 40-M). A hidden SeedQR is camouflage, not encryption: a raw-codeword tool can detect its padding, and anyone who knows the public format reads the record and so has the phrase. Protect the phrase first, for example by hiding the container phrase of an MHFE backup instead of the seed phrase. Only this Deriver, or MnemoCode's qr-open followed by SeedQR decoding, reads the record; SeedSigner and other wallets show the decoy or reject the code, and some scanners reject the nonstandard padding. Only Standard SeedQR can be hidden, because CompactSeedQR is raw bytes rather than text. Put nothing private in the decoy, and print the saved PNG at actual size: a QR rebuilt from the visible text loses the record.

**Generate**, beside the decoy's kind, fills every field of that kind with invented values and replaces what was there; each click draws a new set. A contact gets a whole name, a company and a job title that suits it, from the invented identities that MnemoCode prints on its business cards. Websites and email addresses end in `.example`, which RFC 2606 reserves for examples, so no real company can own them. Phone numbers come from the ranges that the UK regulator Ofcom keeps for TV and radio drama: London 020 7946 0000 to 0999 and mobile 07700 900000 to 900999. A plain text is a short everyday note. A Wi-Fi network has a home or router-style name and a password like a router sticker's, or is an open network without one; WEP, which phones warn about, is never drawn. A location is a well-known landmark, such as the Eiffel Tower or the Sydney Opera House, at the coordinates of its Wikipedia article. The lists ship with this open-source tool, so anyone can check a decoy against them, and anyone who knows the `.example` ending or the drama ranges can tell that such an address or number is invented. Change at least one field to make the decoy harder to recognise.

<a id="deriver-seedqr-create"></a>

<a id="deriver-seedqr-show-payload"></a>

<a id="deriver-seedqr-create-result"></a>

##### Create SeedQR

Makes the SeedQR of the current phrase in the chosen form and format: a card "Standard SeedQR" or "CompactSeedQR" with the payload (the digits, or the bytes in hexadecimal) and its QR code, or for a hidden SeedQR the decoy QR with its decoy, hidden record, the PNG itself and "Save the decoy QR as PNG", since only that exact image carries the record. The result starts concealed, its QR code hidden; "Show payload" or "Hide payload" toggles the payload and the image together. **Save as PNG** appears beside them while an ordinary SeedQR is shown, and saves its QR code. Errors, such as an invalid checksum, appear here instead.

<a id="deriver-seedqr-restore-format"></a>

<a id="deriver-seedqr-payload"></a>

##### Decoded QR payload and format

The payload is 48, 60, 72, 84 or 96 digits, read as "Standard SeedQR · numeric digits", or 16, 20, 24, 28 or 32 bytes of entropy in hexadecimal, read as "CompactSeedQR · hexadecimal bytes". Paste it from a QR reader or import an image, which sets the format itself: a QR whose whole text is the digits is read as Standard, whichever segments carry them, and 16 to 32 raw entropy bytes are read as Compact only when they are the whole content of the QR. A QR that mixes raw bytes with other data and holds no Standard SeedQR is refused: "This QR code holds no SeedQR: it mixes raw bytes with other data." A hidden SeedQR's PNG is read by its hidden record, not the decoy.

<a id="deriver-seedqr-restore"></a>

<a id="deriver-seedqr-restore-result"></a>

##### Restore phrase (SeedQR)

Decodes the payload in the chosen format and checks the BIP39 checksum of the resulting words. An index above 2047, a wrong length or a bad checksum is refused with the reason; otherwise the [restored phrase](#restored-phrase) appears, removed again when the payload or format changes.

<a id="method-shamir"></a>

#### Shamir secret sharing

[Shamir's secret sharing](https://dl.acm.org/doi/10.1145/359168.359176) (Adi Shamir, 1979) splits a secret into n shares so that any k of them rebuild it and fewer than k say nothing about it: the "k-of-n" threshold. The secret is the constant term of a random polynomial of degree k − 1 and each share a point on it; k points fix the polynomial, while fewer fit every possible secret equally well. SLIP-39 and SSKR compute byte by byte in GF(256), Codex32 character by character in GF(32), the field of its 32-character alphabet, which makes hand computation possible.

Each share still shows its metadata: the set identifier (15 bits in SLIP-39, 16 bits in SSKR, four characters in Codex32), the threshold and, in SLIP-39 and SSKR, the group structure with the share's group and index, and the secret's length, which tells a 12-word phrase from a 24-word one. A finder learns that it belongs to a wallet backup and how many more shares to look for, so keep shares as private as the phrase.

Splitting the words by hand is dangerous. Three cards of 8 words from a 12-word phrase, any two covering all 12, leave 4 words unknown per card: 2,048^4 = 2^44 combinations, about 2^40 after the BIP39 checksum, within reach of a determined attacker with a few graphics cards. Halves of a 24-word phrase leave 12 words to guess, out of reach, but then losing one card loses the wallet. Shamir shares avoid both problems.

Shamir sharing does not encrypt: any k shares give the secret to whoever holds them, and the computers that make and restore the shares see it whole, so both should be offline and trusted. SLIP-39 and SSKR shares carry a digest that detects a wrong combination when the threshold is 2 or more, but nothing proves a share genuine before restore, so rehearse a restore and compare the fingerprint. [SLIP-39](#slip-39-shares), [SSKR](#sskr-shares), [Codex32](#codex32-shares), the SSKR permit of [Seed Envelope](#gordian-seed-envelope) and the shares of [MnemoCode](#mnemocode) use Shamir sharing, and shares of different schemes cannot be combined.

<a id="feature-slip39"></a>

#### SLIP-39 shares

The SLIP-39 panel splits the entropy of a BIP39 phrase into [SLIP-39](#slip-39-shamirs-secret-sharing-for-mnemonic-codes) word shares with a threshold: in a 2-of-3 set any two shares restore the phrase and one alone gives nothing. A 3-word RS1024 checksum in each share catches miscopied words. The entropy, 16 to 32 bytes, is the master secret; SLIP-39 refuses less than 128 bits and an odd number of bytes, which every BIP39 length passes. Encode makes one group (group threshold 1) of at most 16 shares with a random 15-bit identifier and iteration exponent 1, which is 20,000 PBKDF2 iterations in all (5,000 per round); Decode also reads multi-group sets made by other software. Nothing is stored, and the entropy buffers are overwritten after use as far as JavaScript allows. The code is Trezor's reference [python-shamir-mnemonic](https://github.com/trezor/python-shamir-mnemonic), ported to the browser by this project.

A k-of-n set gives nothing to someone holding fewer than k shares and survives the loss of up to n − k shares. With the default 2-of-3, one stolen share gives nothing and one lost share costs nothing; a 2-of-2 set is lost with either share, and a 1-of-1 set is its one share. In a set of several groups, made by other software, each group follows its own threshold and the set needs its group threshold of complete groups. A quorum in the wrong hands gives the phrase, unless the set was made with a SLIP-39 passphrase that the finder does not know. That passphrase cannot be verified: a wrong or missing one restores another valid-looking phrase without an error, so compare the fingerprint. Sets do not combine even for the same phrase, and the BIP39 passphrase is not included.

**⚠ This panel and a Trezor read the same shares as different wallets. Restore this panel's shares with this tool and use the phrase; restore a wallet created on a Trezor with the Trezor's own recovery.**

The panel turns the master secret back into BIP39 words, whose seed comes from PBKDF2 over the words and the BIP39 passphrase. A Trezor uses the decrypted master secret directly as its BIP32 seed (SLIP-39: a wallet "MUST use the BIP-0032 master seed as the SLIP-0039 master secret"), so these shares open a different, empty wallet there, and Trezor shares restore here to a valid phrase that does not open the Trezor wallet. A Trezor applies its device passphrase as the SLIP-39 passphrase. Any SLIP-39 reader accepts the shares, but only a tool that also treats the master secret as BIP39 entropy gets the phrase back. SLIP-39 itself calls BIP-39 and SLIP-39 incompatible; this mapping is deliberate, so that an existing BIP39 wallet can be split. For several groups, use [SSKR](#sskr-shares) or [MnemoCode](#mnemocode).

<a id="deriver-slip39-source"></a>

##### BIP39 recovery phrase (SLIP-39)

The English BIP39 phrase whose entropy is split, 12 to 24 words, or a [linked phrase](#linked-phrase-from-generate--derive). The wallet's BIP39 passphrase is not part of the shares and must be kept separately.

<a id="deriver-slip39-threshold"></a>

<a id="deriver-slip39-count"></a>

##### Shares required and created (SLIP-39)

"Shares required" runs from 1 to 16 (default 2) and "Shares created" from the threshold up to 16 (default 3). Any threshold-many shares restore the phrase; fewer reveal nothing about it beyond the metadata. SLIP-39 allows a threshold of 1 only with exactly one share; for copies of a single share, make one share and copy it. Keep the shares in different places.

<a id="deriver-slip39-create-passphrase"></a>

##### SLIP-39 passphrase (Encode)

An optional passphrase, unrelated to the BIP39 passphrase, that encrypts the master secret before the split; printable ASCII only (code points 32 to 126). Without it a restore silently gives another phrase, so record it as carefully as the shares.

<a id="deriver-slip39-format"></a>

##### SLIP-39 format

"Current SLIP-39 · extendable" (recommended) keeps the identifier out of the encryption, so more share sets of the same secret and passphrase can be made later. "Legacy SLIP-39 · non-extendable" salts with the identifier, for older software without the extendable flag. Both restore here.

<a id="deriver-slip39-create"></a>

<a id="deriver-slip39-show-shares"></a>

<a id="deriver-slip39-create-result"></a>

##### Create shares (SLIP-39)

Splits the phrase and shows "t-of-n SLIP-39 shares created. Store the shares separately." above one concealed [card](#created-shares-and-records) per share ("Share 1", "Share 2" …), each 20 words for 16 bytes of entropy or 33 for 32 bytes, and "Copy all". "Show shares" or "Hide shares" toggles them, with their QR codes; Copy and Save PNG work only while they are visible. Each run draws new random values, so never mix shares of two runs. Errors, such as a threshold above the count, appear here instead.

<a id="deriver-slip39-shares"></a>

##### SLIP-39 shares (Decode)

One complete share per line, any order, one group or several. Shares of another set are refused: one with another identifier, and any extra share or complete group that does not fit the others, which catches two sets that happen to share an identifier. A group with fewer shares than its threshold takes no part in the restore, so it is not checked against the others. A warning above the passphrase says that Trezor-made shares give a phrase here that does not open the Trezor wallet.

<a id="deriver-slip39-restore-passphrase"></a>

##### SLIP-39 passphrase (Decode)

The SLIP-39 passphrase used when the shares were made, printable ASCII only; leave it empty if none was used. A wrong one is not detected and restores another valid phrase, so compare the result's fingerprint with your wallet. No error is shown either way, so a phrase on screen does not prove that the passphrase was right. Letter case and spaces count, exactly as they were typed when the shares were made.

<a id="deriver-slip39-restore"></a>

<a id="deriver-slip39-restore-cancel"></a>

<a id="deriver-slip39-restore-result"></a>

##### Restore phrase and Cancel (SLIP-39)

If the shares ask for more PBKDF2 work than a default backup, the button shows the hash iterations and becomes "Restore anyway". The restore runs in a worker under the line "Restoring SLIP-39 shares…"; Cancel terminates the worker, restores nothing and frees the long-operation slot for other operations. A 4-byte share digest catches a wrong combination of shares, not a wrong passphrase. The result is the [restored phrase](#restored-phrase) or the reason the shares were refused.

<a id="feature-sskr"></a>

#### SSKR shares

The SSKR panel (tab "Shamir shares (SSKR)") splits the entropy of a BIP39 phrase into Blockchain Commons SSKR shares (Sharded Secret Key Reconstruction, [BCR-2020-011](https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md)) in one or more groups, with a threshold of shares inside each group and a threshold of groups across them. [MnemoCode](#mnemocode)'s WebAssembly makes and reads the shares with Blockchain Commons [bc-sskr-rust](https://github.com/BlockchainCommons/bc-sskr-rust), with randomness from the browser's `crypto.getRandomValues`. Each share holds a 5-byte header (a 16-bit set identifier, the group threshold, count and index, the member threshold and index) and a value as long as the secret.

Groups add structure against loss or theft: with two groups required, group 1 "2 of 3" held by family and group 2 "3 of 5" by friends, no circle restores the wallet alone and each can lose some shares. SSKR does not encrypt. BCR-2020-011 drops SLIP-39's passphrase on purpose and leaves encryption to a higher layer, so any quorum gives the phrase, and every share shows its thresholds and the secret's length. The BIP39 passphrase is not included; [Seed Envelope](#gordian-seed-envelope) with an SSKR permit protects both.

Too few completed groups lose the secret, and shares of two splits do not combine, because their identifiers differ. A Bytewords share with a miscopied word fails its checksum rather than giving a wrong result, and MnemoCode's [share repair](#repairing-shares) (the Forgotten tab) can search for a missing word. The secret is the BIP39 entropy, as BCR-2020-011 intends, so Blockchain Commons tools such as [seedtool-cli](https://github.com/BlockchainCommons/seedtool-cli-rust) restore the same phrase, though this tool's tests do not include shares made by seedtool. SSKR is not compatible with SLIP-39, although its header follows SLIP-39's layout.

<a id="deriver-sskr-source"></a>

##### BIP39 recovery phrase (SSKR)

The English BIP39 phrase whose entropy is split, or a [linked phrase](#linked-phrase-from-generate--derive). Only the entropy goes into the shares; the wallet's BIP39 passphrase must be kept separately.

<a id="deriver-sskr-encoding"></a>

##### Share encoding (SSKR)

"Compact UR · best for QR" writes each share as a short `ur:sskr/…` string. "Bytewords · full words" writes the same standard share as four-letter Bytewords with a CRC-32 checksum, easier to copy by hand. Decode reads both, mixed. Both carry the same standard SSKR share data, so the choice affects only how a share is written down or scanned: Compact UR for QR codes, Bytewords for paper.

<a id="deriver-sskr-group-threshold"></a>

<a id="deriver-sskr-groups"></a>

##### Groups required and share groups (SSKR)

"Groups required" counts the completed groups that restore the secret, from 1 (any one) to the number of groups (all), at most 16. The table has one row per group with "Shares required" (member threshold) and "Shares created" (member count), each 1 to 16, and Remove; "Add group" adds a 2-of-3 group, and one such group is the default. A threshold of 1 needs exactly one share.

<a id="deriver-threshold-groups"></a>

##### How SSKR groups work

SSKR has two levels of thresholds. A group, a separate set of shares, is completed when its own "Shares required" of its "Shares created" are present; the secret is restored when the completed groups reach "Groups required" (in Seed Envelope, "SSKR groups required"). Shares of different groups cannot fill one group's threshold, and a group needs at least 2 shares unless it has only one. The SSKR panel and Seed Envelope share this editor; in Seed Envelope the groups protect the content key, so the records restore the envelope, not the phrase directly.

<a id="deriver-sskr-create"></a>

<a id="deriver-sskr-show-shares"></a>

<a id="deriver-sskr-create-result"></a>

##### Create shares (SSKR)

Checks the groups and splits the phrase, group by group, in the chosen encoding into concealed [cards](#created-shares-and-records) numbered across all groups, with Copy, QR and "Copy all". "Show shares" or "Hide shares" toggles them; a Compact UR share fits a QR code well. Each run uses new random values, so shares of two runs do not combine. Errors appear here instead, for example a group threshold above the number of groups, or a group of several shares of which one is enough. A group threshold of 1 is allowed, as in the default of one 2-of-3 group: it says that one complete group restores the phrase, and that group still needs two of its shares.

<a id="deriver-sskr-shares"></a>

##### SSKR shares (Decode)

One share per line, in Compact UR, Bytewords or any other form MnemoCode writes, mixed, or imported from `ur:sskr` QR codes. Input is limited to MnemoCode's input size; the largest set, 16 groups of 16 shares in Bytewords, is 58,879 characters. Each line is read on its own, so a set may mix shares written in different forms.

<a id="deriver-sskr-restore"></a>

<a id="deriver-sskr-restore-result"></a>

##### Restore phrase (SSKR)

Combines the shares in MnemoCode's WebAssembly into the [restored phrase](#restored-phrase). If not every share confirms the phrase, or no digest does, MnemoCode's warning appears under it. Too few shares, shares of different sets or damaged shares are refused with MnemoCode's reason.

<a id="deriver-clear-all"></a>
<a id="deriver-clear-tab"></a>

### Clear and Clear all

**Clear all** in the top bar empties the whole page, in both modes and every tab, and leaves it as a fresh load shows it, except for the colour theme, the Simple or Advanced view of results, the mode and tab that are open, and the full self-test of the release passport. **Clear tab**, at the right end of a tab's heading line, does the same for that tab alone, and leaves the other tabs as they are: Generate & Derive, or one panel of Recover & Back Up, MHFE and MnemoCode with all of their operation tabs. Neither asks for confirmation.

The other tools follow the same rule, and a line of their own says what was cleared. The Inspector has **Clear tab** in the heading of each tab, which puts the tab's fields back, Coin and Network included, and in BIP38 keys clears Encrypt and Decrypt together, and **Clear all** in its top bar. The Viewer and the Scanner have no tabs to clear one by one: their **Clear all** is in the top bar, and it keeps the coin and the scan settings chosen.

Clearing puts every field back to the value it starts with and removes the results, the files and QR images read, the passwords Generate made and every secret shown with Show. It stops the work that runs there: a derivation, a Wallet Matcher search, an MHFE Argon2 run or search, a MnemoCode search. MHFE's Self-test tab stops its run too and drops its report, but a wrong answer stays shown. The full self-test of the release passport belongs to no tab: Clear all leaves it running and keeps its result. A phrase linked into a panel from Generate & Derive is unlinked, as "Enter another phrase" does; the Clear of Generate & Derive leaves those links in place, but they can no longer be read and ask for the source again. Generate & Derive goes back to the coin and derivation settings it opens with. The mode and tab you are in stay open, and a line under the mode tabs says what was cleared. The browser cannot guarantee that the strings are erased from its memory, so close the page when you are done.

<a id="deriver-theme-switch"></a>

### Colour theme switch

Three buttons in the top bar, Default, Dark and Light, set the page's colours. Every page opens with the Default theme, whatever the system prefers, and keeps it until a button is pressed. The choice lasts until the page is closed, and nothing is stored. The other tools have the same switch.

### Desktop version

`Wallet_Key_Derivation_Tool_Desktop-<platform>` (`Dash_Community_Key_Derivation_Tool_Desktop-<platform>` in the Dash Community Edition) is the whole Deriver in a small program. It checks the SHA-256 of the page it carries, serves that page to this computer only, at an address such as `http://127.0.0.1:43827/`, and opens it in your browser. Served this way, the page may run MHFE's four Argon2 lanes at once: the passport's [MHFE fast mode](#derivation-runtime-and-mhfe-fast-mode) reads "Active", and a recovery takes about 1 to 2 minutes instead of 4 to 7.

On Linux, from the folder that holds it:

```bash
./Wallet_Key_Derivation_Tool_Desktop-linux-x86_64
```

Keep its window open while you use the page. Ctrl+C or closing the window stops it; close the browser tab as well. With `--no-browser` it opens no browser and prints the address for you to open.

When your browser is already open, Chrome or Chromium hands the address to the open window, and the process it started for that ends at once. On its way out that process may print lines such as:

```text
Opening in existing browser session.
ERROR:content/zygote/zygote_linux.cc:662] write: Broken pipe (32)
ERROR:content/zygote/zygote_main_linux.cc:197] Failed sending zygote boot message: Broken pipe (32)
```

They come from the browser, not from the tool, and are harmless: its helper process lost its parent, which had already passed the page to your open window. The page opens in a new tab as usual. `--no-browser` avoids them.

<a id="feature-derive"></a>

### Generate & Derive

The main panel takes an English BIP39 recovery phrase, typed or generated, and an optional BIP39 passphrase, and derives keys and addresses for the chosen coin, derivation type, account and index range. Its steps are numbered 01 (phrase and passphrase), 02 (protocol and derivation settings) and 03 (results and exports). Between 01 and 02, the optional [Child seeds](#bip85-child-seeds) block derives BIP85 children of the phrase without taking the place of 02 and 03.

Everything runs in the page and its Web Workers, which send and store nothing. The browser cannot guarantee that its memory is erased, and a compromised browser or operating system can read what you type, so use an offline, trusted computer and test with an empty wallet first. Generation, derivation and address search stay disabled until the startup [self-test](#self-test-badge) passes. The Dash Community Edition offers Dash only, without TON or Silent Payments.

<a id="deriver-recovery-phrase"></a>

#### BIP39 recovery phrase

12, 15, 18, 21 or 24 English BIP39 words separated by spaces. The page checks each word against the 2,048-word list and the checksum, suggests nearby words for an unknown one, and derives a complete, valid phrase at once. The text is hidden by default and whenever the window loses focus or the tab is hidden, which guards only against someone looking at the screen. See [The recovery phrase](#the-recovery-phrase).

<a id="deriver-show-phrase"></a>

#### Show phrase

Reveals the phrase and everything drawn from it: the chosen word fields, the Seed Diagnostic's words, indexes and entropy, and the master fingerprint. Press it again to hide them; losing window focus or hiding the tab hides them too. Copy works only while the phrase is shown.

<a id="deriver-word-count"></a>

#### Word count

The line under the field counts the words, such as "12 words", and stays visible while they are hidden. A count other than 12, 15, 18, 21 or 24 is not a BIP39 phrase.

<a id="deriver-generate-buttons"></a>

#### Generate buttons

Each draws a new random phrase of that length with `crypto.getRandomValues()` into the phrase field. A new phrase is a new wallet, so an ordinary draw empties the passphrase field and says so; only the [MHFE wallet check](#generate-with-the-mhfe-wallet-check) keeps the passphrase. With that check or the [Telegram phrase](#generate-a-phrase-the-telegram-wallet-accepts) ticked, only Generate 24 words is enabled. Write the phrase down and check your copy against the screen before you fund the wallet.

<a id="deriver-copy-phrase"></a>

#### Copy recovery phrase

Copies the phrase, only while it is shown. The page cannot take it back: clipboard history, clipboard managers and synchronised clipboards may keep it. Writing the phrase down by hand is safer.

<a id="deriver-recovery-source-menu"></a>

#### Use in Recover & Back Up

Passes the phrase and its passphrase to a Recover & Back Up panel of the build (Wallet Matcher, SeedQR, MHFE, SLIP-39, SSKR, Seed Envelope, Codex32, MnemoCode) as an in-memory reference that expires when the phrase changes; see [Linked phrase from Generate & Derive](#linked-phrase-from-generate--derive). Only a checksum-valid phrase is offered, and a build without such panels has no menu.

<a id="deriver-generation-progress"></a>

#### Generation progress and Stop

The line under the buttons states what a draw looks for and its average number of tries, then counts tries and time and, once the speed is known, the average time at that speed, an estimate rather than a countdown; at the end, the tries needed. Stop ends a draw without taking a phrase, as do Clear and any change to the options, chosen words, phrase or passphrase. A failed draw is reported in red below.

<a id="deriver-wallet-check"></a>

#### Generate with the MHFE wallet check

Draws a new 24-word phrase that carries a recovery check for [MHFE](#mhfe-encrypted-backup), the optional profile `MHFE-WALLET-CHECK-SEED-1` of the [MHFE specification](https://github.com/hobby-eng/mhfe-spec/blob/main/README.md#optional-source-profile-a-recovery-check-for-new-24-word-phrases); the container itself is unchanged. A phrase passes when the SHA-256 digest of its BIP39 seed, made with the passphrase in the field, under that domain tag begins with 16 zero bits, as one phrase in 2^16 = 65,536 does. The page checks the profile's test vector first and refuses a random source that repeats its bytes; MHFE's wallet module checks the result again.

The passphrase must be non-empty and at most 8,192 bytes of UTF-8. Without a secret passphrase, anyone who sees the phrase, or the phrase an MHFE password guess recovers, could test it; with one, someone holding the container must search MHFE password and passphrase as pairs. Theorem 5 of the specification proves this when every word comes from the draw, the secrets are independent, all funds stay under the passphrase and the wallet without it stays unused. The page warns when MHFE rates the passphrase weak.

The check takes 16 of the 256 random bits. Tries follow a geometric distribution: 1 search in 20 takes more than about three times the average, which the Deriver's README puts at about 1 minute in Chromium and 1.5 in Firefox on two threads; the [outlook line](#generation-outlook) gives this computer's estimate. A worker gives up after 2^22 draws, or 2^30 with the Telegram condition, 64 times the average, which a working generator reaches with odds of about e^-64; the page then says "No phrase passed the wallet check in time. Generate again."

A wrong password or passphrase still passes about once in 65,536, so compare a known address or the master fingerprint too. A passing phrase also shows how it was drawn: MHFE's deniability results cover uniformly random phrases only, and a decoy opened by another password fails the check about 65,535 times in 65,536 with the real passphrase. Use the option for a new wallet under MHFE whose strong, independent passphrase holds all funds; never with a decoy, without a passphrase, or with the [Telegram option](#why-not-the-telegram-phrase-with-the-wallet-check). It is absent from builds without MHFE. See [The wallet check and its proof](../apps/key-derivation/SECURITY.md#the-wallet-check-and-its-proof).

<a id="deriver-draw-threads"></a>

#### Threads

How many workers draw for the MHFE wallet check, from 1 to what the browser reports, locked during a draw. The default two use the browser's WebCrypto and were fastest on the test laptop; more threads compute in JavaScript, help only with power to spare, and always add heat. One thread follows the specification's sequential procedure exactly; with several, the first worker to find a phrase wins, which the specification covers only approximately (see the Deriver's SECURITY.md).

<a id="deriver-ton-phrase"></a>

<a id="deriver-ton-phrase-note"></a>

#### Generate a phrase the Telegram wallet accepts

Draws a BIP39 phrase that also passes the check of a [TON phrase](#ton-phrase-ton-crypto), the 24-word phrase without BIP39's checksum that the Telegram wallet and TON's own wallets keep, so it is valid for both. About one phrase in 256 passes, and a check costs a 256th of the key's work, so the draw is quick. It draws 24 words only and combines with a chosen word, and with the MHFE wallet check at about 2^24 = 16,777,216 draws, which is [not recommended](#why-not-the-telegram-phrase-with-the-wallet-check).

TON's key comes from the words alone, without the BIP39 passphrase. An ordinary draw with this option empties the passphrase field, and the TON · Telegram wallet tab, which the page opens after a draw if TON is shown, refuses a passphrase rather than ignore it. [Telegram wallet](#ton-telegram-wallet-ton-phrase) and [TON](#ton) explain that tab and why Trust Wallet's and Ledger's TON addresses differ. A note under the option says "This BIP39 phrase is also a TON phrase" when the Telegram wallet accepts the phrase, or marks one that passes TON's check but fails BIP39's checksum as TON-only, derived by that tab alone.

Under MHFE, TON's check sets aside about 255 of 256 wrong passwords, and tells a decoy from the real phrase about 255 times in 256, without the passphrase; once the Telegram wallet has a history, its address does so outright ([details](../apps/key-derivation/SECURITY.md#a-phrase-the-telegram-wallet-accepts-protected-with-mhfe)). The option suits one phrase for the Telegram wallet and BIP39 wallets without MHFE decoys. Only builds with TON have it.

<a id="deriver-ton-wallet-check"></a>

#### Why not the Telegram phrase with the wallet check

With both options ticked, the Telegram option is marked "Not recommended". The [MHFE wallet check](#generate-with-the-mhfe-wallet-check) assumes all funds sit under the passphrase, so that someone holding the container must try password and passphrase as pairs. The Telegram wallet's key ignores the passphrase, so once used its address tests every password guess, and TON's check sets aside about 255 of 256 wrong passwords, and a decoy, before any passphrase is tried; the specification places such a check outside its proof. Keep a separate Telegram phrase, or draw with the wallet check alone and hold TON at its [Ledger](#ton-ledger) or [Trust Wallet](#ton-trust-wallet) path in a wallet that accepts the passphrase. The combination also takes about 2^24 draws instead of 2^16.

<a id="deriver-chosen-word"></a>

#### Generate with a chosen word

Draws a random phrase that contains one chosen word, at a chosen position or anywhere, and never one ruled-out word. The page sets the word's bits where its position allows and rejects draws until a phrase fits, so the result is even among all phrases that meet the wishes; the checksum is always calculated. The option is marked "Not recommended": an ordinary Generate button gives a stronger phrase.

Against someone who knows the wishes, a fixed word costs about 11 bits and a word anywhere about 11 − log2(N) for N words; a word never to use costs 0.008 bits for 12 words and 0.017 for 24. A fixed last word also needs about 2^CS draws, since its CS checksum bits must match ([From random bits to words](#from-random-bits-to-words)). The panel rounds the bits left down to tenths.

| Words | Entropy ENT | Checksum CS | Fixed word (any position) | Draws for a fixed last word | Word anywhere |
| ----- | ----------- | ----------- | ------------------------- | --------------------------- | ------------- |
| 12    | 128         | 4           | 117                       | about 16                    | about 120.6   |
| 15    | 160         | 5           | 149                       | about 32                    | about 152.9   |
| 18    | 192         | 6           | 181                       | about 64                    | about 185.2   |
| 21    | 224         | 7           | 213                       | about 128                   | about 217.4   |
| 24    | 256         | 8           | 245                       | about 256                   | about 249.6   |

With a check on top, one line counts both: with the MHFE wallet check (16 bits) a 24-word phrase keeps about 240 bits, 229 with a fixed word, 228 adding a word never to use, and about 233 with a word anywhere; TON's check takes 8 more. Any wish on top of a check is "Not recommended".

The figures assume the word is known or guessed, as a meaningful word can be; if nobody can guess it, the phrase is as strong as a random one, so never write it beside the phrase or tell anyone. Under MHFE the word tests passwords: a wrong password recovers a phrase with the word in place only about once in 2,048 (anywhere: once in 85 for 24 words, once in 170 for 12), so someone who knows it rules out about 99.95% of wrong passwords offline (about 99% for a word anywhere) and tells your wallet from a decoy, passphrase or not. Choose no word for a wallet with a decoy. With the MHFE wallet check any wish takes the phrase outside MHFE's proof, known or not, and the Telegram condition has already taken 8 bits. Even without MHFE or decoys, and with a word nobody could link to you stored apart, an ordinary phrase is stronger ([A chosen word](../apps/key-derivation/SECURITY.md#a-chosen-word)).

<a id="deriver-chosen-word-fields"></a>

<a id="deriver-chosen-word-strength"></a>

#### Chosen word, word never to use and random bits left

The position menu offers Anywhere, Word 1 to Word 23 and Last word, refusing a position past a phrase's length. The word field takes one BIP39 word with suggestions by first letters, Clear empties the row, and "A word never to use" takes one word. The fields are hidden like the phrase, with a warning once a word is chosen. A bar and five cells give the random bits left per length, such as "≈ 120.5 / 128 bits", or a dash and the reason; with the MHFE wallet check or the Telegram option ticked, the outlook line replaces them.

<a id="deriver-generation-outlook"></a>

#### Generation outlook

With an option that checks the phrase ticked, this line gives the random bits kept and what took the rest, such as "About 240 of 256 random bits kept (16 for the MHFE wallet check)", as a "Not recommended: …" warning when chosen words take more than the checks. Then comes the average time measured here with the chosen threads, such as "about 1 min 4 s with 4 threads". Each try succeeds by chance, so a draw has no fixed end and can take longer.

<a id="deriver-seed-diagnostic"></a>

<a id="deriver-mnemonic-construction"></a>

#### Seed Diagnostic

Checks the phrase locally as you type: word count, every word on the English list, checksum and NFKD normalization. A complete phrase adds the entropy and checksum sizes and, while shown, the BIP32 master [fingerprint](#key-fingerprint) with the current passphrase, which changes with the passphrase and so confirms it. Fingerprints may be shown openly. They do not reveal the phrase. An unknown word is reported by position, with suggestions while shown. The folded Mnemonic construction details show, for a valid phrase while shown, the entropy in hex and binary, the checksum supplied and expected, the combined bit string, the word indexes (0 to 2047) and each word's position, index in decimal and hex, 11-bit group and role, all as secret as the phrase.

<a id="deriver-bip39-passphrase"></a>

<a id="deriver-passphrase-notes"></a>

#### BIP39 passphrase

**⚠ If you forget the passphrase, you lose access to the coins. Nobody can recover it, not this tool, not a wallet maker.**

The BIP39 passphrase, sometimes called the 25th word, is an optional second secret that selects a wallet together with the phrase ([how it enters the seed](#from-words-to-the-seed)); it is not an application password, a PIN or an extra recovery word. Every passphrase gives a different, valid wallet, and a wrong one gives no error, only a wallet with no funds. The field is case-sensitive and hidden until Show; read it before you rely on it. A permanent warning under it says that a typing mistake, another letter case or Caps Lock gives a different wallet, and that a forgotten passphrase cannot be restored from the phrase. The MHFE wallet check makes the field required and adds a warning when MHFE's password module rates the passphrase weak.

The page uses the passphrase exactly as typed, on one line, with Unicode NFKD normalization as the only change. Letter case and Caps Lock change the wallet, as do spaces at either end, double spaces, the keyboard layout, and look-alike characters that NFKD keeps apart: Latin `a` and Cyrillic `а`, Latin `o` and Greek `ο`, the hyphen `-` and the dashes `–` and `—`, the quotes `'` and `’`, which smartphones and word processors often swap in. NFKD does merge an accented letter typed as one character or with a combining accent, a no-break and an ordinary space, full-width and ordinary letters, and `ﬁ` and `fi`.

A wallet that skips NFKD, or uses an older Unicode table, can derive a different seed for some characters. The page uses its own Unicode 18.0.0 tables rather than the browser's `normalize()`, whose version varies; MHFE's specification gives U+209D, which Unicode 18.0.0 normalizes to `w` while earlier software kept it. Printable ASCII is normalized the same everywhere.

The Seed Diagnostic's fingerprint and the notice "Addresses derived with a BIP39 passphrase" tell which wallet you see; write the fingerprint or a first address down with the backup and compare it when you restore. Keep the passphrase apart from the phrase, in a form you can still read and type exactly years from now.

<a id="deriver-show-private-keys"></a>

#### Show private keys

Reveals or hides the private and privacy-sensitive values of the results: private keys in WIF or hex, extended private keys, and the summary card's account and master secrets. Their copy buttons and exports work only while they are shown, and losing window focus hides them again. A revealed root or account secret exposes every address of the account.

<a id="deriver-coin"></a>

#### Coin

The coin to derive. The Multi-Chain Edition lists every coin of its build. Avalanche, BNB Smart Chain and Polygon have entries of their own so that you can find them by name, though their 0x address is the Ethereum address of the same phrase; the other EVM networks, such as Arbitrum One or Base, share Ethereum's entry. USDT (Tether) and USDC add a [Network](#network-of-a-stablecoin) picker. A new coin derives at once with the derivation type last chosen for it in this session, or its default. See [Coins and networks](#coins-and-networks).

<a id="deriver-network"></a>

#### Network

Mainnet or Testnet, for Bitcoin and Dash only; every other coin derives mainnet. Testnet uses coin type 1', testnet address prefixes and WIF version 0xEF instead of 0x80 (Bitcoin) or 0xCC (Dash). Testnet coins have no value; never send mainnet funds to a testnet address.

<a id="deriver-token-network"></a>

#### Network of a stablecoin

For USDT (Tether) and USDC, this picker replaces Mainnet and Testnet with the networks of the token whose coin the build derives: first those where the issuer mints it, then "BNB Smart Chain · Binance-Peg (bridged by Binance)". The tabs and rows become that network's coin's: your Ethereum address on Base or Arbitrum One, your Avalanche C-Chain address, your T… account on Tron, your Phantom or Ledger address on Solana. A new network keeps the wallet type where it has one. On BNB Smart Chain the note under the picker warns first that Tether or Circle does not issue the token there: Binance mints it against tokens it holds, and only Binance redeems it. See [USDT (Tether)](#usdt-tether), [USDC](#usdc) and [Tokens and coins](#tokens-and-coins).

<a id="deriver-stablecoin-fees"></a>

#### Fees of a token transfer

The note under the Network picker names the coin that pays the chosen network's fees: ETH on Ethereum, Arbitrum One, OP Mainnet and Base, AVAX on Avalanche's C-Chain, BNB on BNB Smart Chain, POL on Polygon, and so on. A token transfer is paid in that coin, never in the token ([Tokens and coins](#tokens-and-coins)); the [USDT (Tether)](#usdt-tether) and [USDC](#usdc) tables give it per network. Stellar and the XRP Ledger also lock a reserve in their coin for each trustline or trust line, and NEAR a storage deposit for each token an account registers with.

Some wallets send gasless, with a service paying the fee and taking its cost from the tokens, such as [GasFree](https://gasfree.io) on Tron, Tonkeeper's [gasless transfers](https://docs.ton.org/standard/wallets/gasless) from W5 wallets on TON, or [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702) paymasters on EVM networks. These belong to the sending wallet; the Deriver neither signs nor sends.

<a id="deriver-derivation-type"></a>

#### Derivation type

Each tab is one wallet convention: a [derivation path](#derivation-path), a curve, a key tree and an address form, which differ between coins and often between wallets of one coin. One phrase gives unrelated addresses under each tab, so pick the tab of the wallet that holds your funds and compare the [path preview](#standard-derivation-path).

In `m/44'/0'/a'/c/i`, `'` marks a [hardened step](#hardened-and-normal-derivation), `a` is the account, `c` the branch (0 receive, 1 change) and `i` the index; `b` is the Address branch of the account-based coins and `role` Cardano's role (0 receive, 1 change, 2 stake key). The Ed25519 coins (Hedera's Ed25519 keys, NEAR, Solana, Stellar and TON's BIP39 tabs) use [SLIP-10](#slip-10-key-derivation-on-other-curves), hardened at every level.

The tabs of each coin, in short; the coin's own section gives the paths, address formats, standards and the tab selected first:

- [Bitcoin](#bitcoin): Legacy BIP44, Nested SegWit BIP49, Native SegWit BIP84 and Taproot BIP86, whose addresses begin with 1, 3, bc1q and bc1p.
- [Avalanche](#avalanche): C-Chain at Ethereum's coin type 60, the same 0x address as Ethereum; X-Chain and P-Chain at coin type 9000, with X-avax1… and P-avax1… addresses of one key.
- [Bitcoin Cash](#bitcoin-cash): BIP44 at coin type 145, or at Bitcoin's coin type 0, which wallets made around the 2017 fork kept.
- [BNB Smart Chain](#bnb-smart-chain): BIP44 at Ethereum's coin type 60; the 0x address is the Ethereum address.
- [Cardano](#cardano): Icarus for Yoroi, Lace, Daedalus, Trust Wallet and Trezor; Ledger for Ledger devices and BitBox02, always with other addresses; Icarus-Trezor for 24 words on older Trezor firmware.
- [Cosmos](#cosmos): BIP44 at coin type 118, with cosmos1… accounts.
- [Dash](#dash): Core BIP44 for Dash Core and the Dash mobile wallets; the other tabs give multisig cosigner keys and Platform, identity, DashPay, masternode and shielded keys.
- [Dogecoin](#dogecoin): BIP44 at coin type 3, with D… addresses.
- [Ethereum](#ethereum): EOA, BIP44 at coin type 60; the same 0x address is yours on every EVM network.
- [Ethereum Classic](#ethereum-classic): BIP44 at coin type 61; a wallet that keeps it at Ethereum's coin type 60 shows the Ethereum addresses.
- [Hedera](#hedera): the Hedera SDK's Ed25519 and ECDSA keys; the network numbers the account (0.0.N) when it is created.
- [Injective](#injective): BIP44 at Ethereum's coin type 60, with inj1… accounts.
- [Litecoin](#litecoin): Legacy, Nested SegWit and Native SegWit at coin type 2, whose addresses begin with L, M and ltc1q.
- [NEAR](#near): keys at m/44'/397'/i', and the NEAR Ledger app's at m/44'/397'/0'/0'/i'; the address is the key's implicit account.
- [Polygon](#polygon): BIP44 at Ethereum's coin type 60; the 0x address is the Ethereum address.
- [Solana](#solana): Phantom and Solflare derive account i at m/44'/501'/i'/0', Ledger at m/44'/501'/i'.
- [Stellar](#stellar): SEP-0005 accounts at m/44'/148'/i'.
- [TON](#ton): Telegram wallet reads a TON phrase; Trust Wallet and Ledger derive TON keys from a BIP39 phrase.
- [Tron](#tron): BIP44 at coin type 195, with T… accounts.
- [USDT (Tether)](#usdt-tether) and [USDC](#usdc): pick the [Network](#network-of-a-stablecoin) first; the tabs are then that network's own coin's, whose address receives the token.
- [XRP](#xrp): BIP44 at coin type 144, with r… accounts; Ledger Live counts accounts with the Account field.
- [Zcash](#zcash): Transparent BIP44 gives t1… addresses; Shielded ZIP-32 gives Orchard and Sapling addresses (u1…, zs1…).

A matching coin type does not guarantee another wallet's account layout, so compare a first address before you move funds.

<a id="deriver-legacy-mobile"></a>

#### Show legacy mobile Core addresses

Dash only, in both editions. Adds the Legacy mobile · Core tab, `m/a'/c/i`: hardened account, branch and index directly under the master key, without Dash Core's `44'/5'` levels. Old mobile wallets built on DashSync (Dash Wallet and others) used this layout, which no BIP or DIP defines. It is an ordinary P2PKH tab with change, network choice and [Account export](#account-export); its `X…` addresses differ from Core's. It is hidden by default; turn it on only if an old wallet's funds are missing from the Core tab, since otherwise it shows addresses that look empty. See [Legacy mobile](#dash-legacy-mobile-core).

<a id="deriver-coinjoin"></a>

#### Show Dash Mobile CoinJoin · DIP9 addresses

Dash only, under Core · BIP44. Dash mobile wallets keep coins mixed with CoinJoin at `m/9'/5'/4'/a'/c/i` (testnet `m/9'/1'/4'/a'/c/i`), [DIP9](#dip9-feature-derivation-paths)'s feature purpose `9'` and CoinJoin feature `4'`. The box adds a Dash Mobile CoinJoin tab to Derivation type. Open that tab: the path preview then shows both paths, and the results hold these two branches alone, under External (branch 0), which the mobile wallets use, and Internal (branch 1), kept for compatibility, each with its own selection, exports and account export. The other derivation types never list CoinJoin addresses. Turn it on if mixed coins are missing. See [CoinJoin](#dash-coinjoin-dip9).

<a id="deriver-protocol-text-controls"></a>

#### Identity ID fields

Dash's DashPay · DIP15 tab takes your identity ID and the contact's, each Base58 or 64 hexadecimal digits decoding to 32 bytes. The two must differ; together they select the chain on which that contact pays you ([DashPay](#dashpay-dip15)). Other tabs show no fields here.

<a id="deriver-account"></a>

#### Account

Most tabs follow BIP44's layout, `m/purpose'/coin'/account'/branch/index`: the account is its third level, always hardened, from 0 to 2,147,483,647, followed by the [branch](#branch-address-branch-and-role) and the [index](#start-index-and-number-of-results). Most wallets start at account 0 and open the next account only after the previous one has been used. Some Dash paths place the account differently: first on [legacy mobile](#dash-legacy-mobile-core) (`m/account'/branch/index`); fourth, after a feature level, on [Platform](#dash-platform-dip17-and-dip18), [DashPay](#dashpay-dip15) and the Core tab's [CoinJoin](#dash-coinjoin-dip9) addresses; third on [Purpose48 multisig](#dash-multisig-purpose48), but with the script type `0'` after it. On the [identity funding](#dash-identity-funding-dip13) tab the field holds the identity index of the bound top-up key. Hedera's Ed25519 tab, the tabs of NEAR, Solana and Stellar, TON's three tabs and Dash's identity and masternode tabs have no Account field; [Start index and number of results](#start-index-and-number-of-results) gives their paths.

<a id="deriver-branch"></a>

#### Branch, Address branch and Role

The level after the account, in three forms. Coins that keep change apart derive branch 0, their receive addresses, and with [Also generate change addresses](#also-generate-change-addresses) also branch 1, their change addresses, in a result tab of its own: Bitcoin, Litecoin, Dogecoin, Bitcoin Cash, Zcash's transparent tab, Avalanche's X-Chain and P-Chain, and Dash's Core, legacy mobile and multisig tabs. The account-based coins have no change: their "Address branch" picks one branch, 0, the common path, or 1, an alternate path, and only that branch is derived. These are Ethereum, Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain, Polygon, Tron, XRP, Cosmos, Injective and Hedera's ECDSA keys. Cardano's "Role (CIP-1852)" picks 0 receive, 1 change or 2 the stake key ([Cardano roles](#cardano-roles-cip-1852)). Two Dash tabs differ: [Platform](#dash-platform-dip17-and-dip18) uses the hardened key class `0'` or `1'` as its branch, and [Purpose48 multisig](#dash-multisig-purpose48) has the script type `0'` between the account and the branch. The other tabs have no branch level.

<a id="deriver-start-index"></a>

<a id="deriver-result-count"></a>

#### Start index and number of results

Start index is the first index derived, and 0 shows a wallet's first addresses; Number of results is how many indexes are derived from there (20 when the page opens), in visible batches that can be cancelled. Both carry over between the tabs of one coin, so Dash's identity, identity funding and masternode tabs open with the number of the tab you come from. The last index derived is start + number − 1. It may reach the tab's highest index but not pass it: 2,147,483,647 on every tab but Dash's shielded Orchard tab, whose diversifier index goes up to 4,294,967,295. On most tabs, then, one result from 2,147,483,647 is allowed, while two from there, or one from 2,147,483,648, are refused. Some tabs rename the fields, such as "Start Identity index" or "First diversifier index"; TON's [Telegram wallet](#ton-telegram-wallet-ton-phrase) has neither, since a TON phrase gives one key and no path.

In BIP44's layout the index is the last level, a normal one, as in `m/44'/0'/0'/0/7` for index 7. These tabs place it elsewhere, and each one's section gives the whole path:

| Tab                                                                                                        | Where index i stands                                                                                | Path                                                                                                   |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [NEAR](#near), [Solana Ledger](#solana-ledger), [Stellar](#stellar), [TON Trust Wallet](#ton-trust-wallet) | third level, hardened                                                                               | `m/44'/397'/i'`, `m/44'/501'/i'`, `m/44'/148'/i'`, `m/44'/607'/i'`                                     |
| [Solana Phantom and Solflare](#solana-phantom-and-solflare)                                                | third level, hardened, before a fixed `0'`                                                          | `m/44'/501'/i'/0'`                                                                                     |
| [Hedera Ed25519](#hedera-ed25519), [NEAR Ledger](#near-ledger)                                             | fifth level, hardened                                                                               | `m/44'/3030'/0'/0'/i'`, `m/44'/397'/0'/0'/i'`                                                          |
| [TON Ledger](#ton-ledger)                                                                                  | fifth level, hardened, before a fixed `0'`                                                          | `m/44'/607'/0'/0'/i'/0'`                                                                               |
| [Dash identity](#dash-identity-dip13)                                                                      | the identity index, hardened, before the four key IDs                                               | `m/9'/5'/5'/0'/0'/i'/key_id'`                                                                          |
| [Dash identity funding](#dash-identity-funding-dip13)                                                      | last, after the funding feature; hardened on the invitation key of the DIP13 text and Dash Core v24 | `m/9'/5'/5'/feature'/i`, bound top-up `m/9'/5'/5'/2'/identity_index'/i`, invitation `m/9'/5'/5'/3'/i'` |
| [Dash masternode keys](#dash-masternode-keys-dip9)                                                         | last, after the key's sub-feature; hardened on the Platform node key                                | `m/9'/5'/3'/sub_feature'/i`, Platform node `m/9'/5'/3'/4'/i'`                                          |
| [DashPay](#dashpay-dip15)                                                                                  | last, after the two identity IDs                                                                    | `m/9'/5'/15'/account'/(your ID)/(contact ID)/i`                                                        |
| [Dash shielded Orchard](#dash-shielded-orchard-zip-32)                                                     | the account's diversifier index, not a path level                                                   | `m/32'/5'/account'`, diversifier i                                                                     |
| [Zcash shielded](#zcash-shielded-orchard-and-sapling-zip-32)                                               | the account's diversifier index, not a path level                                                   | `m/32'/133'/account'`, diversifier i                                                                   |

The Dash paths show the mainnet coin type 5; on testnet it is 1. [Legacy mobile](#dash-legacy-mobile-core), [Platform](#dash-platform-dip17-and-dip18) and [Purpose48 multisig](#dash-multisig-purpose48) keep the index last; only their [account](#account) and [branch](#branch-address-branch-and-role) levels differ. A request of 10,000 or more results, receive and change together, first asks for confirmation with a memory estimate, and an automatic derivation that size is skipped. The limit protects the browser; the protocol sets none.

<a id="deriver-path-preview"></a>

#### Standard derivation path

A read-only preview of the exact path, such as `m/84'/0'/0'/0/0…19`, with the change path when change addresses are ticked. Its fixed levels come from the code that derives the keys, and there is no free-path mode. Compare it with your wallet's path.

<a id="deriver-change-addresses"></a>

#### Also generate change addresses

Shown for Bitcoin, Litecoin, Dogecoin, Bitcoin Cash, Zcash transparent, Avalanche's X-Chain and P-Chain, and Dash's Core, legacy mobile, Platform and multisig tabs. It also derives the internal branch `/1` (hardened `1'` on Dash Platform) into a result tab of its own, Change addresses. Change keys spend funds like receive keys. The branch follows the coin and tab: Dash Platform uses its hardened class `1'`, and Dash's multisig tab derives the change cosigner keys of the shared P2SH scripts, not single-signer addresses.

<a id="deriver-derive-actions"></a>

#### Derive and Cancel

Derive selected results runs the derivation and confirms a large request; a complete pasted or generated phrase, or a new passphrase, coin or tab, derives automatically. Large selections ask for confirmation first. The results arrive in visible batches, and a long range can take much processor time and memory. Cancel stops a running derivation. The tab's [Clear](#clear-and-clear-all), beside Show phrase, empties the phrase, passphrase, options and results and stops running work.

<a id="deriver-messages"></a>

#### Status and error messages

The status line shows progress, the batches done, a skipped automatic request or the large-request confirmation. The error line says why a derivation was refused: an invalid phrase, a value out of range, a passphrase that the TON phrase does not use, or a failed self-test. Error texts never repeat a word of the phrase.

<a id="deriver-results"></a>

#### Derived results

Step 03, titled with the derivation type and, with change or CoinJoin tabs, the branch shown. It holds the result tabs, exports, account summary, notices and the table or cards. Only the visible page is kept: 200 rows in Simple mode or 24 cards in Advanced mode, with Previous and Next.

<a id="deriver-display-mode"></a>

#### Simple and Advanced

Simple shows a table row per index with a selection box, the path and the main fields, usually address, public key and private key. Advanced shows a card per index with every field, such as child private keys in hex, child xprv and xpub, and script or Taproot details, under the Account and root details card. Exports follow the mode. One switch serves the page, above these results, the child wallet's, the Wallet Matcher's and the Multisig wallet's, and Advanced darkens the background.

<a id="deriver-result-tabs"></a>

#### Receive, Change and CoinJoin result tabs

Receive addresses (branch 0) and Change addresses (branch 1) when change is ticked, and, while the Dash Mobile CoinJoin derivation type is open, External and Internal in their place. Each tab has its own selection, paging and exports, so equal indexes on different branches never mix.

<a id="deriver-export"></a>

#### Selection and clipboard export

Tick rows, or use Select all, Select none and Invert selection; a counter shows how many are selected. Clipboard format offers structured text, plain values or TSV. Copy addresses, Copy public keys, Copy private keys, Copy selected, Copy all displayed fields and Save selected act on the selected rows. Simple mode exports only the fields it shows, and private values need private keys shown. Clipboard history may keep a copy.

**Copy addresses** takes every payment address that the rows show. Advanced mode adds separate destinations, the addresses of a TON key's other wallet contracts and Cardano's enterprise address, and other forms of the same address: Injective's `0x…`, Bitcoin Cash's legacy address and Litecoin's old `3…` address. Structured text and TSV name each one; plain values keep the order shown.

<a id="deriver-account-export"></a>

#### Account export

The **Account export** button beside Select all opens a dialog for Bitcoin's four address types and Dash's Core, legacy mobile and CoinJoin P2PKH accounts. A BIP85 child wallet has it for the same types except legacy mobile, which [its panel leaves out](#derived-wallet-settings). Whatever rows are selected, it holds the account's two checksummed, ranged output descriptors, `/0/*` for the receive branch and `/1/*` for change, in the Export format chosen: **Core wallet console command**, one `importdescriptors` command for Bitcoin Core or Dash Core, or **Raw descriptors · Scanner / other wallets**, the two lines alone, which the Discovery Scanner and other descriptor wallets read. **Copy public descriptors** and **Save public descriptors** give the watch-only form; **Copy private descriptors** and **Save private descriptors** give unencrypted keys that can spend, once private keys are shown. A descriptor is not a full seed backup. See [Output descriptor and account export](#output-descriptor-and-account-export) and [account descriptors](ACCOUNT_DESCRIPTORS.md).

<a id="deriver-account-summary"></a>

#### Account and root details

The card above the rows. In Simple mode it is a public card, Account details, with the master xpub, the account path (on Dash Platform the DIP17 key-class path, one hardened level below the account), the master key fingerprint (the first 4 bytes of HASH160 of the master public key) and the tab's own public fields. Advanced mode adds the master xprv, the master private key in hex and compressed public key, and the account xprv and xpub. Private values stay hidden until revealed, and revealing them exposes the whole account. Fingerprints may be shown openly. They do not reveal the phrase. See [Master and account keys](#seed-master-key-and-account-keys).

On Dash's two multisig tabs the card holds the **Origin-tagged cosigner account xpub**, with its copy button and **Save**: one cosigner's account key with its origin, such as `[fingerprint/48h/5h/0h/0h]xpub…` for Purpose48's account 0, and no descriptor. It names no script, threshold or other cosigner, so a wallet watches the shared wallet only once the other cosigners' keys and the policy are added, as the [Multisig wallet](#multisig-wallet-from-recovery-phrases) panel and the Inspector's [Multisig wallet from public keys](#multisig-wallet-from-public-keys) do. The Core pkh signer tab also shows **Dash Core public pkh descriptor · receive** and **Dash Core public pkh descriptor · change**, single-key descriptors of that signer's own addresses, not of the shared wallet. These keys cannot spend, but they reveal addresses and their history; share them only with software you trust.

<a id="deriver-result-notices"></a>

#### Result notices

Notes on the derivation type: what it does not derive, how wallets label its keys, or the coin's address rules. With a BIP39 passphrase in use, a callout says that the addresses belong to the phrase together with that passphrase, so that an unintended passphrase does not go unnoticed.

<a id="deriver-column-path"></a>

#### Path column

Each row's derivation path, such as `m/84'/0'/0'/0/5`; where each tab puts the index is listed under [Start index and number of results](#start-index-and-number-of-results). In Advanced mode it heads the card. Your wallet must use the same path to reach the same key.

<a id="deriver-column-address"></a>

#### Address column

The receiving address in the coin's own format ([Keys and formats](#keys-and-formats)), with a copy button, a payment QR button (with the coin's URI scheme where it has one, savable as PNG) and, where the build signs messages, [Sign or verify a message](#message-signing-and-verification). Dash multisig cosigner tabs show keys instead.

<a id="deriver-column-public-key"></a>

#### Public key column

The public key in hex: the 33-byte compressed secp256k1 key for Bitcoin-like coins, 32 bytes for Ed25519 coins, or the coin's own form. It cannot spend but identifies the address and links it to its owner; treat it as wallet-linking metadata.

<a id="deriver-column-private-key"></a>

#### Private key column

Hidden until Show private keys. [WIF](#wif-wallet-import-format) for Bitcoin, Dash and similar coins, with hex too in Advanced mode; other coins use their own form, such as Solana's Base58 keypair or Stellar's `S…` secret seed. Anyone with it can spend the address's funds. For Taproot the WIF is the untweaked BIP32 child key, which another wallet may turn into a different address.

<a id="deriver-column-extended-keys"></a>

#### Child xprv and xpub

Advanced cards of BIP32 coins show the row's child xprv, which holds the private key and chain code and derives everything below it, hidden until private keys are shown, and its child xpub, which reveals the public descendants. See [Extended keys](#extended-keys).

<a id="deriver-address-search"></a>

#### Find a known address

Checks whether a known address belongs to the phrase with the selected coin, type, account and passphrase. Its fields sit in step 03, directly above the address table. The worker derives the branches the results show (receive, change when ticked, or the two CoinJoin branches) over the index range and compares each with the typed address, read by the coin's own address rules, the ones the Wallet Matcher uses: a CashAddr may be typed with or without `bitcoincash:` and a Bech32 address in capitals, the letter case of a 0x address does not matter, and a Base58 address must match letter for letter; nothing leaves the page. An Injective account, USDC on Injective included, is found by its `inj1…` address or by its `0x…` form. Tabs with keys but no address keep Search off: Dash's two multisig cosigner tabs, Identity DIP13 and TON's Telegram wallet. Silent Payments replaces the main results with a panel of its own and has no search; the search stays usable while the [Child seeds](#bip85-child-seeds) block is open, and it searches the main phrase, not the child. For several phrases, accounts or coins, use the [Wallet Matcher](#wallet-matcher).

<a id="deriver-expected-address"></a>

#### Expected address

The address as your wallet or a block explorer shows it, without a payment URI prefix such as `bitcoin:`; a Bitcoin Cash address may keep its `bitcoincash:`. An address of another coin, network or derivation type is simply not found, so check those settings first.

<a id="deriver-search-start"></a>

<a id="deriver-search-count"></a>

#### Search range (known address)

Start index is the first address index searched in each branch, from 0 up to the type's highest; leave it at 0 unless the wallet gave out many addresses or an earlier search covered the lower ones. Indexes to search sets how many follow, from 1 to 5,000 (default 100). The time grows with that number and the number of branches.

<a id="deriver-search-address"></a>

<a id="deriver-search-result"></a>

#### Search and its result (known address)

Search starts with the fields as they are and stays off until the startup self-test passes. Changing the phrase, passphrase, coin, type or search fields stops a running search, so an answer always belongs to the fields shown. A progress line counts the addresses checked; the answer is "Found at index n of the receive addresses" with the full path, or "Not found" with the range and branches searched. It names the branch the way the type does: the receive or change addresses, the CoinJoin external or internal addresses, the receive, change or stake addresses of the chosen Cardano role, and "the selected addresses" on a type without a receive branch, such as Ethereum. Where an index holds several keys, such as a Dash masternode's owner and voting keys, the answer names the key and gives its own path: "Found at index 0 of the selected addresses: Owner key at m/9'/5'/3'/2'/0." Errors, such as an empty address or a range beyond the type's highest index, appear in the error line.

<a id="feature-message-signing"></a>

### Message signing and verification

A pen button beside an address in the results opens "Sign or verify a message". It signs a text with that address's private key to prove control of the address, and verifies signatures for it. The key stays in the derivation worker and only the signature comes back; verification uses public data only, here or in the Inspector's [Verify message](#verify-message). After a restore, a signature proves control to a support desk, an heir's lawyer or a counterparty without moving funds, and one that verifies against the expected address confirms that the restore gave the right wallet.

Each coin offers the formats its wallets use; the first is the default.

| Coin and address type                                                                       | Formats                                                                                                       |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Bitcoin Legacy P2PKH                                                                        | [BIP-322](#bip322-generic-signed-messages) full; compact P2PKH ([BIP137](#bip137-compact-message-signatures)) |
| Bitcoin Nested SegWit / Native SegWit / Taproot                                             | BIP-322 full · P2SH-P2WPKH / BIP-322 simple · P2WPKH / BIP-322 simple · P2TR                                  |
| Dash Core, legacy mobile, CoinJoin                                                          | Dash Core compact P2PKH                                                                                       |
| Litecoin legacy, nested, native                                                             | Litecoin compact (Core, BIP137)                                                                               |
| Dogecoin, Bitcoin Cash, Zcash t1                                                            | compact P2PKH of each coin                                                                                    |
| Ethereum (every EVM network), Ethereum Classic, Avalanche C-Chain, BNB Smart Chain, Polygon | `personal_sign` ([EIP-191](#eip-191-signed-data))                                                             |
| Tron                                                                                        | `signMessageV2` ([TIP-191](#tip-191-tron-signed-messages))                                                    |
| Solana                                                                                      | raw-bytes `signMessage`; off-chain message, solana-sdk/CLI v0                                                 |
| Stellar                                                                                     | [SEP-53](#sep-53-stellar-message-signing) signed message                                                      |
| NEAR                                                                                        | [NEP-413](#nep-413-near-message-signing) `signMessage`                                                        |
| TON                                                                                         | TON Connect `signData`, text or binary                                                                        |
| Cosmos; Injective                                                                           | [ADR-036](#adr-036-cosmos-arbitrary-message-signing); Injective ADR-036 or EIP-191                            |
| Hedera                                                                                      | `hedera_signMessage` ([HIP-820](#hip-820-hedera-message-signing)), Ed25519 or ECDSA                           |
| Cardano                                                                                     | [CIP-30](#cip-8-and-cip-30-cardano-message-signing) `signData` (CIP-8 COSE_Sign1)                             |

BIP-322 signatures are built with btcutil's BIP-322 code and verified against the address before they are shown; full signatures start with `ful`, simple ones with `smp`. Solana's off-chain message is the version 0 that solana-sdk and the Solana CLI's `sign-offchain-message` write; the version 0 of Anza's specification adds an application domain and the signers, and the specification recommends version 1, so a wallet that follows it will not verify this signature. A message is at most 64 KiB of UTF-8 text, signed exactly as typed.

A signature binds the exact message, and a message can be worded to look like something else, so sign only text you have read in full. It proves control at the time of signing, not that the funds are still there. A compact Bitcoin signature is also valid for the Bitcoin Cash address of the same key, and a verifier that expects another format, such as legacy compact instead of BIP322, may refuse a signature. The Dash Community Edition offers the Dash compact format only.

<a id="deriver-message-signing-open"></a>

#### Sign or verify a message (row button)

The pen button beside an address, labelled "Sign or verify a message with this address". It appears only where the coin and type have a signing format, and opens the dialog for that row's address and path.

<a id="deriver-message-signer-context"></a>

<a id="deriver-message-signer-format-select"></a>

<a id="deriver-message-signer-notes"></a>

#### Address, Derivation path, Format and its notes

The dialog's top lines give the signing address, its path and the format with its standard, such as "Bitcoin BIP-322 simple · P2WPKH"; check that the address is the one the verifier expects. Signature format offers the choices where there are several: Bitcoin legacy (BIP-322 full or BIP137), Solana (raw or off-chain), TON (text or binary), Injective (ADR-036 or EIP-191); pick what the verifier expects. Notes say who verifies the format and what else the signature is valid for: BIP-322 is the current Bitcoin standard and BIP137 serves software without it, Litecoin Core verifies only `L…` addresses, and Zcash signs transparent addresses only.

<a id="deriver-message-signer-message"></a>

<a id="deriver-message-signer-inputs"></a>

#### Message and format inputs

The exact text, up to 64 KiB of UTF-8; spaces and line breaks are signed as entered, so the verifier must use the identical text. For TON's binary format the field takes bytes in hex, as its label then says. Some standards sign extra fields with it: NEAR's Recipient, Nonce (32 random bytes, filled in) and optional Callback URL, and TON's Domain and Timestamp (the current time, filled in). The verifier must use the same values.

<a id="deriver-message-signer-sign"></a>

<a id="deriver-message-signer-error"></a>

#### Sign message and signing errors

Sign message signs in the derivation worker and checks the signature against the address before showing it; meanwhile the button reads "Signing…". The key is wiped from the worker after use, as far as JavaScript allows. The error line says why signing was refused: an empty or too long message, text that is not well-formed, an input the standard refuses, a self-test that has not passed, or a signature that did not verify. It never repeats the message.

<a id="deriver-message-signature-output"></a>

<a id="deriver-message-signature-copy"></a>

<a id="deriver-message-signature-verification"></a>

#### Signature, Copy and local verification

The signature, labelled by format: Base64 for BIP-322, compact and Stellar SEP-53 signatures, a Base64 SignatureMap for Hedera, 0x hex (r, s, v) for EIP-191 and TIP-191, Base58 for Solana, JSON for NEAR, TON and ADR-036, COSE hex for Cardano. Copy puts it on the clipboard; it is public data meant for the verifier, but other programs can read the clipboard, so paste it promptly, with the exact message. The line "Verified locally against the selected address" and the format, such as "BIP-322 simple", confirms that this page's verifier accepts it; check it with the software that will verify it as well.

<a id="deriver-message-verification-signature"></a>

<a id="deriver-message-verification-verify"></a>

<a id="deriver-message-verification-result"></a>

#### Verify a signature

Paste a signature someone gave you for this address and the message above; compact signatures are recognised when pasted. Verify signature checks it in the selected format from public data alone, with no private key and no network, and answers "Valid for" or "Not valid for this address", with the format; a malformed signature is reported in the error line. A valid signature shows that the key signed the message, not who holds the key today. Make sure the signer used this format before you conclude that a signature is invalid.

<a id="deriver-message-signer-close"></a>

#### Close (message signer)

Closes the dialog. The message, signature and verification fields are cleared on closing or when another row is opened, so nothing of one address carries over to the next.

<a id="feature-multisig"></a>

### Multisig wallet from recovery phrases

A multisig wallet needs m of n cosigner keys to spend, so that no single key, device or person controls the funds. This panel, in the Deriver's Recover & Back Up mode, rebuilds such a wallet from its cosigners, for example after its coordinator software is gone: for each address the script and every cosigner's child public key (and, for a phrase cosigner, its child private key), and the wallet's watch-only descriptor. It does not sign. The descriptor imports as a watch-only wallet into wallets that read output descriptors, such as Bitcoin Core, and spending goes through a PSBT ([Inspect PSBT](#inspect-psbt)) and the cosigners' own wallets or devices.

Each address puts all cosigners' child keys at `branch/index`, in the key order, into `OP_m <keys> OP_n OP_CHECKMULTISIG` or a Tapscript `multi_a` leaf under [BIP341](#bip341-taproot)'s unspendable internal key; MuSig2 aggregates the sorted account keys into one key ([BIP327](#bip327-musig2)) whose [BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) node derives each address. A run takes 2 to 20 cosigners, at most 15 for P2SH (520-byte redeem script), and up to 1,000 addresses. See also [BIP67](#bip67-sorted-multisig-keys), [BIP48](#bip48-multi-script-multisig-hierarchy), [BIP87](#bip87-generic-multisig-hierarchy), [descriptors](#bip380-to-bip394-output-script-descriptors) (BIP386, BIP387, [BIP390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki)) and [DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses).

A backup needs more than the phrases. Spending needs m private keys, but finding the addresses needs all n public keys, the script type, the threshold, the derivation paths and the key order. Often m phrases survive while the other cosigners' extended public keys and the descriptor do not, and the addresses cannot be rebuilt. Keep the descriptor, which holds no private key, with every cosigner's backup. With fewer than m private keys left, the funds cannot be spent.

Every cosigner's phrase on one page undoes the protection while the page is open: enter extended public keys for the cosigners whose phrases need not be there, keep private keys hidden and work offline. Keys are derived in a worker and nothing is stored. A wrong key order or path gives other addresses without any error, so compare the first address with one you know. The Dash Community Edition offers Dash P2SH only.

<a id="deriver-multisig-show-lists"></a>

<a id="deriver-multisig-cosigners"></a>

<a id="deriver-multisig-passphrases"></a>

#### Cosigners and their passphrases

One cosigner per numbered line, 2 to 20: a BIP39 recovery phrase, or an account xpub or tpub, optionally written `[fingerprint/path]xpub…`. Other lines are refused by number, and so are two cosigners with the same account key, which would silently lower the real threshold. The passphrase list holds each phrase's optional passphrase on its line number; a passphrase beside an xpub or without a cosigner is refused. Show seed phrases reveals both lists, concealed at first because a line may be a complete phrase; xpubs are not secret but reveal the wallet's addresses.

<a id="deriver-multisig-scheme"></a>

#### Address type (Multisig)

Bitcoin P2WSH (`bc1q…`), the default, P2SH-P2WSH (`3…`), legacy P2SH (`3…`), Taproot `multi_a` (`bc1p…`, script path) or Taproot MuSig2 (`bc1p…`, key path, n-of-n), or Dash P2SH (a Core `7…` address and, from the same script hash, a Platform `dash1s…` address), the only type of the Dash Community Edition. The same keys give different addresses in each form, so choose the one the wallet used. MuSig2's descriptor standard, BIP390, is still a draft.

<a id="deriver-multisig-network"></a>

#### Network (Multisig)

Mainnet or Testnet. It sets the address prefixes, the key versions accepted for cosigners (xpub or tpub) and the coin type of the cosigner paths: `1'` on testnet instead of `0'` for Bitcoin or `5'` for Dash.

<a id="deriver-multisig-required"></a>

#### Signatures required

The threshold m: how many cosigners must sign to spend, from 1 to the number of cosigners. It is part of the script, so a wrong value gives other addresses. For Taproot MuSig2 it is fixed to the number of cosigners, because every participant signs the one aggregate key.

<a id="deriver-multisig-path"></a>

<a id="deriver-multisig-account"></a>

#### Cosigner path and account

The path on which each phrase derives its account key, offered per address type: Dash Core signer `m/44'/5'/account'` or Purpose48 `m/48'/5'/account'/0'`; for Bitcoin BIP48 `m/48'/0'/account'/2'` (P2WSH), `…/1'` (P2SH-P2WSH), Trezor legacy `…/0'` and Electrum legacy `m/45'/0` (P2SH); for Taproot the proposed BIP48 `…/3'` or BIP87 `m/87'/0'/account'`. The account number, from 0 to 2,147,483,647 and usually 0, applies to every phrase cosigner. An extended public key already is an account key and ignores both.

<a id="deriver-multisig-order"></a>

#### Key order (Multisig)

"Sorted (BIP67, sortedmulti)" orders the child keys by their bytes, as descriptor wallets do; "As entered (createmultisig)" keeps the order of the cosigner lines, as Dash Core's and Bitcoin Core's createmultisig and addmultisigaddress do. The order changes every address. Taproot `multi_a` sorts the x-only keys; MuSig2 always sorts before aggregation. Check the order against the wallet that made the multisig before you trust an address.

<a id="deriver-multisig-branch"></a>

<a id="deriver-multisig-start"></a>

<a id="deriver-multisig-count"></a>

#### Addresses, start index and number (Multisig)

Addresses picks Receive (branch 0) or Change (branch 1) of every cosigner's account; each address uses all cosigners' child keys at `branch/index` (see [Receive and change addresses](#receive-and-change-addresses)). Start index is the first address index, from 0 to 2,147,483,647, and Number of addresses how many follow, from 1 to 1,000 (default 20); the range must end at or before index 2^31 − 1, BIP32's last non-hardened index. Each address derives one child key per cosigner, so many addresses with many cosigners take longer.

<a id="deriver-multisig-run"></a>

<a id="deriver-multisig-status"></a>

#### Build multisig wallet and its status

Build multisig wallet works in the derivation worker; cosigner phrases become seeds only for this request and are wiped afterwards. Any edit revokes the shown result, so the addresses on screen always belong to the fields above. The worker builds 50 addresses at a time. While it works, the status line counts the addresses built and shows the time elapsed and the time left, such as "Building the multisig wallet · 150 of 1000 addresses · 3 s elapsed · about 17 s left"; Cancel beside the button stops the build before its next 50 and keeps nothing of it ("Build cancelled."). The status line then shows the wallet's title and number of addresses, such as "Bitcoin P2WSH multisig · 2 of 3: 20 addresses.", or the reason for a refusal, such as a repeated cosigner or too many keys for P2SH. A failed copy is reported there, a successful one on its button.

<a id="deriver-multisig-advanced"></a>

<a id="deriver-multisig-show-private-keys"></a>

#### Simple, Advanced and private keys (Multisig)

The page's one [Simple and Advanced](#simple-and-advanced) switch: Advanced adds the script in hex, the public keys in script order (for MuSig2, the address's aggregate key) and each cosigner's child path. Show private keys reveals the child private keys of phrase cosigners in WIF and, in Advanced mode, as raw 32-byte hex. Cosigners given as extended public keys have none here, and MuSig2 shows none, since each participant signs with its account key in a MuSig2 session.

<a id="deriver-multisig-summary"></a>

<a id="deriver-multisig-results"></a>

<a id="deriver-multisig-notices"></a>

#### Multisig summary, addresses and notices

The summary gives the signatures required ("2 of 3"), the key order, the watch-only descriptor with its checksum (such as `wsh(sortedmulti(2,…/0/*,…))#…`), which imports into a watch-only wallet or the Discovery Scanner, and each cosigner's account key with its key origin where known. Each "Address #n" entry shows the address (for Dash, the Core and the Platform form) and each cosigner's child public key with what it can show, or for MuSig2 each cosigner's participant key, since its addresses derive from the aggregate key; compare the first addresses with the original wallet before trusting the rest. The notices repeat that every phrase in one place undoes multisig's protection, and either that the key order changes the address or that MuSig2 is n-of-n, looks like a single-key Taproot address and has a draft descriptor standard few wallets sign with.

<a id="deriver-release-passport"></a>

### Release passport (Deriver)

The "Release passport" at the end of the page says which build is running and whether its self-tests passed; compare its version, edition, profile and fingerprint with the release you meant to download. The full self-test's results and the licences each fold into a line of their own. The Dash Community Edition shows the same passport for its build, with Dash's coins and features and the credit of the Dash mark.

<a id="deriver-passport-self-test-status"></a>

#### Self-test badge

"Self-test running…" next to the title while the startup checks run, then passed or failed. Generation, derivation, signing and backup actions stay disabled until known public test vectors pass. If it fails, do not use this copy of the tool.

<a id="deriver-passport-version"></a>

<a id="deriver-passport-edition"></a>

#### Version, edition and build profile

The release version and date of the source this page was built from (unreleased sources show the version they would carry), to compare with the release notes of the download. Then the edition name (Multi-Chain Wallet Tools or Dash Community Edition) and the build profile id (`multi-chain` or `dash-community`), which decides the coins and features a build may contain.

<a id="deriver-passport-runtime"></a>

<a id="deriver-passport-mhfe-runtime"></a>

#### Derivation runtime and MHFE fast mode

Key derivation runs in a dedicated Web Worker, a separate thread of the page that holds seeds and keys only while it works; the page's other parts receive results, not seeds. MHFE fast mode says whether MHFE runs its Argon2 lanes in parallel: "Active · n threads" in the executable version, "Inactive · 1 thread · use the executable version" in the HTML file, or "Not active · not in this build" without [MHFE](#mhfe-encrypted-backup).

<a id="deriver-passport-coins"></a>

#### Included coins and features

The coins and features the build contains, or "profile default" for a standard release. A custom build lists exactly its selection, which explains a feature missing from the page.

<a id="deriver-passport-randomness"></a>

#### Randomness & seed

The randomness source (Web Crypto `getRandomValues`), the seed derivation (PBKDF2-HMAC-SHA512 with 2048 rounds), the normalization of phrase and passphrase (the page's own NFKD tables, of the Unicode version shown) and the 2048-word BIP39 English wordlist, each read from the code that uses it. A startup health check draws twice from the source: the draws must differ, and neither may be one repeated byte or contain 8 zero bytes in a row. It catches a missing, constant or partly filled source but cannot prove that a source is unpredictable; a failure reads "Failed: Web Crypto randomness health".

<a id="deriver-passport-key-trees"></a>

<a id="deriver-passport-crypto-libraries"></a>

#### Key trees and crypto libraries

Key trees lists the build's key-derivation schemes with their curves, as far as its coins need them: BIP32 · secp256k1, SLIP-10 · Ed25519, ZIP-32 · Sapling (Jubjub), ZIP-32 · Orchard (Pallas) and CIP-1852 · BIP32-Ed25519 (see [Elliptic curves](#elliptic-curves)). Crypto libraries names the main cryptographic libraries with their versions, such as noble-curves and noble-hashes, scure-bip32 and bip39, noble-ciphers and the Orchard WebAssembly modules, read from the passport's dependency list at build time so that the two agree.

<a id="deriver-passport-fingerprint"></a>

#### Source and build fingerprint

A SHA-256 over the source tree the page was built from (the build configuration, `apps`, `packages`, `test` and `tooling`), the same for both editions of one source. It is not the HTML file's checksum, which the release lists in `SHA256SUMS`.

<a id="deriver-passport-self-test"></a>

<a id="deriver-passport-self-test-failure"></a>

#### Self-test and failed checks

The Self-test cell gives the startup self-test's result, number of checks and time, such as "191 passed · 1.7 s", then "Full: not run" or "Full: running…". The startup self-test covers the randomness check, BIP39 vectors, the backup methods and the derivation worker's vectors; [SELF_TESTS.md](SELF_TESTS.md) lists every check. A failed check, at startup, in the full self-test or in a backup method's own self-test, shows in red in the cell and under the grid as "Failed:" and its name, such as "Failed: Solana Ledger · m/44'/501'/i'". The page then closes its controls; do not use this copy.

<a id="deriver-passport-full-self-test"></a>

<a id="deriver-passport-full-results"></a>

#### Full self-test

Run the full self-test repeats the startup checks with the slower vectors of the build's features, then its backup methods' self-tests, on public test data only, and waits while another long operation runs. The line below gives the summary, such as "Every check passed: 290 checks in 9.0 s", or names the failed check. The folded line "Full self-test results (n)", or "(n passed, 1 failed)", holds a table of every check with its mark, details and time; a failed check is the last row, in red, and the table opens by itself.

<a id="deriver-passport-notes"></a>

#### Passport notes

The folded line "MIT licence · third-party licences" holds the embedded dependency versions and licences, the upstream attributions, the project licence and the release's checksum file name, noting that the checksum detects transfer corruption only and that build-provenance attestations link release bytes to tagged source.

<a id="feature-silent-payments"></a>

### Silent Payments

A [BIP352](#bip352-silent-payments) Silent Payment address is one reusable Bitcoin address, `sp1…` (`tsp1…` on testnet and signet), from which each payer's wallet makes a new Taproot output that only you can find and spend. Outsiders cannot link these outputs to the address or to each other, and the payer needs no interaction with you.

"Show Silent Payments · BIP352", offered only while Bitcoin is the coin, adds a tab of that name with its own panel. It derives the scan key at `m/352'/0'/a'/1'/0` and the spend key at `m/352'/0'/a'/0'/0` from the BIP39 seed (coin type `1'` on testnet and signet) and returns public data only; the private keys stay in its worker. It does not scan the blockchain and cannot: that takes a wallet that reads every eligible transaction with the scan private key, which sees every incoming payment but cannot spend it. The public keys are not addresses and there is no address list to pre-generate, so a block explorer will not find the balance.

The phrase restores the keys and the address, not the payments. A restoring wallet must scan every eligible transaction since the wallet's first use and finds labelled payments only for the labels it scans for, so note the start date and the labels you published. Restored into a wallet without BIP352 receiving, the phrase looks empty. Turn the option on only if your Bitcoin wallet supports BIP352, to check its address or to publish one. The Dash Community Edition has no Silent Payments; the Multi-Chain Edition's [BIP85 child wallet](#bip85-child-seeds) offers the same tab.

<a id="deriver-sp-network"></a>

<a id="deriver-sp-account"></a>

#### Silent Payments network and account

Mainnet uses coin type `0'` in the scan and spend paths and the prefix `sp`; Testnet / Signet uses `1'` and `tsp`, for coins of no value. The choice is separate from the main Network field. The account `a` of the scan path `m/352'/0'/a'/1'/0` and the spend path `m/352'/0'/a'/0'/0` starts at 0, and each account gives an independent reusable address; wallets that support BIP352 normally use account 0, so use another only if yours does.

<a id="deriver-sp-labels"></a>

#### Receive labels

Optional label numbers from 1 upward, separated by commas, at most 200, such as "1, 2, 3". Each gives another reusable address that a BIP352 scanner recognises as yours while telling payers apart. Leave the field blank for the base address alone. Label 0 is reserved for change. A label tells payers apart, such as 1 for one person and 2 for a web shop. The change address of label 0 is shown apart under the results and is never given out as an address to pay.

<a id="deriver-sp-results"></a>

#### Silent Payments results

After Derive Silent Payment info: the base address and one per label, the change address (label 0) with a warning not to publish it, and the scan and spend paths with their public keys. The spend public key is privacy-sensitive and hidden until revealed. Share only the `sp1…` addresses to be paid.

<a id="feature-wallet-matcher"></a>

### Wallet Matcher

The Wallet Matcher, in the Deriver's Recover & Back Up mode, finds which of several candidate BIP39 phrases, each with its passphrase, produced an address you know, and on which path. It is a recovery method, not a backup format: it shows which phrase and path belong to an address before you rely on them. Typical cases are old paper backups and one known address, a restored wallet that looks empty because its software used another path, a [BIP85](#bip85-child-seeds) child whose index was not written down, and a phrase restored from [shares](#shamir-secret-sharing) or an [encrypted container](#mhfe-encrypted-backup) that should be confirmed before funds move.

For each line the page makes the seed of phrase and passphrase (for Cardano's Icarus variants, their own CIP-3 root), derives the receive addresses, and the change addresses when asked, of every compatible path of the coin over the account and index ranges, and compares each with every known address. A match reports the line, the wallet structure (named like the derivation tabs), the account, branch and index, and the full [derivation path](#derivation-path). Workers in the page run the search, and nothing leaves it. A run takes at most 100 phrases (65,536 characters), 1,000 known addresses, 21 accounts and 5,000 indices per branch.

All candidates sit in one page, so a compromised computer would see them all; work offline. The Matcher guesses no passphrases or missing words. "No match" can mean an account or index outside the ranges, a wrong passphrase or the wrong coin, so widen one thing at a time. For public keys or balance lookups, use the Discovery Scanner's [Seed phrase search](#seed-phrase-search) or [Public key search](#public-key-search), which query public providers; for an identity by its Identity ID or DPNS name, use the Scanner's proof-verified search.

<a id="deriver-matcher-show-lists"></a>

<a id="deriver-matcher-phrases"></a>

<a id="deriver-matcher-passphrases"></a>

#### Phrases and passphrases (Matcher)

One English BIP39 phrase per numbered line, at most 100, each checked when its seed is made, so a wrong word or checksum is reported for its line. A phrase [linked](#linked-phrase-from-generate--derive) from Generate & Derive replaces the list, with its passphrase. Each optional passphrase goes on its phrase's line number (line 3 belongs to phrase 3); one without a phrase is refused, and two passphrases need the phrase entered twice. Show seed phrases reveals both lists, concealed at first because together they hold every candidate secret.

<a id="deriver-matcher-addresses"></a>

#### Known payment address

The addresses to look for, one per numbered line, at most 1,000 of up to 512 characters, each recognised by its form for the selected coin and network; the list holds public addresses only and is never concealed. Builds with Dash also take the 40-character HASH160 of a Dash Identity's MASTER authentication public key and search the identity funding addresses, and the field's label names it while Dash is the coin or every coin is searched; finding an Identity from its Identity ID or DPNS name needs the proof-verified Discovery Scanner. A Zcash unified address is split into its receivers, each searched on its own and each found its own match: an Orchard or Sapling receiver at any diversifier index of the searched accounts, a transparent one among the receive addresses of the range. A shielded match's private keys are its account's viewing keys and Sapling spending key, which spends from every Sapling address of the account; no Orchard spending key is shown. Cardano base, enterprise and stake addresses are matched with the keys of their role, and a base address is found only when its stake key belongs to the same wallet. USDT and USDC have no addresses of their own: the search compares the addresses of their networks' coins, and a note under the fields says so while one is chosen.

<a id="deriver-matcher-coin"></a>

#### Coin (Matcher)

Every compatible path of this coin is searched, such as Bitcoin's Legacy, Nested SegWit, Native SegWit and Taproot accounts, or Dash Core, CoinJoin, Identity funding and Platform. The Dash Community Edition searches Dash only. "Search every supported coin and derivation profile" overrides this choice.

USDT (Tether) and USDC are on the list too. A token has no addresses of its own ([tokens and coins](#tokens-and-coins)), so choosing one searches the addresses of its networks' coins, and the note under the fields names them. A 0x address is searched once for each coin whose tabs give it (Ethereum, Avalanche's C-Chain, BNB Smart Chain, Polygon and, for USDC, Hedera's ECDSA keys), so one address can give several matches with the same path; a T… address is searched under Tron, and so on. Each match names the token, its networks on that coin and the coin's derivation type, such as "USDC on Ethereum, Arbitrum One, OP Mainnet, Base · Ethereum EOA · BIP44". USDC on Injective is found by the account's inj1… address. An address that none of the token's networks uses is refused with its line number.

<a id="deriver-matcher-network"></a>

#### Network (Matcher)

Mainnet or Testnet. It sets the address prefixes and, for most coins, the coin type in the path (usually `1'` on testnet), so an address is never found on the other network's paths. Choose the network of the known addresses.

<a id="deriver-matcher-account-start"></a>

<a id="deriver-matcher-account-end"></a>

#### Account range (Matcher)

Account start and Account finish give an inclusive range from 0 to 2,147,483,647 of at most 21 accounts per run: the finish may not be below the start or more than 20 above it. Most wallets use account 0 only, and a wallet with several numbers them 0, 1, 2 and so on. Every account multiplies the work, so start with account 0 and widen only when nothing matches.

<a id="deriver-matcher-index-start"></a>

<a id="deriver-matcher-index-count"></a>

#### Index range (Matcher)

Index start is the first address index searched in each branch, from 0 to 2,147,483,647; leave it at 0 unless the wallet used many addresses or a previous search covered the lower indices. Indices per branch sets how many consecutive indices each branch of each account derives, from 1 to 5,000 (default 120). The time grows with phrases × accounts × paths × branches × this number.

<a id="deriver-matcher-search-change"></a>

<a id="deriver-matcher-force-all"></a>

#### Search change addresses and every coin

Search change addresses adds each account's change branch where the coin has one, for Dash including Dash Core, CoinJoin and Platform; turn it on when the known address could be a change address made when a wallet sent funds. Search every supported coin and derivation profile searches every coin and profile of the build, change branches included, instead of the selected coin's paths: for an address whose coin or wallet you do not know. It is much slower.

<a id="deriver-matcher-run"></a>

<a id="deriver-matcher-cancel"></a>

<a id="deriver-matcher-status"></a>

#### Find wallet matches, Cancel and status

Find wallet matches starts the search, with progress shown as "Checking n/N addresses", "Preparing n/N seed phrases" and "Scanning n/N wallet structures"; an edit of any field stops it, so a result always belongs to the fields shown. Cancel says "Search cancelled." and shows no result at all, so a stopped search cannot pass for one without matches. A finished search reports "n matches found.", an error such as a phrase line with a wrong checksum or a passphrase line without a phrase, or that no supplied address was found in the selected ranges.

<a id="deriver-matcher-results"></a>

#### Matcher results

One row per match: Seed (the phrase's line), Known target (the address, or the receiver of a unified address, that was found), Wallet structure and Path. For USDT or USDC, Wallet structure names the token and its networks on that address before the coin's derivation type. "Copy public matches" and "Save public matches" export the table as TSV without any secret. "Show private keys" derives each matched path's private fields again into a "Matched private keys" column, the main private key in Simple mode and every private field in Advanced, which "Copy private matches" and "Save private matches" export. When the match is one of several keys at one index, such as a Dash identity funding key or an identity key, Wallet structure ends with that key's role and Path gives the key's own path. Simple mode shows and exports that key alone; Advanced mode adds the index's other keys after it, each field and column named by its key's role, with the key's path. For a Zcash shielded match these are the account's viewing keys and Sapling spending key; no Orchard spending key is shown.

<a id="scanner-overview"></a>

## Discovery Scanner

The Wallet Discovery Scanner derives a wallet's addresses from a BIP39 phrase, a batch of phrases or public keys and asks public blockchain services which hold a balance or were used. It never signs or sends a transaction; it reports addresses, paths and balances for you to recover with a standard wallet. The Multi-Chain Edition scans Bitcoin, Dash, the EVM networks, Cardano and the account networks under [Coins and networks](#coins-and-networks), the Dash Community Edition Dash only. A build may omit the phrase search, the public-key search or custom paths, which come only with the phrase search. Unlike the Key Derivation tool, the Scanner uses the network ([what it sends](#what-stays-local-and-what-the-scanner-sends)).

**⚠ Use a trusted computer. A recovery phrase controls the funds. Verify every address and path the Scanner finds, then move the funds with a trusted standard wallet.**

<a id="feature-custom-paths"></a>

### Custom derivation path

**Custom derivation path** checks one path of your own, for a wallet that uses a path no standard covers, besides the coin's standard profiles. It is offered for Bitcoin, Dash and the EVM networks, but not in the [search across selected coins](#search-across-selected-coins). A mistyped path finds nothing, and an empty result covers only that one path. The Key Derivation tool takes no custom paths, so it cannot open a finding made here.

<a id="scanner-custom-path-range"></a>

#### Scan range and account fields

**Scan range** repeats the path over several accounts. It needs a path `m/purpose'/coin'/account'/…/{index}` with purpose 44', 49', 84' or 86', shown as **Purpose** and **Coin type** (fixed), **Account · hardened**, **Finish account · inclusive** (0 to 2,147,483,647) and **Receive 0 / Change 1**; **Finish path (inclusive)** shows the last path. Both paths stay editable but may differ only in the account, and each account gets its own minimum plus a 20-address margin.

<a id="scanner-custom-path-template"></a>

#### Custom path template

An absolute path of at most 10 levels with exactly one `{index}` segment, which may be hardened as `{index}'`; every other segment is a number up to 2,147,483,647, optionally hardened. It starts as the coin's first standard path: `m/44'/0'/0'/0/{index}` for Bitcoin, `m/44'/5'/0'/0/{index}` for Dash (coin type 1 on testnet), `m/44'/60'/0'/0/{index}` for Ethereum.

<a id="scanner-custom-path-format"></a>

#### Address format (custom path)

The address made from each key: Legacy P2PKH, Nested SegWit P2SH-P2WPKH, Native SegWit P2WPKH or Taproot BIP86 P2TR for Bitcoin, Dash Core P2PKH for Dash, the [EIP-55](#eip-55-checksummed-ethereum-addresses) EOA address for an EVM network. Pick the type the wallet showed.

<a id="scanner-custom-path-count"></a>

#### Minimum addresses (custom path)

How many indexes are checked at least, 100 by default; a used address near the end extends the scan by the [gap limit](#gap-limit-and-large-scans). The minimum plus the range margin must fit in the 2,147,483,648 indexes of one BIP32 branch.

<a id="scanner-results"></a>

### Discovery map

One tab per coin, and in it one card per scanned phrase or key, each opening with **Wallet-wide located balances**. Dash results have tabs for **Dash Core · L1**, **Platform addresses**, **Platform identities** and **Orchard pool**, each showing "N funded" and any warning. An empty result covers only what was scanned, so read every incomplete check before concluding anything.

<a id="scanner-result-sections"></a>

#### Result sections and their states

Each section shows what it scanned, its metrics, its proof and source, and a state: **complete** when every lookup answered; **partial** when some failed or a gap was cut short, so more may exist; **failed** when it could give no authoritative answer; **skipped** when it was not selected.

<a id="scanner-finding-fields"></a>

#### Finding cards

A finding shows the address or identity, the balance and a **Copy** button, with the derivation path, branch and index, transaction counts, lifetime received and sent, first and last seen, and the public-key hash; Orchard notes add the pool position, direction, value and spend state. The live list shown during a scan gives way to the final summary.

<a id="scanner-export"></a>

#### Export (Scanner)

Saves all results as one report, built locally. **JSON** has format `wallet-discovery-report`, version 1, `containsSecrets: false`, and every section, metric, finding and history summary. **CSV** has a row per finding or empty section (wallet label, coin, network, section, state, resource, balance in atomic units and as text, history, path, branch, index, warnings, proof) and starts with a byte-order mark; its atomic amounts are exact integers for programs, and a spreadsheet keeps only 15 significant digits of them, so use XLSX there. **XLSX** has a **Summary** sheet with a row per section and its metrics, and a **Resources** sheet with a row per finding. Before saving, the page checks that no phrase, passphrase, seed, private, spending or viewing key, or Demeter key is in the report. File names carry the time, as in `wallet-discovery-report-<time>.csv`.

<a id="scanner-handoff"></a>

#### Recommended recovery path

The report cannot move funds. Install the network's standard wallet from its official source on a clean device, restore it from the original phrase or backup (a public-key build says "original wallet backup"), confirm the listed paths, and move the funds to a newly generated wallet.

<a id="feature-watch-only-discovery"></a>

### Public key search

The **Public keys** tab ("Limited watch-only search") scans from a public key, an account or branch xpub, a descriptor or a Dash Orchard viewing key, for Bitcoin, Dash and the EVM networks (Dash only in the Dash Community Edition). It refuses phrase- or key-like input, so it checks a wallet or a cosigner's account without a phrase. It reaches only what the key derives: an account xpub its receive and change chains, a branch xpub its chain, a public key its own addresses. Other hardened accounts need the private parent ([hardened derivation](#hardened-and-normal-derivation)), and a Bitcoin wallet's Legacy, SegWit and Taproot accounts each have their own xpub. The [seed phrase search](#seed-phrase-search) reaches further.

<a id="scanner-public-keys"></a>

#### Public key or batch

One key per line, coin detected locally. Bitcoin: `xpub`, `ypub`, `zpub` or testnet forms ([SLIP-132](#slip-132-extended-key-version-bytes)), a bare xpub tried as candidate account formats, or a checksummed descriptor with key origin such as `wpkh([fingerprint/84'/0'/0']xpub…/0/*)` ([BIP380](#bip380-to-bip394-output-script-descriptors)). Dash: an account or Platform xpub, a checksummed public Dash Core `pkh(…/0/*)` or `/1/*` descriptor (BIP44, legacy mobile or DIP9 CoinJoin origin), an identity public key, or an Orchard full, incoming or (prefixed) outgoing viewing key. EVM networks: a public key or an account, branch or address-level xpub.

Prefixes settle ambiguous lines: `bitcoin-xpub:`, `ethereum-xpub:`, `dash-core-xpub:`, `dash-descriptor:`, `dash-legacy-xpub:` (legacy mobile account or branch xpubs), `dash-coinjoin-xpub:`, `dash-platform-xpub:`, `identity:`, `public-key:`, `orchard-fvk:`, `orchard-ivk:`, `orchard-ovk:`. Root xpubs, which sit above the hardened levels, and private descriptors are refused.

<a id="scanner-watch-only-detection"></a>

#### Detected keys

Shows, before any request, how each line was read (coin and key kind) or why it was refused. A line that fits several coins is listed as a candidate; an explicit prefix picks one.

### Recovery source

Fields shared by the [Recovery phrase](#seed-phrase-search) and [Public keys](#public-key-search) tabs.

<a id="scanner-coin"></a>

#### Coin (Scanner)

The coin whose wallets are derived, in the Multi-Chain Edition; the Dash Community Edition has no Coin field and scans [Dash](#dash). EVM and account networks are grouped apart. The **Public keys** tab offers only Bitcoin, Dash and the EVM networks.

<a id="scanner-network"></a>

#### Network (Scanner)

Mainnet or Testnet. Testnet exists only for Bitcoin, Dash and Ethereum (Sepolia); for other coins it is disabled and the scan runs on mainnet. The network sets the address format and the coin type of Dash and Bitcoin paths (1 on testnet). On the **Public keys** tab, a key that encodes its network (an xpub or tpub, a SLIP-132 key, a Bitcoin or Dash descriptor, a viewing bundle) is scanned on that network; the field decides only for keys that encode none.

<a id="scanner-account"></a>

#### Account (Scanner)

The first account number `a`, default 0, at the hardened account level of standard paths such as `m/44'/0'/a'/…`. Layouts with accounts at the address level, such as Ledger Live's `m/44'/60'/i'/0/0`, start counting at `a`. See [derivation paths](#derivation-path).

<a id="scanner-reveal-input"></a>

#### Show input (Scanner)

The phrase and passphrase fields are masked against passers-by and screen recordings. **Show input** reveals the text and **Hide input** masks it again; the values do not change. The **Public key or batch** field is never masked and has no such button: an extended public key or a viewing key pasted there shows the wallet's addresses or notes to anyone who can read the screen.

<a id="scanner-clear-input-on-start"></a>

#### Clear input fields when scanning starts

Empties the phrase, passphrase, candidate list and public-key fields as a scan starts; the vault keeps what the scan needs. A second scan then needs the input again, so leave it off to rescan with other settings.

<a id="scanner-release-passport"></a>

### Release passport (Scanner)

Identifies the build; the [Deriver's passport](#release-passport-deriver) explains its rows. The Scanner adds the isolation check of the Secret Vault and Network Worker, and scanning stays disabled until the derivation and secret-egress self-tests pass; [SELF_TESTS.md](SELF_TESTS.md) lists the checks.

<a id="scanner-passport-full-self-test"></a>

<a id="scanner-passport-full-results"></a>

#### Full self-test (Scanner)

Run the full self-test runs the startup checks again inside the Secret Vault, on public test data only: the derivation vectors of the build's coins, the candidate lists, the public-input guard, the vault's isolation, the secret-egress canaries and the Network Worker's answer. The Scanner has no slower checks, and a note under the results says so. A scan cannot start while it runs, and the button waits while a scan runs. The line below gives the summary, such as "Every check passed: n checks in t ms", or names the failed check, and the Self-test cell's "Full:" line shows the result. A failure closes scanning, as a failed startup does. The folded line "Full self-test results (n)" holds a table of every check; a failed check is the last row, in red, and the table then opens by itself.

### Running a scan

Controls at the end of the Scan coverage panel.

<a id="scanner-large-scan-warning"></a>

#### Large scan confirmation

Above 1,000 estimated provider lookups, of a phrase scan or a public-key scan alike, the page shows the count and asks you to tick **I understand, start anyway**: at this volume public services may slow or block your IP address, and results may be incomplete. The time estimate assumes about one second per lookup.

<a id="scanner-start"></a>

#### Scan holdings

Starts the scan with the current settings; the label names the coin, as in **Scan Dash holdings**. It stays disabled until the startup self-test passes. Progress shows below it, and findings in the result list.

<a id="scanner-cancel"></a>

#### Cancel (Scanner)

As its tooltip says, it "Stops after the current batch finishes", because a batch already sent may still answer. Results found so far stay. A section that Cancel or a provider's failure stopped keeps the addresses it had checked, says **Cancelled** or **Stopped** and marks its amounts "observed so far"; the wallet's total is then unavailable.

<a id="scanner-clear"></a>

#### Clear all (Scanner)

**Clear all**, in the top bar, is disabled while a scan runs; press **Cancel** first. It empties the phrase, passphrase, public-key and API key fields, and removes any candidate list, the results and prepared exports; a line under the workflow steps says the page was cleared. The browser cannot guarantee that its memory is erased, so close the page when you are done.

<a id="scanner-progress"></a>

#### Status and progress (Scanner)

The bar counts finished scans ("Completed 1 of 3 scans"), and a row per phrase or key gives each active section's message, such as identity indexes checked, the empty gap so far and the seconds elapsed. Errors show in the red box above; a status line says what the page is doing.

<a id="scanner-scan-coverage"></a>

### Scan coverage

The second panel sets what is checked and how far: component boxes for Dash, the coin's own path profiles otherwise, and an optional custom derivation path with its range. Each Dash part has its own box and its own help, and a part left unticked is not scanned; the path profiles of any other coin are all scanned, and one **?** describes them. Its estimate counts the minimum address batches, each custom path's own batches, the 20-address gaps after used addresses, the identity proof calls (from the empty-gap limit, where a scan that finds none stops, to the maximum attempts) and the parallel requests, and changes with every box and with the custom path's range.

<a id="scanner-dash-core"></a>

#### Dash Core (L1)

The BIP44 receive and change chains of standard Dash wallets, `m/44'/5'/a'/0/i` and `…/1/i` (coin type 1 on testnet), as far as the [Core minimums](#receive-and-change-minimums) set. A standard HD Dash wallet keeps its coins here, so leave the box ticked unless the wallet is known to use other paths. The vault derives the addresses, and DashScan receives them in batches of up to 100. See [Core BIP44](#dash-core-bip44).

<a id="scanner-platform-addresses"></a>

#### Platform addresses

[DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses) and [DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses) payment addresses on the receive chain `m/9'/5'/17'/a'/0'/i` and the change chain `…/1'/i`, with balances proved by DAPI evonodes and history from Platform Explorer. **Platform minimum per receive/change chain** (`platform-address-count`, default 100) sets each chain's minimum. A wallet that never used Dash Platform has nothing here; untick the box to save the proof requests.

<a id="scanner-platform-identities"></a>

#### Platform identities

Identities registered with keys of this phrase ([DIP13](#dip13-identities-in-hd-wallets)). For each identity index the vault derives the first authentication key, `m/9'/5'/5'/0'/0'/identity_index'/key_index'`, sends only its HASH160 and asks DAPI, with a proof, for an identity that holds it. The scan starts at **Identity start index** (default 0), stops after **Identity empty-gap limit** (default 20) indexes in a row without an identity, and checks at most **Identity maximum attempts** (default 100).

<a id="scanner-orchard-pool"></a>

#### Orchard pool

Scans the whole Orchard shielded pool for notes of the account `m/32'/5'/a'` ([ZIP-32](#zip-32-shielded-hd-wallets)), 2,048 encrypted notes a page, which the vault decrypts with the account's viewing key. It stops after two empty answers in a row or at 4,096 pages. A full pool scan costs time and traffic however little the wallet holds, so untick it for a wallet that never held shielded Dash.

<a id="scanner-legacy-mobile"></a>

#### Legacy mobile Core (Scanner)

The chains `m/a'/0/i` and `m/a'/1/i` of older Dash Wallet for Android backups (DashSync legacy layout), each checked to **Legacy mobile per branch** (default 100). Wallets with non-HD random key pools are not covered and still need `wallet.dat` or exported private keys. Tick it only for a wallet restored from such a backup, since it adds two more chains of lookups. See [legacy mobile](#dash-legacy-mobile-core).

<a id="scanner-coinjoin"></a>

#### Dash Mobile CoinJoin (DIP9)

The CoinJoin chains of Dash mobile wallets ([DIP9](#dip9-feature-derivation-paths)), external `m/9'/5'/4'/a'/0/i` and internal `…/1/i`, as the path line under the boxes shows for the selected network and account. **CoinJoin external minimum** (default 100) and **CoinJoin internal minimum** (default 20) size them; at least one must be above 0. Tick it for a Dash mobile wallet that used CoinJoin mixing: the mixed coins sit on these chains, which the standard scan does not reach.

<a id="scanner-masternode-holdings"></a>

#### Masternode holdings

The path `m/9'/5'/3'/0'/i`, where DashSync-based software (DashSync's "provider funds", dashj's `MASTERNODE_HOLDINGS`) keeps the 1,000 DASH collateral of a masternode it registered; other software keeps it elsewhere. Owner, voting, operator and platform-node keys are masternode credentials that hold no funds, so they are not scanned. **Masternode holdings minimum** (default 100) sets the range. Tick it only for a wallet that registered a masternode.

<a id="scanner-identity-funding"></a>

#### Discovered identity funding details

For identities that the scan found, shows the Core asset-lock transaction that funded the registration and its inputs. **Registration funding keys to compare** (default 100) keys of `m/9'/5'/5'/1'/i` are compared with the lock's credit output to name the funding key. It needs **Platform identities** and adds one transaction lookup for each identity found, so leave it off unless you need to trace where an identity's credits came from.

<a id="scanner-coin-note"></a>

#### What a coin's scan covers

For a coin other than Dash, the "?" beside the **Scan coverage** heading says what a phrase scan of the chosen coin checks: its path profiles (the BIP44, BIP49, BIP84 and BIP86 families for Bitcoin; the standard MetaMask path, Ledger Live accounts and the legacy Ledger/MEW path for EVM networks), the 20-address gap, what is left out (other tokens, contract wallets, staking, history where not read) and which providers receive the addresses. Dash has its component boxes instead, each with its own "?".

<a id="scanner-stablecoins"></a>

#### USDT and USDC in a scan

In builds with USDT or USDC, mainnet scans also read each checked address's token balance: seed and public-key scans on EVM networks (BNB Chain with Binance's copies, which the section's note names as such), seed scans on Tron, Solana, NEAR, TON, Hedera, Stellar, the XRP Ledger and Injective. The network's own provider ([as in the Viewer](#stablecoin-address-viewer)) answers the Network Worker's `token.balances` request, one more request per address batch (per address where read singly), counted in the estimate. History is not read.

An address with the token, or with its token account, trust line, association or storage registration, counts as used for the [gap limit](#gap-limit-and-large-scans), so a wallet that only received stablecoins is scanned past its first addresses. Where only current balances show (EVM networks, Tron, Injective), an address that sent all its tokens counts as used only through its own transactions (nonce, or Tron account), and one emptied by a gasless transfer someone else paid for may not count.

Holders are listed even without the network's coin, with token balance and identifier, under a **USDT located** or **USDC located** total that JSON fields and the CSV `metadata` column carry. The note names the fee coin ([tokens and coins](#tokens-and-coins)). A Hedera account that two keys reach is listed under both, and counts once in the located total: take that total, not the sum of the CSV rows.

<a id="scanner-cardano-key"></a>

#### Demeter API key (Scanner)

Cardano is read through Demeter's Blockfrost-compatible API with your own key (no Cardano in the Dash Community Edition). Sign up at demeter.run, create a Cardano mainnet port of that API on the Free tier, and enrol the project in the free-tier program within 30 days. A key is 16 to 128 letters, digits, `-` or `_`; phrase-, seed- or key-like text is refused before sending. **Show** reveals it.

The key goes only to `cardano-mainnet.blockfrost-m1.dmtr.host` in the `project_id` header, redirects are refused, and it is never saved, exported or shown; **Clear all** or a reload removes it. Demeter can link the stake addresses of every checked account, and the addresses of used ones, to each other and your account. Requests run one at a time, at least 210 ms apart, under the free tier's 5 per second.

<a id="scanner-receive-change-minimum"></a>

#### Receive and change minimums

The fewest receive and change addresses checked per chain, 100 each by default. The labels follow the coin: **Core receive minimum** and **Core change minimum** for Dash, **Receive minimum per Bitcoin family**, **… EOA address minimum** for EVM networks, **… address minimum** for account networks. Cardano reads stake accounts and ignores them. See [receive and change addresses](#receive-and-change-addresses).

<a id="scanner-watch-only-minimum"></a>

#### Minimum addresses per public-key branch

For the [public key search](#public-key-search): the fewest addresses checked on each branch a key reaches, from 1 to 2,147,483,648, 100 by default, which the gap limit then extends.

<a id="scanner-request-concurrency"></a>

#### Network requests at once

How many provider requests run at once, 1 to 5, default 5. Lower values are slower but gentler on public services that limit requests per IP address. Batch phrases have their own limit, and no more than five network operations ever run at once. Batch seed scans and HTTP or DAPI requests have separate bounded limits, so a batch never pushes the traffic past that cap.

<a id="scanner-include-zero-balance"></a>

#### Show spent or previously used resources with zero balance

Off by default, so only resources holding a balance are listed. When ticked, the results add addresses, identities and notes that were used, spent or only sent from, where the coin and provider can tell; the scan may take longer and the export grow larger. Turn it on to see where funds were before they moved, for example when tracing an old wallet.

<a id="scanner-gap-limit"></a>

#### Gap limit and large scans

The counts in this panel are minimums. Every chain (a phrase's receive or change chain, a public-key branch, a custom path) runs on until 20 addresses follow the last used one. This gap limit (`ADDRESS_DISCOVERY_GAP`) can turn 100 into 120, 140 or more. Dash Core, Dash Platform, Bitcoin and EVM addresses go in batches of 100, so 100,000 Core addresses take about 1,000 DashScan requests per chain. Results appear as they arrive, cancellation is checked between batches, and a used address too near the end of the index range is reported when its full gap could not be checked.

<a id="feature-seed-discovery"></a>

### Seed phrase search

The **Recovery phrase** tab ("Broad wallet search") is the widest search: a phrase reaches every hardened account and standard layout of the coin. The vault turns each phrase and passphrase into a seed ([BIP39](#bip39-recovery-phrases)), derives keys for every path profile of the coin ([BIP32](#bip32-hierarchical-deterministic-wallets), [BIP44](#bip44-multi-account-hierarchy) and the coin's own schemes) and passes only addresses to the Network Worker. The page has network access even though the vault does not, so use a computer you would trust with the wallet. To look at a known address without the phrase, use the [Activity Viewer](#activity-viewer).

<a id="scanner-seed-mode"></a>

#### Phrase input mode

**Single** scans one phrase with its optional passphrase, even when the phrase is wrapped over several lines. **Batch** scans one phrase per line, with passphrases on the matching lines of the second box. Each phrase gets its own result in the [Discovery map](#discovery-map).

<a id="scanner-candidate-coins"></a>

#### Search across selected coins

**Search this phrase or batch across selected coins** checks each phrase in parallel on every coin ticked under **Coins to check**. "All supported coins" and the "All …" group boxes select only coins that need no provider key, so Cardano has only its own box. When the list has groups of networks (the EVM networks, the other networks), an orange line above it says that each chosen network's provider sees that network's addresses and your IP address. It also names any operator that runs the endpoints of several of the build's EVM networks, with their count, since that operator can link their addresses. Phrases must be complete, since no missing words are filled in, and an invalid phrase or a failed coin stops nothing else. Custom paths are off; the network, account and minimums apply to every coin.

<a id="scanner-seed-phrase"></a>

#### BIP39 recovery phrase (Scanner)

The wallet's 12, 15, 18, 21 or 24 English BIP39 words, checked against the wordlist and the checksum before any scan. The field stays masked until you press [Show input](#show-input-scanner).

<a id="scanner-bip39-passphrase"></a>

#### BIP39 passphrase (Scanner)

The extra word or sentence some wallets add, sometimes called the 25th word; leave it blank if none was used. A different passphrase gives a different wallet, so an empty result under a wrong one says nothing about the real wallet. See [from words to the seed](#from-words-to-the-seed).

<a id="scanner-batch-phrases"></a>

#### Batch phrase and passphrase boxes

In **Batch** mode, line N of the right box is the passphrase of phrase N in the left box, as the line numbers show. An empty passphrase line means no passphrase and keeps the pairs aligned. Empty lines in the left box are skipped. Empty passphrase lines are kept, so the line numbers stay matched even where most phrases have no passphrase.

<a id="scanner-batch-concurrency"></a>

#### Recovery phrases scanned at once

How many batch phrases are scanned together, 1 to 5; the default of 1 is the most predictable. More at once can slow Dash Platform requests, and each active phrase keeps its seed and scanner state in memory until it finishes. [Network requests at once](#network-requests-at-once) still caps the traffic. Sequential scanning is the reliable default; raise it only for a long batch on a fast connection.

<a id="scanner-candidate-list"></a>

#### Import a MnemoCode candidate list

[MnemoCode](#mnemocode) and the Key Derivation tool save the candidates for a forgotten word or date as one encrypted MNCL file, which the Scanner scans instead of typed phrases, keeping MnemoCode's numbering and never showing them. **Show the Scanner key** gives this page's one-time age X25519 key, gone when the page closes; paste it where MnemoCode or the Deriver asks, so the list is encrypted to this page. A passphrase-protected list asks for the **List passphrase**, and scrypt then takes a few seconds and about 256 MiB. **I intentionally chose an unencrypted MNCL file…** admits a plaintext list, recovery material in the clear, read locally and never sent. **Open list** loads it; **Remove list** or a replacement frees and wipes it.

<a id="scanner-privacy-boundary"></a>

### What stays local and what the Scanner sends

The page has two parts that share no JavaScript realm. Only the **Secret Vault**, a sandboxed opaque-origin frame whose Content Security Policy refuses network connections, handles phrases, passphrases, seeds, derived keys and Orchard viewing keys. The **Network Worker** sends the requests, each passed as a message and checked against a fixed list of operations and fields. Only public data crosses: addresses, stake addresses, HASH160s of identity keys, Orchard position ranges and transaction hashes. Without Dash the page's policy names every provider origin; with Dash it also allows the evonodes the Dash SDK finds at run time, on ports 443 and 1443.

| Coin                    | Provider                                                                                                                                                                    | What is sent                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Bitcoin                 | `blockchain.info`, then `api.blockcypher.com`, `blockstream.info`, `mempool.space`; testnet `api.blockcypher.com`, then `blockstream.info/testnet`, `mempool.space/testnet` | Up to 100 addresses per request, one per history request               |
| Dash Core               | `dashscan.pshenmic.dev` (testnet `testnet.dashscan.pshenmic.dev`)                                                                                                           | Up to 100 P2PKH addresses per request; hashes of found transactions    |
| Dash Platform addresses | DAPI evonodes (Dash Evo SDK); `platform-explorer.pshenmic.dev` for history                                                                                                  | Up to 100 addresses per proof request, one per history request         |
| Dash identities         | DAPI; Platform Explorer for history                                                                                                                                         | The 20-byte HASH160 of each identity key; found identity IDs           |
| Dash Orchard pool       | DAPI                                                                                                                                                                        | Start and size of each note page; no key                               |
| Dash evonode list       | `quorums.mainnet.networks.dash.org` (testnet `quorums.testnet…`)                                                                                                            | No wallet data                                                         |
| EVM networks            | JSON-RPC (PublicNode for most, `etc.etcdesktop.com` for Ethereum Classic); Blockscout for Ethereum and Ethereum Classic history                                             | Up to 100 addresses per batch                                          |
| Account networks        | Each network's fixed endpoint ([Coins and networks](#coins-and-networks))                                                                                                   | That network's addresses                                               |
| Cardano                 | Demeter, `cardano-mainnet.blockfrost-m1.dmtr.host`, with your key                                                                                                           | Up to 10 stake addresses per lookup, then addresses of used stake keys |

Every provider also sees your IP address and request times and can link a scan's addresses, and a multi-network scan sends one wallet's addresses to several providers. The exported report holds no phrase, passphrase, seed, private, spending or viewing key.

<a id="viewer-overview"></a>

## Activity Viewer

The Wallet Activity Viewer shows the balance and history behind a public lookup: addresses, a Dash Platform identity, or a Dash Orchard viewing key's shielded activity. It only reads, and refuses anything resembling a recovery phrase or private key before any request. The Multi-Chain Edition reads Bitcoin, Cardano, Dash, Ethereum and the other EVM networks, Solana, XRP, Stellar, NEAR, Tron, Cosmos, Injective, Hedera and TON; the Dash Community Edition reads Dash only, without a Coin field. It needs the network, so it is a tool of its own; to find a wallet from its phrase, use the [Discovery Scanner](#discovery-scanner).

**⚠ Never paste a recovery phrase, passphrase, spending key, private key, WIF or xprv here. Viewing keys stay in the page, but public lookups tell the provider which addresses interest you.**

<a id="viewer-dash-specifics"></a>

### Dash: proof-verified Platform reads and local Orchard recovery

Platform balances, nonces, identities and DPNS names come from Dash Platform evonodes with GroveDB proofs, which the Dash Evo SDK in the page checks against the platform state before showing a value; the evonode list comes from `quorums.mainnet.networks.dash.org`. For Orchard notes, the Viewer fetches the whole shielded pool, 2,048 encrypted notes a page, and tries each note with the viewing key inside the boundary, so nobody else learns which notes matched. Platform and Dash Core history carry no proof: they come from the Platform Explorer and DashScan indexes.

<a id="viewer-lookup-input"></a>

### Lookup field

One value, or one per line for a batch. The label, placeholder and help text follow the coin and type, and the badge beside the label shows what the value was detected as. Viewing keys, and batches that may hold them, show as dots until you press **Show**. The type is detected in the page before any request. A Dash batch may mix Dash Core and Platform addresses, transactions (`txid:`), masternodes (`protx:`), Identity lookups and Orchard viewing keys, and a prefix settles an ambiguous value. Each coin and type accepts the following.

<a id="viewer-input-dash-core"></a>

#### Dash Core address (Viewer)

`X…` or `7…` on mainnet, `y…` or `8…` on testnet. Any Core address works, whatever path made it: a BIP44 account, CoinJoin (DIP9), a legacy mobile wallet, a masternode's collateral or an identity's funding. The Viewer reads the address, not the path that derived it. After checking DashScan's synchronisation status and latest indexed block, the page reads the balance, totals and newest transactions there. An address DashScan has not seen shows a zero balance only when DashScan says so in its own answer (`Address not found`), and a Platform address only on Platform Explorer's own `not found`; any other failed answer, such as a proxy's page, fails the lookup. See [Dash](#dash).

<a id="viewer-input-dash-transaction"></a>

#### Dash Core transaction (Viewer)

`txid:` and the 64-hex transaction ID. The prefix is required, under the **Dash Core · transaction** type too: a bare 64-hex value has the form of a private key, so the page erases it without a request and says to paste the hash again with its prefix, as in `txid:e0028eb9…a662c7`. After checking DashScan's synchronisation, the page shows the inputs and outputs with their addresses and amounts (an output that names several addresses, such as bare multisig, as shared by them), the confirmations, time, block, InstantSend and ChainLock state, and the fee when every input amount is reported. A special transaction (DIP2) also shows its payload: the credit outputs of an asset lock that funds a Platform identity or address, an asset unlock's withdrawal, the coinbase payload (CbTx), or the fields of a masternode transaction (ProRegTx, ProUpServTx, ProUpRegTx, ProUpRevTx). A masternode registration also shows [its masternode](#dash-masternode-viewer). DashScan's index carries no proof, and a transaction it does not hold is reported as not found.

<a id="viewer-input-dash-masternode"></a>

#### Dash masternode (Viewer)

`protx:` and the masternode's 64-hex ProTx hash, the ID of its registration transaction (ProRegTx); the prefix is required as for a transaction ID. The page reads the registration from DashScan, then the masternode's entry in DashScan's copy of the current masternode list: status (enabled or PoSe-banned), type (regular or evonode), PoSe penalty score, service address, payout, owner, voting and collateral addresses, collateral outpoint, operator public key, and the last paid block and time. It also lists the newest transactions of those four addresses, up to the [history limit](#newest-history-entries-to-load), with each one's net for the payout address: what it received less what it spent. A coinbase row is a masternode payment, but another masternode that shares the payout address may have received it. If a `txid:` lookup of a registration cannot read the masternode, the transaction is still shown with a warning. A registration missing from the list belongs to a masternode that was revoked, whose collateral was spent, or that DashScan has not indexed yet. No key is needed; everything shown is public chain data.

<a id="viewer-input-platform-address"></a>

#### Dash Platform address (Viewer)

`dash1k…`, or `tdash1k…` on testnet ([format](#dash-platform-address)). The balance and outgoing nonce are read from DAPI evonodes with a [verified proof](#dash-proof-verified-platform-reads-and-local-orchard-recovery), totals and transitions from Platform Explorer; both receive the address.

<a id="viewer-input-identity"></a>

#### Dash Platform identity (Viewer)

A Base58 identity ID, `idhex:<64-hex identity ID>`, `tx:<64-hex registration transition hash>` (a Platform state transition; a Dash Core transaction is [`txid:`](#dash-core-transaction-viewer)), the 40-hex HASH160 of a registered key, a compressed ECDSA or BLS public key (hashed locally), or a DPNS name: with or without `.dash` in a single lookup, and written as `name.dash` in a batch, where a bare name could be a line of a key wrapped over the batch. A bare hex value of 32 digits or more is refused as possible key material, so write a hex-digit DPNS name as `name.dash`. The identity, its keys and names are read with DAPI proofs; history comes from Platform Explorer.

<a id="viewer-input-orchard"></a>

#### Dash Orchard viewing key (Viewer)

A raw viewing key or a one-line viewing bundle. A 96-byte full viewing key (FVK, 192 hex digits) works best: it finds received and sent notes, derives nullifiers and marks spent notes. An incoming key (IVK, 128 hex digits) shows received notes only, an outgoing key (OVK, 64 hex digits, with **Outgoing only**) sent outputs only. A viewing key cannot spend, but it reveals the shielded history to whoever holds it.

<a id="viewer-input-bitcoin"></a>

#### Bitcoin address (Viewer)

Base58Check (`1…`, `3…`) or Bech32/Bech32m (`bc1q…`, `bc1p…`) of the chosen network, checked locally ([format](#bip173-and-bip350-bech32-and-bech32m)). The lookup loads the current BTC balance and the confirmed lifetime history. See [Bitcoin](#bitcoin).

<a id="viewer-input-evm"></a>

#### EVM address (Viewer)

A `0x` address; a mixed-case one must pass its [EIP-55](#eip-55-checksummed-ethereum-addresses) checksum. After checking the endpoint's chain ID, the page reads the balance and nonce over JSON-RPC; only Ethereum and Ethereum Classic also load history, from Blockscout. Tokens are not shown here: USDT and USDC have their own Coin entries ([stablecoin address](#stablecoin-address-viewer)). See [Ethereum](#ethereum).

<a id="viewer-input-cardano"></a>

#### Cardano address or stake address (Viewer)

A mainnet base or enterprise address (`addr1…`) or stake address (`stake1…`). Testnet, Byron (`Ae2…`, `DdzFF…`) and pointer addresses are refused, and so is a public key, which names no address. The lookup needs your [Demeter API key](#demeter-api-key-viewer) and reads the balance, native assets, lifetime totals and the newest transactions up to the [history limit](#newest-history-entries-to-load). Where the provider lists another number of transactions than it counts, the newest may be missing, so the result keeps the totals but shows no transaction and no date, and says so. A batch counts an address within its stake address only when the stake address's own lookup succeeded. See [Cardano](#cardano).

<a id="viewer-input-account-coins"></a>

#### Account network address (Viewer)

Solana (base58), XRP (`r…`), Stellar (`G…`), Tron (`T…`), Cosmos (`cosmos1…`), Injective (`inj1…` or `0x…`), TON (`UQ…`, `EQ…` or `0:…`), Hedera (`0.0.N`, `0x…` or a DER public key), or a NEAR account public key (`ed25519:…`). The lookup reads the balance and, where the network has one, the account sequence, but no history. Hedera also lists the account numbers it finds, deleted ones apart. When two lookups of a batch reach one Hedera account and the provider gives them different states of it, the summary shows no balance and names the account.

<a id="viewer-input-stablecoins"></a>

#### Stablecoin address (Viewer)

Choose **USDT (Tether)** or **USDC** and paste one mainnet address; no API key is needed. It is read on each network of the token ([USDT](#usdt-tether), [USDC](#usdc)) whose coin the build includes and whose format matches, one result per network: `0x` on the EVM networks and, for USDC, Injective and Hedera; `T…` on Tron, `G…` on Stellar, `r…` on the XRP Ledger, `ed25519:…` on NEAR, and so on.

Each result shows the balance, the token's identifier and whether a token account, trust line, association or storage registration exists. Tokens are matched by contract, mint, issuer or token ID, never by symbol, so look-alikes are ignored. The summary adds networks in one unit; as decimals differ (Stellar 7, Binance's copies on BNB Smart Chain 18, the XRP Ledger as many as needed), exports carry `decimals`, `token_network` and `token_id` per row. A result on BNB Smart Chain is titled "BNB Smart Chain · Binance-Peg (bridged by Binance)" and has an Issuer line that says Tether or Circle does not issue it. Balances come from the provider the Viewer uses for each network's coin: PublicNode (EVM networks, Solana), TronGrid, TON Center, FastNEAR, the Hedera mirror node, Horizon, the XRP Ledger cluster or Injective's REST gateway. History comes from:

| Network                               | Provider                                                        | Limits                                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Ethereum, Avalanche C-Chain           | Routescan (`api.routescan.io`), powered by Routescan.io APIs    | 2 requests a second without a key; 20 pages of 100                                                                                          |
| OP Mainnet                            | Blockscout (`explorer.optimism.io`)                             | 20 pages of 50                                                                                                                              |
| Base, Polygon                         | Blockscout (`base.blockscout.com`, `polygon.blockscout.com`)    | 20 pages of 50; Polygon's token filter can be slow                                                                                          |
| Injective                             | Blockscout (`blockscout.injective.network`)                     | Always partial: ERC-20 transfers; bank-module sends not established                                                                         |
| Tron                                  | TronGrid                                                        | 20 pages of 200, one request a second                                                                                                       |
| TON                                   | TON Center                                                      | 20 pages of 100, about one request a second; no mints or burns                                                                              |
| NEAR                                  | NearBlocks (`api.nearblocks.io`), powered by NearBlocks.io APIs | 5 pages of 100, one request per 10 seconds                                                                                                  |
| Hedera                                | Mirror node                                                     | From account creation, about 60 days a page, 40 pages; partial for a deleted account                                                        |
| Stellar                               | Horizon                                                         | Always partial: one year kept; claimable balances, pool operations and trades are not payments                                              |
| XRP Ledger                            | XRP Ledger cluster (full history)                               | 10 pages of 200, one request per 5 seconds; every trust-line change counts, including offers, AMM trades, checks, escrows and transfer fees |
| Arbitrum One, Solana, BNB Smart Chain | none                                                            | Balance only: no keyless provider serves their token history                                                                                |

A complete history shows totals, transaction count and dates. A history cut by its page limit, kept only in part or missing movements (Injective, Stellar) is partial: no totals or dates, and a note saying why and, for those two, what was found. A failed history provider, or a read stopped as timed out after two minutes, leaves the history unavailable but the balance shown. A failed balance provider marks that network unavailable, the rest are still read, and the summary's partial balance names it. When no balance provider answers, the summary shows the balance as unavailable, not as zero. XRP Ledger amounts round toward zero at 10^-30; a balance that was rounded says so on the page and in the export's note, whether or not its history was read.

The EVM networks, Tron and Injective have no token account, so zero means no balance now, whatever came before. On Solana only the associated token account, where wallets receive, is read, as the result and the export's note say; tokens in other token accounts are missed. Fees are paid in the network's coin (ETH, AVAX, BNB, POL, TRX, SOL and so on), which each result names but does not read; look the address up under that coin to check it can pay ([tokens and coins](#tokens-and-coins)).

<a id="viewer-show-input"></a>

#### Show (Viewer)

The **Show** buttons reveal a viewing key or batch hidden behind dots, and hide it again. They appear only while the field may hold an Orchard viewing key. The value does not change; only who can read the screen does.

<a id="viewer-load"></a>

#### Load activity

Starts the lookup; the label follows the coin and type, such as **Detect type and load activity**, **Verify Identity and load activity** or **Scan complete shielded pool**. Lookups stay blocked until the startup self-test passes, and proof checks and complete indexed lookups can take a while.

<a id="viewer-cancel-clear"></a>

#### Cancel and Clear all (Viewer)

**Cancel** stops the lookup at its next step. A cancelled or failed lookup cannot be exported; an Orchard scan is offered for export once it ends, complete or stopped at its page limit. **Clear all**, in the top bar, stops a running lookup too. It empties the lookup and Demeter key fields and removes the results; a line under the workflow steps says the page was cleared. The browser cannot guarantee that its memory is erased, so close the page when you are done with a viewing key.

<a id="viewer-diagnostics"></a>

### Query and scan diagnostics

Stays visible during and after every query, so a failure shows where it stopped. **State** reads Idle, Running, then Complete or Stopped; **Mode / network** shows the type or coin and network, such as `auto · mainnet`; **Remote source** names the provider; **Requests / pages** counts requests or pool pages, and reads Not measured for the coins besides Dash, whose lookups count none; **Height / protocol** gives the platform height and protocol version of a Dash proof; **Remote time** and **Timing** give the provider's time and the remote, local and total milliseconds, or only the total where remote time is not measured. The line below names the current or failed stage. Each lookup, a coin or network change and Clear all start the panel afresh.

### Query settings

The settings at the top of the **Start an activity query** panel, above the [lookup field](#lookup-field).

<a id="viewer-query-mode"></a>

#### Query mode: Single lookup or Batch

**Single lookup** reads one value. **Batch · mixed inputs** reads one value per line: up to 100 distinct lines, 200 lines in all and 65,536 characters, repeated lines read once. A Dash batch may mix Core and Platform addresses, transactions, masternodes, identity lookups and Orchard viewing keys.

<a id="viewer-input-type"></a>

#### Input type: Auto detect or Advanced

For Dash, **Auto detect** works out locally what each value is before any request, and **Advanced · choose type** fixes the type with the [type override](#type-override), for a value that could be read two ways or a one-type batch. Other coins accept only their own address form and hide the choice.

<a id="viewer-type-override"></a>

#### Type override

**Dash Core · L1 address**, **Dash Core · transaction**, **Dash masternode · ProTx**, **Dash Platform address**, **Dash Platform Identity** or **Dash Orchard · viewing key**; the field's label, placeholder and help text follow the choice. In Auto mode a prefix does the same: `core:`, `platform:`, `identity:`, `orchard-fvk:`, `orchard-ivk:` or `orchard-ovk:`. A transaction is always written `txid:<hash>` and a masternode `protx:<hash>`. Use it when a value could be read as two types, or to restrict a batch to one type; Auto detect stays the default.

<a id="viewer-coin"></a>

#### Coin (Viewer)

The coin of the lookup, Bitcoin by default (Multi-Chain Edition only), with EVM and account networks grouped apart. Choose it first, because the field checks the value as an address of this coin. See [Coins and networks](#coins-and-networks).

<a id="viewer-network"></a>

#### Network (Viewer)

Mainnet or Testnet of the chosen coin. Testnet exists only for Bitcoin, Dash and Ethereum (Sepolia) and is disabled for other coins. An address of the other network is refused. Changing the coin or the network removes the previous lookup's results, diagnostics and export.

<a id="viewer-key-capability"></a>

#### Key capability

For Orchard viewing keys. **Full / Incoming (auto)** tells a full viewing key (FVK) from an incoming one (IVK) by length. **Outgoing only (advanced)** reads a 32-byte outgoing viewing key (OVK); you choose it by hand because a spending key is also 32 bytes long, and the page must not guess which one it was given. In auto mode a 32-byte key is not taken as an outgoing key.

<a id="viewer-cardano-key"></a>

#### Demeter API key (Viewer)

Cardano lookups use Demeter's Blockfrost-compatible API with your own free key; the Dash Community Edition has no Cardano. Sign up at demeter.run, create a Cardano mainnet port of that API on the Free tier, and enrol the project in the free-tier program within 30 days. Text that reads as a phrase, seed or private key is refused before sending. The key goes only to `cardano-mainnet.blockfrost-m1.dmtr.host`, in the `project_id` header, with redirects refused; it is never saved, exported or shown, and **Clear all** or a reload removes it. Demeter learns that the lookups came from your account.

<a id="viewer-history-limit"></a>

#### Newest history entries to load

How many of the newest entries each history section loads. The field appears only for Dash and Cardano, whose lookups take a limit. For Dash: 1 to 1,000, default 200, with totals still covering the complete indexed history where the provider has it. A Dash Core address lists its pending transactions first, and they count toward the limit; the ledger says how many transactions it leaves out. For Cardano: 1 to 200, default 20; each transaction shown costs two Demeter requests, so an address lookup costs about 5 + 2 × this limit. Each history section on the page is capped at this limit.

<a id="viewer-batch-concurrency"></a>

#### Inputs queried at once

How many batch values are looked up together, from **1 · sequential** to **5 · highest provider load**, default **2 · recommended**. Higher values finish sooner but load public providers that limit requests per IP address. Orchard pages are fetched once for all viewing keys of the batch. Concurrency is bounded across all public lookups of the batch, and each Orchard page is scanned locally against every viewing key. In a batch of a coin besides Dash, a value whose lookup fails stays in the list with its balance and history unknown and the reason, beside the other values' results.

<a id="viewer-release-passport"></a>

### Release passport (Viewer)

Identifies the build; the [Deriver's passport](#release-passport-deriver) explains its rows. The Viewer adds the runtime check of the Blob Worker and, in the Multi-Chain Edition, a second Self-test line for the address checks of the coins besides Dash. Queries stay disabled until the cryptographic runtime and the Blob Worker pass their known-answer checks; [SELF_TESTS.md](SELF_TESTS.md) lists the checks.

<a id="viewer-passport-full-self-test"></a>

<a id="viewer-passport-full-results"></a>

#### Full self-test (Viewer)

Run the full self-test runs the startup checks again, on public test data only: the Blob Worker, the public-input guard, the activity states and the Orchard vector, which runs inside the frame of the lookup field, then, in the Multi-Chain Edition, the address checks of the coins besides Dash. The Viewer has no slower checks, and a note under the results says so. A lookup cannot start while it runs, and the button waits while a lookup runs. The line below gives the summary or names the failed check, and the Self-test cell's "Full:" line shows the result. A failure closes lookups, as a failed startup does. The folded line "Full self-test results (n)" holds a table of every check; a failed check is the last row, in red, and the table then opens by itself.

<a id="viewer-results"></a>

### Results (Viewer)

The heading names what was read, such as "Bitcoin address activity" or "Recovered shielded activity". The summary gives the balance and totals, and a completeness line says whether the history is complete or capped and what is missing. The list is named for the lookup: the **Activity ledger** of an Orchard key runs oldest to newest; the **Transaction ledger** of a Dash Core address, the **Platform transition ledger** of a Platform address and the transactions of a Cardano address run newest first. A batch gives each value its own result and lists failed values apart.

<a id="viewer-export"></a>

#### Export (Viewer)

**CSV**, **XLSX** and **JSON** save what is loaded, built locally. For Dash they hold each lookup's query, proofs, balances and history, with **Summary**, **Addresses**, **Transactions** (transactions and masternodes, with every input and output), **Identities**, **Orchard** and **Errors** sheets, the last for failed batch values. For other coins they hold one row per address with balance, nonce, history totals, first and last seen and source, plus a **Transactions** sheet for Cardano. JSON adds the proof details. Amounts stay exact integers in atomic units with their decimals; no private or viewing-key input is included. A spreadsheet keeps only 15 significant digits of a number it reads from CSV, so open the XLSX file, whose amounts are text, where a larger amount must stay exact.

<a id="viewer-orchard-results"></a>

#### Orchard results

Notes in order of their pool position. The current DAPI note query gives no state-transition hash or exact time for an encrypted note, so no transaction IDs or dates are shown. With a full viewing key, "External sent outputs" leave out notes that also decrypt as the wallet's own change. An incoming or outgoing viewing key sees one side of each note and cannot tell change or a transfer to yourself from a payment, so its total may include them and the external and self/change totals show as unavailable. Protocol fees are not reconstructed.

<a id="viewer-privacy"></a>

### What stays local and what the Viewer sends

The lookup field sits in a sandboxed frame, the Orchard boundary, whose Content Security Policy refuses every network connection, worker and frame. While you type, the page learns only each line's kind. A lookup starts with the boundary screening the whole text: private-key-like values are refused and erased, and only values that pass their type's check reach the page. Orchard viewing keys never leave the boundary; encrypted notes are fetched from evonodes by position only.

Public lookups go to fixed providers: Bitcoin to Blockstream, Mempool.space, Blockchain.info or BlockCypher; Dash Core addresses, transaction IDs and ProTx hashes to DashScan (`dashscan.pshenmic.dev`); Platform values to DAPI evonodes and Platform Explorer (`platform-explorer.pshenmic.dev`); EVM addresses to the network's JSON-RPC and, for Ethereum and Ethereum Classic, Blockscout; account networks to their fixed endpoints; Cardano to Demeter; USDT and USDC to the [stablecoin providers](#stablecoin-address-viewer). Each sees the values, your IP address and the time, and can link addresses sent together. Exports hold no private or viewing-key input.

<a id="inspector-overview"></a>

## PSBT & Multisig Inspector

The PSBT & Multisig Inspector decodes and builds Bitcoin, Bitcoin Cash, Dash, Dogecoin and Litecoin scripts inside the page; its policy blocks network requests. The tabs **Inspect PSBT**, **Decode script**, **Build multisig policy**, **Multisig wallet**, **Verify message** and **BIP38 keys** (a build may omit some) read PSBTs, scripts and descriptors, build multisig and timelocked policies and watch-only wallets, verify messages and decrypt and encrypt BIP38 keys. It never signs or broadcasts. The Multi-Chain Edition handles [Bitcoin](#bitcoin), [Bitcoin Cash](#bitcoin-cash), [Dash](#dash), [Dogecoin](#dogecoin) and [Litecoin](#litecoin); the Dash Community Edition only Dash, with PSBT version 0, legacy Script and P2SH on Mainnet and Testnet, without SegWit, Taproot, Schnorr or MuSig2. Each coin has the tabs its rules allow: BIP38 keys is offered for every coin, and Multisig wallet for every coin but Dogecoin, whose node has no descriptor wallet.

**⚠ Experimental. Test only with valueless examples or testnet funds until the scripts, descriptors, imports and recovery procedure have been checked independently. Decode a PSBT before signing it: it can hide a high fee, disguised change or misleading key paths.**

<a id="feature-policy-builder"></a>

### Build multisig policy

Builds one spending script and funding address from public keys: plain M-of-N, or a policy with timelocks, a hashlock or several paths, such as "two of three keys now, or one recovery key after a year". It creates no PSBT and signs nothing ([multisig](#multisig-wallet-from-recovery-phrases) itself is explained with the Deriver). The policy is written as Miniscript, compiled with BitcoinerLab Miniscript and checked against the wrapper's consensus limits and Bitcoin Core's Miniscript rules; the result is the address, a watch-only descriptor, the script, a safety analysis and what wallets must support.

The address alone cannot rebuild the policy. Back up the script, the keys in their exact order and the locks, and for HD cosigners every master [fingerprint](#key-fingerprint), account xpub and the derivation convention. Many wallets cannot sign custom branches automatically, so test a spend of every path with a small amount before funding. The Dash Community Edition builds Dash P2SH policies only, without custom Miniscript.

<a id="inspector-builder-chain"></a>

#### Chain and network (policy builder)

**Coin** is Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin (Dash only in the Dash Community Edition). Bitcoin Cash, Dash and Dogecoin policies use Legacy P2SH, Litecoin's Native P2WSH or Legacy P2SH. Dogecoin has no relative locks, so its CSV choices are disabled. **Network** is Mainnet, Testnet (Testnet / Signet for Bitcoin, Testnet / Chipnet for Bitcoin Cash, which share address prefixes) or Regtest; Dash and Dogecoin have no Regtest here. It changes only the address prefix, not the script.

<a id="inspector-output-wrapper"></a>

#### Output wrapper

How the script becomes an address, and its limits. Bitcoin offers every form, Litecoin Native P2WSH and Legacy P2SH, and Bitcoin Cash, Dash and Dogecoin only **Legacy P2SH**.

- **Native P2WSH** (`bc1q…`, Litecoin `ltc1q…`): the usual multisig choice on a coin with SegWit, with a witness script of up to 10,000 bytes and plain multisig up to 20 keys.
- **Legacy P2SH** (`3…`; Dash mainnet `7…`, Litecoin `M…`, Dogecoin `9…` or `A…`, Bitcoin Cash `bitcoincash:p…` with its legacy `3…` form): a script of at most 520 bytes, about 15 keys in plain multisig at 34 bytes per compressed key. Bitcoin Cash's May 2025 upgrade raised its own limits; the page keeps 520 bytes on every coin.
- **Taproot P2TR · Tapscript policy**: one script leaf behind an unspendable "nothing up my sleeve" internal key, so no key-path signature can bypass the policy ([BIP341](#bip341-taproot)); keys become x-only and multisig uses `multi_a`.
- **Taproot P2TR · MuSig2 key path**: one aggregate key ([BIP327](#bip327-musig2)) that all participants sign together. With no script it is N-of-N only, without timelock, and every signer needs the MuSig2 nonce and partial-signature protocol.

<a id="inspector-policy-shape"></a>

#### Policy shape

Each shape is a set of spending paths, named in its label. A "now" path is open at once, a "later" path only after the [timelock](#additional-condition-timelocks).

- **Plain / HODL multisig**: M-of-N; an optional lock delays every spend.
- **HTLC-like**: M-of-N plus a 32-byte secret ([hashlock](#hashlock-commitment)) now, or fallback keys later.
- **Staged recovery**: one primary key now, a first recovery key after the first lock, a second after the second.
- **Recovery key**: M-of-N now, or one recovery key later.
- **Recovery multisig**: M-of-N now, or R-of-K recovery keys later.
- **Flexible multisig**: a primary M-of-N now, or a backup committee later.
- **Decaying multisig**: M-of-N now, a lower threshold of the same keys later. Over Bitcoin's P2WSH and Taproot, where Bitcoin Core's Miniscript allows no repeated key, it is one `thresh()` of the keys and one timelock for each signature the threshold drops; Legacy P2SH and the other coins keep two branches.
- **Expanding multisig**: M-of-N now, the same keys plus additional ones later. Over Bitcoin's P2WSH and Taproot it is one `thresh()` in which each additional key counts only after the timelock, so the later threshold is at most the immediate one.
- **Escalating timelocked recovery**: M-of-N now, recovery keys after the first lock, emergency keys after the second.
- **Custom Bitcoin Miniscript**: your own fragment (Multi-Chain Edition, Bitcoin only).

Any timelock or hashlock, even on plain multisig, needs wallets and signers that support the exact Miniscript policy.

A hashlock makes the policy a contract between parties, such as a swap, not ordinary multisig recovery. OP_RETURN outputs cannot be spent, and vault or cancel covenants are not offered. Dash runs timelocks and hashlocks in P2SH scripts, but Dash Core's wallet does not sign a custom branch on its own, and other wallets may not sign or recover one either: rehearse the signing and recovery of each path before funding.

<a id="inspector-key-order"></a>

#### Key order (Inspector)

The order of the public keys is part of the script, so another order gives another address. **BIP67 sorted order** ([BIP67](#bip67-sorted-multisig-keys)), the default, sorts the keys by their bytes, so every cosigner gets the same address however the keys were listed. **Supplied order** keeps the order entered; choose it only to match an existing wallet built in that exact order. For Taproot the keys are x-only, and the options read **Lexicographic x-only order** and **Supplied x-only order**; MuSig2 always sorts. Which fragment holds the keys, such as `sortedmulti()`, `multi_a()` or a decaying policy's `thresh()`, depends on the preset, and **Requirement** names it. The [multisig wallet](#multisig-wallet-from-public-keys) offers the same choice.

<a id="inspector-required-signatures"></a>

#### Required signatures

The M in M-of-N: how many of the listed keys must sign on the immediate path, from 1 to the number of keys. A policy takes at most 20 keys, the limit of one CHECKMULTISIG script. Staged recovery fixes it at 1; MuSig2 sets it to the number of participants, because all must sign.

<a id="inspector-timelocks"></a>

#### Additional condition (timelocks)

A timelock delays a spending path ([BIP65, BIP68 and BIP112](#bip65-bip68-and-bip112-timelocks)).

- An **absolute** lock (`after(n)`) opens at a block height (**Spend after block height**, below 500,000,000) or a time (**Spend after Unix time**, 500,000,000 or more, in seconds), the same for every coin at the address. The spending transaction must not use a final sequence number. Unix time is compared with the median time of the last 11 blocks, which lags the clock ([BIP113](https://github.com/bitcoin/bips/blob/master/bip-0113.mediawiki)).
- A **relative** lock (`older(n)`) counts from each coin's confirmation, so every payment waits the full delay: **Spend N blocks after confirmation** up to 65,535 blocks, or **Relative time after confirmation** in 512-second units, up to 65,535 (about 388 days), rounded up so it is never shorter than asked. Dogecoin has not activated these relative locks (BIP68 and BIP112), so the page refuses them for Dogecoin; Bitcoin, Bitcoin Cash, Dash and Litecoin enforce both kinds.

**Lock value** takes a whole number from 1 to 2,147,483,647; **Time unit** (seconds, minutes, hours, days or 30-day months) applies to relative time.

<a id="inspector-public-keys"></a>

#### Compressed public keys

The keys of the immediate path, one per line, 1 to 20: 33-byte compressed secp256k1 [public keys](#public-key) in hex, starting with `02` or `03`. Each must be a valid point, and none may repeat. An account xpub is refused here; the [multisig wallet](#multisig-wallet-from-public-keys) takes xpubs. The label changes with the shape, as in "Primary compressed public key · exactly one" for staged recovery.

<a id="inspector-recovery-keys"></a>

#### Recovery keys and their threshold

The keys of the delayed path, one per line, and **Recovery/backup required signatures**, the R of R-of-K. The label names their role: timelocked fallback keys (HTLC-like), the one recovery key, backup committee keys, additional expansion keys (expanding multisig) or recovery keys. A decaying multisig reuses the primary keys and asks only for the threshold.

<a id="inspector-second-lock"></a>

#### Second recovery lock

For staged and escalating recovery: the lock of the last fallback path, of the same kinds as the [first lock](#additional-condition-timelocks), with its value and, for relative time, its unit. It should open after the first lock, to keep the fallback order.

<a id="inspector-hashlock"></a>

#### Hashlock commitment

The HTLC-like immediate path also needs a 32-byte secret, the preimage, whose hash equals this digest; spending publishes it, which is how a swap's other party learns it. **Hashlock commitment** picks the hash their contract expects: `sha256` or `hash256` (double SHA-256) for 32-byte digests (64 hex digits), `ripemd160` or `hash160` (SHA-256, then RIPEMD-160) for 20-byte ones (40 hex digits). **Commitment digest hex** takes the digest; a digest of another length is refused. Miniscript requires a preimage of exactly 32 bytes; the [preimage calculator](#preimage-and-htlc-commitment-calculator) makes one. A hashlock is no backup: if the preimage is lost, that path can never be used again.

<a id="inspector-ranged-keys"></a>

#### Concrete output for ranged descriptor

For staged recovery a key may be ranged, such as `[fingerprint/48'/0'/0'/2']xpub…/<0;1>/*`. Pick the first or second multipath branch, usually receive (0) or change (1), and the **Wildcard index** replacing `*`, 0 to 2,147,483,647; Scure BIP32 derives those child keys for the address shown. Bitcoin's P2WSH and Taproot descriptors keep the whole range, so a wallet can import every address. A P2SH address, and a Litecoin P2WSH one, exports as a `raw()` descriptor of that one address, so keep the ranged keys to make the others; in the Dash Community Edition every policy is P2SH.

<a id="inspector-emergency-keys"></a>

#### Emergency or second recovery keys

For escalating recovery: **Emergency compressed public keys**, one per line, and **Emergency required signatures**, used after the [second lock](#second-recovery-lock). For staged recovery the field takes exactly one **Second delayed recovery compressed public key**, with no threshold.

<a id="inspector-custom-miniscript"></a>

#### Custom Bitcoin Miniscript

In the Multi-Chain Edition, for Bitcoin only. **Bitcoin script context** is SegWit v0 P2WSH (`multi`, compressed keys) or a Taproot script path (`multi_a`, x-only keys, one leaf behind the standard unspendable NUMS internal key). **Custom Miniscript fragment** takes the policy, such as `andor(pk(02…),sha256(…),and_v(v:pk(03…),older(144)))`. BitcoinerLab validates types and compiles key checks, timelocks, the four hashlocks, AND/OR/threshold combinators and the wrappers `a s c t d v j n l u`. Before it builds anything, the page refuses what Bitcoin Core would refuse as a `wsh()` or `tr()` descriptor: a hashlock digest that is not exactly 32 bytes (sha256, hash256) or 20 bytes (ripemd160, hash160) of hex; a timelock or threshold not written in decimal digits; a policy whose top level is not type B; one that is not sane (a path without a signature, a malleable witness, a repeated key, in whichever letter case it is written, or height and time locks mixed in one path); one that no witness can satisfy; and one over the resource limits (in P2WSH 3,600 script bytes, 100 witness items and 201 opcodes, in Tapscript 1,000 stack items).

<a id="inspector-preimage-calculator"></a>

#### Preimage and HTLC commitment calculator

Type a phrase (kept in this page, masked until **Show**) and press **Calculate**. A phrase of exactly 32 UTF-8 bytes becomes the preimage as it is; any other length is hashed with SHA-256 to 32 bytes. The page shows the bytes, the preimage, the rule applied, and the `sha256()`, `hash256()`, `ripemd160()` and `hash160()` commitments; **Use in HTLC** copies the commitment into the hashlock field. A MuSig2 output has no script to hold a hashlock, so with that address type selected the page asks for another one first. The hashlock path needs the preimage and the signatures of the primary threshold, such as 2-of-3; the delayed path has its own lock and keys. Keep the phrase secret all the same: whoever learns it meets the preimage half of the first path.

<a id="inspector-policy-results"></a>

#### Generated policy

**Build address and scripts** shows each branch's **Funding address** and **Multisig threshold**; **Requirement**, every spending path in words with the key order; **Wallet compatibility**, what wallets and signers must support, with custom P2SH policies marked "ADVANCED CUSTOM"; the **Portable output descriptor** with checksum, `sh(…)`, `wsh(…)` or `tr(…)`; and **Miniscript fragment**, **Compiled Script ASM**, **Miniscript safety analysis**, **Policy expression**, a short form that writes an absolute lock as `after(block height …)` or `after(Unix time …)` and a relative one as `older(… blocks)` or `older(… seconds)`, with the delay the script encodes; **Policy script / Tapscript leaf** (the redeem or witness script, left out for a MuSig2 key-path output, which has none) and **scriptPubKey**. A custom P2SH policy, and any custom policy of a coin other than Bitcoin, is exported as `raw(…)` of its scriptPubKey, which watches the address but does not carry the policy.

<a id="inspector-dash-import"></a>

#### Dash Core import commands

For Dash policies the page writes **Full policy descriptor · Dash Core v21+**, an `importdescriptors` command for the GUI console, only for a plain multisig, `sh(multi(…))` or `sh(sortedmulti(…))`; **Legacy wallet only · importmulti**, a `dash-cli importmulti` command with the redeemScript, for every policy; **Fallback · descriptor wallet watch address only**, which imports only the address, so the wallet sees payments to it but cannot solve the policy; and **RPC request JSON**, `importdescriptors` for a plain multisig and `importmulti` for any other policy, saved with **Save RPC JSON**. All of them use `timestamp:"now"`. A descriptor import scans the chain from its timestamp, so for an address that has already received funds give an early timestamp or `0`. The importmulti command also sets `rescan:false` and scans nothing, whatever the timestamp: run `rescanblockchain` after it to find earlier payments.

<a id="feature-script-decoder"></a>

<a id="feature-descriptor-decoder"></a>

### Decode script or descriptor

The **Decode script** tab decodes raw Script hex, such as a redeem script or an output script from a block explorer, operation by operation (byte offset, name or data push, meaning). It shows a policy only for templates it recognises with high confidence: multisig, single key, hash locks, timelocks. On Dogecoin, where BIP112 never activated, `OP_CHECKSEQUENCEVERIFY` is `OP_NOP3` and checks nothing, so a branch behind it shows no delay.

Output descriptors and Miniscript ([BIP380](#bip380-to-bip394-output-script-descriptors) and related BIPs), as Nunchuk or Bitcoin Core export them, show as a policy tree: each spending path's availability, requirement, keys, preimages and locks, the wrapper semantics, the checksum and whether it is ranged (`*`), plus the compiled script and address of the chosen branch and index when it compiles. Bitcoin support covers common wallet descriptors, Taproot, MuSig2 (`musig(…)`, [BIP390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki)) and Miniscript hashlock and timelock trees with BitcoinerLab safety analysis; `rawtr()` follows [BIP394](https://github.com/bitcoin/bips/blob/master/bip-0394.mediawiki), and, as it recommends, says that its output key can commit to a script tree the descriptor does not show. Arbitrary address expansion and private-key descriptors are not supported. Every valid Silent Payments `sp()` descriptor ([BIP392](https://github.com/bitcoin/bips/blob/master/bip-0392.mediawiki), still a Draft) holds a private scan key (`sp(spscan…)`, `sp(spspend…)`, or `sp(scan, spend)` with a WIF or `xprv`), so each is refused with the reason, and `sp()` with two public keys gets its own refusal as invalid. Dash and Bitcoin Cash support covers legacy `pk()`, `pkh()`, `sh()`, `multi()`, `sortedmulti()`, `addr()`, `raw()` and supported legacy Miniscript, hashlock and timelock fragments; SegWit, Taproot, Schnorr and MuSig2 descriptors are refused, and their PSBT fields are kept as unknown records, not read. Litecoin adds `wpkh()` and `wsh()`, but not Taproot or MuSig2, which Litecoin Core's descriptors lack. Dogecoin Core has no output descriptors, so for Dogecoin the tab decodes Script hex only. The Dash Community Edition decodes legacy Dash Script.

<a id="inspector-script-chain"></a>

#### Chain and network (script decoder)

**Coin** chooses the script rules and address format: Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin (Dash only in the Dash Community Edition). A redeem script shows its P2SH address in the coin's form, with Bitcoin Cash's legacy form or Litecoin's old `3…` form beside it, and its P2WSH address on Bitcoin and Litecoin. **Network** chooses the address prefixes: Mainnet, Testnet or Regtest, without Regtest for Dash and Dogecoin.

<a id="inspector-script-role"></a>

#### Input represents

The same bytes mean different things in each role, so tell the page which kind you pasted. A **Redeem / witness script** is what a spender reveals, such as multisig `52 21… 21… 52 ae`; the page adds the addresses that commit to it, P2SH (its HASH160) and, for Bitcoin and Litecoin, P2WSH (its SHA-256). A **scriptPubKey** is an output's locking script as an explorer shows it, such as `0020…` (P2WSH) or `a914…87` (P2SH), decoded as it stands with the address it pays to. The wrong choice gives a correct but useless result, such as the address of a script nobody will use. Dash, Dogecoin and Bitcoin Cash have no witness scripts, so for them, and in the Dash Community Edition, the choice is between **Redeem script**, which adds the P2SH address, and **scriptPubKey**. No address is offered for a script that no input could spend, and a **Wrapped address** line says why: it starts with OP_RETURN, holds an opcode the coin keeps disabled or always invalid, runs a reserved or undefined opcode on every path, leaves an OP_IF without its OP_ENDIF, holds more than 201 opcodes where the coin counts them, pushes more than the coin allows, or is itself an output script such as P2SH. Coins sent to such an address would be lost. A Tapscript leaf, with x-only keys or OP_CHECKSIGADD, gets no P2SH or P2WSH either: it belongs in a Taproot output.

<a id="inspector-descriptor-branch"></a>

#### Descriptor multipath branch and wildcard index

A ranged descriptor stands for many addresses: `<0;1>` in a key path gives two branches, usually receive and change, and a trailing `*` a range of indexes. To decode one output, **Descriptor multipath branch** picks **First / receive** or **Second / change**, and **Descriptor wildcard index** replaces `*` with 0 to 2,147,483,647, the last unhardened [BIP32](#bip32-hierarchical-deterministic-wallets) index. Script, address and the Miniscript safety analysis follow that choice, since the analysis reads the keys derived there; the policy still describes the whole descriptor. A **Repeated public key** row names the key expressions that give one key on the branch shown, or for `<0;1>` on the other branch, such as `xpub…/<0;1>/*` and `xpub…/0/*` on the first branch. Descriptors without `<0;1>` or `*`, and raw scripts, ignore both. So `wsh(sortedmulti(2,[…]xpub…/<0;1>/*,…))` with Second and 5 gives the sixth change address.

<a id="inspector-script-input"></a>

#### Script hex or output descriptor

One raw script in hex, or one output descriptor, preferably with its 8-character checksum after `#`: for example `522102…53ae`, `tr(xpub…/0/*,multi_a(…))#…` (Multi-Chain Edition) or `sh(sortedmulti(…))#…` (Dash Community Edition). The field holds at most 65,536 characters. **Decode script** decodes it and **Clear tab** in the heading empties the field and puts the tab's settings back. A descriptor with private keys is refused. A descriptor shows as a policy tree with its logical requirements and wrappers; raw Script is decoded operation by operation, with a template inferred only where it is certain.

<a id="inspector-script-results"></a>

#### Decoded script results

**Recognized policy** gives the spending paths in words, with each nested condition in parentheses and each key by its shortened form, or a raw script's inferred template. **Compiled ASM** shows readable operations. **Direct classification** gives the script type, the address it pays to where there is one and its size in bytes, or a descriptor's type, checksum and range. Wrapper addresses (P2SH, P2WSH) follow, and for a descriptor its spending-path cards, policy tree and structure. **Operations** lists every operation with its offset and meaning.

<a id="feature-bip38-decrypt"></a>

### BIP38 keys

Two sub-tabs, Encrypt first. **Encrypt** makes [BIP38](#bip38-passphrase-protected-private-key) encrypted keys, the `6P…` strings of paper wallets and some exports, from private keys under a password; **Decrypt** recovers the private keys from such strings. The keys and the password stay in this page, and scrypt takes about 16 MiB of memory per key. The page derives the address and checks it against the address hash in the key, so a wrong password fails instead of giving a wrong key, and so does a coin or network whose address differs. Where two write the same address, such as Bitcoin and Bitcoin Cash in its legacy form, the hash matches for both and does not tell which one the key was made for. Only keys without EC multiplication (prefix bytes `0x01 0x42`) are supported; keys made from an intermediate code are refused. Sweep a recovered key into a new wallet address rather than importing it.

<a id="inspector-bip38-inputs"></a>

#### Coin, network, keys and password

**Coin** (Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin; Dash Core alone in the Dash Community Edition) and **Network** are the original ones, which set the address and WIF version: BIP38 hashes the coin's own P2PKH address, so on mainnet a Litecoin or Dogecoin key fails as a Bitcoin one. Coins that share an address version decrypt each other's keys: Bitcoin Cash, whose legacy address is Bitcoin's, and the testnets of Bitcoin, Bitcoin Cash and Litecoin. A Bitcoin Cash key is taken to hash the legacy address, as BIP38's paper wallets wrote it; a key whose generator hashed the CashAddr text is refused as a wrong password. **Encrypted private keys · BIP38 · one per line** takes up to 200 keys starting with `6P`, separated by lines, spaces, commas or semicolons, with repeats read once. **BIP38 password** is masked until **Show**. **Decrypt keys** works one key at a time ("Decrypting 3 of 10…"); **Clear tab** in the heading empties the fields and results of both sub-tabs and puts their settings back.

<a id="inspector-bip38-results"></a>

#### Recovered keys (BIP38)

One card per key, with **Verified P2PKH address** (for Bitcoin Cash its CashAddr, with the **Legacy address** that BIP38 hashed below it), **Public-key encoding** (compressed or uncompressed), **Private key · WIF** ([format](#wif-wallet-import-format)) and **Private key · hexadecimal**, each with a copy button; the private keys stay hidden until **Show private keys**. A failed key shows "could not be decrypted with this password and network". Check the address against your backup before importing.

<a id="inspector-bip38-encrypt-inputs"></a>

#### Encrypt: coin, keys and password

**Coin** and **Network** choose the P2PKH address that BIP38 hashes into the encrypted key, as on Decrypt: a key encrypted for Litecoin reads as a wrong password in a Bitcoin wallet. Bitcoin Cash keys hash the legacy form of the address, as Bitcoin Cash wallets with BIP38 read them. **BIP38 password** and **Confirm password** must match, and both are masked until **Show**, as the private keys are. **Encrypt keys** works one key at a time ("Encrypting 3 of 10…"), and each encrypted key is decrypted again before it shows: one that does not give back its key is refused. When it ends, the passwords are emptied and the key field is masked again; **Clear tab** in the heading empties the fields and results of both sub-tabs and puts their settings back. A weak password is the weak point: anyone with the encrypted key can test guesses against its address hash, slowed only by scrypt. Losing the password loses the key.

<a id="inspector-bip38-plain-keys"></a>

**Private keys · WIF or hexadecimal · one per line** takes up to 200 keys, masked until **Show**. A [WIF](#wif-wallet-import-format) key must carry the WIF version of the coin and network chosen, and its last byte says whether its public key is compressed; the encrypted key keeps that choice, so it gives the same address. A key of 64 hexadecimal digits is read as one with a compressed public key, the form wallets make today.

<a id="inspector-bip38-encrypt-results"></a>

#### Encrypted keys (BIP38)

One card per key, with **Encrypted private key · BIP38** (`6P…`), the **Verified P2PKH address** it encrypts for (for Bitcoin Cash its CashAddr, with the **Legacy address** that BIP38 hashed below it) and **Public-key encoding**, each with a copy button. An encrypted key needs its password, so the cards show openly. A failed key shows why: a key in another form, a WIF of another coin or network, or "could not be encrypted".

<a id="feature-psbt-decoder"></a>

### Inspect PSBT

Decodes a partially signed transaction ([BIP174](#bip174-and-bip370-partially-signed-transactions); version 2, [BIP370](#bip174-and-bip370-partially-signed-transactions), carries the transaction in separate fields) so you see what a signer is about to sign. PSBTs of Bitcoin Cash, Dash, Dogecoin and Litecoin are read in version 0 only, each with the fields its own implementation defines; any other field is kept and shown as unknown. The page checks the `70736274ff` magic bytes and the key-value maps, names every known field (BIP174, BIP370, Taproot fields of [BIP371](https://github.com/bitcoin/bips/blob/master/bip-0371.mediawiki), MuSig2 fields of [BIP373](https://github.com/bitcoin/bips/blob/master/bip-0373.mediawiki)) and keeps unknown and proprietary records visible. It checks relationships inside the PSBT, such as a supplied previous transaction against the input it funds, but verifies no signatures and queries no blockchain. Before signing a PSBT someone else prepared, compare its outputs, amounts, fee and change paths with what you expect.

<a id="inspector-psbt-chain"></a>

#### Coin and network (Inspect PSBT)

**Coin** chooses the parser and its chain rules; you must choose it, because a PSBT does not say which chain it belongs to. **Network** sets how output scripts show as addresses: Mainnet, Testnet (Testnet / Signet for Bitcoin, Testnet / Chipnet for Bitcoin Cash, which share prefixes) or Regtest, which Dash and Dogecoin do not have here. The envelope gives no safe hint of the chain, so the page never guesses it. What each coin's PSBT can hold:

- **Bitcoin**: version 0 and 2 with every field of BIP174, BIP370, BIP371 (Taproot) and BIP373 (MuSig2). Amounts in BTC and sat.
- **Bitcoin Cash**: [Bitcoin Cash Node](https://gitlab.com/bitcoin-cash-node/bitcoin-cash-node)'s format, whose input UTXO record (type `0x00`) is the previous output alone, its amount and script, not the whole previous transaction, so the page cannot bind it to the input it funds. No SegWit or Taproot. Addresses show in [CashAddr](#cashaddr) with the legacy form beside them, signatures must carry `SIGHASH_FORKID` (`0x40`), and a partial signature may be Schnorr. An output with CashTokens shows its token category, NFT and fungible amount on a **Tokens** row, and its address from the script after the token data. A 32-byte P2SH output (P2SH32) is named with its 256-bit CashAddr, and a decoded redeem script shows its P2SH32 address beside its P2SH one. Amounts in BCH and sat.
- **Dash**: Dash Core's version 0, without SegWit or Taproot, with its special transactions. Amounts in DASH and duffs.
- **Dogecoin**: Dogecoin Core has no PSBT commands; PSBTs come from libraries such as [libdogecoin](https://github.com/dogecoinfoundation/libdogecoin), whose format the page follows: version 0, the fields of BIP174 without the witness ones, legacy scripts only. Amounts in DOGE and koinu.
- **Litecoin**: Litecoin Core's version 0 with BIP174's first fields, SegWit and Taproot outputs (`ltc1…`) and P2SH addresses in the `M…` form with the old `3…` form beside them. Litecoin Core writes no MWEB data into a PSBT and defines no MWEB field, so any such record shows as an unknown field and is not decoded. Amounts in LTC and litoshis.

<a id="inspector-psbt-input"></a>

#### PSBT in Base64 or hexadecimal

Base64 (starting `cHNidP8`) or hexadecimal (starting `70736274ff`), at most 16 MiB once decoded. **Inspect PSBT** decodes it and **Clear tab** in the heading empties the field and puts Coin and Network back. Changing the text, chain or network hides the previous result, so the result always matches the current fields.

<a id="inspector-psbt-summary"></a>

#### Decoded package summary

The chain parser, PSBT version, input and output counts, how many input values were supplied, the signing state (unsigned, partly signed or finalised), whether every input has UTXO information, how many inputs, and outputs where any, carry [BIP32](#bip32-hierarchical-deterministic-wallets) key origins for the signers, and how many unknown or pass-through records were kept. Unknown records open the raw maps automatically.

<a id="inspector-psbt-accounting"></a>

#### Transaction accounting and fee

**Supplied input total** and **Output total** sum the amounts. **Fee from supplied UTXOs (not chain-verified)**, inputs minus outputs, appears only when every input carries its previous output; a PSBT without inputs says so instead. **Fee / current unsigned size** gives it per virtual byte (vB) of the unsigned transaction on Bitcoin and Litecoin, and per byte on Bitcoin Cash, Dash and Dogecoin, which have no SegWit and so no virtual size. It is in the coin's smallest unit (sat, duffs, koinu or litoshis), and signatures enlarge the transaction, so it is not the final rate. All amounts come from the PSBT, unchecked against the blockchain. If outputs exceed inputs, the fee reads "Negative" with the shortfall and the matrix row "Supplied inputs cover the outputs" **Failed**; BIP174 treats this as no decoding error, so the PSBT is still shown, but it cannot be valid until its inputs or outputs change.

<a id="inspector-psbt-verification-matrix"></a>

#### Verification matrix

One table for the global map and one per input. Each row names a relationship and its status: **Internally verified** (checked against data inside this PSBT), **Not verified**, **Failed** or **N/A**. The rows cover the UTXO binding, PSBT framing and field schema, redeem and witness script commitments, hash preimages, MuSig2 participant aggregation, Taproot control blocks, PSBT v2 locktime requirements and transaction-modifiable flags, and whether the supplied inputs cover the outputs. A coin gets only the rows of the fields its PSBT format defines: Dash, Dogecoin and Bitcoin Cash, whose PSBTs have no witness script, get a "Redeem script commitment" row; hash preimages are checked for Bitcoin and Dash, and Taproot control blocks, PSBT v2 locktimes and the transaction-modifiable flags for Bitcoin only. One more row appears, as **Failed**, only when an output of the previous transaction that the input does not spend holds more than the coin's whole supply: no such transaction exists. Those three coins have no SegWit: a redeemScript in the form of a witness program is named by its form only and runs as ordinary Script. Signature fields are checked for structure only, so "Not verified" is expected there. The rows that do not apply are named together on one **Not applicable** line. A PSBT of more than four inputs folds each input's checks to one line with their counts, and its signing commitments to one line with its sighash; a block with a failed check, or with an unusual sighash, stays open. "Not verified" alone keeps a block folded, as signatures are never verified offline.

<a id="inspector-psbt-signing-commitments"></a>

#### Signing commitments and transaction mutability

Per input: whether it is signed, the protocol (ECDSA for legacy and SegWit v0, Schnorr for Taproot, [BIP341](#bip341-taproot)), the sighash type (`SIGHASH_DEFAULT`, `ALL`, `NONE`, `SINGLE`, with or without `ANYONECANPAY`) and what the signature commits to (this input, the other inputs and sequences, the outputs, the input amount), plus replace-by-fee signalling, locktime and relative locktime. An unsigned input without a sighash field leaves the type to its signer. A finalized input has no such field, since the finalizer clears it: its signatures and their types are in the final scripts, which the page does not read. An unusual sighash is flagged "⚠ Unusual or inconsistent signing policy": it lets others change parts of the transaction after you sign.

On Bitcoin Cash every input uses BIP143's digest with `SIGHASH_FORKID`, which commits the input amount; a sighash without that flag is marked invalid, and `SIGHASH_UTXOS` also commits every spent output. Bitcoin Cash Node and Dash Core replace no transaction, so their RBF row says so; Dogecoin enforces no relative lock (BIP68), so its inputs have no relative locktime row.

Legacy `SIGHASH_SINGLE`, unlike its SegWit and Taproot forms, commits the output at the input's index and the earlier outputs only as blank placeholders, fixing their number but not their amounts and scripts. Pay to Anchor (P2A, version 1 with a two-byte program), a version 2 program or a version 1 program inside P2SH reads "Witness vN · no signature hash defined": BIP141 gives such versions no spending rules, and BIP341 covers only native version 1 with a 32-byte program. A version 0 program must have 20 or 32 bytes; one of another length, native or inside P2SH, reads "Invalid witness v0 program of N bytes · no spend can satisfy it", and no commitment is named for it.

<a id="inspector-psbt-transaction"></a>

#### Unsigned transaction, inputs and outputs

**Unsigned transaction** shows the transaction ID, serialized size, version and locktime, with virtual size and weight on Bitcoin and Litecoin, the networks with SegWit, and the Dash transaction type and special payload on Dash: for a version 0 PSBT, of the transaction it carries; for a version 2 PSBT, of the one BIP370 builds from its records, under **Unsigned transaction (PSBT v2)**. A version 2 PSBT whose inputs' required locks cannot be met together has no such transaction and shows only **Inputs and outputs (PSBT v2)**. Each input shows its previous output `txid:vout`, its sequence in hex and decimal, its value and the referenced output; each output its amount, script type, address, script ASM and scriptPubKey.

<a id="inspector-psbt-raw-maps"></a>

#### Raw and advanced PSBT maps

The exact key-value records of the global, input and output maps, with field name, key data, value and interpretation. Unknown and proprietary fields are listed unchanged, so nothing in the PSBT is hidden. Extended public keys, key origins, partial signatures, Taproot keys and leaves and MuSig2 participant fields are decoded where the field type is known. The transaction-modifiable flags of a version 2 PSBT are read one by one, each set or clear: inputs modifiable, outputs modifiable and Has SIGHASH_SINGLE, with any undefined bits named apart.

<a id="feature-multisig-wallet"></a>

### Multisig wallet from public keys

Builds a watch-only multisig wallet from cosigners' public material ([multisig](#multisig-wallet-from-recovery-phrases) itself is explained with the Deriver). One compressed child public key per cosigner gives one address; account xpubs or Dash Core signer descriptors give receive and change ranges with descriptors and import commands. It serves Bitcoin, Bitcoin Cash, Dash and Litecoin; Dogecoin Core has no descriptor wallet, so Dogecoin P2SH multisig is built in [Build multisig policy](#build-multisig-policy). At each index, every cosigner's child key at that branch and index goes into one multisig script, hashed into a P2SH or P2WSH address; results rebuild on any change of keys, threshold, network, order, wrapper, branches or range.

All cosigners must use the same keys, order, wrapper and derivation family, or addresses differ: compare receive and change addresses with each before funding. Public keys do not contain or recover private keys. For Dash the page follows the [Purpose48](#dash-multisig-purpose48) P2SH paths `m/48'/5'/account'/0'` (testnet `m/48'/1'/account'/0'`), or combines [Dash Core signer](#dash-multisig-core-pkh-signer) `pkh(…/0/*)` descriptors from `listdescriptors` into `sh(sortedmulti(…))`. The Dash Community Edition builds P2SH only.

<a id="inspector-wallet-settings"></a>

#### Multisig wallet settings

**Coin** and **Network** work as in the other panels; mainnet needs `xpub`, testnet `tpub`. **Output wrapper** is Legacy P2SH (1 to 15 keys) or, for Bitcoin and Litecoin, Native P2WSH (1 to 20 keys; Litecoin Core imports at most 15). **Key order** is [BIP67 sorted or supplied order](#key-order-inspector). **Required signatures** runs from 1 to the number of keys. **Start index** and **End index for xpub ranges** default to 0 and 19, the first 20 entries, and allow at most 200 addresses per branch at once. Each takes a whole number; a blank field is refused, not read as 0. **Branches** are **Receive /0** and **Change /1**.

<a id="inspector-wallet-keys"></a>

#### Compressed child public keys or account xpubs

One cosigner per line; the page detects the input type. If every line is a compressed child public key, it builds one concrete address, so take each signer's child key at the same agreed branch and index. If every line is an xpub or tpub (optionally with its key origin `[fingerprint/path]`) or a checksummed public signer descriptor, it derives a ranged wallet. Never paste a private descriptor. See [extended keys](#extended-keys).

<a id="inspector-wallet-results"></a>

#### Multisig wallet outputs

A table of addresses with their use, path and address. **Simple** shows those columns; **Advanced** adds the public keys, scriptPubKey and redeem script of each row. When both branches are built, the **Receive addresses** and **Change addresses** tabs switch between them; a wallet of one branch shows its rows without tabs. **Select all**, **Select none** and **Invert selection** select rows.

<a id="inspector-wallet-export"></a>

#### Copy and save (multisig wallet)

**Clipboard format** chooses human-readable structured text, plain values or a tab-separated table. **Copy addresses**, **Copy public keys** and **Copy selected** copy the selected rows of both branches; **Copy all displayed fields** copies the shown tab in the shown mode. **Save selected** saves the selected rows as `multisig-wallet-selected.txt` or `.tsv`.

<a id="inspector-wallet-import"></a>

#### Descriptors and import commands

Advanced mode shows the receive and change descriptors, an **Import command** that creates a blank watch-only descriptor wallet and runs `importdescriptors` over the chosen range (the same request as **Import JSON**), and **Derivation details** with every key origin and the index range. The command uses `timestamp "now"`; for a wallet already in use, replace it with the time of its earliest use and rescan. It runs with `bitcoin-cli` or `dash-cli`. Litecoin Core v0.21 has no descriptor wallets, so for Litecoin the command creates a blank watch-only legacy wallet and imports the same descriptors over the range with `importmulti`, each address watch-only. That wallet takes multisig scripts of at most 15 keys, so for a Litecoin P2WSH wallet of 16 to 20 keys the page gives no import command or JSON and says why; the addresses, descriptors and scripts stay the same. Bitcoin Cash Node has no descriptor wallet, so for Bitcoin Cash the page gives no import command and leaves **Import JSON** out: keep the descriptors, redeem scripts and key origins instead.

<a id="inspector-release-passport"></a>

### Release passport (Inspector)

Identifies the build; the [Deriver's passport](#release-passport-deriver) explains its rows. The Inspector's runtime row reads "offline main thread", and every workflow stays blocked until the build's features pass their known-answer tests; [SELF_TESTS.md](SELF_TESTS.md) lists the checks. Below the grid, folded lines hold the full self-test's results and the embedded libraries with their licences, and the line "What this build reads" sums up in its "?" what the build inspects and makes ([What the Inspector reads](#what-the-inspector-reads)).

<a id="inspector-passport-coins"></a>

#### Included coins (Inspector)

The coins this build reads, by name: Bitcoin, Bitcoin Cash, Dash, Dogecoin and Litecoin in the Multi-Chain Edition, Dash alone in the Dash Community Edition. A custom build lists exactly the coins it was built with, which explains a coin missing from a tab's menu.

<a id="inspector-passport-full-self-test"></a>

#### Run the full self-test (Inspector)

Repeats the startup checks with the slower vectors, such as BIP-322 and BIP38, on public test data only. The line under the button gives the summary, "Every check passed: n checks in t s", or names the check that failed, and the Self-test cell's "Full:" line shows the result.

<a id="inspector-passport-full-results"></a>

#### Full self-test results (Inspector)

The folded line "Full self-test results (n)", which appears once the full self-test has run and reads "(n passed, 1 failed)" after a failure. Its table lists every check with its time; a failed check is the last row, in red, and the table then opens by itself.

<a id="feature-message-verification"></a>

### Verify message

Checks that whoever controls an address signed this exact text ([message signing](#message-signing-and-verification)); no private key is asked for. For Bitcoin, the pinned btcutil verifier and its Script engine check [BIP322](#bip322-generic-signed-messages) legacy, simple, full and proof-of-funds signatures; a `smp`, `ful` or `pof` prefix names the format, and unprefixed simple signatures from before BIP322 was final are accepted. 65-byte compact signatures ([BIP137](#bip137-compact-message-signatures)) are checked for P2PKH only, as BIP322 allows; on a P2SH, SegWit or Taproot address a compact signature, Electrum's or Trezor's alike, gets "Compact signature format not accepted for this address type" instead of a VALID or INVALID result. For Dash, Dash Core compact P2PKH signatures are checked with the domain `DarkCoin Signed Message:\n`. For Litecoin, compact signatures use `Litecoin Signed Message:\n`: Litecoin Core's for `L…` addresses, and BIP137's typed headers for its `M…` and `ltc1…` SegWit addresses. For Bitcoin Cash, compact P2PKH signatures use Bitcoin's domain, as Bitcoin Cash Node and Electron Cash write them, and one signature proves the CashAddr and its legacy form. For Dogecoin, Dogecoin Core compact P2PKH signatures use `Dogecoin Signed Message:\n`. VALID means only that the signature matches the address and the exact bytes of the message: it does not prove who you are talking to, and one extra space fails.

<a id="inspector-verify-inputs"></a>

#### Coin, address, message and signature

**Coin** is Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin, and **Network** sets the address prefixes. **Claimed signer address** is the address the signer claims, and **Exact message** the text exactly as signed. **Signature** is Base64; a compact signature must decode to 65 bytes with a header byte from 27 to 34, or to 42 for Litecoin's BIP137 headers. **Verify signature** runs the check, **Clear tab** in the heading empties the fields and puts Coin and Network back, and any edit hides the previous result.

<a id="inspector-verify-results"></a>

#### Verification result (Inspector)

**Result** reads VALID or INVALID for the claimed address and exact message. **Format** names the format, such as BIP-322 simple, full or proof of funds, Bitcoin compact P2PKH (BIP137), or Dash Core compact P2PKH with a compressed or uncompressed key. **Message domain** gives the BIP322 tagged hash or the signed-message prefix. **Address checked** and **Recovered public key** show the key that a compact signature recovers; a BIP322 proof is checked by running its scripts, so no key is recovered from it. **Time constraints** lists a BIP322 proof's timelocks, or "Not applicable".

<a id="inspector-scope"></a>

### What the Inspector reads

The passport's line "What this build reads" sums this section up in its "?". A custom build names only the reading and building workflows it contains, and a build with only Verify message or BIP38 keys has no such line. The Dash Community Edition names only the Dash part described in the [chapter's introduction](#psbt--multisig-inspector), without Custom Bitcoin Miniscript or Scure BTC Signer.

[Inspect PSBT](#inspect-psbt) reads Bitcoin PSBTs of version 0 ([BIP174](#bip174-and-bip370-partially-signed-transactions)) and version 2 (BIP370), naming the Taproot fields of BIP371 and the MuSig2 fields of BIP373, and version 0 PSBTs of Bitcoin Cash, Dash, Dogecoin and Litecoin in the formats of Bitcoin Cash Node, Dash Core, libdogecoin and Litecoin Core ([what each holds](#coin-and-network-inspect-psbt)). [Decode script or descriptor](#decode-script-or-descriptor) reads raw Script in hex, operation by operation, and output descriptors with Miniscript: for Bitcoin the usual wallet descriptors, Taproot, MuSig2 `musig(…)` keys and Miniscript trees with hashlocks and timelocks, for Bitcoin Cash and Dash the legacy descriptors and Miniscript fragments, and for Litecoin those with its SegWit descriptors; Dogecoin has no descriptors. BitcoinerLab Miniscript adds a safety analysis of the Miniscript it recognises. [Verify message](#verify-message) and [BIP38 keys](#bip38-keys) read signed messages and BIP38-encrypted keys.

The Inspector makes two things from public keys. [Build multisig policy](#build-multisig-policy) makes one spending script: plain M-of-N, or paths that open after a CLTV or CSV timelock (CLTV only on Dogecoin) or with a hashlock preimage. Its presets follow the templates of wallets such as Nunchuk: Plain / HODL multisig with a lock is Nunchuk's Zen HODL, M-of-N after the lock, and the flexible, decaying, expanding, staged and escalating presets cover the usual recovery shapes. In the Multi-Chain Edition, Custom Bitcoin Miniscript takes any other exact policy tree. Check that your wallets import the descriptor and can sign every path before funding; [Policy shape](#policy-shape) says why hashlocks and custom Dash branches need more care. [Multisig wallet from public keys](#multisig-wallet-from-public-keys) makes watch-only wallets, with the same addresses, descriptors and import commands every time for the same cosigners and settings.

The Inspector never signs or broadcasts a transaction and sends nothing over the network. It makes no MuSig2 secret nonce and no partial signature, so it cannot take part in a MuSig2 signing round. It does not expand a descriptor into arbitrary addresses: it decodes the one branch and index you choose. Descriptors with private keys are not supported.

The passport lists Scure BTC Signer (`@scure/btc-signer`) among its libraries. Despite the name, the Inspector uses only its public-key routines: MuSig2 key sorting and aggregation ([BIP327](#bip327-musig2)) and Taproot output keys with their tweaks. With them it computes and cross-checks the addresses of `musig(…)` descriptors, their [BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) aggregate keys and the Taproot outputs of its policies. It calls none of the library's signing code.

## Standards

A standard here is a published design document that wallets follow so that one phrase gives the same keys and addresses everywhere; nothing obliges a wallet to adopt one. Each entry says what the standard defines, the part the tools use and where. Only standards that the tools implement or name are listed. An entry notes when its standard was still a Draft in its repository's index on 2026-12-13, and names the editions only when the Dash Community Edition uses the standard too; otherwise only the Multi-chain edition does. The series:

- BIPs, Bitcoin Improvement Proposals: [bitcoin/bips](https://github.com/bitcoin/bips).
- SLIPs, SatoshiLabs Improvement Proposals, for what reaches beyond Bitcoin: [satoshilabs/slips](https://github.com/satoshilabs/slips).
- EIPs and ERCs for Ethereum: [eips.ethereum.org](https://eips.ethereum.org/).
- ZIPs for Zcash: [zcash/zips](https://github.com/zcash/zips).
- CIPs for Cardano: [cardano-foundation/CIPs](https://github.com/cardano-foundation/CIPs).
- DIPs for Dash: [dashpay/dips](https://github.com/dashpay/dips).
- SEPs for Stellar: [stellar/stellar-protocol](https://github.com/stellar/stellar-protocol/tree/master/ecosystem).
- NEPs for NEAR: [near/NEPs](https://github.com/near/NEPs).
- TIPs for Tron: [tronprotocol/tips](https://github.com/tronprotocol/tips).
- HIPs for Hedera: [hashgraph/hedera-improvement-proposal](https://github.com/hashgraph/hedera-improvement-proposal).
- ADRs, the Cosmos SDK's architecture decision records: [cosmos/cosmos-sdk](https://github.com/cosmos/cosmos-sdk/tree/main/docs/architecture).

TON's 24-word phrase has no proposal document; its reference implementation, [ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts), is the specification ([TON phrase](#ton-phrase-ton-crypto)).

<a id="standard-adr36"></a>

### ADR-036: Cosmos arbitrary message signing

[ADR-036](https://github.com/cosmos/cosmos-sdk/blob/main/docs/architecture/adr-036-arbitrary-signature.md), still a Draft, signs a message inside a transaction-shaped document that no chain accepts: an empty chain ID, account number and sequence 0, a zero fee (gas 0, no amount) and one `sign/MsgSignData` message with the signer's address and the data. The Deriver's [message signing](#message-signing-and-verification) matches Keplr's `signArbitrary` byte for byte (message in Base64, JSON with sorted keys and no whitespace), hashes with SHA-256 for [Cosmos](#cosmos) and Keccak-256 for [Injective](#injective), and returns Keplr's StdSignature.

<a id="standard-bip16"></a>

### BIP16: Pay to script hash

[BIP16](https://github.com/bitcoin/bips/blob/master/bip-0016.mediawiki) defines pay to script hash (P2SH): an output commits to the HASH160 of a redeem script, which the spender reveals and satisfies. [BIP13](https://github.com/bitcoin/bips/blob/master/bip-0013.mediawiki) gives P2SH its own address version, 3… on Bitcoin and 7… on Dash. A redeem script holds at most 520 bytes, so a P2SH multisig has at most 15 compressed keys. The Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) handles P2SH for Bitcoin and Dash. The Inspector's [script decoder](#decode-script-or-descriptor) and [policy builder](#build-multisig-policy) handle it for Bitcoin, Bitcoin Cash, Dash, Dogecoin and Litecoin, and its [multisig wallet](#multisig-wallet-from-public-keys) for all of these but Dogecoin. The Dash Community Edition handles Dash only.

<a id="standard-bip21"></a>

### BIP21: Payment URIs

[BIP21](https://github.com/bitcoin/bips/blob/master/bip-0021.mediawiki) defines the `bitcoin:` URI that a wallet opens from a link or QR code: the scheme, which tells the paying wallet the coin, then the address and optional parameters such as an amount. The payment QR codes of the Deriver's receive addresses and of the Inspector's multisig wallet hold `scheme:address` with no amount, using `bitcoin:`, `ethereum:` (ERC-681), `dash:`, `litecoin:`, `dogecoin:`, `zcash:` ([ZIP-321](https://github.com/zcash/zips/blob/main/zips/zip-0321.rst)) or `solana:` (Solana Pay), and the bare address for other coins.

<a id="standard-bip32"></a>

### BIP32: Hierarchical deterministic wallets

[BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki) turns one seed into a tree of secp256k1 keys: HMAC-SHA512 of the seed under the key "Bitcoin seed" gives the master key and chain code, and each child comes from its parent and a 32-bit index, hardened from 2^31 on ([extended keys](#extended-keys), [hardened derivation](#hardened-and-normal-derivation)). The Deriver derives every secp256k1 coin this way, at most 50 rows per worker call. The Scanner's [watch-only discovery](#public-key-search) derives from an account or branch xpub, and the Inspector reads BIP32 key origins.

<a id="standard-bip38"></a>

<a id="format-bip38"></a>

### BIP38: Passphrase-protected private key

[BIP38](https://github.com/bitcoin/bips/blob/master/bip-0038.mediawiki) encrypts one secp256k1 private key under a passphrase. The passphrase, normalised to Unicode NFC, goes through scrypt (N = 16384, r = 8, p = 8) to 64 bytes, salted with the address hash: the first 4 bytes of SHA-256(SHA-256) of the key's P2PKH address. The first 32 bytes mask the key, the other 32 encrypt it with AES-256, and decryption checks the address hash, which catches a wrong passphrase or network. The result is 58 characters of Base58Check beginning 6P: the type bytes 0x01 0x42, a flag (0xE0 compressed, 0xC0 uncompressed), the address hash and 32 bytes of ciphertext. The EC-multiplied form (0x01 0x43) of some paper-wallet generators is refused.

The Deriver's [BIP38 encryption](#bip38-encryption-of-private-keys) writes compressed P2PKH keys of Bitcoin, Dash, Litecoin, Dogecoin and Bitcoin Cash, and the Inspector's [BIP38 keys](#bip38-keys) tab decrypts keys of either flag and encrypts keys of either, in both editions, for every coin it reads, each with its own address. The address hash lets anyone who knows the address test guessed passphrases, so a weak one can be found despite scrypt. **⚠ Losing the passphrase loses the key: there is no recovery path.**

<a id="standard-bip39"></a>

### BIP39: Recovery phrases

[BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) encodes 128 to 256 bits of entropy as 12, 15, 18, 21 or 24 words of a 2,048-word list, with a checksum in the last word, and stretches the phrase and an optional passphrase into the 64-byte seed of a [BIP32](#bip32-hierarchical-deterministic-wallets) tree by PBKDF2-HMAC-SHA512 ([the recovery phrase](#the-recovery-phrase)). The Deriver's [Generate & Derive](#generate--derive) panel and the Scanner's [seed discovery](#seed-phrase-search) start from this seed. Cardano's Icarus master uses the entropy instead ([CIP-3](#cip-3-cardano-wallet-key-generation)), and the [TON phrase](#ton-phrase-ton-crypto) has no BIP39 checksum.

<a id="standard-bip43"></a>

### BIP43: Purpose field

[BIP43](https://github.com/bitcoin/bips/blob/master/bip-0043.mediawiki) reserves the first path level, `m/purpose'`, for the number of the standard that defines the rest of the [BIP32](#bip32-hierarchical-deterministic-wallets) tree, so another purpose means other addresses ([derivation paths](#derivation-path)). The tools use 44, 49, 84 and 86 for Bitcoin's single-key types, 48, 87 and 45 for multisig, 352 ([BIP352](#bip352-silent-payments)), 83696968 ([BIP85](#bip85-deterministic-entropy)), 1852 ([CIP-1852](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)), 9 ([DIP9](#dip9-feature-derivation-paths)) and 32 ([ZIP-32](#zip-32-shielded-hd-wallets)). Dash's legacy mobile path `m/account'` has no purpose level.

<a id="standard-bip44"></a>

### BIP44: Multi-account hierarchy

[BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki) lays out `m/44'/coin_type'/account'/change/address_index`, hardened at the first three levels, with the coin type from [SLIP-44](#slip-44-registered-coin-types) and `change` 0 for receive and 1 for change ([receive and change](#receive-and-change-addresses)). Its gap limit of 20 unused addresses in a row is also the Scanner's ([gap limit](#gap-limit-and-large-scans)). The Deriver uses it for every secp256k1 coin, for Bitcoin and Litecoin as their legacy address type. The Ed25519 coins keep its shape but harden every level ([SLIP-10](#slip-10-key-derivation-on-other-curves)).

<a id="standard-bip45"></a>

### BIP45: P2SH multisig hierarchy

[BIP45](https://github.com/bitcoin/bips/blob/master/bip-0045.mediawiki) defines `m/45'/cosigner_index/change/address_index` for P2SH multisig, each cosigner on its own branch numbered by the sorted key order ([BIP67](#bip67-sorted-multisig-keys)). The tools follow it only as Electrum's legacy multisig does, at `m/45'/0`: the path stops at the cosigner level, 0 for every cosigner, so it is only partly BIP45-compatible and every cosigner wallet must use it. The Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) offers it for Bitcoin legacy P2SH, and the Inspector notes that Dash Electrum uses it.

<a id="standard-bip48"></a>

### BIP48: Multi-script multisig hierarchy

[BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki) lays out `m/48'/coin_type'/account'/script_type'/change/address_index` for multisig cosigners with [BIP67](#bip67-sorted-multisig-keys) sorted keys: script type 1' for P2SH-wrapped P2WSH and 2' for native P2WSH, the default. Wallets also use 0' for Trezor's legacy P2SH and 3' for Taproot, a proposed extension ([bitcoin/bips#1473](https://github.com/bitcoin/bips/pull/1473)), both outside the text; the Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) offers all four for Bitcoin. Dash, which has only P2SH, uses 0' in the "Purpose48" option, `m/48'/5'/account'/0'`, so confirm that every signer supports it.

<a id="standard-bip49"></a>

### BIP49: Nested SegWit accounts

[BIP49](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki) derives P2WPKH nested in P2SH ([BIP16](#bip16-pay-to-script-hash)) in the [BIP44](#bip44-multi-account-hierarchy) layout under purpose 49', so that wallets knowing only P2SH can pay it; the addresses begin with 3 on Bitcoin and M on Litecoin. The Deriver's [Nested SegWit](#bitcoin-nested-segwit-bip49) tab derives them for Bitcoin and [Litecoin](#litecoin-nested-segwit-bip49), and the Scanner checks the Bitcoin layout and also reads the ypub form of [SLIP-132](#slip-132-extended-key-version-bytes).

<a id="standard-bip65"></a>

### BIP65, BIP68 and BIP112: Timelocks

[BIP65](https://github.com/bitcoin/bips/blob/master/bip-0065.mediawiki) adds `OP_CHECKLOCKTIMEVERIFY`, an absolute lock: values below 500,000,000 count blocks, larger ones seconds since 1970. [BIP68](https://github.com/bitcoin/bips/blob/master/bip-0068.mediawiki) makes an input's sequence number a relative lock from transaction version 2 on: the low 16 bits hold the delay, bit 22 switches to units of 512 seconds and bit 31 disables it. [BIP112](https://github.com/bitcoin/bips/blob/master/bip-0112.mediawiki)'s `OP_CHECKSEQUENCEVERIFY` enforces that delay in a script. The Inspector's [policy builder](#build-multisig-policy) writes them as `after()` and `older()`, its decoders read them, and its PSBT decoder marks relative-lock sequences, in both editions ([timelocks](#additional-condition-timelocks)).

<a id="standard-bip67"></a>

### BIP67: Sorted multisig keys

[BIP67](https://github.com/bitcoin/bips/blob/master/bip-0067.mediawiki) sorts the compressed public keys of a multisig script by their bytes (`sortedmulti` in a descriptor), so that every cosigner builds the same address whatever order the keys were typed in. The Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) and the Inspector sort by default and can keep the entered order instead ([key order](#key-order-inspector)); Taproot `multi_a` sorts by the x-only keys. The Inspector's self-test checks BIP67's vector for Bitcoin and Dash Core's for Dash.

<a id="standard-bip84"></a>

### BIP84: Native SegWit accounts

[BIP84](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki) derives native SegWit P2WPKH in the [BIP44](#bip44-multi-account-hierarchy) layout under purpose 84', a version 0 witness program in Bech32 ([BIP173](#bip173-and-bip350-bech32-and-bech32m)): bc1q… on Bitcoin, ltc1q… on Litecoin. The Deriver's [Native SegWit](#bitcoin-native-segwit-bip84) tab derives them for Bitcoin and for [Litecoin](#litecoin-native-segwit-bip84), whose default variant it is. The Scanner checks the Bitcoin layout and, in watch-only mode, reads the zpub form of [SLIP-132](#slip-132-extended-key-version-bytes). Messages use [BIP322](#bip322-generic-signed-messages)'s simple form, or BIP137 for Litecoin.

<a id="standard-bip85"></a>

### BIP85: Deterministic entropy

[BIP85](https://github.com/bitcoin/bips/blob/master/bip-0085.mediawiki) derives independent secrets from a [BIP32](#bip32-hierarchical-deterministic-wallets) master key: a hardened key at an application's path under purpose 83696968', then HMAC-SHA512 of its private key under the key "bip-entropy-from-k". Each application cuts the 64 bytes as it needs:

- BIP39 phrase, `m/83696968'/39'/0'/words'/index'` (0' is English): 16, 20, 24, 28 or 32 bytes as 12 to 24 words.
- WIF, `m/83696968'/2'/index'`: the first 32 bytes as a compressed key.
- xprv, `m/83696968'/32'/index'`: the chain code from the first 32 bytes, the key from the last 32.
- Hex, `m/83696968'/128169'/bytes'/index'`: 16 to 64 bytes, 32 by default.

The length is part of the path, so a 12-word and a 24-word child at one index are unrelated. The [child seeds panel](#bip85-child-seeds), in both editions, explains what a child does and does not back up.

<a id="standard-bip86"></a>

### BIP86: Single-key Taproot accounts

[BIP86](https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki) derives single-key Taproot in the [BIP44](#bip44-multi-account-hierarchy) layout under purpose 86'. The key is tweaked with an empty script tree ([BIP341](#bip341-taproot)), so only the key can spend, and the address is a version 1 witness program in Bech32m (bc1p…). The Deriver's [Taproot](#bitcoin-taproot-bip86) tab shows the internal x-only key, the TapTweak hash, the output key and the tweaked private key of each row. The Scanner checks this layout and reads `tr(…)` descriptors.

<a id="standard-bip87"></a>

### BIP87: Generic multisig hierarchy

[BIP87](https://github.com/bitcoin/bips/blob/master/bip-0087.mediawiki) defines `m/87'/coin_type'/account'` as one cosigner account for any multisig script type; the descriptor, not the path, names the script. As [BIP48](#bip48-multi-script-multisig-hierarchy) has no Taproot script type, the Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) offers BIP87 or BIP48's proposed 3' for Bitcoin's Taproot multisig, both `tr(H, sortedmulti_a(…))` and MuSig2 ([BIP327](#bip327-musig2)). Every cosigner must use the same path, or the wallet will not find the keys it expects.

<a id="standard-bip93"></a>

### BIP93: Codex32

[BIP93](https://github.com/bitcoin/bips/blob/master/bip-0093.mediawiki), still a Draft, writes a secret as a codex32 string in the Bech32 alphabet: `ms1`, a threshold (`0`, or `2` to `9`), a four-character identifier, a share index, the data and a checksum of 13 characters for secrets of 16 to 32 bytes or 15 for 64 bytes. The checksum detects any error of up to 8 characters and corrects up to 4 substituted or up to 8 unreadable ones. Threshold 0 with index `s` is an unsplit secret. Shares come from Shamir sharing over GF(32) ([Shamir secret sharing](#shamir-secret-sharing)): threshold − 1 shares are random, the others (`a`, `c`, `d` …) are interpolated, and any threshold-many give back `s`, by computer or by hand on paper worksheets. BIP93 takes the secret to be the BIP32 master seed itself; the [codex32 panel](#codex32-shares), in both editions, explains what that means for its two contents.

<a id="standard-bip137"></a>

### BIP137: Compact message signatures

[BIP137](https://github.com/bitcoin/bips/blob/master/bip-0137.mediawiki) describes the compact signature of Bitcoin Core's `signmessage` over the message under "Bitcoin Signed Message:\n", with a header byte that names the address type: 27–30 uncompressed, 31–34 compressed, 35–38 P2SH-P2WPKH, 39–42 P2WPKH. The Deriver's [message signing](#message-signing-and-verification) writes it for Bitcoin's legacy P2PKH and, with the typed SegWit headers, for Litecoin; the Inspector's [message verification](#verify-message) verifies Bitcoin's P2PKH form. Dogecoin and Bitcoin Cash read headers 27–34 as their Core does, Zcash only 31–34 as Zallet does, and Dash signs under "DarkCoin Signed Message:\n".

<a id="standard-bip141"></a>

### BIP141: Segregated Witness

[BIP141](https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki) moves signatures into a witness. Its version 0 outputs are P2WPKH (`0x0014` and a 20-byte key hash) and P2WSH (`0x0020` and the 32-byte SHA-256 of a script), signed as [BIP143](https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki) defines. The Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) builds P2WSH and P2SH-P2WSH wallets, and the Inspector decodes witness scripts and labels version 0 signatures "SegWit v0 / BIP143". Dash has no SegWit, so the Inspector does not read SegWit fields in a Dash PSBT and keeps them as unknown records, as Dash Core does.

<a id="standard-bip173"></a>

<a id="standard-bip350"></a>

<a id="format-bech32"></a>

### BIP173 and BIP350: Bech32 and Bech32m

[BIP173](https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki) defines Bech32: a human-readable part (HRP) naming the network or kind of data, the separator 1, data in a 32-character alphabet (`qpzry9x8gf2tvdw0s3jn54khce6mua7l`) and a six-character checksum that detects any error in up to four characters. An address has at most 90 characters, all lowercase or all uppercase. [BIP350](https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki)'s Bech32m changes one checksum constant, because Bech32 could miss a q inserted or deleted before a final p. Witness version 0 keeps Bech32 (bc1q…, tb1q…, ltc1q…; 42 characters for P2WPKH); version 1 and later need Bech32m (Taproot bc1p…, 62 characters). Other formats reuse the encoding:

| HRP                                   | Encoding                               | Format                                                                                                                                                             |
| ------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| cosmos, inj                           | Bech32                                 | [Cosmos and Injective accounts](#cosmos-and-injective-addresses)                                                                                                   |
| avax, fuji                            | Bech32                                 | [Avalanche X-Chain and P-Chain addresses](#avalanche-x-chain-and-p-chain-addresses)                                                                                |
| addr, stake, acct_xvk…                | Bech32, no length limit                | [Cardano addresses and keys](#cardano-addresses-and-keys) ([CIP-5](#cip-5-bech32-prefixes-for-cardano))                                                            |
| zs, zxviews, secret-extended-key-main | Bech32, no length limit                | [Zcash Sapling](#zcash-address-and-key-forms) ([ZIP-173](#zip-173-bech32-for-zcash))                                                                               |
| u, uview, uivk                        | Bech32m with F4Jumble, no length limit | [Zcash unified encodings](#zcash-address-and-key-forms) ([ZIP-316](#zip-316-unified-addresses-and-viewing-keys))                                                   |
| sp, tsp                               | Bech32m                                | [Silent Payment address](#bip352-silent-payments)                                                                                                                  |
| dash, tdash                           | Bech32m                                | [Dash Platform](#dash-platform-address) ([DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)) and [Dash shielded](#dash-shielded-address) addresses |

In the Dash Community Edition, Bech32m appears only in Dash Platform and Orchard addresses. A string for the wrong network or coin still has a valid checksum, so check the HRP too.

<a id="standard-bip174"></a>

<a id="standard-bip370"></a>

### BIP174 and BIP370: Partially signed transactions

[BIP174](https://github.com/bitcoin/bips/blob/master/bip-0174.mediawiki) defines the PSBT, which carries an unsigned transaction between the wallets that create, check and sign it: the magic bytes `psbt` and 0xFF, then a global map and a map per input and output of typed key-value pairs such as previous outputs, scripts, BIP32 key origins and partial signatures. [BIP371](https://github.com/bitcoin/bips/blob/master/bip-0371.mediawiki) adds Taproot fields. [BIP370](https://github.com/bitcoin/bips/blob/master/bip-0370.mediawiki), version 2, drops the global unsigned transaction: inputs and outputs carry their own fields, inputs may require lock times, and a flag byte says whether inputs or outputs may still be added.

The Inspector's [PSBT decoder](#inspect-psbt) reads Taproot key-path and script-path signatures (input types 0x13 and 0x14) and keeps fields it does not interpret. For version 2 (global field 0xFB) it computes the lock time from the inputs as BIP370 does, height winning when both units are possible, builds the unsigned transaction BIP370 defines, with its transaction ID, size and fee rate, explains each modifiable flag and reports undefined bits. For Dash, in both editions, it reads only Dash Core's version 0 and keeps SegWit and Taproot fields as unknown records, as Dash Core does, so the Dash Community Edition reads no version 2 PSBT. A Dash transaction ID is Dash Core's: for an asset unlock (a Platform withdrawal) of payload version 2 it leaves out the quorum signing info, so a PSBT that spends a withdrawal names it by that ID.

<a id="standard-bip322"></a>

### BIP322: Generic signed messages

[BIP322](https://github.com/bitcoin/bips/blob/master/bip-0322.mediawiki) signs a message for any address by proving that its script could spend a virtual transaction committing to the message: the "simple" form is the witness, the "full" form the whole transaction, needed for scripts without a witness. A verifier answers valid, invalid or inconclusive, the last for proofs relying on rules reserved for future upgrades. The Deriver's [message signing](#message-signing-and-verification) uses the full form for legacy and nested SegWit and the simple form for native SegWit and Taproot, checking each signature first; the Inspector's [message verification](#verify-message) uses a pinned local btcutil-js 0.5.0.

<a id="standard-bip327"></a>

### BIP327: MuSig2

[BIP327](https://github.com/bitcoin/bips/blob/master/bip-0327.mediawiki) lets n signers make one Schnorr signature for one aggregate key, which looks like a single-key Taproot output and costs no more on chain but needs every cosigner (n-of-n). [BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) derives child keys from the aggregate with the chain code SHA256("MuSig2MuSig2MuSig2"), and [BIP373](https://github.com/bitcoin/bips/blob/master/bip-0373.mediawiki) adds PSBT fields for participants, nonces and partial signatures. The Deriver's [multisig panel](#multisig-wallet-from-recovery-phrases) derives MuSig2 addresses by BIP328, and the Inspector analyses `musig()` descriptors and recognises the BIP373 fields (input types 0x1A, 0x1B, 0x1C; output type 0x08). Neither tool makes nonces or partial signatures.

<a id="standard-bip340"></a>

### BIP340: Schnorr signatures

[BIP340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki) defines Schnorr signatures on [secp256k1](#secp256k1): 64-byte signatures, 32-byte x-only public keys without the parity byte, and tagged hashes, SHA-256(SHA-256(tag) ‖ SHA-256(tag) ‖ data). Being linear, they allow batch verification and key aggregation. The nonce comes from the key, the message and 32 bytes of auxiliary randomness, which guards against fault and side-channel attacks and leaves the nonce safe if it fails; the Noble signer draws fresh bytes each time, so two signatures of one message differ and both verify. The Deriver uses BIP340 for Taproot keys and the tweak, Taproot [BIP322](#bip322-generic-signed-messages) messages, the key order of `multi_a` and the [Silent Payments](#bip352-silent-payments) label hash "BIP0352/Label".

<a id="standard-bip341"></a>

### BIP341: Taproot

[BIP341](https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki) defines witness version 1 outputs: an internal key tweaked by its TapTweak hash and, optionally, the Merkle root of a script tree, spent by a signature for the tweaked key (key path) or by revealing one script (script path). [BIP342](https://github.com/bitcoin/bips/blob/master/bip-0342.mediawiki) defines those scripts, Tapscript, with `OP_CHECKSIGADD` for multisig. The Deriver's `tr(H, sortedmulti_a(…))` multisig puts one leaf under BIP341's provably unspendable key H, so only the script can spend. The Inspector decodes Taproot descriptors and trees (at most 128 levels deep) and labels signatures "Taproot / BIP341".

<a id="standard-bip352"></a>

<a id="format-silent-payment"></a>

### BIP352: Silent Payments

[BIP352](https://github.com/bitcoin/bips/blob/master/bip-0352.mediawiki) defines a reusable address of two public keys, scan and spend, from which each payer makes a fresh Taproot output that outsiders cannot link to it. The receiver scans the chain with the scan private key, so a light wallet needs a server that it shares the scan key with or that sends it data to scan. Labels, 32-bit numbers, give further addresses; label 0 is reserved for change. The address is Bech32m with HRP sp (tsp on testnet): version 0 and the 33-byte compressed scan and spend keys, 116 characters beginning `sp1q` on mainnet. Wallets without BIP352 reject it. The Deriver's [Silent Payments tab](#silent-payments) derives it for Bitcoin.

<a id="standard-bip380"></a>

### BIP380 to BIP394: Output script descriptors

[BIP380](https://github.com/bitcoin/bips/blob/master/bip-0380.mediawiki) defines output script descriptors, a text naming exactly which scripts a wallet watches, with key origins `[fingerprint/path]` (`h` or `'` for hardened) and an eight-character checksum after `#`. Its relatives define the expressions: [381](https://github.com/bitcoin/bips/blob/master/bip-0381.mediawiki) `pk`, `pkh`, `sh`; [382](https://github.com/bitcoin/bips/blob/master/bip-0382.mediawiki) `wpkh`, `wsh`; [383](https://github.com/bitcoin/bips/blob/master/bip-0383.mediawiki) `multi`, `sortedmulti`; [384](https://github.com/bitcoin/bips/blob/master/bip-0384.mediawiki) `combo`; [385](https://github.com/bitcoin/bips/blob/master/bip-0385.mediawiki) `raw`, `addr`; [386](https://github.com/bitcoin/bips/blob/master/bip-0386.mediawiki) `tr`; [387](https://github.com/bitcoin/bips/blob/master/bip-0387.mediawiki) `multi_a`, `sortedmulti_a`; [389](https://github.com/bitcoin/bips/blob/master/bip-0389.mediawiki) multipath keys such as `<0;1>`; [390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki) `musig()`, a Draft; [392](https://github.com/bitcoin/bips/blob/master/bip-0392.mediawiki) `sp()`, a Draft; [394](https://github.com/bitcoin/bips/blob/master/bip-0394.mediawiki) `rawtr()`. The Deriver exports descriptors ([account export](#output-descriptor-and-account-export)), the Scanner's watch-only discovery takes one, and the Inspector's [descriptor decoder](#decode-script-or-descriptor), [multisig wallet](#multisig-wallet-from-public-keys) and [policy builder](#build-multisig-policy) read and write them, with at most one multipath tuple per key. For Dash only the legacy expressions apply.

<a id="standard-cip3"></a>

### CIP-3: Cardano wallet key generation

[CIP-3](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/README.md) lists how Cardano wallets turn a BIP39 phrase into a master key, so one phrase opens different wallets in different apps. Icarus takes PBKDF2-HMAC-SHA512 of the passphrase, salted with the phrase's entropy rather than BIP39's seed, 4096 rounds, 96 bytes; Icarus-Trezor is the variant of older Trezor firmware for 24 words, and Ledger's method starts from BIP39's seed.

Children follow Khovratovich and Law's [BIP32-Ed25519](https://input-output-hk.github.io/adrestia/static/Ed25519_BIP.pdf) on the extended key, a 64-byte kL ‖ kR (the hashed and clamped scalar and the nonce prefix) with a 32-byte chain code. A child adds 8 times a 28-byte tweak to kL, which keeps the scalar a multiple of the cofactor and below 2^255 for up to 2^20 levels. Normal derivation therefore works, unlike in [SLIP-10](#slip-10-key-derivation-on-other-curves): an account public key (acct_xvk) derives every address of the account. The Deriver's [Cardano](#cardano) tabs offer the three masters but no Byron-era ones.

<a id="standard-cip5"></a>

### CIP-5: Bech32 prefixes for Cardano

[CIP-5](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0005/README.md) fixes the [Bech32](#bip173-and-bip350-bech32-and-bech32m) prefixes of Cardano's texts: `addr` and `stake` for addresses, and for keys prefixes such as `root_xsk`, `acct_xsk`, `acct_xvk`, `addr_xvk`, `addr_vk` and `stake_vk`, where `_sk` or `_xsk` marks a secret key and `_vk` or `_xvk` a public one. The Deriver shows Cardano keys under these prefixes without BIP173's length limit ([Cardano addresses and keys](#cardano-addresses-and-keys)); the Activity Viewer takes only `addr1…` and `stake1…` texts and refuses a public key, which names no address, and the connected tools' public-input guard refuses any secret-key prefix.

<a id="standard-cip8"></a>

### CIP-8 and CIP-30: Cardano message signing

[CIP-8](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0008/README.md) signs a message as a COSE_Sign1 structure whose protected header names the EdDSA algorithm and the address, with an optional "hashed" mode over the message's BLAKE2b-224. [CIP-30](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0030/README.md)'s `signData`, the dApp bridge of Eternl, Lace, Yoroi and other browser wallets, returns it with a COSE_Key of the signer. The Deriver's [message signing](#message-signing-and-verification) signs a base or enterprise address with its payment key and a reward address with its stake key, the message as UTF-8 text, not hashed. Verification accepts a key only when its hash is the address's own and reads the structure strictly. It refuses a payload marked "hashed": `signData` signs the message itself, and the signature does not cover that flag.

<a id="standard-cip11"></a>

<a id="standard-cip1852"></a>

### CIP-11 and CIP-1852: Cardano HD wallets and the stake key

[CIP-1852](https://github.com/cardano-foundation/CIPs/blob/master/CIP-1852/README.md) gives Shelley wallets `m/1852'/1815'/account'/role/index` below the [CIP-3](#cip-3-cardano-wallet-key-generation) master: role 0 for receive addresses, 1 for change and 2 for the stake key; later CIPs add roles 3 to 5 for governance keys. [CIP-11](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0011/README.md) puts the stake key on role 2 with index 0 only; as the stake key is half of every base address, another index would give other base addresses. The Deriver derives roles 0, 1 and 2 ([roles](#cardano-roles-cip-1852)) but not 3 to 5 (CIP-105's DRep and committee keys), and the Scanner's seed discovery scans the same layout.

<a id="standard-cip19"></a>

### CIP-19: Cardano addresses

[CIP-19](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0019/README.md) defines Shelley addresses: a header byte with the address type and the network, then 28-byte BLAKE2b-224 hashes of the payment and stake keys ([Cardano addresses and keys](#cardano-addresses-and-keys)). Plain keys give types 0 (base: payment and stake), 6 (enterprise: payment only, so no staking rewards) and 14 (reward: stake only). The Deriver writes all three on mainnet, the [Wallet Matcher](#wallet-matcher) reads a pasted one strictly, and the Scanner and the Activity Viewer look them up through their provider.

<a id="standard-dip2"></a>

### DIP2: Special transactions

[DIP2](https://github.com/dashpay/dips/blob/master/dip-0002.md) lets a Dash transaction of version 3 carry a type number and an extra payload after the lock time, used by masternode registrations, coinbase data and other special transactions. The Inspector's [PSBT decoder](#inspect-psbt) reads the version, the type and the payload, as its own field, in a Dash Core PSBT's transaction and in the previous transactions it carries. It follows Dash Core v24.0.6: the payload has a length prefix and exists only when the version is 3 or more and the type is not 0, so a payload without its length or with a byte after it is refused. Its self-test frames a [DIP4](https://github.com/dashpay/dips/blob/master/dip-0004.md) coinbase payload and reads an asset-lock PSBT. In both editions.

<a id="standard-dip9"></a>

### DIP9: Feature derivation paths

[DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md) gives Dash `m/9'/coin_type'/feature'/…` for Dash-only key families: 3' masternode keys, 4' CoinJoin, 5' identities ([DIP13](#dip13-identities-in-hd-wallets)), 15' and 16' DashPay ([DIP15](#dip14-and-dip15-dashpay-and-256-bit-child-indexes)) and 17' Platform payments ([DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)). A wallet that scans only BIP44 does not see them. The Deriver derives the [CoinJoin](#dash-coinjoin-dip9) chains, which the Scanner also scans, and the [masternode](#dash-masternode-keys-dip9) keys: 1' voting, 2' owner, 3' the [BLS](#bls12-381) operator key and 4' the Evonode node key ([DIP28](#dip28-evolution-masternodes)). In both editions.

<a id="standard-dip13"></a>

### DIP13: Identities in HD wallets

[DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md) derives Dash Platform identity keys under feature 5'. Authentication keys are at `m/9'/5'/5'/0'/key_type'/identity_index'/key_index'`, key type 0' for secp256k1. Funding keys, whose asset locks pay for an identity, are at `m/9'/5'/5'/1'/index` for registration, `m/9'/5'/5'/2'/…` for top-ups and `m/9'/5'/5'/3'/index'` for invitations. The Deriver's [Identity](#dash-identity-dip13) and [Identity funding](#dash-identity-funding-dip13) tabs derive them, invitations both hardened and not, plus features 4' and 5', which the text does not list. The Scanner finds identities with an identity empty-gap limit, 20 by default. In both editions.

<a id="standard-dip14"></a>

<a id="standard-dip15"></a>

### DIP14 and DIP15: DashPay and 256-bit child indexes

[DIP14](https://github.com/dashpay/dips/blob/master/dip-0014.md) extends [BIP32](#bip32-hierarchical-deterministic-wallets) to 256-bit child indexes, so that a 32-byte identifier can be one step of a path; an index below 2^32 is derived exactly as in BIP32. [DIP15](https://github.com/dashpay/dips/blob/master/dip-0015.md), DashPay, gives each contact its own chain for paying you, `m/9'/5'/15'/account'/(your identity ID)/(contact's identity ID)/index`, so a restored wallet finds those payments only by deriving each contact's chain. The Deriver's [DashPay](#dashpay-dip15) tab implements DIP14's ordinary private step only, as hardened 256-bit steps are not needed, and never repeats a refused ID in its message. In both editions.

<a id="standard-dip17"></a>

<a id="standard-dip18"></a>

### DIP17 and DIP18: Dash Platform payment keys and addresses

[DIP17](https://github.com/dashpay/dips/blob/master/dip-0017.md) derives Dash Platform payment keys at `m/9'/coin_type'/17'/account'/key_class'/index`, key class 0' for receive keys and 1' reserved for change-like use; Platform balances live on these keys, not on Dash Core's addresses. [DIP18](https://github.com/dashpay/dips/blob/master/dip-0018.md) writes the address in [Bech32m](#bip173-and-bip350-bech32-and-bech32m) under "dash" or, on testnet, "tdash": a type byte, P2PKH (dash1k…) or P2SH (dash1s…), and a 20-byte HASH160 ([Dash Platform address](#dash-platform-address)). The Deriver's [Platform](#dash-platform-dip17-and-dip18) tab derives both key classes, and its Dash multisig gives the Core and the Platform P2SH address of one redeem script. The Scanner scans these paths through the Evo SDK and, with the Activity Viewer, reads Platform addresses. In both editions.

<a id="standard-dip28"></a>

### DIP28: Evolution masternodes

[DIP28](https://github.com/dashpay/dips/blob/master/dip-0028.md) introduces Evonodes, masternodes that also run Dash Platform. Each registers a Platform node ID made from an Ed25519 key: the first 20 bytes of the key's SHA-256, not its HASH160. The Deriver's [Masternode](#dash-masternode-keys-dip9) tab derives the node key by [SLIP-10](#slip-10-key-derivation-on-other-curves) at `m/9'/5'/3'/4'/index'`, all hardened, as dashj and the Platform wallet library do (DIP28 fixes no path), and shows the node ID. In both editions.

<a id="standard-eip55"></a>

<a id="format-eip55"></a>

### EIP-55: Checksummed Ethereum addresses

An Ethereum address is 0x and 40 hex digits, the last 20 bytes of Keccak-256 of the uncompressed public key without its 0x04 byte. [EIP-55](https://eips.ethereum.org/EIPS/eip-55) hides a checksum in the case: each letter a–f is upper case when the matching digit of Keccak-256 of the lowercase address is 8 or more, as in `0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed`. About 15 letters carry check bits, so a random typo passes about once in 4000. One key has the same address on Ethereum, Ethereum Classic and every EVM network, so funds sent on the wrong network still belong to it, though the wallet must add that network to see them. The Deriver writes the 0x addresses of [Ethereum](#ethereum) and the EVM networks, [Ethereum Classic](#ethereum-classic), Hedera's ECDSA alias and Injective's 0x form in EIP-55 case. The connected tools accept a pasted address in one case without a check and refuse a mixed-case one whose checksum is wrong.

<a id="standard-eip155"></a>

### EIP-155: Chain IDs

[EIP-155](https://eips.ethereum.org/EIPS/eip-155) gives every EVM chain a chain ID and puts it into each signed transaction, so that a transaction for one chain cannot be replayed on another. As one 0x address exists on every EVM network, the Scanner and the Activity Viewer read an account only from an endpoint that reports the expected chain ID, and name the reported ID in the result. An [EIP-191](#eip-191-signed-data) message signature carries no chain ID and is valid on every EVM network.

<a id="standard-eip191"></a>

### EIP-191: Signed data

[EIP-191](https://eips.ethereum.org/EIPS/eip-191) starts every signed message with 0x19 and a version byte, so that it can never be read as a transaction. Version 0x45 is `personal_sign`: "\x19Ethereum Signed Message:\n", the message's length in bytes in decimal and the message, hashed with Keccak-256 and signed with a recoverable secp256k1 signature. The Deriver's [message signing](#message-signing-and-verification) writes it for Ethereum (valid on every EVM network), Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain, Polygon and, as one of two formats, Injective, and verifies by recovering the signer's address. Tron ([TIP-191](#tip-191-tron-signed-messages)) and Hedera ([HIP-820](#hip-820-hedera-message-signing)) use the same envelope under another name. Versions 0x00 and 0x01 are not offered.

<a id="standard-hip820"></a>

### HIP-820: Hedera message signing

[HIP-820](https://github.com/hashgraph/hedera-improvement-proposal/blob/main/HIP/hip-820.md) defines `hedera_signMessage` for WalletConnect: the message under the prefix "\x19Hedera Signed Message:\n" and its length, signed as Hedera signs transactions, Ed25519 over the bytes and ECDSA over their Keccak-256. The Deriver's [message signing](#message-signing-and-verification) signs and verifies it for both kinds of [Hedera](#hedera) key. The reference implementation counts the length in UTF-16 units and a later proposal in UTF-8 bytes; they agree only for ASCII, so the Deriver signs ASCII text only.

<a id="standard-nep413"></a>

### NEP-413: NEAR message signing

[NEP-413](https://github.com/near/NEPs/blob/master/neps/nep-0413.md) defines a wallet's `signMessage`: Ed25519 over the SHA-256 of a four-byte tag 2^31 + 413 and the Borsh encoding of the message, a 32-byte nonce, the recipient and an optional callback URL. The nonce and the recipient keep a signature for one app from being replayed to another. The Deriver's [message signing](#message-signing-and-verification) signs and verifies it for [NEAR](#near) rows, with a recipient of up to 256 characters and an optional callback URL of up to 2,048.

<a id="standard-sep5"></a>

### SEP-5: Stellar key derivation

[SEP-5](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0005.md) derives Stellar accounts from a BIP39 phrase with [SLIP-10](#slip-10-key-derivation-on-other-curves) Ed25519 at `m/44'/148'/x'`, one account per index x, so the same phrase shows the same accounts in every Stellar wallet that follows it. The Deriver's [Stellar](#stellar) tab derives account i with its G… account ID and S… secret seed ([SEP-23](#sep-23-stellar-strkey)), and the Scanner's seed discovery reads the same accounts.

<a id="standard-sep23"></a>

<a id="format-stellar"></a>

### SEP-23: Stellar StrKey

[SEP-23](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md) specifies StrKey, Stellar's text form of keys: unpadded Base32 (A–Z, 2–7) of a version byte, the 32-byte key and a CRC-16 (XModem) checksum, low byte first, 56 characters in all. The version byte sets the first letter: the account ID, the Ed25519 public key, starts with G (version 6 shifted left by 3), and the secret seed, the 32-byte Ed25519 seed, with S (version 18 shifted left by 3). The Deriver shows both for Stellar rows; Advanced mode adds the public key in hex. A Stellar account exists only after it receives the minimum balance. The public-input guard of every connected build, in both editions, refuses any text shaped like a secret seed, even with a wrong checksum. **⚠ An S… secret seed gives full control of the account.**

<a id="standard-sep53"></a>

### SEP-53: Stellar message signing

[SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md) signs a message with the account's Ed25519 key over the SHA-256 of "Stellar Signed Message:\n" followed by the message; unlike [EIP-191](#eip-191-signed-data), it has no length field. Freighter, the Stellar SDKs and stellar-cli write this form, so a signature from the Deriver verifies in them, and one of theirs verifies in the Deriver. The Deriver's [message signing](#message-signing-and-verification) signs and verifies it for [Stellar](#stellar) rows.

<a id="standard-slip10"></a>

### SLIP-10: Key derivation on other curves

[SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md) extends [BIP32](#bip32-hierarchical-deterministic-wallets) to other curves. For [Ed25519](#ed25519) the master key is HMAC-SHA512 of the seed under "ed25519 seed", and every child is hardened. BIP32's normal derivation adds a tweak to the private scalar so that the parent public key plus the tweak times G gives the child public key; an Ed25519 private key is a seed hashed before use, so a tweak would change the public key unpredictably. Each child seed is therefore HMAC-SHA512 of the parent seed and the index, keyed by the chain code, and no public key derives child public keys: Ed25519 coins have no xpub and no watch-only account key. The Deriver uses SLIP-10 for [Solana](#solana), [Stellar](#stellar), [NEAR](#near), [TON](#ton)'s Trust Wallet and Ledger paths, [Hedera](#hedera)'s Ed25519 keys and Dash's Evonode node key ([DIP28](#dip28-evolution-masternodes)), the only one in the Dash Community Edition. Cardano uses BIP32-Ed25519 instead ([CIP-3](#cip-3-cardano-wallet-key-generation)).

<a id="standard-slip39"></a>

### SLIP-39: Shamir's secret sharing for mnemonic codes

[SLIP-39](https://github.com/satoshilabs/slips/blob/master/slip-0039.md) splits a master secret of 16 to 32 bytes, an even number, into shares written in its own 1,024-word list, 10 bits per word, each closed by a three-word RS1024 checksum. Shares form up to 16 groups of up to 16 shares, with a group threshold and a threshold in each group; a threshold of shares rebuilds the secret by Shamir sharing over GF(256) ([Shamir secret sharing](#shamir-secret-sharing)). Each share carries the set's random 15-bit identifier, the iteration exponent, the extendable flag, its index and the thresholds.

An optional passphrase of printable ASCII (code points 32 to 126) encrypts the secret with a four-round Feistel cipher whose rounds use PBKDF2-HMAC-SHA256, 10,000 × 2^e iterations in all for iteration exponent e. Nothing verifies it: a wrong passphrase gives a different, valid-looking secret. With the extendable flag set, the identifier is left out of the salt, so more share sets can be made later for the same secret and passphrase; with it cleared, the identifier is the salt. The Deriver's [SLIP-39 panel](#slip-39-shares), in both editions, splits BIP39 entropy into one group with exponent 1 and reads multi-group sets from other software. A Trezor uses the master secret directly as its seed, so it opens the same shares as a different wallet.

<a id="standard-slip44"></a>

### SLIP-44: Registered coin types

[SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) registers the `coin_type'` numbers of the second [BIP44](#bip44-multi-account-hierarchy) level, so that two coins never share a branch by accident. The tools use 0 Bitcoin (1 on every testnet), 2 Litecoin, 3 Dogecoin, 5 Dash, 60 Ethereum and every EVM network, 61 Ethereum Classic, 118 Cosmos, 133 Zcash, 144 XRP, 145 Bitcoin Cash, 148 Stellar, 195 Tron, 397 NEAR, 501 Solana, 607 TON, 1815 Cardano, 3030 Hedera and 9000 Avalanche's X-Chain and P-Chain. Injective, Avalanche's C-Chain, BNB Smart Chain and Polygon derive at Ethereum's 60, as their wallets do; SLIP-44 also lists 9005 for the C-Chain, 9006 for BNB Smart Chain and 966 for Polygon's former MATIC, which these wallets do not use. The Deriver offers Bitcoin Cash at 0 as well as 145, and Ethereum Classic wallets that keep 60 show the Ethereum addresses.

<a id="standard-slip132"></a>

### SLIP-132: Extended key version bytes

[SLIP-132](https://github.com/satoshilabs/slips/blob/master/slip-0132.md) registers version bytes whose prefix names an extended key's address type: ypub (0x049D7CB2) for nested SegWit and zpub (0x04B24746) for native SegWit on mainnet, upub and vpub on testnet. The Scanner's [watch-only discovery](#public-key-search) accepts these Bitcoin forms, takes the address type and network from the prefix, scans on that network whatever the Network field says, and accepts only an account key (depth 3) or a branch key (depth 4). The Deriver writes the plain xpub or tpub of [BIP32](#bip32-hierarchical-deterministic-wallets) and gives the address type in a descriptor ([BIP380](#bip380-to-bip394-output-script-descriptors)).

<a id="standard-tip191"></a>

### TIP-191: Tron signed messages

[TIP-191](https://github.com/tronprotocol/tips/blob/master/tip-191.md) brings the 0x19 prefix of [EIP-191](#eip-191-signed-data) to Tron: TronWeb's `signMessageV2`, used by TronLink and the Ledger Tron app, signs Keccak-256 of "\x19TRON Signed Message:\n", the message's length in bytes and the message. The Deriver's [message signing](#message-signing-and-verification) signs and verifies it for [Tron](#tron)'s T… addresses and, like TronWeb's verifier, refuses an s value in the upper half. TronWeb's older hex-only `signMessage` is not offered.

<a id="standard-ton-mnemonic"></a>

### TON phrase (ton-crypto)

TON's own phrase is specified by its reference implementation, [ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts): 24 words of the English BIP39 list without BIP39's checksum or passphrase. The entropy is HMAC-SHA512 keyed by the words joined with spaces, over an empty password. A phrase is valid when PBKDF2-SHA512 of the entropy with the salt "TON seed version", 390 rounds, begins with a zero byte, which about one random phrase in 256 does. The Ed25519 key is the first 32 bytes of PBKDF2-SHA512 with the salt "TON default seed", 100,000 rounds. The Telegram wallet and TON's own wallets keep this phrase. The Deriver's [TON](#ton) "Telegram wallet" tab reads it and can draw a BIP39 phrase that also passes TON's check ([Telegram wallet phrase](#generate-a-phrase-the-telegram-wallet-accepts)); Trust Wallet and Ledger use [SLIP-10](#slip-10-key-derivation-on-other-curves) instead.

<a id="standard-zip32"></a>

### ZIP-32: Shielded HD wallets

[ZIP-32](https://github.com/zcash/zips/blob/main/zips/zip-0032.rst) is the BIP32 of Zcash's shielded keys: a seed of 32 to 252 bytes gives a Sapling and an Orchard master key, hardened children give an account at `m/32'/coin_type'/account'`, and under it a diversifier index j gives many addresses of one key. The Deriver derives Zcash's Orchard and Sapling accounts at coin type 133 ([Zcash shielded](#zcash-shielded-orchard-and-sapling-zip-32)) and Dash's Orchard account at coin type 5 ([Dash shielded](#dash-shielded-orchard-zip-32)), the latter in both editions, but no change keys. [Jubjub](#jubjub) and [Pallas and Vesta](#pallas-and-vesta) describe the curves and the code.

<a id="standard-zip173"></a>

### ZIP-173: Bech32 for Zcash

[ZIP-173](https://github.com/zcash/zips/blob/main/zips/zip-0173.rst) adopts [Bech32](#bip173-and-bip350-bech32-and-bech32m) for Zcash's Sapling addresses and keys, with "zs" for mainnet payment addresses, and drops BIP173's 90-character limit, which the extended keys would exceed; a `zs1` address has 78 characters. Zcash wallets and exchanges that do not read unified addresses still accept it. The Deriver shows the zs1… address of each index with a Sapling receiver, and the [Wallet Matcher](#wallet-matcher) reads one in lower or upper case, not mixed. Mainnet only.

<a id="standard-zip316"></a>

### ZIP-316: Unified addresses and viewing keys

[ZIP-316](https://github.com/zcash/zips/blob/main/zips/zip-0316.rst) bundles receivers into one unified address (u1…) and viewing keys into a unified full or incoming viewing key (uview…, uivk…), mixed by F4Jumble and written in Bech32m without a length limit; a reader keeps items it does not recognise, and the payer's wallet picks the best pool it supports. Revision 0 is Active, Revision 2 still a Draft. The Deriver shows unified addresses for Zcash rows ([Zcash forms](#zcash-address-and-key-forms)), and the [Wallet Matcher](#wallet-matcher) decodes Revision 0 and refuses Revision 2 (zu, tu, uvf, uvi) and testnet encodings.

<a id="curve-overview"></a>

## Elliptic curves

Every key the tools derive lives on an elliptic curve whose base point G generates a group of prime order n: a [private key](#private-key) is a number k from 1 to n − 1, the [public key](#public-key) the point k · G. Finding k from the public key takes about √n steps, about 2^128 on a 256-bit curve. A large enough quantum computer running Shor's algorithm would break every curve below; none exists today. Noble (`@noble/curves` 2.5.0) does the arithmetic for secp256k1, Ed25519, Jubjub and BLS12-381, and the `orchard` Rust crates in WebAssembly do it for Pallas. Hedera's ECDSA keys are secp256k1 keys, as the object identifier in their DER prefix shows. The Dash Community Edition has only secp256k1, BLS12-381, Ed25519 for the Platform node key and Pallas. [Curves, signatures and addresses by coin](#curves-signatures-and-addresses-by-coin) lists every coin.

<a id="curve-bls12-381"></a>

### BLS12-381

BLS12-381 is a pairing-friendly Weierstrass curve that Sean Bowe designed for Zcash's Sapling upgrade in 2017 ([Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf)), with a 381-bit base field, a 255-bit prime order and groups G1 (48-byte compressed points) and G2 (96 bytes). BLS signatures need no nonce, and signatures on one message aggregate into one. Dash uses the curve for masternode operator keys and quorum signatures. The Deriver derives the operator key at the [DIP9](#dip9-feature-derivation-paths) path as dashbls's "BLS HD" does, with HMAC-SHA256 keyed `BLS HD seed` instead of BIP32's HMAC-SHA512, and shows its [two public-key forms](#dash-masternode-key-forms). It signs nothing with BLS, and the secret, a JavaScript BigInt, cannot be wiped.

<a id="concept-curve-table"></a>

### Curves, signatures and addresses by coin

The table lists every coin and the key types of Dash Platform, Dash masternodes and the Zcash shielded pools. Each coin's section names its [key tree and paths](#derivation-path). Arbitrum One, OP Mainnet, Base and Gnosis are entries of their own only in the Discovery Scanner, which derives them at Ethereum's paths, and in the Activity Viewer. The Deriver shows their addresses under Ethereum, and names the first three as networks of USDC.

| Coin or key type                      | Curve                   | Signatures                        | Address format                                                                                                                            |
| ------------------------------------- | ----------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [Bitcoin](#bitcoin)                   | secp256k1               | ECDSA; BIP340 Schnorr for Taproot | [Base58Check](#base58check) 1…, 3…; [Bech32](#bip173-and-bip350-bech32-and-bech32m) bc1q…; Bech32m bc1p…; [sp1…](#bip352-silent-payments) |
| [Dash](#dash)                         | secp256k1               | ECDSA                             | Base58Check X…, 7…                                                                                                                        |
| Dash Platform payment keys            | secp256k1               | ECDSA                             | [Bech32m dash1…](#dash-platform-address)                                                                                                  |
| Dash identity keys                    | secp256k1               | ECDSA (key type ECDSA_SECP256K1)  | none; registered on Platform                                                                                                              |
| Dash identity funding keys            | secp256k1               | ECDSA                             | Base58Check X…                                                                                                                            |
| DashPay contact keys                  | secp256k1               | ECDSA                             | Base58Check X…                                                                                                                            |
| Dash masternode owner and voting keys | secp256k1               | ECDSA                             | Base58Check X…                                                                                                                            |
| Dash masternode operator key          | BLS12-381               | BLS                               | 48-byte [public key in hex](#dash-masternode-key-forms)                                                                                   |
| Dash Evonode Platform node key        | Ed25519                 | EdDSA                             | 20-byte [node ID in hex](#dash-masternode-key-forms)                                                                                      |
| Dash shielded (Orchard)               | Pallas                  | RedPallas                         | [Bech32m dash1…](#dash-shielded-address)                                                                                                  |
| [Ethereum](#ethereum)                 | secp256k1               | ECDSA, recoverable                | [0x + 40 hex, EIP-55](#eip-55-checksummed-ethereum-addresses)                                                                             |
| [Litecoin](#litecoin)                 | secp256k1               | ECDSA                             | L…, M… (old 3…), ltc1q…                                                                                                                   |
| [Dogecoin](#dogecoin)                 | secp256k1               | ECDSA                             | D…                                                                                                                                        |
| [Bitcoin Cash](#bitcoin-cash)         | secp256k1               | ECDSA                             | [CashAddr](#cashaddr) bitcoincash:q…; legacy 1…                                                                                           |
| [Zcash](#zcash) transparent           | secp256k1               | ECDSA                             | [t1…](#zcash-address-and-key-forms)                                                                                                       |
| Zcash Sapling                         | Jubjub                  | RedJubjub                         | [zs1…](#zcash-address-and-key-forms), inside u1…                                                                                          |
| Zcash Orchard                         | Pallas                  | RedPallas                         | [u1…](#zcash-address-and-key-forms) (ZIP-316)                                                                                             |
| [XRP](#xrp)                           | secp256k1               | ECDSA                             | [r…](#xrp-classic-address)                                                                                                                |
| [Tron](#tron)                         | secp256k1               | ECDSA, recoverable                | [T…](#tron-address)                                                                                                                       |
| [Ethereum Classic](#ethereum-classic) | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| [Avalanche](#avalanche) C-Chain       | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| Avalanche X-Chain and P-Chain         | secp256k1               | ECDSA                             | [X-avax1…, P-avax1…](#avalanche-x-chain-and-p-chain-addresses)                                                                            |
| [BNB Smart Chain](#bnb-smart-chain)   | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| [Polygon](#polygon)                   | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| [Cosmos](#cosmos)                     | secp256k1               | ECDSA (ADR-036 for messages)      | [cosmos1…](#cosmos-and-injective-addresses)                                                                                               |
| [Injective](#injective)               | secp256k1               | ECDSA (eth_secp256k1)             | [inj1…](#cosmos-and-injective-addresses)                                                                                                  |
| [Solana](#solana)                     | Ed25519                 | EdDSA                             | [base58 public key](#solana-address-and-key)                                                                                              |
| [Stellar](#stellar)                   | Ed25519                 | EdDSA                             | [StrKey G…](#sep-23-stellar-strkey)                                                                                                       |
| [NEAR](#near)                         | Ed25519                 | EdDSA                             | [64 hex implicit account](#near-implicit-account-and-keys)                                                                                |
| [Hedera](#hedera)                     | Ed25519 or secp256k1    | EdDSA or ECDSA                    | [alias 0.0.(DER key)](#hedera-keys-and-account-alias); 0x for ECDSA                                                                       |
| [TON](#ton)                           | Ed25519                 | EdDSA                             | [UQ…, EQ…](#ton-address)                                                                                                                  |
| [Cardano](#cardano)                   | Ed25519 (BIP32-Ed25519) | EdDSA                             | [addr1…, stake1…](#cardano-addresses-and-keys)                                                                                            |
| [Arbitrum One](#arbitrum-one)         | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [OP Mainnet](#op-mainnet)             | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [Base](#base)                         | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [Gnosis](#gnosis)                     | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [USDT (Tether)](#usdt-tether)         | as the network's coin   | as the network's coin             | the address of the network's coin                                                                                                         |
| [USDC](#usdc)                         | as the network's coin   | as the network's coin             | the address of the network's coin                                                                                                         |

The Signatures column names the scheme each chain verifies. The tools sign only messages, with the schemes of the [message signing](#message-signing-and-verification) panel; they sign no transactions and make no RedPallas, RedJubjub or BLS signatures.

<a id="curve-ed25519"></a>

### Ed25519

Ed25519 is EdDSA on the twisted Edwards curve −x² + y² = 1 + d·x²·y² over the field of p = 2^255 − 19, standardised in [RFC 8032](https://www.rfc-editor.org/rfc/rfc8032), with cofactor 8 and about 128 bits of security. Its private key is a 32-byte seed whose SHA-512 gives the scalar, clamped (lowest three bits and highest bit cleared, second-highest set), and a secret nonce prefix; public keys are 32 bytes and signatures 64. The nonce is SHA-512 of the prefix and the message, so signatures are deterministic. The tools verify one signature at a time under RFC 8032's strict rules, as libsodium does. Because the seed is hashed before use, Ed25519 children are hardened only under [SLIP-10](#slip-10-key-derivation-on-other-curves), while Cardano's BIP32-Ed25519 works on the hashed key ([CIP-3](#cip-3-cardano-wallet-key-generation)).

<a id="curve-jubjub"></a>

### Jubjub

Jubjub is the twisted Edwards curve −u² + v² = 1 + d·u²·v² that the Zcash developers defined for Sapling (2018) in the [Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf), over the 255-bit scalar field of [BLS12-381](#bls12-381), with cofactor 8 and a 252-bit prime subgroup order. Sapling signs with RedJubjub. An address joins an 11-byte diversifier and a 32-byte point; about half of the diversifiers give no point, so some Zcash rows show an Orchard receiver only. The Deriver derives Sapling keys in TypeScript on Noble's Jubjub along the Sapling tree of [ZIP-32](#zip-32-shielded-hd-wallets), hardened only. It makes no proofs and signs nothing, and the BigInt scalars Noble creates cannot be wiped.

<a id="curve-pallas-vesta"></a>

### Pallas and Vesta

Pallas and Vesta are short Weierstrass curves sharing the equation y² = x³ + 5 ([Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf)). Pallas lies over a prime p just above 2^254 with prime order q, Vesta over q with order p, a cycle that lets proofs on one curve check arithmetic of the other. Zcash's Orchard pool and Dash's shielded pool keep keys and addresses on Pallas and sign with RedPallas. A raw address is an 11-byte diversifier and a 32-byte point, and every index j below 2^88 gives one. The tools never compute on Pallas in JavaScript: Zcash keys come from the `orchard` 0.16.0 crate built without its proving circuit, Dash keys from Dash's pinned fork `dashified-0.14.1`. They build no proofs and sign nothing.

<a id="curve-secp256k1"></a>

### secp256k1

secp256k1 is the short Weierstrass curve y² = x³ + 7 over the prime field of p = 2^256 − 2^32 − 977 ([SEC 2](https://www.secg.org/sec2-v2.pdf), section 2.4.1), with a 256-bit prime order n and cofactor 1. A public key takes 33 bytes compressed or 65 uncompressed, and Taproot keeps only the 32-byte x ([BIP340](#bip340-schnorr-signatures)). [BIP32](#bip32-hierarchical-deterministic-wallets) allows normal children because a child key is the parent key plus a tweak modulo n. An ECDSA nonce that repeats or is predictable reveals the private key, so the Noble signer derives it by [RFC 6979](https://www.rfc-editor.org/rfc/rfc6979) from the key and the message hash, without extra entropy. That gives the recoverable 65-byte signatures of Ethereum and Tron and the 64-byte low-S r ‖ s signatures of Cosmos, Injective and Hedera. Where the format requires it ([ADR-036](#adr-036-cosmos-arbitrary-message-signing), Tron), the tools sign with low S, since some verifiers accept only the lower of (r, s) and (r, n − s).

<a id="concept-keys-overview"></a>

## Keys and formats

A wallet is a tree of key pairs grown from one secret: the recovery phrase gives a seed, the seed gives a master key, and a derivation path leads from the master key to each account and address. Every key is a number or a point on one of the [elliptic curves](#elliptic-curves), and the strings a wallet shows encode those numbers with a prefix and, usually, a checksum. Five formats are described with their standard instead: Bech32 and Bech32m ([BIP173](#bip173-and-bip350-bech32-and-bech32m), [BIP350](#bip173-and-bip350-bech32-and-bech32m)), BIP38 encrypted keys ([BIP38](#bip38-passphrase-protected-private-key)), EIP-55 addresses ([EIP-55](#eip-55-checksummed-ethereum-addresses)), Stellar StrKey ([SEP-23](#sep-23-stellar-strkey)) and Silent Payment addresses ([BIP352](#bip352-silent-payments)).

<a id="format-avalanche"></a>

### Avalanche X-Chain and P-Chain addresses

An X-Chain or P-Chain address is the chain's alias, a hyphen and a [Bech32](#bip173-and-bip350-bech32-and-bech32m) string (BIP173, not Bech32m) of the 20-byte HASH160 of the compressed secp256k1 public key, as [avalanchejs](https://github.com/ava-labs/avalanchejs/blob/master/src/utils/address.ts) and Avalanche's [cryptographic primitives](https://build.avax.network/docs/rpcs/other/standards/cryptographic-primitives) define it. Its prefix is `avax` on mainnet and `fuji` on the Fuji testnet, so one key gives `X-avax1…` and `P-avax1…` on mainnet and `X-fuji1…` on Fuji. The X-Chain and P-Chain addresses of one key differ only in the alias, and the Bech32 checksum does not cover the alias. The C-Chain is an EVM chain and uses 0x addresses instead ([Avalanche](#avalanche)). Private keys are shown in [hex](#hex).

<a id="format-base58check"></a>

### Base58Check

Base58 writes bytes with 58 characters, leaving out 0, O, I and l, which are easy to confuse. Base58Check puts a version byte (or bytes) in front, which sets the first character, and appends the first 4 bytes of SHA-256(SHA-256(payload)) as a checksum; each leading zero byte becomes a leading 1, so lengths vary slightly.

| Use                         | Version    | Starts with |
| --------------------------- | ---------- | ----------- |
| Bitcoin P2PKH, P2SH         | 0x00, 0x05 | 1, 3        |
| Bitcoin testnet P2PKH, P2SH | 0x6F, 0xC4 | m or n, 2   |
| Dash P2PKH, P2SH            | 76, 16     | X, 7        |
| Dash testnet P2PKH, P2SH    | 140, 19    | y, 8 or 9   |
| Litecoin P2PKH, P2SH        | 48, 50     | L, M        |
| Dogecoin P2PKH, P2SH        | 30, 22     | D, 9 or A   |

The same encoding carries [WIF](#wif-wallet-import-format) keys, [extended keys](#extended-keys), BIP38 keys, and the addresses of [Zcash's transparent pool](#zcash-address-and-key-forms) and [Tron](#tron-address). [XRP](#xrp-classic-address) uses it with its own alphabet, while Solana and NEAR use plain base58 without a checksum. The string is case-sensitive, and its checksum catches almost every typo but not a coin mix-up: Bitcoin Cash's legacy addresses keep Bitcoin's version bytes, so both start with 1.

<a id="format-cardano"></a>

### Cardano addresses and keys

Cardano addresses ([CIP-19](#cip-19-cardano-addresses)) are Bech32 without a length limit over a header byte and 28-byte BLAKE2b-224 hashes of Ed25519 public keys: the base address `addr1q…` (103 characters) of a payment and a stake key, which wallets show first; the enterprise address `addr1v…` (58) of a payment key alone, outside staking; and the reward address `stake1u…` (59) of the stake key, where staking rewards accrue.

Keys carry [CIP-5](#cip-5-bech32-prefixes-for-cardano) prefixes: `addr_vk`, `addr_xvk` and `addr_xsk` for payment keys, `stake_vk`, `stake_xvk` and `stake_xsk` for the stake key, `acct_xvk` and `acct_xsk` for the account, `root_xsk` for the root. A vk is the 32-byte public key, an xvk adds the 32-byte chain code, an xsk is the 64-byte kL ‖ kR with the chain code; the Deriver also shows the 128-byte hex of cardano-cli's .skey files (kL ‖ kR ‖ public key ‖ chain code). An acct_xvk derives every address of the account, like an xpub, and reveals its whole history. A restore must use the [CIP-3](#cip-3-cardano-wallet-key-generation) root (Icarus, Icarus-Trezor or Ledger) that its device or app used. **⚠ root_xsk and acct_xsk control every address below them.**

<a id="format-cashaddr"></a>

### CashAddr

CashAddr, Bitcoin Cash's address format ([specification](https://github.com/bitcoincashorg/bitcoincash.org/blob/master/spec/cashaddr.md)), is the prefix `bitcoincash`, a colon and 42 characters in Bech32's alphabet: a version byte, the 20-byte HASH160 and an 8-character (40-bit) BCH checksum that also covers the prefix. Version 0x00 (P2KH) starts the body with q and 0x08 (P2SH) with p, 54 characters in all; the tools also read the form without the prefix that wallets often show. The [CashTokens](https://github.com/cashtokens/cashtokens) upgrade (May 2023) adds token-aware forms of the same key and script hashes, 0x10 (z…) and 0x18 (r…), which a wallet shows to say it can receive tokens. Bitcoin Cash's P2SH32 output (May 2023), OP_HASH256 of the redeem script, has a 256-bit CashAddr: the version byte's size bits are 3 (0x0b), and the body is 61 characters, such as `bitcoincash:pwnk8vx6fj3e962djysqr0n0mv8xcam2txtmj80kx84n6ckpgw4v6wzd6m5ly`; the Inspector shows it and reads it in `addr()`. The Deriver shows the q… form, and the [Wallet Matcher](#wallet-matcher) reads a z… address as the q… address of the same hash.

Advanced mode adds the legacy Base58Check form (1…), which Bitcoin Cash wallets still accept and which looks exactly like a Bitcoin address. **⚠ Sending Bitcoin to a Bitcoin Cash legacy address, or the reverse, sends it on the wrong chain.** CashAddr exists to prevent that mix-up; wallets that predate it (2018) may not accept it.

<a id="concept-checksums"></a>

### Checksums

A checksum adds a few bits computed from the data so that most typing and copying errors are caught before a key or address is used. It detects mistakes; it neither proves who made a string nor protects it from deliberate change. How much it catches depends on its size:

| Where                                                                 | Checksum                         | What it catches                                                      |
| --------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------- |
| BIP39 phrase                                                          | 4 to 8 bits of SHA-256           | a random wrong word passes 1 time in 16 (12 words) or 256 (24 words) |
| [Base58Check](#base58check)                                           | 4 bytes of double SHA-256        | a random error passes about 1 time in 2^32                           |
| [CashAddr](#cashaddr)                                                 | 40-bit BCH code, prefix included | errors in the address and a wrong network prefix                     |
| [Stellar StrKey](#sep-23-stellar-strkey), [TON address](#ton-address) | CRC-16 (XModem)                  | a random error passes about 1 time in 65,536                         |

Bech32 and Bech32m (a 30-bit BCH code) and EIP-55 (letter case) are described with [BIP173](#bip173-and-bip350-bech32-and-bech32m) and [EIP-55](#eip-55-checksummed-ethereum-addresses). The [output descriptor](#output-descriptor-and-account-export) checksum (8 characters) and Hedera's optional 5-letter account checksum (HIP-15) catch mistyped descriptors and account numbers. [Hex](#hex), [Solana](#solana-address-and-key) and [NEAR](#near-implicit-account-and-keys) keys and addresses have none, so compare them in full. The TON phrase's check, which one random phrase in 256 passes, tells a TON phrase from a BIP39 phrase and is not an error check.

<a id="format-cosmos"></a>

### Cosmos and Injective addresses

Cosmos SDK chains write addresses in Bech32 with a chain-specific HRP that the checksum covers, so the same key hash looks different on each chain and wallets refuse another chain's HRP. The Cosmos Hub's `cosmos1…`, 45 characters, encodes HASH160 of the compressed secp256k1 public key, as Keplr and the Cosmos SDK derive it ([Cosmos](#cosmos)). Injective's `inj1…`, 42 characters, encodes the 20 Keccak-256 account bytes of an Ethereum address instead (eth_secp256k1), so the same key controls the 0x address shown in Advanced mode, and a Cosmos-style wallet that hashes with HASH160 shows a different inj1 address ([Injective](#injective)). Private keys are shown in [hex](#hex).

<a id="format-dash-masternode-keys"></a>

### Dash masternode key forms

The Deriver's [masternode rows](#dash-masternode-keys-dip9) show each key in the form `protx register` takes:

- owner and voting keys: secp256k1, as a Dash P2PKH address (X…), its HASH160 key ID in hex, the compressed public key and a Dash [WIF](#wif-wallet-import-format);
- operator key: [BLS12-381](#bls12-381), as a 32-byte secret in hex (dash.conf's `masternodeblsprivkey`) and the 48-byte public key in hex, in the basic encoding for ProRegTx version 2 and later and in dashbls's legacy encoding for version 1 and `protx register_legacy`;
- Platform node key: Ed25519 ([DIP28](#dip28-evolution-masternodes)), as 32-byte private and public keys in hex and the node ID, the first 20 bytes of SHA-256 of the public key (not HASH160), as `protx register_evo` takes it.

The two BLS encodings differ only in the flag bits of the first byte; the wrong one for the ProRegTx version registers a different key. **⚠ The operator secret signs for the masternode's quorum duties; keep it only on the masternode server.**

<a id="format-dash-platform-address"></a>

### Dash Platform address

Dash Platform payment addresses ([DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses), keys by [DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)) are Bech32m with HRP dash (mainnet) or tdash (testnet) over a type byte and the 20-byte HASH160 of a compressed secp256k1 key: 0xB0 for P2PKH, starting `dash1k` and 45 characters long on mainnet, or 0x80 for P2SH (`dash1s`).

The [Platform rows](#dash-platform-dip17-and-dip18) show the address, the compressed public key and the private key in raw hex, since DIP17 defines no Platform WIF; Advanced mode adds a Dash-compatible WIF of the same secret, the DIP18 display payload, the different DPP storage payload and the HRP. Platform addresses hold Platform credits. **⚠ They are not Dash Core addresses: Dash Core wallets do not accept them as payment addresses.**

<a id="format-dash-shielded-address"></a>

### Dash shielded address

Dash's shielded pool on Platform uses Orchard keys on [Pallas](#pallas-and-vesta), derived by [ZIP-32](#zip-32-shielded-hd-wallets) in Dash's pinned `orchard` fork compiled to WebAssembly ([Shielded](#dash-shielded-orchard-zip-32)). Each diversifier index gives a 43-byte Orchard receiver (11-byte diversifier, 32-byte pk_d), written as Bech32m with HRP dash or tdash over the type byte 0x10 and the receiver: 82 characters on mainnet, beginning `dash1z`.

The Deriver also shows the full, incoming and outgoing viewing keys. A viewing key reveals the account's shielded payments without allowing spending; the spending key allows both. **⚠ Treat every viewing key as private: anyone holding it sees the amounts and memos of the account's shielded transactions.**

<a id="concept-derivation-path"></a>

### Derivation path

A derivation path names one key in the tree: m is the master key, each "/" step derives a child by its index, and an apostrophe marks a [hardened](#hardened-and-normal-derivation) step (descriptors write h). [BIP43](#bip43-purpose-field) makes the first level a purpose number that names the scheme, and [BIP44](#bip44-multi-account-hierarchy) defines m / purpose' / coin_type' / account' / change / address_index:

- purpose' 44 is legacy P2PKH, 49 nested SegWit, 84 native SegWit, 86 Taproot, 352 Silent Payments, 48 multisig, 9 Dash's feature paths ([DIP9](#dip9-feature-derivation-paths)), 32 ZIP-32 and 1852 Cardano;
- coin_type' is the [SLIP-44](#slip-44-registered-coin-types) number, such as 0 for Bitcoin, 5 Dash, 60 Ethereum, 133 Zcash and 1815 Cardano, and 1 on every testnet;
- account' numbers independent accounts of one phrase from 0;
- change is 0 for receive and 1 for [change](#receive-and-change-addresses), and Cardano's role adds 2 for the stake key;
- address_index numbers the addresses from 0.

Each level takes indexes from 0 to 2^31 − 1 (2147483647), and a path has at most 255 steps. The Ed25519 coins harden every level, and Dash's identity, DashPay and Platform paths and Zcash's shielded accounts have shapes of their own; the [table by coin](#curves-signatures-and-addresses-by-coin) lists every coin's paths.

**⚠ The same phrase gives different addresses under each path, purpose, coin type or account.** A wallet that seems empty after a restore was often made under another path; the Scanner's [seed phrase search](#seed-phrase-search) checks the common ones.

<a id="concept-extended-keys"></a>

### Extended keys

An extended key packs a key with its chain code, depth, parent [fingerprint](#key-fingerprint) and child number, so that the holder can continue derivation. [BIP32](#bip32-hierarchical-deterministic-wallets) serialises it as 78 bytes in [Base58Check](#base58check), 111 characters, and its 4-byte version sets the prefix:

| Prefix     | Version (public, private) | Meaning                                                                                                     |
| ---------- | ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| xpub, xprv | 0x0488B21E, 0x0488ADE4    | BIP32 mainnet; Bitcoin, Dash, Litecoin, Bitcoin Cash, Zcash transparent, Ethereum and other secp256k1 coins |
| tpub, tprv | 0x043587CF, 0x04358394    | BIP32 testnet; Bitcoin and Dash testnet                                                                     |
| ypub, yprv | 0x049D7CB2, 0x049D7878    | [SLIP-132](#slip-132-extended-key-version-bytes) Bitcoin nested SegWit (BIP49)                              |
| zpub, zprv | 0x04B24746, 0x04B2430C    | SLIP-132 Bitcoin native SegWit (BIP84)                                                                      |
| upub, vpub | 0x044A5262, 0x045F1CF6    | SLIP-132 testnet nested and native SegWit                                                                   |
| dgub, dgpv | 0x02FACAFD, 0x02FAC398    | Dogecoin                                                                                                    |

The Deriver writes xpub and tpub for every BIP32 coin except Dogecoin and states the script type in an [output descriptor](#output-descriptor-and-account-export); the Discovery Scanner also reads ypub, zpub, upub and vpub. Dash Core uses Bitcoin's xpub and xprv on mainnet; the drkp and drkv prefixes of older Dash software are neither written nor read. A prefix is only a label: the same key under xpub or zpub derives the same public keys. The Ed25519 coins have no xpub, since SLIP-10 has no extended public key; Cardano and Zcash Sapling have extended forms of their own ([Cardano](#cardano-addresses-and-keys), [Zcash](#zcash-address-and-key-forms)).

**⚠ Any xprv, yprv, zprv, tprv, dgpv or \*\_xsk string is a private key for a whole subtree.** The connected tools refuse xprv, yprv, zprv, tprv, uprv and vprv keys (and the multisig Yprv, Zprv, Uprv, Vprv) pasted into their public inputs.

<a id="concept-hardened-derivation"></a>

### Hardened and normal derivation

In [BIP32](#bip32-hierarchical-deterministic-wallets), indexes from 0 to 2^31 − 1 give normal children and indexes from 2^31 (2147483648) hardened ones, written with an apostrophe: 0' is index 2^31. Both compute HMAC-SHA512 keyed by the parent's chain code. A normal child hashes the parent's public key and the index, so anyone with the parent's xpub can derive the child public keys and addresses, which is what watch-only wallets rely on. A hardened child hashes the parent's private key, so only its holder can derive it.

Standard paths harden purpose, coin type and account and leave change and address index normal: the account xpub derives all of the account's addresses, while the hardened account level keeps a leaked address key and the xpub from reaching other accounts or the master key ([account keys](#seed-master-key-and-account-keys)). [SLIP-10](#slip-10-key-derivation-on-other-curves) Ed25519 and ZIP-32 Orchard are hardened only. Cardano's BIP32-Ed25519 has both kinds, with the first three levels hardened. ZIP-32 Sapling also defines normal children, but the Deriver derives only its hardened account path, and Dash's masternode keys use a hardened index only for the Platform node key.

<a id="format-hedera"></a>

### Hedera keys and account alias

Hedera numbers an account 0.0.N when the network creates it, optionally with a 5-letter checksum (HIP-15). Before that, a key is named by its alias 0.0.(DER public key) ([HIP-32](https://hips.hedera.com/hip/hip-32)); sending HBAR to the alias creates the account, and the Discovery Scanner looks up the account number of an alias. The Deriver derives two kinds of key ([Hedera](#hedera)):

- Ed25519, the keys of HashPack and Hedera's SDK: the public key in DER, `302a300506032b6570032100` and the 32-byte key, the private key in PKCS#8 DER, `302e020100300506032b657004220420` and the 32-byte seed, as the Hiero SDK writes them, and as 32-byte hex;
- ECDSA (secp256k1): the public key in DER, `302d300706052b8104000a032200` (the secp256k1 object identifier) and the compressed key, the EVM address in EIP-55 form, and the private key as 32-byte hex.

A wallet that imports a key must be told whether it is Ed25519 or ECDSA: the DER prefixes say so, the raw hex does not.

<a id="format-hex"></a>

### Hex

Hexadecimal writes each byte as two digits from 0 to 9 and a to f. The tools show raw keys, hashes and payloads in lowercase hex: a 32-byte private key as 64 digits, a compressed secp256k1 public key as 66 digits starting 02 or 03, an uncompressed one as 130 starting 04, an Ed25519 public key as 64, a BLS public key as 96. Public inputs also accept a 0x prefix and either case.

Hex is the native private-key form of Ethereum and the EVM networks, Tron, XRP, Cosmos, Injective, Hedera ECDSA and Dash Platform, and of the Dash masternode operator and Platform node keys; for the UTXO coins Advanced mode shows it as "BIP32 child private key (hex)" beside the WIF. Hex has no checksum and no network or address type, so a mistyped digit gives another valid key with an empty wallet. **⚠ A 64-digit hex string from a private-key field is the whole secret; treat it exactly like a recovery phrase.**

<a id="concept-fingerprint"></a>

### Key fingerprint

A [BIP32](#bip32-hierarchical-deterministic-wallets) key fingerprint is the first 4 bytes (8 hex digits) of HASH160 (RIPEMD-160 of SHA-256) of the key's compressed public key. The master key's fingerprint names the wallet: it appears in descriptor and PSBT key origins such as `[3442193e/84h/0h/0h]` (the master fingerprint of BIP32's test vector 1) and as the parent fingerprint of every depth-1 extended key. Wallets and signing devices compare it to decide whether a key is theirs, for example when a hardware wallet checks a PSBT's inputs. Thirty-two bits can identify a wallet but prove nothing: two wallets can share a fingerprint, so a match is a reason to check further, not evidence of ownership.

Fingerprints may be shown openly. They do not reveal the phrase. The master fingerprint does identify the wallet across descriptors and PSBTs, so share it only where needed. A different passphrase gives a different fingerprint, which makes it a quick check that a passphrase was typed as before.

<a id="format-near"></a>

### NEAR implicit account and keys

A NEAR implicit account ID is the 32-byte Ed25519 public key as 64 lowercase hex digits ([NEAR protocol specification](https://nomicon.io/DataStructures/Account)); it exists on chain once it receives NEAR. Keys are written as `ed25519:` and base58, a 32-byte public key or a 64-byte secret key (the Ed25519 seed and the public key), as the near-seed-phrase library writes them; Advanced mode adds the seed in hex. A named account such as name.near may hold the same key as an access key, but only the network knows which do, so the Deriver shows the implicit account only ([NEAR](#near)). Neither form has a checksum. **⚠ The `ed25519:` secret key is the full private key.**

<a id="format-descriptor"></a>

### Output descriptor and account export

An output descriptor ([BIP380](#bip380-to-bip394-output-script-descriptors)) names the scripts a wallet watches. The Deriver's [account export](#account-export) gives one per branch of a Bitcoin or Dash account, such as `wpkh([fingerprint/84h/0h/0h]xpub…/0/*)#checksum`: the script pkh (BIP44), sh(wpkh) (BIP49), wpkh (BIP84) or tr (BIP86); in brackets the master [fingerprint](#key-fingerprint) and the account path, h marking hardened steps; /0/* for every receive address or /1/* for every change address; the 8-character checksum after #. The "Core wallet console command" format wraps both descriptors in an `importdescriptors` command with timestamp 0 (rescan from the start), active, and the change branch marked internal. The Discovery Scanner reads the two lines for Bitcoin and Dash alike; for Dash it also takes a labelled account xpub, such as `dash-core-xpub:xpub…`.

The public descriptor is watch-only data that reveals every address of the account; the private export holds the account xprv and is marked PRIVATE in its file name. **⚠ A private descriptor spends the whole account.** The Inspector's [descriptor decoder](#decode-script-or-descriptor) reads descriptors and checks their checksum.

<a id="concept-private-key"></a>

### Private key

A private key is a secret number: whoever knows it can sign for the coins and accounts it controls, so holding the key means holding the funds. Its form depends on the [curve](#elliptic-curves): a 32-byte number on secp256k1 and BLS12-381; a 32-byte seed on Ed25519, which Solana, NEAR and TON also write as 64 bytes with the public key appended; a 64-byte kL ‖ kR and a chain code in Cardano's xsk forms. Of Zcash's shielded spending keys the Deriver shows Sapling's extended spending key and keeps Orchard's inside its WebAssembly module. One key can be written as [hex](#hex), [WIF](#wif-wallet-import-format), a Stellar secret seed or other forms and stays the same key.

**⚠ A private key that leaves the device it was derived on can be copied without a trace. Anyone holding a copy can move the funds at any time, and nothing can reverse that.** The Deriver computes keys locally and marks every private field as secret. A copy in the clipboard, a screenshot, a cloud note or a chat is exposed to whatever reads those places, and the browser cannot guarantee that its memory is erased after use. Derive private keys on an offline machine and enter them only into the wallet that needs them.

<a id="concept-public-key"></a>

### Public key

A public key is the private key times the curve's base point, a fast calculation that cannot practically be reversed. It can be given to anyone who needs to verify signatures or derive addresses. An address is usually a hash of it, which keeps the address short and hides the key until it first signs; Taproot (its tweaked output key), Solana, Stellar and NEAR put the key itself in the address, and TON and Cardano hash it.

A [secp256k1](#secp256k1) public key has three encodings: compressed (33 bytes), which Bitcoin, Dash and the other UTXO coins hash; uncompressed (65 bytes), whose coordinates Ethereum hashes with Keccak-256, so the Deriver shows it for Ethereum, Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain and Polygon; and x-only (32 bytes, [BIP340](#bip340-schnorr-signatures)), which Taproot uses for the internal and output keys. The compressed and uncompressed forms of one key give different addresses, which is why a [WIF](#wif-wallet-import-format) records which one the wallet used. Orchard and Sapling addresses carry a diversified transmission key pk_d rather than the spending public key.

<a id="concept-receive-and-change"></a>

### Receive and change addresses

Bitcoin and the coins built like it keep funds as unspent transaction outputs (UTXOs): each payment received is a separate output locked to one address, and a wallet pays by spending whole outputs. Paying 0.2 BTC from an output of 0.5 BTC spends all of it; after the payee and the fee, the rest comes back to an address of your own as change.

[BIP44](#bip44-multi-account-hierarchy) gives each account two chains, branch 0 (external) for the receive addresses you give out and branch 1 (internal) for change. Both come from the account key, so a change key is as sensitive as a receive key, and an account xpub reveals both branches. Wallets move to a fresh address after each use, because an address links every payment made to it, and change sent back to the paying address would show which output was the payment. Fresh addresses make links harder to draw but do not prevent them: spending several of your outputs together still links them.

A restored wallet stops looking after the [gap limit](#gap-limit-and-large-scans) of unused addresses, 20 in BIP44. It can therefore miss funds paid more than 20 places past the last used address, funds on the change chain if it checks only receive addresses, funds in a later account (BIP44 discovery stops at the first account with no transactions), and funds under another derivation type or passphrase. In the Deriver, raise [Number of results](#start-index-and-number-of-results) or the [Start index](#start-index-and-number-of-results), tick [Also generate change addresses](#also-generate-change-addresses), and try other accounts and tabs; the Discovery Scanner runs this search against public blockchain data.

The change option belongs to the UTXO coins and adds a [Change addresses tab](#receive-change-and-coinjoin-result-tabs); on the Dash multisig cosigner tabs its rows are cosigner keys for shared change scripts, and Bitcoin's account export always includes both branches. Account-based coins such as Ethereum, Tron, XRP, Cosmos, Solana, Stellar, NEAR, Hedera and TON have no change: a payment lowers the balance and nothing comes back, so an account usually keeps one address, and their [Address branch](#branch-address-branch-and-role) is not a change chain. Cardano's [role](#cardano-roles-cip-1852) takes the place of the branch, and Zcash's shielded tab has no change tab: one key spends all of an account's diversified addresses.

<a id="concept-seed-and-master-key"></a>

<a id="concept-master-keys"></a>

### Seed, master key and account keys

BIP39 turns the phrase and the optional passphrase into a 64-byte seed ([From words to the seed](#from-words-to-the-seed)), and most key trees derive their master key from it with a fixed key or personalisation string. [BIP32](#bip32-hierarchical-deterministic-wallets) takes HMAC-SHA512 of the seed under the key `Bitcoin seed`: the left 32 bytes are the master private key, the right 32 bytes the chain code. [SLIP-10](#slip-10-key-derivation-on-other-curves) does the same under `ed25519 seed` for the Ed25519 coins and Dash's Platform node key. [ZIP-32](#zip-32-shielded-hd-wallets) uses BLAKE2b-512 with `ZcashIP32Sapling` or `ZcashIP32Orchard`, for Zcash Sapling and for Zcash and Dash Orchard. Dash's masternode operator key follows dashbls's BLS HD scheme, HMAC-SHA256 under `BLS HD seed`. Cardano's Icarus and Icarus-Trezor roots start from the phrase's entropy, not the seed, and its Ledger root from the seed under `ed25519 seed` ([CIP-3](#cip-3-cardano-wallet-key-generation)); the Telegram wallet hashes the words itself ([TON phrase](#ton-phrase-ton-crypto)). The chain code is 32 bytes of extra secret entropy that each derivation step carries along; without it no child can be computed.

For BIP32 trees the Deriver's [account and root details](#account-and-root-details) show the master key (m) and the account key (such as m/84'/0'/0') as [extended keys](#extended-keys). The master xprv is equivalent to the seed for every BIP32 coin, purpose and coin type, though not for other trees or passphrases. The master xpub derives only normal children, so it reveals no address of a BIP44, BIP49, BIP84 or BIP86 account, whose first three levels are hardened. The account xprv controls every address of one account and nothing else. The account xpub derives those addresses without a private key, for watch-only wallets, the Scanner's [public key search](#public-key-search) and accounting software; it cannot spend, but it reveals the account's whole history, and any service given it can link the addresses together.

**⚠ An account xpub together with any one non-hardened child private key of that account gives the account xprv, and with it every key of the account.** The child key is the parent key plus a tweak that the xpub's chain code lets anyone compute ([BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki), security section). Never hand out one address's private key, such as a WIF from one row, to someone who has or may later get the account xpub. The hardened account level keeps the damage inside the account.

<a id="format-solana"></a>

### Solana address and key

A Solana address is the 32-byte Ed25519 public key in plain base58 (Bitcoin's alphabet, no checksum), 32 to 44 characters. The private key is shown as base58 of the 64-byte keypair, the Ed25519 seed followed by the public key, 87 or 88 characters; Advanced mode adds the seed in hex, and `solana-keygen` stores the same 64 bytes as a JSON array of numbers ([Solana](#solana)). A mistyped address that still decodes to 32 bytes is a valid, different account, so compare addresses in full or use a QR code. **⚠ The base58 keypair string is the private key; some sites ask users to paste it, which hands over the account.**

<a id="concept-tokens-vs-coins"></a>

### Tokens and coins

A coin is the native asset of its network, such as ETH, TRX or SOL: the network's own rules keep its balances, and it pays the network's fees. A token is a balance that a program or ledger feature keeps on a network: an ERC-20 contract on Ethereum and the other EVM networks, a TRC-20 contract on Tron, an SPL mint on Solana, a jetton master on TON, a NEP-141 contract on NEAR, a Hedera Token Service token, or an asset that an issuer account issues on Stellar and the XRP Ledger.

A token has no keys or addresses of its own: the holder's address holds it, and the keys of the network's coin move it. That is why the Deriver's [USDT](#usdt-tether) and [USDC](#usdc) entries show the addresses of each network's coin, and why one phrase holds USDT on Tron and on Ethereum at two different addresses. A token transfer is a transaction of its network, so its fee is paid in the network's coin, never in the token, and an address that holds only tokens cannot send them until it also holds a little of that coin ([fees of a token transfer](#fees-of-a-token-transfer)).

The same token on two networks is two separate assets: a transfer never crosses to another network, even where the address is the same, as on the EVM networks. Bridged copies such as USDT0 or Binance-Peg USDT are further tokens backed by originals locked elsewhere, and only their bridge redeems them. The Deriver offers the networks where the issuer mints the token itself, and one copy, Binance-Peg USDT and USDC on BNB Smart Chain, labelled as Binance's in the picker, the results and the connected tools. Recognise a token by its contract, mint, token ID or issuer, never by its symbol, which anyone can copy.

<a id="format-ton"></a>

### TON address

A TON wallet address is the hash of the wallet contract's initial state, so one key has a different address for each contract version; the Deriver computes the W5, v4R2 and v3R2 addresses on the basechain ([wallet contracts](#ton-wallet-contracts-w5-v4r2-v3r2)). The user-friendly form ([TON documentation](https://docs.ton.org/foundations/addresses/formats)) is 36 bytes in URL-safe base64, 48 characters: a flag byte (0x51 non-bounceable, shown first, UQ…; 0x11 bounceable, EQ…; 0x80 added for testnet), the workchain byte, the 32-byte account ID and a CRC-16 checksum. The raw form, `0:` and the account ID in hex, has no checksum. Both flags name the same account and only tell a sender's wallet whether a transfer to a contract not yet deployed should bounce back. The secret key is shown as 64-byte hex, the Ed25519 seed followed by the public key. **⚠ An address from another contract version, or from the TON phrase instead of the BIP39 path ([TON](#ton)), belongs to a different wallet; check the version before sending.**

<a id="format-tron"></a>

### Tron address

A Tron address is Base58Check over the byte 0x41 and the 20 Keccak-256 account bytes that an Ethereum address uses: 34 characters starting with T. Advanced mode shows the 21-byte hex form, starting 41, which Tron's APIs also accept but which has no checksum. One secp256k1 key thus controls a Tron address and an Ethereum address with the same 20 bytes, but only at the path used: the Deriver uses Tron's coin type 195 ([Tron](#tron)), so its keys differ from the Ethereum rows of the same phrase. The private key is shown in [hex](#hex). Tron message signatures are recoverable secp256k1 signatures with low S.

<a id="format-wif"></a>

### WIF (Wallet Import Format)

WIF writes a secp256k1 private key for the UTXO coins: a version byte, the 32-byte key and a 0x01 byte if the wallet uses the compressed public key, in [Base58Check](#base58check). The Deriver always writes the compressed form (52 characters); the Inspector's [BIP38 decryption](#bip38-keys) also writes the uncompressed form (51 characters) when the encrypted key says so.

| Coin and network                     | Version byte | Compressed WIF starts with | Uncompressed starts with |
| ------------------------------------ | ------------ | -------------------------- | ------------------------ |
| Bitcoin, Bitcoin Cash, Zcash mainnet | 0x80         | K or L                     | 5                        |
| Bitcoin and Dash testnet             | 0xEF         | c                          | 9                        |
| Dash mainnet                         | 0xCC         | X                          | 7                        |
| Litecoin                             | 0xB0 (176)   | T                          | 6                        |
| Dogecoin                             | 0x9E (158)   | Q                          | 6                        |

The version byte only labels the network, so the same 32 bytes have one WIF per coin. A WIF records neither the address type nor the path, so a wallet that imports one must be told the script, or it may show a legacy address of the key; Bitcoin Core takes it from a descriptor such as `wpkh(<WIF>)` ([descriptor documentation](https://github.com/bitcoin/bitcoin/blob/master/doc/descriptors.md)). A Taproot row's WIF is the internal key before the BIP341 tweak, so another wallet may derive a different address from it; Advanced mode shows the tweaked output key separately. **⚠ A WIF is a complete private key. Importing it into a hot wallet exposes that key to that wallet's device.**

<a id="format-xrp"></a>

### XRP classic address

An XRP Ledger classic address is Base58Check in the XRP Ledger's own alphabet (`rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz`) over the type prefix 0x00 and the 20-byte account ID, HASH160 of the 33-byte secp256k1 public key, with Bitcoin's 4-byte double SHA-256 checksum. Every address starts with r and has 25 to 35 characters ([XRPL documentation](https://xrpl.org/docs/concepts/accounts/addresses)). The Deriver shows the private key in [hex](#hex) ([XRP](#xrp)). An XRP family seed (s…) is a different secret, derived another way: the Deriver does not produce one, and the public inputs refuse a pasted family seed. An account exists on the ledger only after it has received the base reserve. Exchanges often add a destination tag to one shared address; a personal address from the Deriver needs none.

<a id="format-zcash"></a>

### Zcash address and key forms

Zcash has a transparent pool, like Bitcoin's, and shielded pools whose addresses hide amounts and counterparties. Transparent addresses (t1…) are Base58Check with the two-byte version 0x1C 0xB8 over HASH160 of a compressed secp256k1 key, 35 characters, with WIF private keys (0x80). Sapling addresses (zs1…) are Bech32 with HRP zs over the 43-byte raw address (11-byte diversifier, 32-byte pk_d on [Jubjub](#jubjub)), 78 characters; the account's extended full viewing key is zxviews… and its extended spending key secret-extended-key-main…. Unified addresses (u1…) of [ZIP-316](#zip-316-unified-addresses-and-viewing-keys) Revision 0 bundle transparent, Sapling and Orchard receivers, mixed so that none can be swapped without changing the whole string; unified full and incoming viewing keys (uview…, uivk…) use the same encoding.

The [shielded rows](#zcash-shielded-orchard-and-sapling-zip-32) show these forms for each diversifier index; about half of the indexes have no Sapling receiver, and those rows show the Orchard-only address. Revision 2 (zu…, uvf…) and testnet encodings are refused, and a wallet without Orchard support cannot pay an Orchard-only u1 address. **⚠ Viewing keys are shown as secrets: a full viewing key reveals all incoming and outgoing shielded payments of the account.**

<a id="concept-recovery-phrase"></a>

## The recovery phrase

Every key the Deriver shows, and every address the Scanner's seed phrase search checks, comes from a BIP39 recovery phrase. BIP39 turns random bits into words with a checksum, then the words into the 64-byte seed that [Seed, master key and account keys](#seed-master-key-and-account-keys) starts from. [Generate & Derive](#generate--derive) reads and generates phrases, and its [Seed Diagnostic](#seed-diagnostic) shows most of the values below for a phrase you type. The rules are those of [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki); the [BIP39 entry](#bip39-recovery-phrases) lists where the tools use it.

<a id="concept-recovery-phrase-what"></a>

### What a recovery phrase is

A recovery phrase is the wallet written as words. It holds a random number, the entropy, from which every private key of every coin and account is computed by fixed public rules. Whoever has the phrase can rebuild all of those keys in any compatible wallet, without the device, app or account where it was made, and spend everything they control.

It is not a password to a wallet stored elsewhere: no server keeps a copy and nothing can reset or replace it, so a lost phrase stays lost and a copied phrase gives the copier your wallet. A PIN or app password protects one device only, and an optional [BIP39 passphrase](#bip39-passphrase) is a second secret that selects another wallet from the same words. Phrases generated for the [Telegram wallet](#generate-a-phrase-the-telegram-wallet-accepts) or with a [chosen word](#generate-with-a-chosen-word) are still ordinary BIP39 phrases; the Dash Community Edition has no Telegram option.

**⚠ Anyone who has the phrase controls the wallet. Never send it to anyone, and never enter it in an online form or chat that asks for it.**

<a id="concept-entropy-to-words"></a>

### From random bits to words

A phrase starts as ENT bits of entropy, which the Deriver draws with the browser's `crypto.getRandomValues()`. BIP39 adds a checksum of CS = ENT / 32 bits, the first CS bits of SHA-256 of the entropy. The ENT + CS bits are cut into groups of 11, and each group is a number from 0 to 2047 that picks one word of the 2,048-word list (2^11 = 2048), so the phrase has (ENT + CS) / 11 words, in an order that matters. The last two columns belong to the next section.

| Words | Entropy ENT (bits) | Checksum CS (bits) | ENT + CS (bits) | Entropy bits in the last word | Valid last words |
| ----- | ------------------ | ------------------ | --------------- | ----------------------------- | ---------------- |
| 12    | 128                | 4                  | 132             | 7                             | 128              |
| 15    | 160                | 5                  | 165             | 6                             | 64               |
| 18    | 192                | 6                  | 198             | 5                             | 32               |
| 21    | 224                | 7                  | 231             | 4                             | 16               |
| 24    | 256                | 8                  | 264             | 3                             | 8                |

BIP39's first test vector, public and empty and never to be used for funds, is 16 zero bytes: eleven groups of zeros give `abandon`, and the last group, seven zeros and the checksum `0011` (SHA-256 begins `0x37`), gives index 3, `about`. The 24-word vector of 32 zero bytes ends in index 102, `art` (checksum byte `0x66`). The Seed Diagnostic's [Mnemonic construction details](#seed-diagnostic) show these steps for your own phrase.

<a id="concept-last-word"></a>

### Why the last word is constrained

Every word but the last carries 11 bits of entropy and nothing else. The last word carries the final 11 − CS bits of entropy and all CS checksum bits, which the entropy before them fixes, so once the other words are chosen only 2^(11 − CS) of the 2,048 words can end the phrase (the last column of the table above).

A phrase made by picking every word yourself is therefore usually refused: the last word fits the checksum only about once in 16 tries for 12 words and once in 256 for 24. Hand-picked words also lack the randomness the phrase depends on. The Deriver's [chosen word](#generate-with-a-chosen-word) option fixes one word you want, draws the rest at random and computes the checksum; its costs are set out there. The same arithmetic tells how many phrases remain when a word is lost, which MnemoCode's [Forgotten words](#forgotten-words) search uses.

<a id="concept-wordlist"></a>

### The word list

BIP39's English list has 2,048 words of 3 to 8 letters, sorted from `abandon` (index 0) to `zoo` (index 2047). No two words share their first four letters, so `aban` can only be `abandon`, and of easily confused pairs such as `build` and `built` or `woman` and `women` only one is on the list. A short word can begin a longer one (`act` and `action`), so `act` is typed in full.

The Deriver's phrase field needs whole words: it ignores letter case, extra spaces and full-width letters but does not complete `aban`. The [MHFE](#mhfe-encrypted-backup) panel accepts the unique four-letter beginnings, as MHFE's own tool does, and shows the full words it read so you can check them against your backup.

The tools read and generate English phrases only and report a word from BIP39's other lists (Czech, French, Italian, Japanese, Korean, Portuguese, Spanish and two Chinese) as "not an English BIP39 word". BIP39 itself strongly discourages those lists for new phrases, since most wallets support only English, and translating the words changes the seed, because the seed is computed from their text. The Scanner and the Activity Viewer know all the lists for one purpose: to refuse a phrase from any of them typed into a field meant for public data.

<a id="concept-words-to-seed"></a>

### From words to the seed

The words are not used as a key. BIP39 stretches them into a 512-bit (64-byte) seed with PBKDF2 ([RFC 8018](https://www.rfc-editor.org/rfc/rfc8018)), HMAC-SHA512 and 2,048 iterations. The password is the phrase, its words joined by single spaces; the salt is `mnemonic` followed by the BIP39 passphrase, or `mnemonic` alone, so each passphrase gives an unrelated seed and another valid wallet. Both are normalised to Unicode NFKD ([Unicode Standard Annex #15](https://www.unicode.org/reports/tr15/)) and encoded as UTF-8; the tools use their own NFKD tables from Unicode 18.0.0 rather than the browser's `normalize()`, so the seed does not depend on the browser, and the [BIP39 passphrase](#bip39-passphrase) field explains which characters this affects. With the public phrase above and the passphrase `TREZOR`, BIP39's test vector gives a seed beginning `c55257c360c07c72`, which the page's startup self-test checks in full before it allows derivation.

The checksum plays no part here. PBKDF2 accepts any text, so a wrong, misspelled or missing word would still give a seed, and a wallet that skipped the check would derive a valid but empty wallet. The tools therefore check the word count, every word and the checksum first and refuse to derive from a phrase that fails. Cardano's Icarus keys start from the entropy instead ([CIP-3](#cip-3-cardano-wallet-key-generation)), and the Telegram wallet hashes the words alone ([TON phrase](#ton-phrase-ton-crypto)).

<a id="concept-phrase-length"></a>

### 12 or 24 words

The length sets how much entropy the phrase holds, 128 bits for 12 words and 256 for 24, and nothing else: the word list, checksum rule, PBKDF2 step, 64-byte seed and every derivation path are the same, so both lengths work with the same wallets and coins.

Guessing a 12-word phrase means trying about 2^128 phrases; the 2,048-iteration PBKDF2 adds only about 11 bits of work (2,048 = 2^11). Breaking a [secp256k1](#secp256k1) key from its public key also takes about 2^128 steps, so 12 words are as hard to attack as the keys they produce and are enough today. A 24-word phrase adds margin against an attack on the phrase itself, such as far more computing power than exists now, but cannot make the keys stronger than the curve. The [MHFE wallet check](#generate-with-the-mhfe-wallet-check) and the Telegram phrase need 24 words.

<a id="concept-phrase-mistakes"></a>

### Mistakes in the words and what they do

The phrase field lowercases the words and ignores extra spaces, so case and double spaces change nothing. Three mistakes matter: a misspelled word that is not on the list, a word replaced by another list word (`build` misread for `bulk`, or one word copied twice and another left out), and two words swapped. For a misspelled word the Deriver names its position and, while the phrase is shown, suggests up to five list words within two added, removed or changed letters.

Only the checksum catches the other two, and not always: a random wrong phrase still passes 1 time in 2^CS, from 1 in 16 for 12 words through 1 in 32, 64 and 128 to 1 in 256 for 24. When the checksum fails, the Deriver derives nothing and says "The BIP39 checksum of this phrase is invalid: check its words and their order."

When it passes, the phrase gives a real wallet, just not yours: no error, only addresses with no history. A mistyped passphrase, which has no checksum, does the same. Keep the [master fingerprint](#key-fingerprint) from the Seed Diagnostic, or the first receive address, with your backup and compare it at every restore. Fingerprints may be shown openly. They do not reveal the phrase.

**⚠ A phrase that passes the checksum is not proof that it is your phrase. Compare a known address or the master fingerprint before you trust it.**

<a id="coins-and-networks"></a>

## Coins and networks

One section per coin and network follows, in alphabetical order, the stablecoins USDC and USDT among them. Each names the tools that offer the coin, its networks, coin type and paths, its address form with a link to the format, and, for the Discovery Scanner and the Activity Viewer, the provider that answers a lookup and its limits. The Deriver's tabs for the coin ([Derivation type](#derivation-type)) follow as subsections and name the wallets they match. Every coin here is in the Multi-Chain Edition; the Dash Community Edition offers Dash only, in every tool. The connected tools' menus group the EVM networks under "EVM networks" and the account networks under "Other networks".

A provider sees the addresses, stake addresses or account IDs it is asked about, the IP address the request comes from and the time of each request. A recovery phrase, a private key or an extended key never leaves the page; the Scanner sends only public values it derived locally: addresses, stake addresses or, for Dash identities, public-key hashes. Unless a section says otherwise, no API key is needed, and the Scanner checks each layout the section names until 20 unused addresses follow the last used one ([gap limit](#gap-limit-and-large-scans)).

<a id="coin-arbitrum"></a>

### Arbitrum One

The Discovery Scanner (seed, watch-only and custom paths) and the Activity Viewer read Arbitrum One mainnet, chain ID 42161. Its accounts are [Ethereum](#ethereum)'s, so the Deriver's Ethereum rows are your Arbitrum addresses too, and the Scanner checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC endpoint `arbitrum-one-rpc.publicnode.com`, read as the Ethereum section describes. Transaction history is not read: this network has no history provider.

<a id="coin-avalanche"></a>

### Avalanche

The Deriver offers Avalanche's three chains on mainnet; the Scanner (seed, watch-only and custom paths) and the Viewer read its C-Chain only. The Deriver's tabs are C-Chain · coin type 60, selected first, and X-Chain and P-Chain at coin type 9000 ([SLIP-44](#slip-44-registered-coin-types) AVAX), all with [secp256k1](#secp256k1) keys. Core, the Avalanche Wallet and the Ledger Avalanche app use these two roots and no others. Fuji, the testnet, uses the same paths and keys, so the Deriver shows its forms beside the mainnet ones instead of a Network choice.

The connected tools read Avalanche C-Chain mainnet, chain ID 43114, native asset AVAX. Its accounts are [Ethereum](#ethereum)'s, so the Scanner checks Ethereum's three layouts. The provider is PublicNode, `avalanche-c-chain-rpc.publicnode.com`, read as the Ethereum section describes; no transaction history is read. The X-Chain and P-Chain are not read.

<a id="coin-avalanche-c-chain"></a>

#### Avalanche C-Chain

The C-Chain is an EVM chain, and Core and MetaMask derive it at Ethereum's path `m/44'/60'/account'/branch/index`, with an Address branch field. Its [EIP-55](#eip-55-checksummed-ethereum-addresses) `0x…` address is therefore your Ethereum address, on mainnet and on the Fuji C-Chain (chain ID 43113) alike. USDT and USDC on Avalanche arrive at this address, and message signing offers `personal_sign` ([EIP-191](#eip-191-signed-data)).

<a id="coin-avalanche-x-chain"></a>

<a id="coin-avalanche-p-chain"></a>

#### Avalanche X-Chain and P-Chain

The X-Chain, for assets, and the P-Chain, for staking, share their keys at `m/44'/9000'/account'/branch/index`, with Receive and Change tabs. Each tab shows its own form of one address, `X-avax1…` or `P-avax1…` ([Avalanche X-Chain and P-Chain addresses](#avalanche-x-chain-and-p-chain-addresses)), and Advanced mode adds the Fuji testnet form (`X-fuji1…`) and the address bytes. Current Core gives account a the path `m/44'/9000'/a'/0/i`. Earlier Core versions and the old Avalanche Wallet used account 0 only: Core's account i is index i there, and the Avalanche Wallet kept change addresses on branch 1. The address search and the [Wallet Matcher](#wallet-matcher) take an address with or without its `X-` or `P-` prefix. Avalanche's own message format for these chains is not offered.

<a id="coin-base"></a>

### Base

The Scanner (seed, watch-only and custom paths) and the Viewer read Base mainnet, chain ID 8453, native asset ETH. An Ethereum wallet's address is also its Base address ([Ethereum](#ethereum)), and the Scanner's seed scan checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at `base-rpc.publicnode.com`, read as the Ethereum section describes. Transaction history is not available for Base in these tools.

<a id="coin-bitcoin"></a>

### Bitcoin

Bitcoin is in all four tools, each with mainnet and testnet: the Deriver, the Discovery Scanner (seed, watch-only and custom paths), the Activity Viewer and the PSBT & Multisig Inspector. Keys are [secp256k1](#secp256k1) keys in a [BIP32](#bip32-hierarchical-deterministic-wallets) tree at `m/purpose'/coin_type'/account'/branch/index`, coin type 0 on mainnet and 1 on testnet; extended keys are `xpub`/`xprv` on mainnet and `tpub`/`tprv` on testnet, private keys [WIF](#wif-wallet-import-format). The Deriver has one tab per address type and selects Taproot first; [Silent Payments](#silent-payments) and the [multisig wallet](#multisig-wallet-from-recovery-phrases) also work with Bitcoin.

Balances are read in batches of at most 100 addresses: on mainnet from Blockchain.com's balance endpoint (`blockchain.info`), then BlockCypher (`api.blockcypher.com`), then Blockchain.com's multi-address endpoint; on testnet from BlockCypher alone. If every batch source fails, each address is read from the Esplora APIs of Blockstream.info, then mempool.space, three at a time, with a 15-second timeout and up to three attempts. History comes from those Esplora APIs, at most 20 pages of 25 transactions per address. The Scanner checks receive and change addresses of all four types, 100 per branch by default; its watch-only scan takes an account or branch xpub or a checksummed `pkh()`, `sh(wpkh())`, `wpkh()` or `tr()` descriptor.

<a id="coin-bitcoin-legacy"></a>

#### Bitcoin Legacy (BIP44)

Path `m/44'/coin_type'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)). Each key pays to a P2PKH output (descriptor `pkh()`) whose [Base58Check](#base58check) address, version 0x00 over the key's HASH160, begins with `1` on mainnet and `m` or `n` on testnet. The first HD wallets used this type. It costs the most in fees of the four, so pick it to recover or watch an old wallet whose addresses start with 1, not for new funds.

<a id="coin-bitcoin-native-segwit"></a>

#### Bitcoin Native SegWit (BIP84)

Path `m/84'/coin_type'/account'/branch/index` ([BIP84](#bip84-native-segwit-accounts)). Each key pays to a P2WPKH output (descriptor `wpkh()`) written in [Bech32](#bip173-and-bip350-bech32-and-bech32m) with the prefix `bc` (testnet `tb`), so addresses begin with `bc1q` or `tb1q`. Fees are lower than with Legacy and Nested SegWit. Use it when your addresses begin with bc1q; a bc1q address longer than usual is a P2WSH script, such as a multisig wallet, which this tab does not derive.

<a id="coin-bitcoin-nested-segwit"></a>

#### Bitcoin Nested SegWit (BIP49)

Path `m/49'/coin_type'/account'/branch/index` ([BIP49](#bip49-nested-segwit-accounts)). The key's P2WPKH script is wrapped in P2SH (P2SH-P2WPKH, descriptor `sh(wpkh())`), so the address is Base58Check with version 0x05, beginning with `3` (testnet `2`). Wallets used this type when SegWit was new and many senders could not yet pay to Bech32. Pick it when your receive addresses begin with 3 and were made from a recovery phrase; a 3… address can also be a multisig script, which this tab does not derive.

<a id="coin-bitcoin-taproot"></a>

#### Bitcoin Taproot (BIP86)

Path `m/86'/coin_type'/account'/branch/index` ([BIP86](#bip86-single-key-taproot-accounts)), the tab the Deriver selects first. The child key is the internal key of a P2TR output ([BIP341](#bip341-taproot)) with no script path, tweaked by its own hash; the address is the x-only output key in Bech32m ([BIP350](#bip173-and-bip350-bech32-and-bech32m)), beginning `bc1p` (testnet `tb1p`), and the descriptor form is `tr()`. Use it when your addresses begin with bc1p; a Taproot wallet that spends through scripts or MuSig keys has different outputs.

<a id="coin-bitcoin-cash"></a>

### Bitcoin Cash

The Deriver offers Bitcoin Cash on mainnet, and the [PSBT & Multisig Inspector](#psbt--multisig-inspector) handles its PSBTs, scripts, multisig policies, messages and BIP38 keys on mainnet, testnet (Chipnet shares its prefixes) and regtest. Its keys are Bitcoin's: [secp256k1](#secp256k1) BIP32 keys at `m/44'/coin_type'/account'/branch/index`, `xpub`/`xprv` versions and WIF version 0x80. Addresses are P2PKH in [CashAddr](#cashaddr) form (`bitcoincash:q…`); Advanced mode adds the legacy Base58Check form of the same key hash (`1…`), which Bitcoin Cash wallets still accept. Message signing follows Electron Cash and Trezor. The coin split from Bitcoin in 2017 and wallets differ in the coin type they kept, so the Deriver has two tabs.

<a id="coin-bitcoin-cash-coin-type-0"></a>

#### Bitcoin Cash coin type 0 (BIP44)

Path `m/44'/0'/account'/branch/index`, Bitcoin's own [BIP44](#bip44-multi-account-hierarchy) path. Wallets made before or right after the 2017 fork kept this coin type, so one phrase holds coins on both chains at the same paths, and the Bitcoin Legacy tab shows the same key hashes as Bitcoin addresses. Use this tab when a phrase that held Bitcoin before August 2017 should also hold Bitcoin Cash, or when coin type 145 shows nothing.

<a id="coin-bitcoin-cash-coin-type-145"></a>

#### Bitcoin Cash coin type 145 (BIP44)

Path `m/44'/145'/account'/branch/index`, the tab the Deriver selects first. 145 is Bitcoin Cash's own [SLIP-44](#slip-44-registered-coin-types) coin type under [BIP44](#bip44-multi-account-hierarchy)'s layout, and Bitcoin Cash wallets created after the fork use this path. Addresses are CashAddr (`bitcoincash:q…`), with the legacy `1…` form in Advanced mode. Choose it for a wallet made as a Bitcoin Cash wallet; if its addresses do not appear here, try coin type 0.

<a id="coin-bnb-chain"></a>

<a id="coin-bnb-smart-chain"></a>

### BNB Smart Chain

The Deriver offers BNB Smart Chain mainnet, chain ID 56, native coin BNB, as one tab, BIP44 · coin type 60. It is an EVM chain, and its wallets (MetaMask, Trust Wallet and others) derive it at Ethereum's path `m/44'/60'/account'/branch/index` with an Address branch field, so its `0x…` address is your Ethereum address; message signing offers `personal_sign` ([EIP-191](#eip-191-signed-data)). The older BNB Beacon Chain's `bnb1…` addresses are not derived. BNB Smart Chain is also where Binance's copies of USDT and USDC live ([USDT](#usdt-tether), [USDC](#usdc)).

The Scanner (seed, watch-only and custom paths) and the Viewer read it under the name BNB Chain. The Scanner checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at `bsc-rpc.publicnode.com`, read as the Ethereum section describes. No transaction history is read for this network.

<a id="coin-cardano"></a>

### Cardano

The Deriver, the Discovery Scanner (seed scan) and the Activity Viewer offer Cardano mainnet. Keys are [Ed25519](#ed25519) keys derived by BIP32-Ed25519 below a [CIP-3](#cip-3-cardano-wallet-key-generation) master key, on [CIP-1852](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)'s path `m/1852'/1815'/account'/role/index` (1815 is Cardano's SLIP-44 coin type). Every tab gives a base address (`addr1q…`), an enterprise address (`addr1v…`) and a stake address (`stake1u…`), and shows keys with CIP-5 prefixes such as `stake_xvk` ([Cardano addresses and keys](#cardano-addresses-and-keys)). The Deriver has one tab per master key and a [Role](#branch-address-branch-and-role) field. A BIP39 passphrase changes all Cardano keys; Yoroi, Lace and Trust Wallet use none.

Both connected tools read Demeter's Blockfrost-compatible API at `cardano-mainnet.blockfrost-m1.dmtr.host`, only with your own key ([Your Demeter API key](#demeter-api-key-scanner)). Requests go one at a time, at least 210 ms apart (the Free tier allows 5 a second); after an HTTP 429 the page waits as asked, at most 60 seconds, then retries once. Lists are read 100 entries per page, at most 20 pages (2,000 entries), and a stake lookup takes 1 to 10 stake addresses. The Viewer reads the newest 20 transactions of an address by default, at most 200. The Scanner reads the stake accounts of each master key through a 20-account post-use gap and, under each used account, the further stake keys `/2/1`, `/2/2`… with a look-ahead of 5.

<a id="coin-cardano-icarus"></a>

#### Cardano Icarus

The master key is [CIP-3](#cip-3-cardano-wallet-key-generation)'s Icarus key, made from the phrase's BIP39 entropy rather than the BIP39 seed; the path and the address forms below it are those described under Cardano. Yoroi, Lace, Daedalus (Shelley wallets), Trust Wallet and Trezor use this key, and the Deriver selects this tab first. It is the right tab unless the wallet is a Ledger or BitBox02 device, or a 24-word Trezor wallet made with older firmware.

<a id="coin-cardano-icarus-trezor"></a>

#### Cardano Icarus-Trezor

CIP-3's Icarus-Trezor variant, which older Trezor firmware used for 24-word phrases, salts PBKDF2 with the entropy followed by the phrase's checksum byte. For a phrase of 12 to 21 words the key is exactly Icarus's, so both tabs show the same addresses; only 24-word phrases differ. Pick it for a 24-word Trezor Cardano wallet whose addresses do not appear under Icarus. Trezor uses a BIP39 passphrase where one was set; enter it in the passphrase field.

<a id="coin-cardano-ledger"></a>

#### Cardano Ledger

CIP-3's Ledger master key is made from the BIP39 seed (the 64 bytes that BIP39's PBKDF2 gives from phrase and passphrase), not from the phrase's entropy as Icarus does; the path and address forms are unchanged. Ledger devices and BitBox02 derive this key, so their addresses always differ from those of the Icarus tab for the same words. Use it when the wallet was created on, or restored into, a Ledger or a BitBox02.

<a id="coin-cardano-roles"></a>

#### Cardano roles (CIP-1852)

The Role field sets the fourth level of `m/1852'/1815'/account'/role/index`: 0 for receive addresses, 1 for change and 2 for the stake key ([CIP-11](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)). Roles 0 and 1 give payment keys, each with its base address (payment key plus the account's stake key at `/2/0`) and enterprise address; role 2 gives the stake key and its `stake1u…` reward address, where staking rewards accrue. CIP-11 recommends index 0 for the stake key, so wallets show one stake address per account. Roles 3 to 5 (CIP-105's DRep and committee keys) are not derived.

<a id="coin-cosmos"></a>

### Cosmos

The Deriver, the Scanner (seed scan) and the Viewer offer Cosmos Hub mainnet. Keys are [secp256k1](#secp256k1) keys at `m/44'/118'/account'/branch/index` (coin type 118), as Keplr and the Cosmos SDK derive them; the Address branch field offers 0 (the common path) and 1. Addresses are `cosmos1…` ([Cosmos and Injective addresses](#cosmos-and-injective-addresses)), and message signing follows [ADR-036](#adr-036-cosmos-arbitrary-message-signing) as Keplr's signArbitrary writes it.

PublicNode's REST gateway `cosmos-rest.publicnode.com` gives, one address per request and 20 per batch, the auth module's account and the bank balance in uatom (1 ATOM = 1,000,000 uatom); staked ATOM and history are not read. The Scanner checks the BIP44 address index and Ledger Live's account index `m/44'/118'/i'/0/0`.

<a id="coin-dash"></a>

### Dash

Dash is in both editions and all four tools, each with mainnet and testnet: the Deriver, the Discovery Scanner (seed, watch-only and custom paths), the Activity Viewer and the PSBT & Multisig Inspector. The coin type is 5 on mainnet and 1 on testnet. Core, Platform payment, identity, DashPay and masternode owner and voting keys are [secp256k1](#secp256k1) BIP32 keys; the masternode operator key is on [BLS12-381](#bls12-381), an Evonode's Platform node key on [Ed25519](#ed25519) and Orchard keys on [Pallas](#pallas-and-vesta). Core addresses are [Base58Check](#base58check) P2PKH (`X…`, testnet `y…`) and P2SH (`7…`, testnet `8…`); [Platform addresses](#dash-platform-address) begin `dash1k…` or `dash1s…` and [Orchard addresses](#dash-shielded-address) `dash1z…`, with `tdash` on testnet. The [Dash overview](DASH.md) and the [implementation reference](reference/DASH_IMPLEMENTATION.md) give the full model.

DashScan (`dashscan.pshenmic.dev`, testnet `testnet.dashscan.pshenmic.dev`) answers for Core addresses, up to 100 per request, after its status reports `ok`. Platform address state, identities and Orchard notes come with proofs from Dash Platform's DAPI through the Evo SDK, which asks `quorums.mainnet.networks.dash.org` (testnet `quorums.testnet.networks.dash.org`) for the evonode list and then talks to evonodes it finds at run time, on ports 443 and 1443, up to 100 Platform addresses per request. Platform address history comes from Platform Explorer (`platform-explorer.pshenmic.dev`, testnet `testnet.platform-explorer.pshenmic.dev`); where it disagrees with the DAPI proof, DAPI wins. An Orchard viewing key stays in the page: DAPI receives only public pool position ranges, read in chunks of 2,048 actions, at most 4,096 pages per scan. In the Scanner, Core receive and change, Platform receive and change, legacy mobile, CoinJoin and masternode holdings each start from a minimum (100 by default, 20 for CoinJoin internal) and extend until 20 unused addresses follow the last used one; identities stop after 20 empty identity indexes by default.

<a id="coin-dash-coinjoin"></a>

#### Dash CoinJoin (DIP9)

Path `m/9'/coin_type'/4'/account'/branch/index`, feature 4' of [DIP9](#dip9-feature-derivation-paths), hardened down to the account. Branch 0 is the external chain that the Dash mobile wallets and DashSync use for mixed funds; branch 1 is an internal chain kept for compatibility and rarely used. Addresses are ordinary Core P2PKH (`X…`), no Bech32, and Dash Core v24's descriptor wallets add an inactive descriptor for this chain. It is part of the Core tab ([CoinJoin](#show-dash-mobile-coinjoin--dip9-addresses)); you need it when a mobile wallet mixed coins with CoinJoin.

<a id="coin-dash-core"></a>

#### Dash Core (BIP44)

Path `m/44'/coin_type'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)), coin type 5 on mainnet and 1 on testnet, the tab the Deriver selects first. Each key gives a P2PKH address (`X…`, testnet `y…`) and a WIF private key (version 204, testnet 239). Dash Core's descriptor wallets and the current Dash mobile wallets keep their ordinary addresses here, so use it for any ordinary Dash wallet. The CoinJoin chain and, when shown, the legacy mobile path are part of this tab as well.

<a id="coin-dash-identity"></a>

#### Dash identity (DIP13)

Path `m/9'/coin_type'/5'/0'/0'/identity_index'/key_id'`, all seven levels hardened ([DIP13](#dip13-identities-in-hd-wallets)): feature 5' (identities), sub-feature 0' (authentication), key type 0' (ECDSA secp256k1; DIP13 reserves 1' for BLS). A row is one identity candidate with the four keys of the official Platform Wallet v5.1.1 registration profile: key 0 AUTHENTICATION / MASTER, key 1 AUTHENTICATION / CRITICAL, key 2 AUTHENTICATION / HIGH and key 3 TRANSFER / CRITICAL, all of key type ECDSA_SECP256K1 (0). Purpose and security level are assigned at registration, not by the key ID. Each key shows its HASH160 (a discovery fingerprint, not an address), public key and WIF. An identity ID depends on the funding transaction and cannot be derived. Use this tab to recover an identity's keys.

<a id="coin-dash-identity-funding"></a>

#### Dash identity funding (DIP13)

Path `m/9'/coin_type'/5'/feature'/index`, with one Core P2PKH address per kind: 1' identity registration; 2' top-up of any identity, or of one identity at `m/9'/coin_type'/5'/2'/identity_index'/index`; 3' invitation, with a normal index (Dash mobile wallets, Dash Evo Tool, the Platform wallet library) and with a hardened index (the DIP13 text, Dash Core v24); 4' Platform address top-up; 5' shielded pool top-up. Features 1' to 3' are [DIP13](#dip13-identities-in-hd-wallets)'s; 4' and 5' are listed in the [DIP9 assignments](https://github.com/dashpay/dips/blob/master/dip-0009/assignments.md). These addresses receive the credit output of an asset lock; their keys matter only for a lock that Platform never consumed, for example after a failed registration.

<a id="coin-dash-legacy-mobile"></a>

#### Dash legacy mobile Core

Path `m/account'/branch/index`, account 0 by default: the historical path of the Dash Wallet app and DashSync before they moved to BIP44, defined by no standard. Addresses are Core P2PKH (`X…`, testnet `y…`), and the tab's [Account export](#account-export) gives the account's descriptors, which the Discovery Scanner reads. The tab is hidden by default ([Show legacy mobile Core addresses](#show-legacy-mobile-core-addresses)). Pick it only to recover coins from an old mobile wallet whose addresses do not appear under Core BIP44.

<a id="coin-dash-masternode"></a>

#### Dash masternode keys (DIP9)

The tab derives four keys under [DIP9](#dip9-feature-derivation-paths)'s feature 3', on the paths of dashj (Dash mobile wallets) and the Platform wallet library; Dash Core does not derive them. The owner key `m/9'/coin_type'/3'/2'/index` and the voting key `…/3'/1'/index` are secp256k1, each with a P2PKH address and key ID (the ProRegTx `keyIDOwner` or `keyIDVoting`). The operator key `…/3'/3'/index` is on BLS12-381, derived as dashbls's "BLS HD" does and shown in the basic (IETF) and legacy encodings. An Evonode's Platform node key `…/3'/4'/index'` is Ed25519 by [SLIP-10](#slip-10-key-derivation-on-other-curves), every level hardened ([DIP28](#dip28-evolution-masternodes)), with its node ID. [Dash masternode key forms](#dash-masternode-key-forms) describes each form.

<a id="coin-dash-multisig-core-pkh"></a>

#### Dash multisig Core pkh signer

Path `m/44'/coin_type'/account'/branch/index`: the ordinary Dash Core account as one cosigner of a shared P2SH wallet. Dash Core's descriptor multisig takes each signer's account xpub from its public `pkh(…/0/*)` and `pkh(…/1/*)` descriptors; this tab shows those checksummed descriptors, the origin-tagged account xpub and the compressed child keys, with private keys hidden. The signer's own `X…` addresses are not the shared wallet and are not shown. Account 0 matches a default Dash Core signer wallet; another account needs matching keys on the signer side. Pick it when the cosigners use Dash Core's descriptor workflow, with [BIP67](#bip67-sorted-multisig-keys) key order.

<a id="coin-dash-multisig-purpose48"></a>

#### Dash multisig Purpose48

Path `m/48'/coin_type'/account'/0'/branch/index`: purpose 48 with script type 0', the legacy P2SH convention that Trezor uses. The tab gives one cosigner's material: the origin-tagged account xpub (`[fingerprint/48h/5h/0h/0h]xpub…` for account 0), the compressed child public keys for each branch and index, and private keys hidden until revealed. It shows no addresses, because one cosigner's key is not the shared wallet; the [Multisig wallet](#multisig-wallet-from-recovery-phrases) tool combines 2 to 15 cosigners into `7…` and `dash1s…` addresses. [BIP48](#bip48-multi-script-multisig-hierarchy) defines only script types 1' and 2', so confirm every signer supports 0', and use this path only if the cosigners agreed on it.

<a id="coin-dash-platform"></a>

#### Dash Platform (DIP17 and DIP18)

Path `m/9'/coin_type'/17'/account'/key_class'/index` ([DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)), hardened down to the key class; the index is a normal child up to 2^31 − 1, and there is no BIP44 change level. Key class 0' is the receive class; 1' is reserved for internal or change-like use and has its own result tab. Addresses are [DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses) Platform addresses beginning `dash1k…` or `tdash1k…`. Private keys are raw 32-byte hex; Advanced mode adds a Dash WIF. Pick this tab for Dash Platform payment addresses holding credits.

<a id="coin-dash-shielded"></a>

#### Dash shielded Orchard (ZIP-32)

Account path `m/32'/coin_type'/account'` by [ZIP-32](#zip-32-shielded-hd-wallets), computed by the pinned official Dash Orchard implementation (`dashpay/orchard`) compiled to WebAssembly. Each row is an external diversifier index, from 0 up to the tool's limit of 2^32 − 1 (Orchard itself allows any index below 2^88): another receive address of the same account with the same keys. The `dash1z…` address ([Dash shielded address](#dash-shielded-address)) is not a Zcash unified address. The summary holds the spending key and the full, incoming and outgoing viewing keys, all hidden until revealed. Use it for funds in Dash's shielded pool.

<a id="coin-dash-dashpay"></a>

#### DashPay (DIP15)

Path `m/9'/coin_type'/15'/account'/(your identity ID)/(contact's identity ID)/index` ([DIP15](#dip14-and-dip15-dashpay-and-256-bit-child-indexes)), hardened down to the account; the two identity IDs are 256-bit normal children by [DIP14](#dip14-and-dip15-dashpay-and-256-bit-child-indexes), and the index is normal. Enter both IDs in Base58 or as 64 hex digits; they must differ. Each row is a Core P2PKH address on which that contact pays you. The summary shows the 69-byte contact payload (parent fingerprint, chain code and public key) that your wallet encrypts into its contact request; anyone with it can see these payments. What you paid the contact lies on the contact's chain and cannot be derived from your phrase.

<a id="coin-dogecoin"></a>

### Dogecoin

The Deriver offers Dogecoin on mainnet, and the [PSBT & Multisig Inspector](#psbt--multisig-inspector) handles its PSBTs, scripts, multisig policies, messages and BIP38 keys on mainnet and testnet. The Deriver's single tab, BIP44, derives [secp256k1](#secp256k1) keys at `m/44'/3'/account'/branch/index` (coin type 3) and gives the `D…` P2PKH addresses ([Base58Check](#base58check) version 30, as in Dogecoin Core's chain parameters) of wallets that derive Dogecoin from a BIP39 phrase. Extended keys use Dogecoin's own versions, `dgpv` (0x02fac398) and `dgub` (0x02facafd), not `xpub`; private keys are [WIF](#wif-wallet-import-format) with version 158. Message signing follows Dogecoin Core's `signmessage`.

<a id="coin-ethereum"></a>

### Ethereum

The Deriver derives Ethereum keys without a network; the Discovery Scanner (seed, watch-only and custom paths) and the Activity Viewer read mainnet (chain ID 1) and the Sepolia testnet (chain ID 11155111). Keys are [secp256k1](#secp256k1) keys at `m/44'/60'/account'/branch/index`; the Deriver's single tab, EOA · BIP44, has an Address branch field with 0 (the common path) and 1. The [EIP-55](#eip-55-checksummed-ethereum-addresses) `0x…` address is yours on every EVM network: Arbitrum One, Avalanche C-Chain, Base, BNB Smart Chain, Gnosis, OP Mainnet and Polygon share these keys, layouts and lookups, and their sections give only what differs. The Deriver also lists [Avalanche](#avalanche), [BNB Smart Chain](#bnb-smart-chain) and [Polygon](#polygon) as coins of their own, with the same addresses.

The Scanner checks three layouts: standard BIP44 `m/44'/60'/a'/0/i` (MetaMask, Trezor), Ledger Live accounts `m/44'/60'/i'/0/0` and legacy Ledger/MEW `m/44'/60'/0'/i`. Its watch-only scan takes a public key or an account, branch or leaf xpub. Balances and nonces come from PublicNode's JSON-RPC (`ethereum-rpc.publicnode.com`, Sepolia `ethereum-sepolia-rpc.publicnode.com`). On every EVM network a lookup first asks `eth_chainId` and refuses an endpoint of another chain, then reads the balance and nonce of up to 100 addresses at one block height in one JSON-RPC batch. History comes from Blockscout (`eth.blockscout.com`, Sepolia `eth-sepolia.blockscout.com`), at most 20 pages of 50 entries per stream. An internal transfer counts only when its transaction is in the address's own list and succeeded; one inside a transaction the address did not send or receive itself has no status there, so the history is partial.

<a id="coin-ethereum-classic"></a>

### Ethereum Classic

The Deriver, the Scanner (seed, watch-only and custom paths) and the Viewer offer Ethereum Classic mainnet, chain ID 61, asset ETC, which the connected tools list under "EVM networks". The Deriver's tab BIP44 · coin type 61 derives [secp256k1](#secp256k1) keys at `m/44'/61'/account'/branch/index` with an Address branch field; addresses have Ethereum's [EIP-55](#eip-55-checksummed-ethereum-addresses) form. Wallets that keep Ethereum Classic at Ethereum's coin type 60 show the Ethereum addresses of the same phrase.

The Scanner checks, in order, coin type 61's address index and Ledger Live account index, Ledger's legacy path `m/44'/60'/160720'/0'/i` (Ledger Live's `etcM` mode and MyEtherWallet's Ledger path, which the Deriver does not show), then Ethereum's three layouts at coin type 60. Balances and nonces come from HebeBlock's JSON-RPC `etc.etcdesktop.com` (100 addresses per batch, chain ID checked first), history from Blockscout `etc.blockscout.com` (at most 20 pages of 50 entries). Internal transfers count as on Ethereum.

<a id="coin-gnosis"></a>

### Gnosis

The Scanner (seed, watch-only and custom paths) and the Viewer read Gnosis Chain mainnet, chain ID 100, native asset xDAI. Its accounts are [Ethereum](#ethereum)'s, so the Deriver's Ethereum rows are the Gnosis addresses of the same phrase, and the Scanner's seed scan checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at `gnosis-rpc.publicnode.com`, read as the Ethereum section describes. Transaction history is not read for Gnosis.

<a id="coin-hedera"></a>

### Hedera

The Deriver, the Scanner (seed scan) and the Viewer offer Hedera mainnet, with one Deriver tab for each kind of key the Hiero (Hedera) SDK derives. The network numbers an account `0.0.N` when it creates it, so no account number can be derived from a phrase; the Deriver shows the key's alias instead ([HIP-32](https://hips.hedera.com/hip/hip-32), [Hedera keys and account alias](#hedera-keys-and-account-alias)). Sending HBAR to an alias creates the account, and wallets then show its number.

The public mirror node `mainnet.mirrornode.hedera.com` is asked one request at a time, 20 per batch. An account number or EVM address reads that account; a key's alias reads every account that key alone controls (one page of at most 100), and an ECDSA key's alias also the account of its EVM address alias. Balances count tinybars (10^8 per HBAR); tokens and unpaid staking rewards are not read, apart from USDC under [its own entry](#stablecoin-address-viewer). The Viewer also takes `0.0.N` numbers with or without their checksum. An account behind a key list or threshold key is not found from the seed.

<a id="coin-hedera-ecdsa"></a>

#### Hedera ECDSA

Path `m/44'/3030'/account'/branch/index`, BIP32 on [secp256k1](#secp256k1) in the [BIP44](#bip44-multi-account-hierarchy) layout; the Hiero SDK's `toStandardECDSAsecp256k1PrivateKey` derives `m/44'/3030'/0'/0/i`, the default account 0 and Address branch 0. Each row shows the key's EVM address alias in EIP-55 form (`0x…`), the compressed DER public key in Advanced mode, and the private key as 32-byte hex, which Hedera wallets import. A transfer to that EVM address creates the account, which holds the funds before the key has signed anything. Use this tab when your wallet says the account key is ECDSA (secp256k1) or shows a 0x… address for it.

<a id="coin-hedera-ed25519"></a>

#### Hedera Ed25519

Path `m/44'/3030'/0'/0'/i'`, every level hardened, by [SLIP-10](#slip-10-key-derivation-on-other-curves) for [Ed25519](#ed25519), as the Hiero SDK's `toStandardEd25519PrivateKey` derives it; 3030 is Hedera's [SLIP-44](#slip-44-registered-coin-types) coin type, and the row index i is the key index. Each row shows the account alias (`0.0.` followed by the DER public key), the public key in DER and the private key in the SDK's PKCS#8 DER form (raw 32-byte hex in Advanced mode). HashPack and Hedera's own wallets use these keys, and the Deriver selects this tab first. Pick it unless your wallet says its account key is ECDSA.

<a id="coin-injective"></a>

### Injective

The Deriver, the Scanner (seed scan) and the Viewer offer Injective mainnet. Keys are [secp256k1](#secp256k1) keys at Ethereum's coin type 60, `m/44'/60'/account'/branch/index`, as Injective's wallets derive its eth_secp256k1 keys; the `inj1…` address and the `0x…` address of Advanced mode name one account, controlled by the same key ([Cosmos and Injective addresses](#cosmos-and-injective-addresses)). Find a known address finds the account by either form, and Copy addresses copies both wherever the rows show both. Message signing offers [ADR-036](#adr-036-cosmos-arbitrary-message-signing) as Keplr writes it (with Keccak-256) and [EIP-191](#eip-191-signed-data) for EVM wallets such as MetaMask.

PublicNode's REST gateway `injective-rest.publicnode.com` gives, one address per request and 20 per batch, the auth account and the bank balance in inj (10^-18 INJ); staked INJ and history are not read. The Scanner checks the BIP44 address index and Ledger Live's account index; the Viewer takes an `inj1…` or `0x…` address.

<a id="coin-litecoin"></a>

### Litecoin

The Deriver offers Litecoin on mainnet, and the [PSBT & Multisig Inspector](#psbt--multisig-inspector) handles its PSBTs, scripts, multisig policies, messages and BIP38 keys on mainnet, testnet and regtest. Keys are [secp256k1](#secp256k1) BIP32 keys at `m/purpose'/2'/account'/branch/index` under coin type 2, extended keys with Bitcoin's `xpub`/`xprv` versions and [WIF](#wif-wallet-import-format) private keys with version 176. The address versions are those of Litecoin Core's mainnet parameters. Message verification also reads Electrum-LTC's signatures on SegWit addresses. Three tabs match three address types; Native SegWit is selected first.

<a id="coin-litecoin-legacy"></a>

#### Litecoin Legacy (BIP44)

Path `m/44'/2'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)). Each key pays to P2PKH; the address is [Base58Check](#base58check) of version 48 and the key's HASH160 and begins with `L`. Older Litecoin HD wallets used this type, as does any wallet whose receive addresses begin with L. Its fees are the highest of the three. Use it to recover or watch such a wallet; for new funds the SegWit types are cheaper.

<a id="coin-litecoin-native-segwit"></a>

#### Litecoin Native SegWit (BIP84)

Path `m/84'/2'/account'/branch/index` ([BIP84](#bip84-native-segwit-accounts)), the tab the Deriver selects first. Each key pays to P2WPKH, written in [Bech32](#bip173-and-bip350-bech32-and-bech32m) with Litecoin's prefix `ltc`, so addresses begin with `ltc1q`. Native SegWit outputs have the lowest fees of the three types. Use it when your addresses begin with ltc1q; if your wallet shows L… or M… addresses, use the matching tab instead.

<a id="coin-litecoin-nested-segwit"></a>

#### Litecoin Nested SegWit (BIP49)

Path `m/49'/2'/account'/branch/index` ([BIP49](#bip49-nested-segwit-accounts)). The key's P2WPKH script is wrapped in P2SH (P2SH-P2WPKH); the address is Base58Check with version 50 and begins with `M`. Early Litecoin wallets wrote the same script with Bitcoin's version 5, beginning with `3`, so each row shows that old form as well. Pick this tab when your Litecoin addresses begin with M or with 3; both forms pay the same script.

<a id="coin-near"></a>

### NEAR

The Deriver, the Scanner (seed scan) and the Viewer offer NEAR mainnet. Keys are [Ed25519](#ed25519) keys by [SLIP-10](#slip-10-key-derivation-on-other-curves), every level hardened, on two tabs: `m/44'/397'/i'`, where i = 0 is the path of the `near-seed-phrase` library, and Ledger. The address is the key's implicit account, the 64 lowercase hex digits of its public key ([NEAR implicit account and keys](#near-implicit-account-and-keys)); the tools do not find named accounts such as `name.near`. Message signing follows [NEP-413](#nep-413-near-message-signing).

FastNEAR's free JSON-RPC `free.rpc.fastnear.com` answers `view_account` of each implicit account at final finality, one request at a time, 20 per batch. The balance is the liquid amount in yoctoNEAR (10^24 per NEAR); staked or locked NEAR is not read. The Viewer takes the account's public key (`ed25519:…`) and refuses the 64-hex account ID, which cannot be told from a private key; the Scanner checks both layouts.

<a id="coin-near-ledger"></a>

#### NEAR Ledger

Path `m/44'/397'/0'/0'/i'`, five hardened levels by SLIP-10, where the NEAR Ledger app and the wallets that use it derive their keys. Its default key is i = 1 (`44'/397'/0'/0'/1'` in near-ledger-js), so row 1 is the account a Ledger shows first, and a wallet that lets you change the path changes the last level. [NEP-649](https://github.com/near/NEPs/blob/master/neps/nep-0649.md) (Final), mainly about deriving ML-DSA keys, names `m/44'/397'/0'` and `m/44'/397'/0'/0'/1'` as the two default paths a recovering wallet must check, so for an unknown phrase compare both tabs.

<a id="coin-optimism"></a>

### OP Mainnet

The Scanner (seed, watch-only and custom paths) and the Viewer read OP Mainnet, chain ID 10, native asset ETH, under the coin id `optimism`. Its accounts are [Ethereum](#ethereum)'s, so the Deriver's Ethereum rows show your OP Mainnet addresses, and the Scanner checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at `optimism-rpc.publicnode.com`, whose chain ID a lookup checks against 10 first. OP Mainnet has no history provider in these tools.

<a id="coin-polygon"></a>

### Polygon

The Deriver offers Polygon PoS mainnet, chain ID 137, as one tab, BIP44 · coin type 60. Polygon's own coin is POL, which replaced MATIC as its fee coin in September 2024. It is an EVM chain whose wallets derive it at Ethereum's path `m/44'/60'/account'/branch/index` with an Address branch field, so its `0x…` address is your Ethereum address; message signing offers `personal_sign` ([EIP-191](#eip-191-signed-data)). USDC on Polygon arrives at this address.

The Scanner (seed, watch-only and custom paths) and the Viewer read Polygon PoS mainnet, and the Scanner checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at `polygon-bor.publicnode.com`, read as the Ethereum section describes. Transaction history is not read for Polygon.

<a id="coin-solana"></a>

### Solana

The Deriver, the Scanner (seed scan) and the Viewer offer Solana mainnet. Keys are [Ed25519](#ed25519) keys by [SLIP-10](#slip-10-key-derivation-on-other-curves), every level hardened, under Solana's coin type 501, on two tabs for the two common layouts. The address is the base58 public key without a checksum, and the private key is shown as the base58 64-byte keypair, the form Solana wallets import ([Solana address and key](#solana-address-and-key)).

PublicNode's JSON-RPC `solana-rpc.publicnode.com` gets one batch per lookup, of up to 10 addresses: `getMultipleAccounts` for the balances and `getSignaturesForAddress` with limit 1 for each address, which tells an emptied, used address from an unused one as far as the node keeps signatures. Balances count lamports (10^9 per SOL); tokens, stake and history are not read, apart from USDT and USDC under [their own entries](#stablecoin-address-viewer). The Scanner checks both layouts.

<a id="coin-solana-ledger"></a>

#### Solana Ledger

Path `m/44'/501'/i'`, three hardened levels by SLIP-10, one level shorter than Phantom's. Ledger Live derives its Solana account i at this path, so the same words give other addresses here than on the Phantom, Solflare tab; the address and keypair forms are the same. Pick this tab for a Solana account created with Ledger Live on a Ledger device. When you do not know which wallet made an account, compare the addresses of both tabs with the one you expect.

<a id="coin-solana-phantom"></a>

#### Solana Phantom and Solflare

Path `m/44'/501'/i'/0'`, every level hardened, the tab the Deriver selects first. The row index i is the account: Phantom, Solflare and Backpack show account i at this path, and `solana-keygen` reaches the same key with `?key=i/0`. The address is the base58 public key. Use this tab for a phrase created in or restored into one of these wallets; if the expected address is missing, try the Ledger tab.

<a id="coin-stellar"></a>

### Stellar

The Deriver, the Scanner (seed scan) and the Viewer offer Stellar mainnet. The single tab, SEP-0005, derives [Ed25519](#ed25519) keys by SLIP-10 at `m/44'/148'/i'`, every level hardened, as [SEP-5](#sep-5-stellar-key-derivation) defines for every Stellar wallet that derives from a BIP39 phrase; 148 is Stellar's coin type and i the row index. The account ID begins with `G` and the secret seed with `S` ([Stellar StrKey](#sep-23-stellar-strkey)). Message signing follows [SEP-53](#sep-53-stellar-message-signing), as Freighter and the Stellar SDKs write it.

Horizon at `horizon.stellar.org` answers `GET /accounts/{G…}` for each address, one request at a time, 20 per batch. Balances are read exactly in stroops (10^7 per XLM), including any reserve the network keeps locked; tokens and history are not read, apart from USDC under [its own entry](#stablecoin-address-viewer). The Scanner checks `m/44'/148'/i'`.

<a id="coin-ton"></a>

### TON

The Deriver, the Scanner (seed scan) and the Viewer offer TON on the mainnet basechain. Keys are [Ed25519](#ed25519), and the three tabs differ in how the key is made from the words. A key has one address per wallet contract (W5, v4R2, v3R2), each shown non-bounceable (`UQ…`) with the bounceable form (`EQ…`) in Advanced mode ([TON address](#ton-address)); the secret key is shown as 64-byte hex (seed and public key). Message signing follows TON Connect's signData, as Tonkeeper writes it.

TON Center's API v3 at `toncenter.com` answers `walletInformation` for each address with `use_v2=true` (the chain's own state, not the indexer), one request at a time and at least 1,100 ms apart, because TON Center answers 429 to a client without a key that sends more than about one request a second; a 429 is retried once. A batch holds up to 10 addresses. Balances count nanotons (10^9 per TON); jettons and staked TON are not read. The Scanner reads only the v4R2 wallet of each Trust Wallet and Ledger key; the Viewer takes any `UQ…`, `EQ…` or raw `0:…` address.

<a id="coin-ton-ledger"></a>

#### TON Ledger

Path `m/44'/607'/0'/0'/i'/0'`, every level hardened, by [SLIP-10](#slip-10-key-derivation-on-other-curves) from the BIP39 seed. In Ledger's TON app library (`ton-ledger-ts`, `pathForAccount`) the levels mean mainnet (0'), the basechain (0'), the account i, and a last level reserved at 0'. Rows show the v4R2 address first, Ledger's default, then W5 and v3R2. The same words give other keys here than under Trust Wallet. Use this tab for a TON account created on a Ledger device, and check the v4R2 and W5 addresses against the one your wallet shows.

<a id="coin-ton-telegram"></a>

#### TON Telegram wallet (TON phrase)

This tab reads a TON phrase, which is not a BIP39 phrase; [TON phrase](#ton-phrase-ton-crypto) describes how its words become the key. There is no path and one key per phrase, and a BIP39 passphrase plays no part. TON's own wallets keep this key and show its W5 address, older ones v4R2. Telegram's own wallet uses its own contract, WalletTg ([TON documentation](https://docs.ton.org/standard/wallets/history)), which this tab does not derive, so its address differs from all three. The Scanner cannot reach this key, since it starts from a BIP39 seed. See also [Generate a phrase the Telegram wallet accepts](#generate-a-phrase-the-telegram-wallet-accepts).

<a id="coin-ton-trust-wallet"></a>

#### TON Trust Wallet

Path `m/44'/607'/i'`, every level hardened, by [SLIP-10](#slip-10-key-derivation-on-other-curves) from the BIP39 seed; 607 is TON's [SLIP-44](#slip-44-registered-coin-types) coin type, and the path is Trust Wallet's entry in [wallet-core's registry](https://github.com/trustwallet/wallet-core/blob/master/registry.json). Any BIP39 phrase has these keys, so the Deriver selects this tab first. Rows show the v4R2 address first, Trust Wallet's default, then W5 and v3R2. Pick it for a TON wallet kept in Trust Wallet, or for any BIP39 phrase whose TON funds do not appear under the Ledger tab.

<a id="coin-ton-contracts"></a>

#### TON wallet contracts W5, v4R2, v3R2

A TON address is the hash of the wallet contract's initial state, its code and its data, which hold the public key, so one key has a different address for each contract version ([TON address](#ton-address)). The Deriver builds three: v3R2 and v4R2 with the subwallet ID 698983191 on the basechain, and W5 (wallet v5) with the mainnet wallet ID 2147483409. The code hashes come from ton-org/ton, Ledger's TON app and the [wallet-contract-v5](https://github.com/ton-blockchain/wallet-contract-v5) build. A wallet shows the contract it deployed or holds funds in.

<a id="coin-tron"></a>

### Tron

The Deriver, the Scanner (seed scan) and the Viewer offer Tron mainnet. The single tab, BIP44, derives [secp256k1](#secp256k1) keys at `m/44'/195'/account'/branch/index` (coin type 195) with an Address branch field, 0 being the common path, and gives the `T…` accounts of Tron wallets ([Tron address](#tron-address)). Message signing follows TronLink and the Ledger Tron app ([TIP-191](#tip-191-tron-signed-messages)).

TronGrid at `api.trongrid.io` answers `GET /v1/accounts/{T…}` for each address, one request at a time, 20 per batch; an account exists once it was activated. The balance counts sun (10^6 per TRX); frozen (staked) TRX, tokens and history are not read, apart from USDT under [its own entry](#stablecoin-address-viewer). The Scanner checks the BIP44 address index and Ledger Live's account index `m/44'/195'/i'/0/0`.

<a id="coin-usdc"></a>

### USDC

Circle issues USDC and lists its networks and contracts at [developers.circle.com](https://developers.circle.com/stablecoins/usdc-contract-addresses). The Deriver offers it on Ethereum, Arbitrum One, OP Mainnet, Base, Polygon, Avalanche C-Chain, Solana, Stellar, NEAR, Hedera, the XRP Ledger and Injective, where Circle mints it, and then Binance's copy on BNB Smart Chain; the Activity Viewer reads its [balances and history](#stablecoin-address-viewer), and the Discovery Scanner its balances [in scans](#usdt-and-usdc-in-a-scan). USDC has no keys or addresses of its own ([Tokens and coins](#tokens-and-coins)), so once its [Network](#network-of-a-stablecoin) is chosen the Deriver shows the tabs and rows of that network's coin. Each result names the token, its network and identifier, the [fee](#fees-of-a-token-transfer) and anything the network needs before the address can hold the token. Message signing, the address search, exports and copies work as for that coin; the payment QR code shows the plain address, because a coin's payment URI would ask for the coin.

| Network                                            | Standard                          | Identifier                                                                                              | Decimals                   | Address that receives it               | Fee coin |
| -------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------- | -------- |
| Ethereum                                           | ERC-20, chain ID 1                | contract `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48`                                                   | 6                          | [Ethereum](#ethereum) 0x               | ETH      |
| Arbitrum One                                       | ERC-20, chain ID 42161            | contract `0xaf88d065e77c8cC2239327C5EDb3A432268e5831`                                                   | 6                          | Ethereum 0x                            | ETH      |
| OP Mainnet                                         | ERC-20, chain ID 10               | contract `0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85`                                                   | 6                          | Ethereum 0x                            | ETH      |
| Base                                               | ERC-20, chain ID 8453             | contract `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`                                                   | 6                          | Ethereum 0x                            | ETH      |
| Polygon                                            | ERC-20, chain ID 137              | contract `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359`                                                   | 6                          | [Polygon](#polygon) 0x                 | POL      |
| Avalanche C-Chain                                  | ERC-20, chain ID 43114            | contract `0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E`                                                   | 6                          | [Avalanche](#avalanche) C-Chain 0x     | AVAX     |
| Solana                                             | SPL token                         | mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`                                                     | 6                          | [Solana](#solana)                      | SOL      |
| Stellar                                            | Stellar asset                     | code `USDC`, issuer `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`                          | 7, as every Stellar amount | [Stellar](#stellar) G…                 | XLM      |
| NEAR                                               | NEP-141                           | contract account `17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1`                     | 6                          | [NEAR](#near)                          | NEAR     |
| Hedera                                             | Hedera Token Service              | token ID `0.0.456858`                                                                                   | 6                          | [Hedera](#hedera)                      | HBAR     |
| XRP Ledger                                         | issued currency                   | currency `5553444300000000000000000000000000000000` (USDC), issuer `rGm7WCVp9gb4jZHWTEtGUr4dd74z2XuWhE` | none: decimal amounts      | [XRP](#xrp) r…                         | XRP      |
| Injective                                          | MultiVM ERC-20, EVM chain ID 1776 | contract `0xa00C59fF5a080D2b954d0c75e46E22a0c371235a`, bank denom `erc20:0xa00C…235a`                   | 6                          | [Injective](#injective) inj1…          | INJ      |
| BNB Smart Chain · Binance-Peg (bridged by Binance) | BEP-20, chain ID 56               | contract `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d`                                                   | 18                         | [BNB Smart Chain](#bnb-smart-chain) 0x | BNB      |

On the EVM networks the receiving address is the same 0x address. On Injective it is the inj1… account, but USDC there is an EVM contract, so the result also shows the account's 0x form (the same 20 bytes) in Simple mode: a sender on Injective's EVM side, such as MetaMask or an exchange that withdraws on Injective EVM, needs it. Some networks need a step before an address can hold USDC. On Solana the token sits in an associated token account of the address, which a sending wallet usually creates. Stellar needs a trustline to the issuer and the XRP Ledger a trust line, each of which raises the account's reserve. On Hedera the account must be associated with the token or have a free automatic association slot, and on NEAR it must be registered with the token contract.

The last row is not Circle's. Circle does not list BNB Smart Chain; Binance mints Binance-Peg USDC there against USDC it holds, and only Binance redeems it ([Binance Academy, B-Tokens](https://www.binance.com/en/academy/glossary/b-tokens)). It has 18 decimals, not 6, so one USDC is 10^18 units. The picker, the results and the connected tools show this, and the Deriver's note warns: "Not issued by Circle: Binance mints it against tokens it holds, and only Binance redeems it." The Viewer and the Scanner read its balance only; no provider without an API key serves its transfer history.

Some networks are left out. Circle stopped minting USDC on Tron in February 2024 and ended its Circle Mint support there in February 2025 ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)), so the old Tron contract `TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8` is not offered. Circle has no USDC on Gnosis, Ethereum Classic, TON or Cardano (on Cardano only USDCx, a different token), and the USDC on Cosmos Hub is Noble's, carried over IBC. Linea, ZKsync Era, Celo and other EVM networks that Circle lists are not among the tools' EVM networks yet, though an Ethereum 0x address is valid on them. Networks Circle lists whose coin the Deriver does not derive, such as Algorand, Aptos, Noble, Sui or Starknet, are not offered either.

<a id="coin-usdt"></a>

### USDT (Tether)

Tether issues USDT and lists its networks and contracts at [tether.to](https://tether.to/en/supported-protocols). The Deriver offers it on Ethereum, Avalanche C-Chain, Tron, Solana, NEAR and TON, where Tether mints it, and then Binance's copy on BNB Smart Chain; the Activity Viewer reads its [balances and history](#stablecoin-address-viewer), and the Discovery Scanner its balances [in scans](#usdt-and-usdc-in-a-scan). Like USDC it has no keys or addresses of its own ([Tokens and coins](#tokens-and-coins)), and the Deriver handles it as the [USDC](#usdc) section describes: after the [Network](#network-of-a-stablecoin) choice the tabs are the network coin's, such as Phantom and Ledger on Solana, or the Telegram wallet, Trust Wallet and Ledger on TON.

| Network                                            | Standard               | Identifier                                                       | Decimals | Address that receives it               | Fee coin |
| -------------------------------------------------- | ---------------------- | ---------------------------------------------------------------- | -------- | -------------------------------------- | -------- |
| Ethereum                                           | ERC-20, chain ID 1     | contract `0xdAC17F958D2ee523a2206206994597C13D831ec7`            | 6        | [Ethereum](#ethereum) 0x               | ETH      |
| Avalanche C-Chain                                  | ERC-20, chain ID 43114 | contract `0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7`            | 6        | [Avalanche](#avalanche) C-Chain 0x     | AVAX     |
| Tron                                               | TRC-20                 | contract `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`                    | 6        | [Tron](#tron) T…                       | TRX      |
| Solana                                             | SPL token              | mint `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`              | 6        | [Solana](#solana)                      | SOL      |
| NEAR                                               | NEP-141                | contract account `usdt.tether-token.near`                        | 6        | [NEAR](#near)                          | NEAR     |
| TON                                                | Jetton (TEP-74)        | jetton master `EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs` | 6        | [TON](#ton) UQ…                        | TON      |
| BNB Smart Chain · Binance-Peg (bridged by Binance) | BEP-20, chain ID 56    | contract `0x55d398326f99059fF775485246999027B3197955`            | 18       | [BNB Smart Chain](#bnb-smart-chain) 0x | BNB      |

Tether's symbol is `USDt` on Avalanche C-Chain and NEAR and `USDT` elsewhere; the identifier, not the symbol, tells the real token from a copy. On Solana the token sits in an associated token account of the address, which a sending wallet usually creates; on NEAR the account must be registered with the token contract; on TON the first transfer creates the jetton wallet of the address.

The last row is not Tether's: Tether lists BNB Smart Chain for its gold token XAU₮ only. Binance mints Binance-Peg USDT there against USDT it holds, and only Binance redeems it ([Binance Academy, B-Tokens](https://www.binance.com/en/academy/glossary/b-tokens)); the contract calls itself "Tether USD", so the name proves nothing. It has 18 decimals, not 6. The Deriver's note warns: "Not issued by Tether: Binance mints it against tokens it holds, and only Binance redeems it." The Viewer and the Scanner read its balance only.

Some networks are left out. USDT0 on Arbitrum One, OP Mainnet and Polygon is a bridged token, minted against USDT locked on Ethereum; Tether does not list it, so the Deriver does not offer it. Tether no longer issues or redeems USDT on Kusama, Bitcoin Cash SLP, Omni, EOS and Algorand. Kava, Celo and Kaia are EVM networks that Tether lists but the tools do not support yet, though an Ethereum 0x address is valid on them. Networks Tether lists whose coin the Deriver does not derive, such as Liquid, Polkadot Asset Hub, Tezos and Aptos, are not offered either.

<a id="coin-xrp"></a>

### XRP

The Deriver, the Scanner (seed scan) and the Viewer offer XRP Ledger mainnet. Keys are [secp256k1](#secp256k1) keys at `m/44'/144'/account'/branch/index` (coin type 144) with an Address branch field; Ledger Live counts its XRP accounts with the Account field. The address is the classic `r…` address, and the private key is shown as hex ([XRP classic address](#xrp-classic-address)). A family seed (`s…`), which some XRP wallets use instead of a BIP39 phrase, is a different secret and is not derived.

The public rippled cluster `xrplcluster.com` answers JSON-RPC `account_info` of each address in the latest validated ledger, one request at a time, 20 per batch, since rippled has no batch call. Balances count drops (10^6 per XRP), including the locked reserve; tokens and history are not read, apart from USDC under [its own entry](#stablecoin-address-viewer). The Scanner checks the BIP44 address index and Ledger Live's account index.

<a id="coin-zcash"></a>

### Zcash

Only the Deriver offers Zcash, on mainnet, with two kinds of keys under coin type 133 ([Zcash address and key forms](#zcash-address-and-key-forms)). Transparent keys are [secp256k1](#secp256k1) BIP32 keys with `t1…` P2PKH addresses. Shielded keys follow [ZIP-32](#zip-32-shielded-hd-wallets): Orchard on the [Pallas](#pallas-and-vesta) curve, computed by the Orchard WebAssembly module, and Sapling on [Jubjub](#jubjub). They give `zs1…` Sapling addresses, [ZIP-316](#zip-316-unified-addresses-and-viewing-keys) unified addresses (`u1…`) and the viewing keys `uview…`, `uivk…` and `zxviews…`. Viewing keys show every payment of the account, so the Deriver hides them like the spending key. The [Wallet Matcher](#wallet-matcher) can check Zcash addresses of both kinds.

<a id="coin-zcash-shielded"></a>

#### Zcash shielded Orchard and Sapling (ZIP-32)

Account paths `m_Orchard/32'/133'/account'` and `m_Sapling/32'/133'/account'`. Each row is a diversifier index j below 2^31, the tool's limit, so that it can pair with a transparent receiver at the same index (Orchard itself allows any index below 2^88). Every j has an Orchard receiver and about half also a Sapling receiver. A row shows the Orchard-only unified address; where j has a Sapling receiver, the Orchard and Sapling unified address and the `zs1…` address; and in Advanced mode the unified address that adds the transparent receiver `m/44'/133'/account'/0/j`. Zodl and Zkool show the Orchard and Sapling form, zcashd and Zallet the form with the transparent receiver, and Zingo the Orchard-only form. No Orchard spending key is shown; the phrase restores it. ZIP-32 asks for at least 256 bits of entropy, as a 24-word phrase has.

<a id="coin-zcash-transparent"></a>

#### Zcash transparent (BIP44)

Path `m/44'/133'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)), the tab the Deriver selects first. Each key gives a P2PKH address in [Base58Check](#base58check) with the version bytes 0x1C 0xB8, so addresses begin with `t1`; private keys are WIF with version 0x80, and extended keys use Bitcoin's `xpub`/`xprv` versions. Transparent payments are public on the chain, like Bitcoin's. The external branch also supplies the transparent receiver that a shielded row's unified address can include at the same index. Use this tab for exchange deposits, transparent wallets, or a wallet whose addresses begin with t1.
