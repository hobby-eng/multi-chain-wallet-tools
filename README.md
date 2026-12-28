# Multi-Chain Wallet Tools

[![CI](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/ci.yml)
[![Published vectors](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/vectors.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/vectors.yml)
[![RustSec audit](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/audit.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/audit.yml)
[![Release](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/release.yml/badge.svg)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Build provenance: GitHub attestations](https://img.shields.io/badge/build%20provenance-GitHub%20attestations-2ea44f)](https://github.com/hobby-eng/multi-chain-wallet-tools/attestations)

Multi-Chain Wallet Tools is a **Swiss Army knife for BIP39 seed phrases**. Each of the four tools
runs in your browser from a single HTML file.

**Derivation Tool** generates seed phrases, derives keys and addresses across multiple blockchains,
creates BIP85 child wallets and encrypts backups offline. If your backup is missing words, you
can compare candidate phrases against a known address.

**Activity Viewer** looks up addresses you already know. It queries blockchain data providers
for balances and, where available, transaction history and token transfers.

**Discovery Scanner** finds used addresses across wallet accounts. It derives addresses locally
from seed phrases or public account keys, then checks them online. You can scan one seed phrase
or a batch of phrases, each with its own BIP39 passphrase.

**PSBT & Multisig Inspector** analyses partially signed transactions and multisig policies offline.
It shows recipient addresses, payment amounts, available fee information and signing requirements.

## Documentation map

| Tool or guide                                          | What you'll find                                                |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| [Getting started](docs/GETTING_STARTED.md)             | Which files to download, how to verify them and how to run them |
| [Derivation Tool](#derivation-tool)                    | Recovery phrases, wallet addresses, child wallets and backups   |
| [Activity Viewer](#activity-viewer)                    | Balances, transaction history and token transfers               |
| [Discovery Scanner](#discovery-scanner)                | Single and batch scans with seed phrases or public keys         |
| [PSBT & Multisig Inspector](#psbt--multisig-inspector) | Payments, fees, spending conditions and shared wallets          |
| [Security and isolation](#security-and-isolation)      | Startup checks, network access and what providers can see       |
| [Supported coins](#supported-coins-and-networks)       | Features by network, tool and edition                           |
| [All documentation](docs/README.md)                    | User guides, technical references, builds and tests             |

## Derivation Tool

The Derivation Tool lets you work with a new or existing seed phrase offline. You can check which
addresses belong to a wallet, sign a message and prepare a backup without copying your phrase
between applications.

1. **Generate a recovery phrase.** Choose 12, 15, 18, 21 or 24 English BIP39 words, or enter an
   existing phrase. You can also generate a phrase with the experimental MHFE wallet check.
2. **Inspect the phrase and derive keys.** See the word indexes, entropy and checksum bits.
   Select a network, wallet format and account to view receiving and change addresses where
   supported. Private keys stay hidden until you choose to reveal them.
3. **Create child wallets with BIP85.** Derive a separate recovery phrase for each wallet and
   inspect its addresses alongside the parent wallet. The same parent and child settings reproduce
   the same phrase.
4. **Recover a wallet.** Search for missing words or find a known address across a range of
   indexes. Wallet Matcher checks each candidate phrase with its own BIP39 passphrase. You can
   also rebuild a multisig wallet from its cosigners' keys and spending policy.
5. **Sign and verify messages.** Choose a supported address to sign with its private key.
   The Derivation Tool checks the signature locally before displaying it.
6. **Encrypt a seed phrase with [MHFE](https://github.com/hobby-eng/mhfe).** The author of
   Multi-Chain Wallet Tools developed this experimental encryption method. With MHFE, you can
   stamp a password-protected backup on a steel plate. A 24-word phrase produces 24 words, and
   shorter phrases can keep their original length. The
   [MHFE specification](https://github.com/hobby-eng/mhfe-spec) describes both formats.
7. **Choose who can open an encrypted backup.** A
   [Gordian Seed Envelope](docs/derivation-tool/HELP.md#gordian-seed-envelope) can store the
   seed and its BIP39 passphrase together. You can allow access with a password, a recipient's
   private key or enough SSKR shares.
8. **Split a backup across locations.** [SLIP-39](docs/derivation-tool/HELP.md#slip-39-shares)
   can encrypt the secret with a passphrase before splitting it into word shares.
   [SSKR](docs/derivation-tool/HELP.md#sskr-shares) supports groups with separate recovery
   thresholds. [Codex32](docs/derivation-tool/HELP.md#codex32-shares) adds error correction
   to a single record or a set of shares.
9. **Protect keys and recovery files.**
   [BIP38](docs/derivation-tool/HELP.md#bip38-encryption-of-private-keys) encrypts individual
   private keys for supported address types. You can also encrypt a
   [list of candidate phrases](docs/derivation-tool/HELP.md#save-the-candidates-for-the-discovery-scanner)
   with **age** using a passphrase or the Scanner's one-time public key.
10. **Mask, print or scan a phrase.** [**MnemoCode 0.3.0**](https://github.com/hobby-eng/mnemocode)
    makes printable cards from numbers, colours or symbols. Its **Seedshift** option uses dates
    to obscure the words. Anyone with the dates can reverse the masking. The Derivation Tool also reads
    and writes SeedQR and CompactSeedQR.

[Derivation Tool README](docs/derivation-tool/README.md) · [Backup methods](docs/derivation-tool/README.md#backup-methods) · [Derivation paths](docs/DERIVATION_PATHS.md)

## Activity Viewer

The Viewer checks balances and payment activity across multiple blockchains using public
addresses. You can look up one address or paste a list without entering a seed phrase.

1. **Check coin balances.** Choose Bitcoin, Ethereum, Dash, Cardano, Solana, XRP, TON, Tron or
   [another supported network](#supported-coins-and-networks). Each result shows the asset,
   network and data source.
2. **Trace payments.** Where the provider supplies transaction history, you can see what an
   address received and spent, even if its balance is now zero. Some networks report balances only.
3. **Check token holdings.** Compare USDC and USDT balances across
   [supported networks](#stablecoins-on-mainnet) and review transfers where available.
4. **Inspect account details.** Look up Cardano stake accounts, Dash Platform identities or
   masternodes. An Orchard viewing key lets the browser check shielded Dash activity locally.
5. **Save a report.** CSV and XLSX suit spreadsheets. JSON keeps nested records and exact amounts.
   Failed lookups remain distinguishable from zero balances.

[Activity Viewer README](docs/activity-viewer/README.md) · [Providers and APIs](docs/PROVIDERS.md)

## Discovery Scanner

The Scanner checks one account or a batch of accounts for balances and past activity across
supported networks. It derives addresses locally and sends public queries to blockchain data
providers.

1. **Scan one wallet or several.** Use **Single** for one seed phrase or **Batch** for a list.
   Each phrase can have its own BIP39 passphrase, and each wallet gets a separate result.
2. **Scan without entering a seed phrase.** In **Public keys**, paste one or more extended
   public keys (`xpub`) for accounts or branches, or use a supported public descriptor.
   Your seed phrase can stay on an offline computer.
3. **Find accounts and addresses.** Choose the coins, account range and address types to check.
   Search both receiving and change addresses. Where providers report past use, you can also
   find addresses whose balance has fallen to zero.
4. **Review and export results.** See which accounts and address ranges the scan covered and
   which requests failed. You can retry incomplete searches before comparing the results.

**Why scan several seed phrases?** If some words are missing from a backup, the Derivation Tool may
find dozens or hundreds of phrases that pass the BIP39 checksum. If you know an old address,
use the Derivation Tool's **Wallet Matcher** to identify the right phrase offline. Otherwise, the
Scanner can check the addresses for each candidate in one batch. A balance you recognise or
evidence of past activity can help you narrow the list down to your wallet.

[Discovery Scanner README](docs/discovery-scanner/README.md) · [Account descriptors](docs/reference/ACCOUNT_DESCRIPTORS.md)

## PSBT & Multisig Inspector

The Inspector reviews transactions and spending rules offline. It reads Bitcoin PSBT v0 and v2
and PSBT v0 for Bitcoin Cash, Dash Core, Dogecoin and Litecoin.

1. **Review payments.** Compare destination addresses and amounts, identify change against your
   wallet and check the fee when the file supplies the input values.
2. **Read the spending rules.** Decode scripts, inspect signature requirements and check timelocks.
   Script and descriptor support varies by coin.
3. **Recreate a multisig address.** Check the cosigners, threshold and key order. Derive receiving
   and change addresses for a supported policy before using it in a wallet.
4. **Verify a message.** Check a supported signature against a public address without entering
   the signing key.

The Inspector cannot confirm that an input remains unspent. Signing and broadcasting a transaction
stay in your wallet.

[PSBT Inspector README](docs/psbt-inspector/README.md) · [Multisig policies](docs/reference/MULTISIG.md)

## Security and isolation

**Each tool runs cryptographic self-tests at startup. If any startup check fails, the tool stays
locked.** The page shows which check failed in the **Release passport**. Keep recovery phrases and
private keys on a trusted offline computer.

In the **Release passport**, **Run the full self-test** repeats the startup checks and runs any
[extra checks for your edition](docs/SELF_TESTS.md).

| Tool                          | Where the data goes                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Derivation Tool and Inspector | The standalone files block network requests. Calculations run on your computer.                                                                                    |
| Viewer                        | Providers receive public lookup details. In Dash builds, a separate sandbox reads Orchard viewing keys and checks the data locally.                                |
| Scanner                       | A sandbox with network access disabled derives addresses. A separate worker sends specific read requests without receiving the phrase, passphrase or private keys. |

Providers can link addresses by IP address and timing. The Scanner still runs on a connected
computer. Prefer a public export. A modified file, a browser extension or a compromised host can
defeat these protections. See [how wallet data moves](docs/ARCHITECTURE.md).

## Supported coins and networks

The table covers the full **Multi-Chain Edition**. **Dash Community** includes the Dash row.
A dash means the tool doesn't support that combination. In the Scanner, **public** means you can
start with supported public keys or descriptors and keep the phrase offline.

| Coin or network   | Derivation Tool                                              | Viewer                                 | Scanner             | PSBT    |
| ----------------- | ------------------------------------------------------------ | -------------------------------------- | ------------------- | ------- |
| Arbitrum One      | Ethereum addresses                                           | Balance                                | Phrase or public    | –       |
| Avalanche C-Chain | Keys and addresses                                           | Balance                                | Phrase or public    | –       |
| Avalanche P-Chain | Keys and addresses                                           | AVAX balance                           | Phrase              | –       |
| Avalanche X-Chain | Keys and addresses                                           | AVAX balance                           | Phrase              | –       |
| Base              | Ethereum addresses                                           | Balance                                | Phrase or public    | –       |
| Bitcoin           | Keys and addresses                                           | Balance and history                    | Phrase or public    | v0, v2  |
| Bitcoin Cash      | Keys and addresses                                           | Balance and history                    | Phrase              | v0      |
| BNB Smart Chain   | Keys and addresses                                           | Balance                                | Phrase or public    | –       |
| Cardano           | Keys and addresses                                           | Balance and recent transactions        | Phrase              | –       |
| Cosmos            | Keys and addresses                                           | Balance                                | Phrase              | –       |
| Dash              | Core, Platform, identities, DashPay, masternodes and Orchard | Core, Platform, identities and Orchard | Phrase or public    | Core v0 |
| Dogecoin          | Keys and addresses                                           | Balance and history                    | Phrase              | v0      |
| Ethereum          | Keys and addresses                                           | Balance and history                    | Phrase or public    | –       |
| Ethereum Classic  | Keys and addresses                                           | Balance and history                    | Phrase or public    | –       |
| Gnosis            | Ethereum addresses                                           | Balance                                | Phrase or public    | –       |
| Hedera            | Keys and addresses                                           | Balance                                | Phrase              | –       |
| Injective         | Keys and addresses                                           | Balance                                | Phrase              | –       |
| Litecoin          | Keys and addresses                                           | Balance and history                    | Phrase              | v0      |
| NEAR              | Keys and addresses                                           | Balance                                | Phrase              | –       |
| OP Mainnet        | Ethereum addresses                                           | Balance                                | Phrase or public    | –       |
| Polygon           | Keys and addresses                                           | Balance                                | Phrase or public    | –       |
| Solana            | Keys and addresses                                           | Balance                                | Phrase              | –       |
| Stellar           | Keys and addresses                                           | Balance                                | Phrase              | –       |
| TON               | Keys and addresses                                           | Balance                                | Phrase              | –       |
| Tron              | Keys and addresses                                           | Balance                                | Phrase              | –       |
| USDC              | Host network addresses                                       | Balance and selected transfers         | Token balances      | –       |
| USDT (Tether)     | Host network addresses                                       | Balance and selected transfers         | Token balances      | –       |
| XRP               | Keys and addresses                                           | Balance                                | Phrase              | –       |
| Zcash             | Transparent and shielded                                     | Transparent balance and history        | Transparent, phrase | –       |

Cardano lookups require your own Demeter key. The online tools cover mainnet only for Bitcoin Cash,
Dogecoin, Litecoin, transparent Zcash and Avalanche X-Chain and P-Chain.
The P-Chain total includes staked and locked AVAX. Bitcoin Cash balances exclude CashTokens.

### Stablecoins on mainnet

| Token | Networks                                                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| USDC  | Arbitrum One, Avalanche C-Chain, Base, BNB Smart Chain, Ethereum, Hedera, Injective, NEAR, OP Mainnet, Polygon, Solana, Stellar, XRP Ledger |
| USDT  | Avalanche C-Chain, BNB Smart Chain, Ethereum, NEAR, Solana, TON, Tron                                                                       |

The Scanner checks token balances during a network scan. The Viewer can also show
[transfers on selected networks](docs/PROVIDERS.md#what-the-results-cover).

## Editions and downloads

- [Multi-Chain Edition](https://github.com/hobby-eng/multi-chain-wallet-tools/releases) includes
  Bitcoin, Dash, and Ethereum alongside other networks.
- [Dash Community Edition](https://github.com/hobby-eng/dash-wallet-tools/releases) includes the
  same four tools for Dash.

The Derivation Tool also comes as a desktop executable for MHFE fast mode. It serves the page to a browser
on the same computer. This README describes the current source tree. Older releases may differ.

[Changelog](docs/CHANGELOG.md) · [Custom builds](docs/BUILD_MODULES.md) · [Build verification](docs/VERIFICATION.md)

## Security reviews and tests

The [review reports](docs/audits/README.md) record automated checks and follow-up reviews by
version. The project has not had an independent human audit by a cryptography specialist.

Vitest covered **81.66%** of lines in `apps/` and `packages/` on Linux x86-64 at `a5e64ff`
(2026-12-12). [Coverage by module and exclusions](docs/COVERAGE.md)

[Security model](docs/SECURITY_AUDIT.md) · [Report a vulnerability](SECURITY.md)

## License

[MIT](LICENSE) © 2026 hobby-eng. [Third-party licenses](docs/THIRD_PARTY_NOTICES.md) · [Credits](docs/ATTRIBUTION.md)
