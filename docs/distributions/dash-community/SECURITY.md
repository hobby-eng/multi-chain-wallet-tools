# Security

These boundaries describe canonical source version **{{VERSION}}**. Verify the version of the HTML
you actually downloaded in its Release passport.

Report bugs and suspected vulnerabilities through
[GitHub Issues](https://github.com/hobby-eng/dash-wallet-tools/issues). Reports are visible to
everyone who can access the repository. Use public test vectors or synthetic data and include the
affected version, reproduction steps, expected result and actual result.

Never include real recovery phrases, passphrases, private keys, viewing keys,
or private wallet exports.

## Tool boundaries

| Tool                      | Network and data                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| Derivation Tool           | The HTML page works offline. Keep phrases, keys, shares and backup cards private.           |
| PSBT & Multisig Inspector | Offline transaction and policy review. BIP38 operations handle private keys.                |
| Activity Viewer           | The page sends public queries. A sandbox checks Orchard notes locally with the viewing key. |
| Discovery Scanner         | A network-disabled frame derives addresses. A worker sends public lookups to providers.     |

If a required startup self-test fails, the tool stays locked. No tool broadcasts payments.

## Secret isolation and network access

The Scanner's **Secret Vault** uses a separate browser origin. Its policy blocks network requests,
workers and nested frames. The worker takes a fixed set of requests for addresses, public
identifiers and pool ranges. The Dash SDK discovers Platform nodes at runtime.

Providers can link lookups. Prefer public descriptors and keep spending keys on an offline device.
A compromised browser or a modified file can defeat the isolation. Clipboard history, screenshots
and saved exports can survive a reset.

The executable Derivation Tool serves its embedded page only on this computer for MHFE fast mode.
{{DESKTOP_VERSION_NOTE}} Closing the executable leaves any open browser tab running.

[Security model](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/SECURITY.md#security-model) · [Download verification](https://github.com/hobby-eng/multi-chain-wallet-tools/blob/{{SOURCE_SHA}}/docs/GETTING_STARTED.md#verify-the-download)
