# Activity Viewer

[Tool overview](../README.md) · [Documentation](../../../docs/README.md) · [Supported coins](../../../README.md#supported-coins-and-networks) · [Field help](HELP.md#activity-viewer)

Use the Viewer when you already know the address. For a range of wallet addresses, use the
[Discovery Scanner](../../discovery-scanner/docs/GUIDE.md).

## Look up an address

1. Select the coin and network. For USDC or USDT, choose the token. A single address can produce a
   row on several networks.
2. Choose **Single** for one lookup or **Batch** for one entry per line. Paste only public input or
   a supported viewing key. Never paste a seed phrase or private key.
3. Choose **Load activity**. Check the address, network, units and query status before reading the
   balance.

The Viewer contacts [public providers](../../../docs/PROVIDERS.md). A provider can associate
addresses you look up together. A viewing key can reveal private activity even when
it cannot spend funds.

## Read the result

| What you see                                 | How to interpret it                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Balance without transactions                 | The service may support balances only. A missing transfer list says nothing about earlier payments. |
| Zero balance with history                    | The address may have received funds and spent them.                                                 |
| Failed or partial lookup                     | Check the diagnostics and retry that entry. A missing value is unknown.                             |
| Several rows for a token                     | Match the network and contract, mint or issuer. Don't add different assets together.                |
| Both a Cardano address and its stake account | The account may already include the address. Check `included_in` before adding rows.                |

Check the [coverage table](../../../README.md#supported-coins-and-networks) before treating an
empty list as evidence of no transactions. Balance and history may refer to different heights.
For Avalanche P-Chain, check how much of the total is locked or staked.

## Record types and prefixes

For Bitcoin and other address lookups, choose the network and paste the address. For an EVM token,
check the token network as well. A single address can hold assets on several chains.

For Dash, use an explicit prefix when the same input could identify two records.

| Record                   | Input                                                                       |
| ------------------------ | --------------------------------------------------------------------------- |
| Core or Platform address | `core:` or `platform:` followed by the address                              |
| Identity or name         | `identity:` followed by the ID, or a DPNS name with `.dash` in a batch      |
| Core transaction         | `txid:` followed by the 64-digit hexadecimal transaction ID                 |
| Masternode               | `protx:` followed by the registration hash                                  |
| Orchard viewing key      | `orchard-fvk:`, `orchard-ivk:` or `orchard-ovk:` with the corresponding key |

Core uses duffs and Platform uses credits.
**1 DASH = 100,000,000 duffs = 100,000,000,000 credits.** Platform state proofs and indexed history
cover different data. A partial Orchard scan cannot establish a spendable balance.

## Export a report

CSV and XLSX suit spreadsheets. JSON preserves nested records and exact asset quantities. Keep the
report private if it ties addresses to one another.

See [report columns and accounting rules](EXPORT_SCHEMA.md) before adding balances across rows.

[Privacy and limits](../SECURITY.md) · [Stablecoin lookups](HELP.md#viewer-input-stablecoins)
