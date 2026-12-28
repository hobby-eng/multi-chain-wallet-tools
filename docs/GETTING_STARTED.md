# Getting started

[Documentation](README.md) · [Supported coins](../README.md#supported-coins-and-networks)

## Choose a download

Get the file for your tool and `SHA256SUMS` from the **same release**. Choose
[Multi-Chain](https://github.com/hobby-eng/multi-chain-wallet-tools/releases) for several networks
or [Dash Community](https://github.com/hobby-eng/dash-wallet-tools/releases) for Dash alone. Each
HTML file runs on its own.

| If you want to…                                        | Open                                                 | Connection |
| ------------------------------------------------------ | ---------------------------------------------------- | ---------- |
| Derive keys, check a known address or restore a backup | [Derivation Tool](derivation-tool/GUIDE.md)          | Offline    |
| Review a transaction or a shared wallet                | [PSBT & Multisig Inspector](psbt-inspector/GUIDE.md) | Offline    |
| Look up a balance or payment                           | [Activity Viewer](activity-viewer/GUIDE.md)          | Online     |
| Search for activity across addresses                   | [Discovery Scanner](discovery-scanner/GUIDE.md)      | Online     |

For the Derivation Tool, choose **HTML** to open a file directly in your browser. Choose **Desktop** for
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
the file. For example, for the Multi-Chain HTML Derivation Tool run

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
