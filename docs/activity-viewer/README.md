# Wallet Activity Viewer

The Viewer checks public addresses on Bitcoin, Ethereum, Dash, Solana, Cardano and
[other networks](../../README.md#supported-coins-and-networks). It shows balances and, where
available, payments and token transfers. Each result identifies its network and data source.

This tool connects to public providers. Never enter a recovery phrase or spending key. If a
startup self-test fails, lookups stay disabled.

[Viewer guide](GUIDE.md) · [Field reference](HELP.md) · [Providers and API versions](../PROVIDERS.md) · [How it works](#how-it-works) · [Security](SECURITY.md)

1. **Check one address or a batch.** Each row includes the network and lookup status. A confirmed
   zero balance can coexist with past payments. A failed request leaves the balance unknown.
2. **Review transactions.** Where history is available, compare payments with the address's
   inputs and outputs. A balance-only response leaves earlier activity unknown.
3. **Identify tokens.** Check the network and token identifier before adding USDC or USDT amounts.
   Two assets with the same ticker can have different contracts.
4. **Check what an address covers.** A Cardano stake address can cover several payment addresses.
   A Hedera key can identify multiple accounts. For records such as a transaction ID or a
   Platform identity, check the [accepted inputs](GUIDE.md#record-types-and-prefixes).
5. **Export the results.** Use CSV or Excel for a spreadsheet and JSON for nested records.
   Check which rows overlap and which histories are partial before calculating totals.

[Report fields and units](EXPORT_SCHEMA.md)

## How it works

**Known address → provider lookup → balance and available history.**

The page sends a public address or identifier to a [provider](../PROVIDERS.md). The
provider can see the address and the connection's IP address. The Viewer checks the reply before
displaying it. A service that reports only a balance can't tell you whether an
empty address once held funds.

Dash Orchard works differently. The Viewer asks for ranges of encrypted records. An isolated part
of the page checks those records with the viewing key. The key stays on the computer.

<details>
<summary>Activity Viewer source code</summary>

The [public address interface](../../apps/activity-viewer/src/external-activity.ts) uses the
[provider clients](../../packages/public-data-providers/src). The
[Dash controller](../../apps/activity-viewer/src/controller.ts)
coordinates [Dash requests](../../packages/dash-network/src) and the
[isolated Orchard frame](../../apps/activity-viewer/src/orchard-boundary-frame.ts).

</details>
