# Discovery Scanner

[Documentation](../README.md) · [Supported coins](../SUPPORTED_COINS.md) · [Field help](../HELP.md#discovery-scanner)

The Scanner checks a range of wallet addresses for balances and, where available, past activity. If you already know the address, use the [Activity Viewer](ACTIVITY_VIEWER.md).

## Why is it needed?

A damaged backup can leave you with several possible versions of the same recovery phrase. MnemoCode or MHFE can produce candidates that look valid. How do you tell which one belongs to your wallet?

If you have an old receiving address, compare it offline in the [Deriver's Wallet Matcher](DERIVER.md#recover-a-wallet). If you have no address, a familiar payment or balance can help identify the right candidate. An address that spent everything can still help. [Include used addresses with zero balance](#set-the-search-range) to see them.

Use only wallets you own or have permission to recover. Public services can throttle or block large batches. Start with a small range and the networks you actually used.

## Choose the source

| What you have                    | Where to start                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Public account key or descriptor | **Public keys**. Prefer a public export from the offline Deriver.                                       |
| One wallet phrase                | **Recovery phrase → Single**. Enter its BIP39 passphrase separately if it used one.                     |
| Several candidate phrases        | **Recovery phrase → Batch**. Use matching lines in the two boxes.                                       |
| MnemoCode candidate file         | Import the encrypted `candidates.age` file. The Deriver's `candidates.mncl` contains plaintext phrases. |

> [!WARNING]
> The Scanner runs on a connected computer. It derives addresses locally, but the computer still sees every secret you enter. A provider can link the addresses it receives. Use [public exports](../reference/ACCOUNT_DESCRIPTORS.md) whenever possible.

### Match passphrases to phrases

Each line in the passphrase box belongs to the same numbered line in the phrase box. If only the first and third wallets have passphrases, **leave line 2 blank**. Don't move the third passphrase up. Spaces and case can change the wallet.

The Deriver can encrypt the list for the Scanner's one-time recipient key or with a password. A list password opens the file. It doesn't replace the BIP39 passphrases for those wallets. [Candidate list options](../HELP.md#import-a-mnemocode-candidate-list)

### Check public input

An account extended public key covers its derivable branches. A branch key covers only that branch. A single public key cannot reveal the other accounts. Choose the coin explicitly if a key could belong to several networks.

For a Dash Core receive and change account, paste the two checksummed public `pkh` descriptors on separate lines. Use `dash-descriptor:` to identify Dash in automatic detection. See [accepted public inputs](../HELP.md#public-key-search).

## Set the search range

1. Choose the network, account range and address types your wallet used. Start with its [standard derivation path](../DERIVATION_PATHS.md).
2. To compare candidates on several networks, use **Search this phrase or batch across selected coins** and select the relevant coins.
3. To look for past activity, tick **Show spent or previously used resources with zero balance**. The Scanner hides these entries by default. This requires a provider that reports past use.
4. Review the request estimate. Include change addresses if your wallet used them. For Dash, select the components you need.
5. Check each coin's results and coverage. Retry failures before drawing conclusions. If the scan stopped early, record the last account, branch and index checked.

Batch scanning starts with one phrase at a time. You can run up to five at once. This setting limits how many wallets stay active at the same time.

A scan with no matches only covers the paths, ranges and providers that completed. A provider that reports balances alone cannot rule out a wallet that spent everything.

## Read the export

| CSV column         | Meaning                                   |
| ------------------ | ----------------------------------------- |
| `balance_atomic`   | Exact integer amount in the smallest unit |
| `balance_decimals` | Number of decimal places for that unit    |
| `balance_display`  | Amount in the displayed currency          |

For example, 100,000,000 Dash Core duffs and 100,000,000,000 Dash Platform credits both represent 1 DASH. Don't add the raw integers. Preserve blank or failed results as unknown.

[Provider limits](../PROVIDERS.md) · [Scanner security](../../apps/discovery-scanner/SECURITY.md) · [Scan coverage](../HELP.md#scan-coverage)
