# Dash Community Wallet Tools

[![Release](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/hobby-eng/dash-wallet-tools/blob/main/LICENSE)
[![Build provenance: GitHub attestations](https://img.shields.io/badge/build%20provenance-GitHub%20attestations-2ea44f)](https://github.com/hobby-eng/dash-wallet-tools/attestations)

Dash Community includes Dash Core, Dash Platform payments, Dash Platform Identity, Dash Purpose48
P2SH multisig cosigner keys and Dash Orchard. Use the Deriver and Inspector offline. The Viewer and
Scanner contact public services.

> [!WARNING]
> Keep recovery phrases and private keys on a trusted offline computer. For online lookups, prefer public addresses or a watch-only export.

[Documentation](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/README.md) · [Getting started](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/GETTING_STARTED.md) · [Downloads](https://github.com/hobby-eng/dash-wallet-tools/releases)

## Documentation map

| Tool                                                                                                                                     | What you can do                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Key Derivation Tool](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/apps/key-derivation/docs/GUIDE.md)       | Derive Dash keys, reproduce an address or restore a backup            |
| [Activity Viewer](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/apps/activity-viewer/docs/GUIDE.md)          | Check Core payments, Platform records, identities or Orchard activity |
| [Discovery Scanner](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/apps/discovery-scanner/docs/GUIDE.md)      | Look for used addresses across accounts and branches                  |
| [PSBT & Multisig Inspector](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/apps/psbt-inspector/docs/GUIDE.md) | Review a Dash Core transaction or check a multisig address            |

[Derivation paths](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/DERIVATION_PATHS.md) · [Multisig](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/reference/MULTISIG.md)

## Backups

The Deriver includes **MnemoCode 0.3.0** (MNC1, or MNC2 with repair words), MHFE and several ways
to split a backup into shares.
[Compare backup methods](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/apps/key-derivation/README.md#backup-methods)
before choosing one.

## Verify a download

Download the files and `SHA256SUMS` from the same release.
[Check the hashes](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/GETTING_STARTED.md#verify-the-download)
and verify the build against this repository. For the HTML Deriver run

```sh
gh attestation verify Dash_Community_Key_Derivation_Tool.html -R hobby-eng/dash-wallet-tools
```

## Build and source

**Current canonical source version: {{VERSION}}**. This page describes the
[source revision](https://github.com/hobby-eng/multi-chain-wallet-tools/tree/{{SOURCE_SHA}}), not
necessarily the latest published HTML release.

Use `--profile dash-community` in the source repository.
[Build commands](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/BUILD_MODULES.md) · [Build checks](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/VERIFICATION.md)

<details>
<summary>Available Dash modules</summary>

{{MODULE_TABLE}}

</details>

## Security and licenses

This independent project has no official Dash endorsement.
[Security policy](https://github.com/hobby-eng/dash-wallet-tools/blob/main/SECURITY.md) ·
[Audit reports](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/audits/README.md)

<details>
<summary>Files in a release</summary>

The release includes `verification-record.json` and these license and notice files.

{{RELEASE_LEGAL_FILES}}

</details>
