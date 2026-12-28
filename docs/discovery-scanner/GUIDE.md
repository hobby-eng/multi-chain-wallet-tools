# Discovery Scanner

[Discovery Scanner README](README.md) · [Documentation](../README.md) · [Supported coins](../../README.md#supported-coins-and-networks) · [Field help](HELP.md#discovery-scanner)

The Scanner checks a range of wallet addresses for balances and, where available, past activity. If
you already know the address, use the [Activity Viewer](../activity-viewer/GUIDE.md).

[Why scan several phrases?](README.md#why-scan-several-phrases) · [Public inputs](#check-public-input)

## Choose the source

| What you have                    | Where to start                                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Public account key or descriptor | **Public keys**. Prefer a public export from the offline Derivation Tool.                                       |
| One wallet phrase                | **Recovery phrase → Single**. Enter its BIP39 passphrase separately if it used one.                             |
| Several candidate phrases        | **Recovery phrase → Batch**. Use matching lines in the two boxes.                                               |
| MnemoCode candidate file         | Import the encrypted `candidates.age` file. The Derivation Tool's `candidates.mncl` contains plaintext phrases. |

The Scanner runs on a connected computer. It derives addresses locally, but the computer still
sees every secret you enter. A provider can link the addresses it receives. Use [public
exports](../reference/ACCOUNT_DESCRIPTORS.md) whenever possible.

### Match passphrases to phrases

Each line in the passphrase box belongs to the same numbered line in the phrase box. If only the
first and third wallets have passphrases, **leave line 2 blank**. Don't move the third passphrase
up. Spaces and case can change the wallet.

The Derivation Tool can encrypt the list for the Scanner's one-time recipient key or with a password. A
list password opens the file. It doesn't replace the BIP39 passphrases for those wallets.
[Candidate list options](HELP.md#import-a-mnemocode-candidate-list)

### Check public input

An account extended public key covers its derivable branches. A branch key covers only that branch.
A single public key cannot reveal the other accounts. Choose the coin explicitly if a key could
belong to several networks.

Paste one checksummed public descriptor per line. If you have separate receive and change
descriptors, include both. Bitcoin and Dash can share an extended key prefix. Select the coin
explicitly or use `dash-descriptor:` for a Dash descriptor in automatic mode.
[Accepted public inputs](HELP.md#public-key-search)

## Set the search range

1. Choose the network, account range and address types your wallet used. Start with its
   [standard derivation path](../DERIVATION_PATHS.md).
2. To compare candidates on several networks, use
   **Search this phrase or batch across selected coins** and select the relevant coins.
3. To look for past activity, tick **Show spent or previously used resources with zero balance**.
   The Scanner hides these entries by default. This requires a provider that reports past use.
4. Review the request estimate. Include change addresses if your wallet used them. For Dash, select
   the components you need.
5. Check each coin's results and coverage. Retry failures before drawing conclusions. If the scan
   stopped early, record the last account, branch and index checked.

Batch scanning starts with one phrase at a time. You can run up to five at once. This setting
limits how many wallets stay active at the same time.

A scan with no matches only covers the paths, ranges and providers that completed. A provider that
reports balances alone cannot rule out a wallet that spent everything.

### What affects scan time

| Setting                         | Effect on the scan                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Account range and address types | Each additional account or wallet format adds paths to check. Bitcoin can include four standard address families. |
| Branches                        | A used address can extend the search on that branch. Receive and change can finish at different indexes.          |
| Token coverage                  | Looking up token balances adds requests even when the native coin balance is zero.                                |
| Provider limits                 | Services differ in batch size and request rate. Large scans can pause while a provider catches up.                |

The [coverage settings](HELP.md#scan-coverage) describe the paths and limits for each selection.
Check the [provider directory](../dev/PROVIDERS.md) if a particular network takes longer than expected.

## Read the export

| CSV column         | Meaning                                   |
| ------------------ | ----------------------------------------- |
| `balance_atomic`   | Exact integer amount in the smallest unit |
| `balance_decimals` | Number of decimal places for that unit    |
| `balance_display`  | Amount in the displayed currency          |

Group rows by network and asset before adding them. Convert each amount using its own
decimal count. Two rows for the same currency can use different units. Leave an unavailable
or failed balance out of the total and keep a list of those rows.

[Provider limits](../dev/PROVIDERS.md) · [Scanner security](../../SECURITY.md#discovery-scanner) · [Scan coverage](HELP.md#scan-coverage)
