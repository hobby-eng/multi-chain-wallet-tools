# Getting started

[Documentation](README.md) · [Supported coins](../README.md#supported-coins-and-networks) · [Build from source](#build-from-source)

## Choose a download

Get the file for your tool and `SHA256SUMS` from the **same release**. Choose
[Multi-Chain](https://github.com/hobby-eng/multi-chain-wallet-tools/releases) for several networks
or [Dash Community](https://github.com/hobby-eng/dash-wallet-tools/releases) for Dash alone. Each
HTML file runs on its own.

| If you want to…                                        | Open                                                              | Connection |
| ------------------------------------------------------ | ----------------------------------------------------------------- | ---------- |
| Derive keys, check a known address or restore a backup | [Key Derivation Tool](../apps/key-derivation/docs/GUIDE.md)       | Offline    |
| Review a transaction or a shared wallet                | [PSBT & Multisig Inspector](../apps/psbt-inspector/docs/GUIDE.md) | Offline    |
| Look up a balance or payment                           | [Activity Viewer](../apps/activity-viewer/docs/GUIDE.md)          | Online     |
| Search for activity across addresses                   | [Discovery Scanner](../apps/discovery-scanner/docs/GUIDE.md)      | Online     |

For the Deriver, choose **HTML** to open a file directly in your browser. Choose **Desktop** for
MHFE fast mode. The executable serves the bundled page to a browser on the same computer. Pick the
executable for your operating system and processor.

## Verify the download

In the download directory, check the file against `SHA256SUMS`. Replace the filename in the
examples with yours.

| System             | Command                                                            |
| ------------------ | ------------------------------------------------------------------ |
| Linux              | `sha256sum --check --ignore-missing SHA256SUMS`                    |
| macOS              | `shasum -a 256 -c SHA256SUMS --ignore-missing`                     |
| Windows PowerShell | `Get-FileHash .\Wallet_Key_Derivation_Tool.html -Algorithm SHA256` |

Check that your file appears in the results and passed. In PowerShell, compare the hash with the
line for your file, ignoring letter case. If the file is missing from the list
or the hashes differ, stop.

While still online, use the [GitHub CLI](https://cli.github.com/) to check which repository built
the file. For example, for the Multi-Chain HTML Deriver run

```bash
gh attestation verify Wallet_Key_Derivation_Tool.html --repo hobby-eng/multi-chain-wallet-tools
```

The **Source/build fingerprint** in the release passport identifies the build inputs. Use
`SHA256SUMS` for the downloaded file itself.

## Open the tool

1. For work with secrets, transfer the verified file to a trusted offline computer. Keep extensions
   and clipboard managers away from wallet data.
2. Open the HTML in a browser. For Desktop, run the executable and keep it running while you use
   the page. On Linux and macOS you may need `chmod +x` on the downloaded executable.
3. Check the edition, network and self-test result. Check a familiar address before relying on the
   results.
4. To check activity on another computer, transfer only the public addresses or a
   [watch-only descriptor](reference/ACCOUNT_DESCRIPTORS.md). Those still reveal wallet activity.

## Build from source

Use Node.js 26.15.0 from [`.node-version`](../.node-version) and pnpm 12.29.0 from
[`package.json`](../package.json). From the repository root run

```bash
pnpm install --frozen-lockfile
pnpm build:html
```

The default build writes the following pages. For a smaller build,
[select the coins and features](BUILD_MODULES.md) you need.

### Multi-Chain Edition

- `dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html`
- `dist/multi-chain-edition/discovery-scanner/Wallet_Discovery_Scanner.html`
- `dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html`
- `dist/multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html`

### Dash Community Edition

- `dist/dash-community-edition/activity-viewer/Dash_Community_Activity_Viewer.html`
- `dist/dash-community-edition/discovery-scanner/Dash_Community_Discovery_Scanner.html`
- `dist/dash-community-edition/key-derivation/Dash_Community_Key_Derivation_Tool.html`
- `dist/dash-community-edition/psbt-inspector/Dash_Community_PSBT_Multisig_Inspector.html`

[Build verification](VERIFICATION.md) · [Browser checks](BROWSER_ACCEPTANCE.md)
