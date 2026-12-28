# Wallet Discovery Scanner

The Scanner looks for balances and signs of past use across one or more wallet accounts.
It accepts a single seed phrase, a batch of phrases with individual BIP39 passphrases, or
public keys and descriptors for a watch-only scan.

This tool runs online. Prefer public account keys or descriptors. A sandbox derives addresses
locally and a separate worker makes the requests. Providers can link addresses you scan together.
A failed startup self-test blocks scanning.

[Scanner guide](GUIDE.md) · [Field reference](HELP.md) · [Providers and API versions](../PROVIDERS.md) · [How it works](#how-it-works) · [Security](SECURITY.md)

1. **Scan public accounts.** Enter one extended public key per line. An account `xpub` can
   cover receiving and change addresses. A branch key covers only that branch. The Scanner
   rejects root (master) `xpub` keys because they cannot derive standard hardened accounts.
2. **Choose the range.** Select networks, accounts and address types. Check the estimated
   number of requests and include change addresses if the wallet used them.
3. **Compare wallets.** In **Single** mode the optional passphrase applies to one phrase.
   In **Batch** mode each passphrase belongs to the phrase on the
   [same line](GUIDE.md#match-passphrases-to-phrases).
4. **Find empty accounts that were used.** Enable **Show spent or previously used resources
   with zero balance** where the provider supports history.
5. **Review coverage.** Compare completed and partial ranges before exporting results. An
   interrupted search cannot rule out addresses outside the completed ranges.

## Why scan several phrases?

When MnemoCode or MHFE suggests several ways to restore a damaged backup, you can check all
the candidates in one scan. The Scanner can
[import an encrypted MnemoCode list](HELP.md#import-a-mnemocode-candidate-list) from the
Derivation Tool. It keeps the original candidate numbers, so you can match a result to the right phrase
without displaying the words.

Only check wallets you own or have permission to recover. Public services can block large batches.
Start with a small range on a network you know you used.

[Scan coverage](HELP.md#scan-coverage) · [Supported networks](../../README.md#supported-coins-and-networks)

## How it works

**Account information → possible addresses → network checks → matches.**

The Scanner starts one step earlier than the Viewer. It first has to work out which addresses
to check. Two parts of the program handle different data.

| Part                 | What it receives                                             | What it does                                                     |
| -------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------- |
| Isolated input frame | A public account key, a descriptor or a recovery phrase      | Derives addresses. The frame has no direct network access.       |
| Network worker       | Public addresses, identifiers or ranges of encrypted records | Validates the request, queries a provider and returns the reply. |

The Scanner keeps replies associated with the original wallet, even when a later request finishes
first. If a request fails, the scan has a gap. The frame and worker still run on the same connected
computer. A public export keeps the recovery phrase off that device.

<details>
<summary>Discovery Scanner source code</summary>

The [outer page](../../apps/discovery-scanner/src/shell.ts) starts the
[input frame](../../apps/discovery-scanner/src/index.html) and network worker.
The [gateway](../../apps/discovery-scanner/src/network-gateway.ts) passes requests to the
[worker](../../apps/discovery-scanner/src/network-service.ts) through a
[fixed set of messages](../../packages/network-boundary/src).

</details>
