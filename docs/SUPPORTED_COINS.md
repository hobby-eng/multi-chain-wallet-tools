# Supported coins and networks

[Documentation](README.md) · [Derivation paths](DERIVATION_PATHS.md) · [Data providers](PROVIDERS.md)

## Coins and networks of each tool

This table covers the full Multi-Chain build. Dash Community includes only the Dash row. A [custom build](BUILD_MODULES.md) may omit coins or features. A dash means the tool has no support for that entry.

| Coin or network                                                  | Key Derivation Tool                                            | Activity Viewer                                     | Discovery Scanner                           | PSBT Inspector |
| ---------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------- | -------------- |
| Bitcoin                                                          | Addresses and keys                                             | Balance and history                                 | Phrases and public keys                     | Yes            |
| Arbitrum One, Base, Gnosis, OP Mainnet                           | Under Ethereum, whose addresses they share                     | Balance                                             | Phrases and public keys                     | –              |
| Avalanche C-Chain, BNB Smart Chain, Polygon                      | Addresses and keys                                             | Balance                                             | Phrases and public keys                     | –              |
| Avalanche X-Chain, Avalanche P-Chain                             | Addresses and keys                                             | –                                                   | –                                           | –              |
| Bitcoin Cash, Dogecoin, Litecoin                                 | Addresses and keys                                             | –                                                   | –                                           | Yes            |
| Cardano                                                          | Addresses and keys                                             | Balance and newest transactions, with a Demeter key | Phrases, with a Demeter key                 | –              |
| Cosmos, Hedera, Injective, NEAR, Solana, Stellar, TON, Tron, XRP | Addresses and keys                                             | Balance                                             | Phrases                                     | –              |
| Dash                                                             | Core, Platform, Identity, DashPay, masternode and Orchard keys | Core, Platform, Identity and Orchard records        | Phrases and public keys                     | Core           |
| Ethereum, Ethereum Classic                                       | Addresses and keys                                             | Balance and history                                 | Phrases and public keys                     | –              |
| USDC, USDT (Tether)                                              | Addresses on the selected network                              | Balance and transfers where available               | Balance, within the scans of their networks | –              |
| Zcash                                                            | Transparent and shielded addresses                             | –                                                   | –                                           | –              |

## Stablecoins on mainnet

| Token | Networks                                                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| USDT  | Ethereum, Avalanche C-Chain, Tron, Solana, NEAR, TON, BNB Smart Chain                                                                       |
| USDC  | Ethereum, Arbitrum One, OP Mainnet, Base, Polygon, Avalanche C-Chain, Solana, Stellar, NEAR, Hedera, XRP Ledger, Injective, BNB Smart Chain |

The Scanner checks token balances during a network scan. The Viewer can also show [transfers on selected networks](PROVIDERS.md#stablecoin-transfers).

## Which network should I choose?

- **Bitcoin** uses different addresses for different script types. Check the [path and address prefix](DERIVATION_PATHS.md) before changing the account number.
- **EVM networks** can share a `0x` address. Each chain has its own balances and history. BNB Smart Chain in the Deriver appears as BNB Chain in the connected tools. Ethereum Classic has its own derivation path.
- **USDC and USDT** use an address on a specific network. Match the network and token identifier with the wallet. A zero balance on one network tells you nothing about the others.
- **Dash** separates Core payments, Platform balances, identities and shielded data. See the [Dash guide](DASH.md) for which keys and records to use.
- **TON** distinguishes a Telegram wallet phrase from a BIP39 phrase. The [Deriver guide](guides/DERIVER.md) explains how to choose.
- **Cardano** needs a Demeter key for online lookups. Deriving addresses offline requires no API key.

For network variants, check the [Inspector format table](guides/PSBT_INSPECTOR.md#coins-and-formats) and [provider endpoints](PROVIDERS.md). The tools don't all support the same test networks.
