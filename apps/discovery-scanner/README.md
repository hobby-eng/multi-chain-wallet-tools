# Wallet Discovery Scanner

The Scanner finds used addresses when you know the wallet but have lost the account number, branch
or address index. It can search several networks and include addresses whose balance
has fallen to zero.

> [!WARNING]
> This tool runs online. Prefer public account keys or descriptors. A sandbox derives addresses
> locally and a separate worker makes the requests. Providers can link addresses you scan together.
> A failed startup self-test blocks scanning.

[Scanner guide](docs/GUIDE.md) · [Field reference](docs/HELP.md) · [Providers and API versions](../../docs/PROVIDERS.md) · [How it works](#how-it-works) · [Security](SECURITY.md)

1. **Scan a public account.** A supported account public key can cover both receiving and
   change addresses. A branch key covers only that branch.
2. **Choose the range.** Select networks, accounts and address types. Check the estimated
   number of requests and include change addresses if the wallet used them.
3. **Compare recovery candidates.** Each candidate phrase can have its own BIP39 passphrase.
   The [input guide](docs/GUIDE.md#match-passphrases-to-phrases) explains how to keep them paired.
4. **Find empty accounts that were used.** Enable **Show spent or previously used resources
   with zero balance** where the provider supports history.
5. **Review coverage.** Compare completed and partial ranges before exporting results. An
   interrupted search cannot rule out addresses outside the completed ranges.

## Why scan several phrases?

A damaged backup can leave several plausible readings of the same wallet. MnemoCode or MHFE can
produce candidates. With an old receiving address, compare them offline in the Deriver's
**Wallet Matcher**. Without one, a payment you recognise may identify the right candidate.

Only check wallets you own or have permission to recover. Public services can block large batches.
Start with a small range on a network you know you used.

[Scan coverage](docs/HELP.md#scan-coverage) · [Supported networks](../../README.md#supported-coins-and-networks)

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

The [outer page](src/shell.ts) starts the
[input frame](src/index.html) and network worker.
The [gateway](src/network-gateway.ts) passes requests to the
[worker](src/network-service.ts) through a
[fixed set of messages](../../packages/network-boundary/src).

</details>
