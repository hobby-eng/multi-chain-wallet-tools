# Multi-Chain Wallet Tools documentation

[Getting started](GETTING_STARTED.md) · [Project overview](../README.md)

## Choose a tool

| Tool overview                                           | User guide                                         | Fields and errors                            | Implementation                                                |
| ------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| [Derivation Tool README](derivation-tool/README.md)     | [Work with seed phrases](derivation-tool/GUIDE.md) | [Field reference](derivation-tool/HELP.md)   | [Key derivation](derivation-tool/README.md#how-it-works)      |
| [Activity Viewer README](activity-viewer/README.md)     | [Check activity](activity-viewer/GUIDE.md)         | [Field reference](activity-viewer/HELP.md)   | [Lookup and history](activity-viewer/README.md#how-it-works)  |
| [Discovery Scanner README](discovery-scanner/README.md) | [Find used addresses](discovery-scanner/GUIDE.md)  | [Field reference](discovery-scanner/HELP.md) | [Request isolation](discovery-scanner/README.md#how-it-works) |
| [PSBT Inspector README](psbt-inspector/README.md)       | [Inspect a transaction](psbt-inspector/GUIDE.md)   | [Field reference](psbt-inspector/HELP.md)    | [Transaction parsing](psbt-inspector/README.md#how-it-works)  |

[Compare backup methods](derivation-tool/README.md#backup-methods) · [Data flow and trust boundaries](ARCHITECTURE.md#data-flow-and-trust-boundaries)

## Shared reference

| Topic                                                        | What it covers                                                  |
| ------------------------------------------------------------ | --------------------------------------------------------------- |
| [Supported coins](../README.md#supported-coins-and-networks) | Features by network, tool and edition                           |
| [Derivation paths](DERIVATION_PATHS.md)                      | Accounts, branches, indexes and wallet variants                 |
| [Message signing](reference/MESSAGE_SIGNING.md)              | Address types, signature formats and verification               |
| [Multisig](reference/MULTISIG.md)                            | Thresholds, cosigners, key order and script types               |
| [Account descriptors](reference/ACCOUNT_DESCRIPTORS.md)      | Exporting and importing Bitcoin and Dash Core accounts          |
| [Providers](PROVIDERS.md)                                    | Public endpoints, privacy and missing data                      |
| [Common reference](HELP.md)                                  | Standards, key formats, curves and networks shared by the tools |

## Build and test

| Topic                                                     | What it covers                                  |
| --------------------------------------------------------- | ----------------------------------------------- |
| [Build profiles](ARCHITECTURE.md#how-the-files-are-built) | How the two editions share code                 |
| [Build modules](BUILD_MODULES.md)                         | Include only selected tools, coins and features |
| [Adding coins and result types](EXTENDING.md)             | How to extend each tool                         |
| [Verification](VERIFICATION.md)                           | Test commands and build checks                  |
| [Browser acceptance](BROWSER_ACCEPTANCE.md)               | Checks on standalone HTML files                 |
| [Self-tests](SELF_TESTS.md)                               | What the tools check at startup                 |
| [Test coverage](COVERAGE.md)                              | Measured coverage and exclusions                |
| [Release procedure](RELEASING.md)                         | Build, sign and publish both editions           |
| [Changelog](CHANGELOG.md)                                 | Changes by version                              |
| [Roadmap](ROADMAP.md)                                     | Proposed work                                   |

## Security

[Report a vulnerability](../SECURITY.md) · [Security model and limits](SECURITY_AUDIT.md) · [Audit reports](audits/README.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Credits](ATTRIBUTION.md)
