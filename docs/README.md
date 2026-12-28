# Multi-Chain Wallet Tools documentation

[Project overview](../README.md) · [Getting started](GETTING_STARTED.md) · [Field help](HELP.md)

## Choose a tool

| I want to…                                                   | Start here                                            |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| Reproduce an address, derive a child wallet or make a backup | [Key Derivation Tool](guides/DERIVER.md)              |
| See the balance or transactions for an address I know        | [Activity Viewer](guides/ACTIVITY_VIEWER.md)          |
| Find which addresses a wallet used                           | [Discovery Scanner](guides/DISCOVERY_SCANNER.md)      |
| Check a transaction or recreate a multisig address           | [PSBT & Multisig Inspector](guides/PSBT_INSPECTOR.md) |

## Wallet reference

| Topic                                                   | What it covers                                            |
| ------------------------------------------------------- | --------------------------------------------------------- |
| [Supported coins](SUPPORTED_COINS.md)                   | Features by network, tool and edition                     |
| [Derivation paths](DERIVATION_PATHS.md)                 | Accounts, branches, indexes and wallet variants           |
| [Backup methods](BACKUP_METHODS.md)                     | Choosing a format and testing recovery                    |
| [Message signing](reference/MESSAGE_SIGNING.md)         | Address types, signature formats and verification         |
| [Multisig](reference/MULTISIG.md)                       | Thresholds, cosigners, key order and script types         |
| [Account descriptors](reference/ACCOUNT_DESCRIPTORS.md) | Exporting and importing Bitcoin and Dash Core accounts    |
| [Providers](PROVIDERS.md)                               | Public endpoints, privacy and missing data                |
| [Dash guide](DASH.md)                                   | Core, Platform, identities and shielded funds             |
| [Field help](HELP.md)                                   | The controls, terms and formats behind the **More** links |

## Build and test

| Topic                                                   | What it covers                                  |
| ------------------------------------------------------- | ----------------------------------------------- |
| [Build modules](BUILD_MODULES.md)                       | Include only selected tools, coins and features |
| [Architecture](ARCHITECTURE.md)                         | Applications, shared packages and workers       |
| [Dash implementation](reference/DASH_IMPLEMENTATION.md) | Data sources, proof checks and units            |
| [MnemoCode source](MNEMOCODE_SOURCE.md)                 | How the embedded implementation is built        |
| [Verification](VERIFICATION.md)                         | Test commands and build checks                  |
| [Browser acceptance](BROWSER_ACCEPTANCE.md)             | Checks on standalone HTML files                 |
| [Self-tests](SELF_TESTS.md)                             | What the tools check at startup                 |
| [Test coverage](COVERAGE.md)                            | Measured coverage and exclusions                |
| [Release procedure](../RELEASING.md)                    | Build, sign and publish both editions           |
| [Changelog](../CHANGELOG.md)                            | Changes by version                              |
| [Roadmap](ROADMAP.md)                                   | Proposed work                                   |

## Security

[Report a vulnerability](../SECURITY.md) · [Security model and limits](../SECURITY_AUDIT.md) · [Audit reports](audits/README.md) · [Third-party notices](../THIRD_PARTY_NOTICES.md)
