# Multi-Chain Wallet Tools

[![CI](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/ci.yml)
[![Published vectors](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/vectors.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/vectors.yml)
[![RustSec audit](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/audit.yml/badge.svg?branch=main)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/audit.yml)
[![Release](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/release.yml/badge.svg)](https://github.com/hobby-eng/multi-chain-wallet-tools/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Build provenance: GitHub attestations](https://img.shields.io/badge/build%20provenance-GitHub%20attestations-2ea44f)](https://github.com/hobby-eng/multi-chain-wallet-tools/attestations)

Use these four browser tools to derive wallet keys, check balances, find accounts and review transactions before signing. The **Multi-Chain Edition** supports Bitcoin, Dash, and Ethereum [among other networks](docs/SUPPORTED_COINS.md). The **Dash Community Edition** offers the same tools for Dash.

> [!WARNING]
> Keep recovery phrases and private keys on a trusted offline computer. For online checks, export only the public addresses or watch-only data you need.

[Documentation](docs/README.md) · [Getting started](docs/GETTING_STARTED.md) · [Changelog](CHANGELOG.md)

## Documentation map

| Guide                                        | What you'll find                                                |
| -------------------------------------------- | --------------------------------------------------------------- |
| [Getting started](docs/GETTING_STARTED.md)   | Which files to download, how to verify them and how to run them |
| [Supported coins](docs/SUPPORTED_COINS.md)   | What each tool can do on each network                           |
| [Derivation paths](docs/DERIVATION_PATHS.md) | Which settings reproduce your wallet's addresses                |
| [Backup methods](docs/BACKUP_METHODS.md)     | What each format preserves and what you need to restore it      |
| [Providers](docs/PROVIDERS.md)               | Where balances and transactions come from                       |
| [Security](SECURITY.md)                      | How to handle secrets and report a problem                      |
| [All documentation](docs/README.md)          | User guides, technical references, builds and tests             |

## Tools

| Tool                                                        | Connection | Use it to                                          |
| ----------------------------------------------------------- | ---------- | -------------------------------------------------- |
| [1. Key Derivation Tool](#1-key-derivation-tool)            | Offline    | Recover keys or match an address you already know  |
| [2. Activity Viewer](#2-activity-viewer)                    | Online     | Look up a public address or watch an account       |
| [3. Discovery Scanner](#3-discovery-scanner)                | Online     | Find used addresses across accounts and paths      |
| [4. PSBT & Multisig Inspector](#4-psbt--multisig-inspector) | Offline    | Review a proposed payment or check a shared wallet |

## 1. Key Derivation Tool

Generate a recovery phrase or use an existing one to derive addresses and keys. You can also create BIP85 child wallets, sign messages and make backups with **MnemoCode 0.3.0** or MHFE.

[Deriver guide](docs/guides/DERIVER.md) · [Backup methods](docs/BACKUP_METHODS.md) · [Message signing](docs/reference/MESSAGE_SIGNING.md)

## 2. Activity Viewer

Check a balance from a public address or watch several addresses at once. Transaction history and token transfers depend on the network and provider.

[Viewer guide](docs/guides/ACTIVITY_VIEWER.md) · [Supported coins](docs/SUPPORTED_COINS.md) · [Providers](docs/PROVIDERS.md)

## 3. Discovery Scanner

Search a range of addresses for activity when you don't know which account or address your wallet used. Start with a public account key or descriptor when available.

[Scanner guide](docs/guides/DISCOVERY_SCANNER.md) · [Account descriptors](docs/reference/ACCOUNT_DESCRIPTORS.md) · [Derivation paths](docs/DERIVATION_PATHS.md)

## 4. PSBT & Multisig Inspector

Read a partially signed Bitcoin transaction (PSBT) before signing it in your wallet. Check the outputs, fees and signing policy, or reconstruct a multisig address from the cosigners' public keys.

[Inspector guide](docs/guides/PSBT_INSPECTOR.md) · [Multisig](docs/reference/MULTISIG.md)

## Download and verify

Download the files and `SHA256SUMS` from the same release. [Verify the files](docs/GETTING_STARTED.md#verify-the-download) before opening them. This README describes the current source tree. Older downloads may have fewer features.

[Multi-Chain releases](https://github.com/hobby-eng/multi-chain-wallet-tools/releases) · [Dash Community releases](https://github.com/hobby-eng/dash-wallet-tools/releases)

## Build from source

Use the [pinned toolchain](docs/GETTING_STARTED.md#build-from-source) to build both editions.

```bash
pnpm install --frozen-lockfile
pnpm build:html
```

[Choose tools, coins and features](docs/BUILD_MODULES.md) · [Verify a build](docs/VERIFICATION.md)

## Security and audits

[Security model](SECURITY_AUDIT.md) · [Reports by version](docs/audits/README.md) · [Report a vulnerability](SECURITY.md)

The project has had automated checks and follow-up reviews. It has not had an independent audit by a cryptography specialist.

Vitest covered **81.66%** of lines in `apps/` and `packages/` on Linux x86-64 at `a5e64ff` (2026-12-12). [Coverage by module and exclusions](docs/COVERAGE.md)

## License

[MIT](LICENSE) © 2026 hobby-eng. [Third-party licenses and credits](THIRD_PARTY_NOTICES.md)
