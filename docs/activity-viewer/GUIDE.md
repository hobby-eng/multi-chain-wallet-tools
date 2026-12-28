# Activity Viewer

[Activity Viewer README](README.md) · [Documentation](../README.md) · [Supported coins](../../README.md#supported-coins-and-networks) · [Field help](HELP.md#activity-viewer)

Use the Viewer when you already know the address. For a range of wallet addresses, use the
[Discovery Scanner](../discovery-scanner/GUIDE.md).

## Look up an address

1. Select the coin and network. For USDC or USDT, choose the token. A single address can produce a
   row on several networks.
2. Choose **Single** for one lookup or **Batch** for one entry per line. Paste only public input or
   a supported viewing key. Never paste a seed phrase or private key.
3. Choose **Load activity**. Check the address, network, units and query status before reading the
   balance.

The Viewer contacts [public providers](../PROVIDERS.md). A provider can associate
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

Check the [coverage table](../../README.md#supported-coins-and-networks) before treating an
empty list as evidence of no transactions. Balance and history may refer to different heights.
For Avalanche P-Chain, check how much of the total is locked or staked.

## Record types and prefixes

Choose **Coin** and **Network** first. **Auto detect** interprets the input within that choice.
Use a prefix when several records on the same network share a format.

| Lookup                                                | Input                                                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bitcoin, Bitcoin Cash, Dogecoin, Litecoin and Zcash   | A public address. For Zcash, use a transparent address.                                                                                                                               |
| Avalanche                                             | Match the C, P or X chain to the address.                                                                                                                                             |
| Cardano                                               | A payment address (`addr1…`) or stake address (`stake1…`). [Set up access](../PROVIDERS.md#cardano-access) first.                                                                     |
| Dash                                                  | Use `core:` or `platform:` for addresses, `identity:` for IDs, `txid:` for transactions or `protx:` for registrations. [Viewing key formats](HELP.md#dash-orchard-viewing-key-viewer) |
| Ethereum and other EVM networks                       | Use the `0x…` address on the selected network. Changing the network can change the balance.                                                                                           |
| Hedera                                                | Enter an account number, alias or supported public key. Check which accounts the result includes.                                                                                     |
| Solana, Stellar, TON, Tron and other account networks | Use the [address format for that network](HELP.md#account-network-address-viewer).                                                                                                    |
| USDC and USDT                                         | Select the token for a lookup across compatible networks. Compare the token identifier on each result.                                                                                |

## Export a report

CSV and XLSX suit spreadsheets. JSON preserves nested records and exact asset quantities. Keep the
report private if it ties addresses to one another.

See [report columns and accounting rules](EXPORT_SCHEMA.md) before adding balances across rows.

[Privacy and limits](SECURITY.md) · [Stablecoin lookups](HELP.md#viewer-input-stablecoins)
