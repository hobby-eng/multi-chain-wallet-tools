# Security policy

## Reporting a vulnerability

[GitHub Issues](https://github.com/hobby-eng/multi-chain-wallet-tools/issues) are public. Describe
the affected tool, edition, version, browser and operating system. Include the source commit or
build fingerprint from the **Release passport**. Explain what you expected and what happened.

Use public test data. Remove recovery phrases, passphrases, keys, personal addresses, wallet
exports and provider credentials from reports, logs and screenshots.

Fixes target the current source. Downloaded files don't update themselves.
[Verify the replacement](docs/GETTING_STARTED.md#verify-the-download) before opening it.

## Secret isolation and network access

| Tool                                                | What to keep in mind                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Derivation Tool](docs/derivation-tool/SECURITY.md) | Disconnect before entering secrets. Protect backups and private exports like the original wallet. |
| [Inspector](docs/psbt-inspector/SECURITY.md)        | Work offline. Compare payment details and any change output with your own wallet.                 |
| [Viewer](docs/activity-viewer/SECURITY.md)          | Use public input or a supported viewing key. A viewing key can reveal private activity.           |
| [Scanner](docs/discovery-scanner/SECURITY.md)       | Prefer a public account export. A connected computer can see any phrase you enter.                |

## Limits and verification evidence

Startup checks can catch incorrect results in a working copy. They can't authenticate the page
that runs them. A modified file, browser extension or compromised device can read wallet data.
Clearing the page cannot erase clipboard history, screenshots, swap, crash dumps or saved files.

[Security model](docs/SECURITY_AUDIT.md) · [Self-tests](docs/SELF_TESTS.md) · [Review records](docs/audits/README.md)
