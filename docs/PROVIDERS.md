# Where balances and transactions come from

[Activity Viewer](guides/ACTIVITY_VIEWER.md) · [Discovery Scanner](guides/DISCOVERY_SCANNER.md) · [Supported coins](SUPPORTED_COINS.md)

The Viewer and Scanner query external services. A provider can see your IP address, the addresses or identifiers you request and the timing of each request. A batch can reveal which addresses belong together.

**An incomplete lookup is not a zero balance.** Check the network, the last successful update and any warnings before relying on a result. A service can throttle requests, lag behind the chain or return only recent transactions.

## Bitcoin, Dash and Cardano

| Network       | What the tools use                                                                                                                                      | Limits                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Bitcoin       | Blockchain.com and BlockCypher for batched balance requests in the Viewer. Blockstream and mempool.space provide Esplora lookups and confirmed history. | A confirmed history can omit pending transactions.                                                                    |
| Dash Core     | DashScan for indexed public data                                                                                                                        | Indexes can lag behind the chain.                                                                                     |
| Dash Platform | DAPI with proof checks for supported state reads                                                                                                        | A state proof covers the requested records. It doesn't establish a complete transaction history.                      |
| Dash Orchard  | Indexed pool data and local processing with viewing material                                                                                            | Results depend on the supplied key and the range checked. See the [Dash reference](reference/DASH_IMPLEMENTATION.md). |
| Cardano       | Demeter's Blockfrost-compatible mainnet endpoint, `cardano-mainnet.blockfrost-m1.dmtr.host`                                                             | The Viewer shows recent transactions. The Scanner checks stake accounts.                                              |

Cardano lookups need your own free Demeter key. Sign up at demeter.run, create a Cardano mainnet port of the Blockfrost-compatible API on the Free tier, and enrol your Demeter project in the free-tier program within 30 days. The key stays in this page and goes only to Demeter.

## EVM networks

Before reading a balance, the tools check the chain ID returned by the RPC endpoint. Sepolia is the only EVM test network in this list. Indexed history is available for Ethereum and Ethereum Classic.

| Network           | Mainnet RPC                            | Testnet RPC                           | Mainnet history      |
| ----------------- | -------------------------------------- | ------------------------------------- | -------------------- |
| Ethereum          | `ethereum-rpc.publicnode.com`          | `ethereum-sepolia-rpc.publicnode.com` | `eth.blockscout.com` |
| BNB Chain         | `bsc-rpc.publicnode.com`               | —                                     | —                    |
| Polygon           | `polygon-bor.publicnode.com`           | —                                     | —                    |
| Arbitrum One      | `arbitrum-one-rpc.publicnode.com`      | —                                     | —                    |
| OP Mainnet        | `optimism-rpc.publicnode.com`          | —                                     | —                    |
| Base              | `base-rpc.publicnode.com`              | —                                     | —                    |
| Avalanche C-Chain | `avalanche-c-chain-rpc.publicnode.com` | —                                     | —                    |
| Gnosis            | `gnosis-rpc.publicnode.com`            | —                                     | —                    |
| Ethereum Classic  | `etc.etcdesktop.com`                   | —                                     | `etc.blockscout.com` |

## Other mainnet balances

| Network   | Provider host                   |
| --------- | ------------------------------- |
| Solana    | `solana-rpc.publicnode.com`     |
| XRP       | `xrplcluster.com`               |
| Stellar   | `horizon.stellar.org`           |
| NEAR      | `free.rpc.fastnear.com`         |
| Tron      | `api.trongrid.io`               |
| Cosmos    | `cosmos-rest.publicnode.com`    |
| Injective | `injective-rest.publicnode.com` |
| Hedera    | `mainnet.mirrornode.hedera.com` |
| TON       | `toncenter.com`                 |

## Stablecoin transfers

| Networks                               | Source for the Viewer                                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Ethereum, Avalanche C-Chain            | Routescan (`api.routescan.io`)                                                                                       |
| OP Mainnet, Base, Polygon, Injective   | Blockscout (`explorer.optimism.io`, `base.blockscout.com`, `polygon.blockscout.com`, `blockscout.injective.network`) |
| NEAR                                   | NearBlocks (`api.nearblocks.io`)                                                                                     |
| Tron, TON, Hedera, Stellar, XRP Ledger | The network's balance provider                                                                                       |
| Arbitrum One, Solana, BNB Smart Chain  | Balance only                                                                                                         |

For tokens, check the contract or asset identifier as well as the symbol. The provider may supply a balance without a transfer list.

[Viewer privacy](../apps/activity-viewer/SECURITY.md) · [Scanner privacy](../apps/discovery-scanner/SECURITY.md) · [Third-party notices](../THIRD_PARTY_NOTICES.md)
