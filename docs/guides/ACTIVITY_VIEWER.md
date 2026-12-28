# Activity Viewer

[Documentation](../README.md) · [Supported coins](../SUPPORTED_COINS.md) · [Field help](../HELP.md#activity-viewer)

Use the Viewer when you already know the address. For a range of wallet addresses, use the [Discovery Scanner](DISCOVERY_SCANNER.md).

## Look up an address

1. Select the coin and network. For USDC or USDT, choose the token. A single address can produce a row on several networks.
2. Choose **Single** for one lookup or **Batch** for one entry per line. Paste only public input or a supported viewing key. Never paste a seed phrase or private key.
3. Choose **Load activity**. Check the address, network, units and query status before reading the balance.

The Viewer contacts [public providers](../PROVIDERS.md). A provider can associate addresses you look up together. A viewing key can reveal private activity even when it cannot spend funds.

## Read the result

| What you see                                 | How to interpret it                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Balance without transactions                 | The service may support balances only. A missing transfer list says nothing about earlier payments. |
| Zero balance with history                    | The address may have received funds and spent them.                                                 |
| Failed or partial lookup                     | Check the diagnostics and retry that entry. A missing value is unknown.                             |
| Several rows for a token                     | Match the network and contract, mint or issuer. Don't add different assets together.                |
| Both a Cardano address and its stake account | The account may already include the address. Check `included_in` before adding rows.                |

Bitcoin and Ethereum can show confirmed history. Ethereum Classic history is mainnet only. Cardano shows recent transactions. Other EVM networks return balances and account nonces. A balance and a transaction list can reflect different block heights.

## Look up Dash records

Use the prefix when the input could mean more than one thing.

| Record                   | Input                                                                       |
| ------------------------ | --------------------------------------------------------------------------- |
| Core or Platform address | `core:` or `platform:` followed by the address                              |
| Identity or name         | `identity:` followed by the ID, or a DPNS name with `.dash` in a batch      |
| Core transaction         | `txid:` followed by the 64-digit hexadecimal transaction ID                 |
| Masternode               | `protx:` followed by the registration hash                                  |
| Orchard viewing key      | `orchard-fvk:`, `orchard-ivk:` or `orchard-ovk:` with the corresponding key |

Core uses duffs and Platform uses credits. **1 DASH = 100,000,000 duffs = 100,000,000,000 credits.** Platform state proofs and indexed history cover different data. A partial Orchard scan cannot establish a spendable balance. See [Dash results](../DASH.md).

## Export a report

CSV and XLSX suit spreadsheets. JSON preserves nested records and exact asset quantities. Keep the report private if it ties addresses to one another.

| Public activity column               | Meaning                                                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `nonce`                              | EVM nonce, account sequence on Cosmos, Injective, Stellar and XRP, or TON seqno. Blank where it doesn't apply. |
| `account_ids`, `deleted_account_ids` | Hedera accounts found and those marked deleted                                                                 |
| `assets`                             | Number of Cardano native assets. JSON lists each unit and quantity.                                            |
| `included_in`                        | Stake address whose successful lookup includes this Cardano address. Skip the covered row when summing.        |
| `token_network`, `token_id`          | Token network and contract, mint, issuer or token ID                                                           |

Cardano transactions appear in a second CSV table, a **Transactions** sheet in XLSX or each JSON result's `transactions`. Dash uses a [separate export schema](../../apps/activity-viewer/docs/EXPORT_SCHEMA.md) with per-input errors and details by record type.

[Privacy and limits](../../apps/activity-viewer/SECURITY.md) · [Stablecoin lookups](../HELP.md#viewer-input-stablecoins)
