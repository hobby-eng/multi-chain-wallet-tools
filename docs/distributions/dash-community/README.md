# Dash Community Wallet Tools

[![Release](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/hobby-eng/dash-wallet-tools/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/hobby-eng/dash-wallet-tools/blob/main/LICENSE)
[![Build provenance: GitHub attestations](https://img.shields.io/badge/build%20provenance-GitHub%20attestations-2ea44f)](https://github.com/hobby-eng/dash-wallet-tools/attestations)

**Current canonical source version: {{VERSION}}** (source metadata date: {{RELEASE_DATE}}). This documentation describes the current code, not necessarily the latest published HTML release. Download published files from [Dash releases](https://github.com/hobby-eng/dash-wallet-tools/releases).

Dash Community Edition contains four standalone HTML tools for Dash. Open downloaded files in a current browser; no installation or server is required. Application code lives in [multi-chain-wallet-tools](https://github.com/hobby-eng/multi-chain-wallet-tools), and this repository distributes the Dash releases.

## Choose a tool

- **Key Derivation Tool:** generate or enter a BIP39 recovery phrase and derive Dash Core addresses, Platform payment addresses, Identity and Identity funding keys, DashPay addresses, masternode keys, multisig cosigner keys, and Orchard material, and sign messages with a derived key. Receive and supported change/internal results are separate. BIP85 creates child wallet phrases; private results stay masked until revealed.
- **Activity Viewer:** check public addresses, Dash Core transactions, masternodes, identities, and Orchard viewing data with online providers. Single and batch results can be exported as CSV, JSON, or XLSX.
- **Discovery Scanner:** find supported accounts and used addresses from recovery-phrase candidates or watch-only public keys/descriptors. Both input modes support single and batch scans. Results are grouped by recovery type and can be exported as public recovery reports.
- **PSBT & Multisig Inspector:** inspect Dash PSBTs, scripts, and descriptors, build supported public multisig/watch-only policies, verify Dash messages, and encrypt and decrypt private keys with BIP38 locally. It does not sign or broadcast transactions.

## Signs on the pages

The four tools use the same signs as the Multi-Chain Edition, so that each means one thing everywhere.

| Sign                                         | Meaning                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Network: blocked** in the top bar          | The page cannot open a network connection (the Deriver and the Inspector).                                                                              |
| **Network: public lookups** in the top bar   | The page sends public lookups, never a key or phrase, to the providers named in its help (the Viewer).                                                  |
| **Network: isolated worker** in the top bar  | Network requests leave only from a separate worker; the phrase stays in the Secret Vault, which has no network (the Scanner).                           |
| A chip with a dot beside a heading           | Where that section's input is processed: **Local only** on this page, **Local secret operation** for a secret, or a public lookup that leaves the page. |
| A chip without a dot                         | A plain fact about the section, such as the order of a ledger.                                                                                          |
| **What is this?** beside a heading           | What the tab or step is for, with a link to its section of the help.                                                                                    |
| **?** beside a field                         | What the field takes and what it changes, with a link to the help.                                                                                      |
| **Show** and **Hide**                        | Reveal or conceal a secret field or a secret result; a secret is concealed until you press Show.                                                        |
| **Clear tab** at the right of a heading      | Empties that tab alone and stops its work.                                                                                                              |
| **Clear all** in the top bar                 | Empties the whole page. The Deriver, the Inspector and the Viewer also stop the work that runs; in the Scanner, stop a scan with Cancel first.          |
| A magnifier on a button                      | The button sends network requests; it turns into a spinner while they run. Buttons that work locally have no icon.                                      |
| **01**, **02**, **03** before headings       | The steps of a page, in order; a page with one step has no number. **BUILD** marks the release passport and **SIGN** the Deriver's message signing.     |
| **Self-test passed** in the release passport | The startup checks with public test vectors passed; the actions of the tool open only then.                                                             |
| The amber box at the top                     | The page's safety notice. Warnings inside a form are framed bands under the field they concern.                                                         |

## Protect and restore a backup

The Deriver's **Recover & Back Up** tab lets you prepare backups offline:

- **Wallet Matcher** checks the phrase/passphrase candidates you provide against known addresses and selected search ranges.
- **Multisig wallet** builds the addresses, script and watch-only descriptor of a shared m-of-n wallet from 2 to 15 cosigners' recovery phrases or account xpubs, with the Dash Core `7…` address and the Platform `dash1s…` address of each script.
- **SLIP-39** creates word cards so, for example, any two of three cards can restore the original BIP39 phrase in this tool. Importing those cards directly into a native SLIP-39 wallet may derive a different wallet.
- **SSKR** uses Blockchain Commons' standard secret-sharing format, including groups with separate card thresholds. Choose compact UR text for QR transfer or full Bytewords for transcription.
- **Gordian Seed Envelope** puts the phrase into a backup container and encrypts it once you add a way to open it: a password, a recipient's private key, or enough SSKR cards. Any one of them opens it. With none of them the record is plain, and anyone who has it can read the phrase. You can also include the BIP39 passphrase, placing both wallet secrets in one backup. A key derived from the same phrase cannot recover the backup if that phrase is lost.
- **Codex32** stores a checksummed phrase backup or a BIP32 master-seed backup, optionally split into shares. Master-seed mode cannot restore the original words or passphrase. Encoding alone is not encryption.
- **SeedQR** encodes the phrase as a QR code for offline transfer or printing. It does not encrypt the secret.
- **MnemoCode 0.3.0** converts the phrase between words, indexes, mapped Unicode and color representations, with Direct and Seedshift compatibility modes. Dates are not stored in its records (MNC1, or MNC2 with repair words), and the output is not encryption. Fingerprints shown with each record and each recovered phrase catch a miscopied code or a wrong date. Forgotten words, date digits and Shamir share elements are searched locally; this edition recognises the wallet by its master fingerprint only.
- **MHFE** converts a standard English BIP39 phrase into an experimental memory-hard encrypted container: 24 words, or on request as long as a 12- to 21-word phrase. It supports optional PIM, a check of every new container, cancellation, and recovery-verifier reporting; the panel neither shows a container as a QR code nor reads one from an image. The panel also rehearses a recovery without showing the phrase, changes the password, opens hidden wallets, makes repair words and repairs a damaged plate, makes passwords, and runs the self-test when you ask. MHFE makes no seed phrases: a new one, with or without MHFE's wallet check, is drawn in Generate & Derive. Opened as a file, the page runs MHFE on one thread; the tool's MHFE panel shows the mode and how long an operation takes. Read the [MHFE specification](https://github.com/hobby-eng/mhfe-spec) before use.

A backup card or record that fits one QR code also shows it and saves it as PNG. A longer one, such as a Seed Envelope with a note or several ways to open it, has its text alone, and an MHFE container is not shown as a plain-text QR code. Restore tabs read QR image files offline, avoiding manual transcription. Treat each QR image like the secret it contains. SLIP-39 and standalone SSKR preserve phrase entropy; keep its separate BIP39 passphrase safe too.

The original phrase or a BIP85 child phrase can be used directly in the backup tabs without copying it to the clipboard.

## Modular builds

Version 0.2.0 introduces a major modular refactoring. Build from the canonical source with `--profile dash-community`; use `--features` and `--exclude` to select optional modules. The Dash edition contains only Dash support. See [build choices and commands](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/BUILD_MODULES.md).

The available modules below are generated from the actual build configuration:

{{MODULE_TABLE}}

## Verify a download

Download the files you need into one folder together with `SHA256SUMS`, the release's one checksum file, which lists every other file of the release, and check them there. Every file you downloaded must be reported `OK`; `--ignore-missing` skips the release files you did not download:

```sh
sha256sum -c SHA256SUMS --ignore-missing        # Linux
shasum -a 256 -c SHA256SUMS --ignore-missing    # macOS
```

On Windows, run `Get-FileHash <file>` in PowerShell and compare the hash with the file's line in `SHA256SUMS`; `Get-FileHash` prints upper-case hex, so compare without regard to case.

The Key Derivation Tool comes in two forms. `Dash_Community_Key_Derivation_Tool.html` is the page, which you open as a file. `Dash_Community_Key_Derivation_Tool_Desktop-<platform>` is the whole Deriver as well: the same page inside a small program that serves it to this computer only, so that MHFE runs in fast mode. Take the one for your system (`linux-x86_64`, `linux-aarch64`, `windows-x86_64.exe`, `macos-aarch64` or `macos-x86_64`) and, on Linux and macOS, allow it to run with `chmod +x`.

Release bundles include `verification-record.json` and these licence and notice files: {{RELEASE_LEGAL_FILES}}. `THIRD_PARTY_NOTICES.md` names the MHFE and MnemoCode files among them; `MnemoCode-THIRD_PARTY_NOTICES.md` also covers the font subset, map data and card artwork that MnemoCode's WebAssembly embeds. Each `*-LINKED_LICENSES.txt` file holds the licence texts of the Rust crates of one Rust component, and `Rust-library-NOTICE.html` the notices of the Rust standard library. Verify GitHub build-provenance attestations on the computer that downloaded the file, because it needs the network:

```sh
gh attestation verify Dash_Community_Key_Derivation_Tool.html -R hobby-eng/dash-wallet-tools
```

## Safety and provenance

Use a trusted offline device for the Deriver and Inspector. The Viewer is connected and accepts public/watch-only inputs. The Scanner is connected, but secret derivation runs in a network-disabled isolated vault and sends public lookups to the network worker. A compromised browser or operating system can still steal secrets. See [SECURITY.md](https://github.com/hobby-eng/dash-wallet-tools/blob/main/SECURITY.md).

**Do not use the Discovery Scanner for mass scanning.** It asks free public services (DashScan, Dash Platform Explorer and Dash Platform nodes) about every address it checks. These services limit how many requests one IP address may send. Too many requests can get your IP address slowed down, temporarily blocked, or banned, and the scan then ends with incomplete results. The Scanner checks one seed phrase at a time by default (up to five in Batch mode), runs at most five lookups at once (lower this under **Network requests at once**), and asks about up to 100 addresses in one lookup. It retries a failed Platform proof query after 0.4 and then 0.8 seconds, but otherwise does not pause or slow down by itself. For many candidates, use 1 or 2 parallel requests, smaller batches, and breaks between them.

This is an independent hobby project, not an official Dash product. Ready-made open-source cryptographic libraries do not establish the safety of their integration. See [attribution](https://github.com/hobby-eng/dash-wallet-tools/blob/main/ATTRIBUTION.md) and [third-party licenses](https://github.com/hobby-eng/dash-wallet-tools/blob/main/THIRD_PARTY_NOTICES.md).

## Releases and documentation updates

After a stable release is published in the canonical repository, **Build and publish Dash Community release** detects it automatically on its 15-minute schedule. It skips tags already present here, rebuilds the same canonical tag, verifies the Dash-only bundle and checksums, creates attestations, and publishes the Dash release. GitHub scheduling may add delay. Maintainers can also run it manually with `source_ref` and `release_tag` both set to the same canonical tag. No cross-repository write token is required.

**Sync canonical documentation** automatically refreshes these documents every hour from canonical `main`; it can also be run manually. It updates documentation only and does not publish HTML or change existing releases. Edit the templates and notices in the canonical repository, rather than editing generated copies here.

Documentation source: [{{SOURCE_SHA}}](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}). The machine-readable origin and file hashes are recorded in [documentation-source.json](https://github.com/hobby-eng/dash-wallet-tools/blob/main/documentation-source.json).
