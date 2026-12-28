# Derivation paths

[Deriver guide](guides/DERIVER.md) · [Supported coins](SUPPORTED_COINS.md) · [Account descriptors](reference/ACCOUNT_DESCRIPTORS.md)

These are mainnet receive paths. Select a coin name for wallet variants and address formats. Dash Community includes only the Dash entries.

## Read a path

For Bitcoin Native SegWit, `m/84'/0'/0'/0/7` means account 0, receive branch 0, address index 7 (the eighth address). An apostrophe marks a hardened step. An account public key cannot derive a different hardened account.

For Avalanche X-Chain and P-Chain, Advanced mode also shows the Fuji testnet address for the same key.

Use the order shown in each row. Some wallets put the address index earlier in the path, or use a role instead of a change branch.

## Paths by coin

| Coin                                            | Derivation type                         | Path                                           | Result                                                         |
| ----------------------------------------------- | --------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| [Bitcoin](HELP.md#bitcoin)                      | Taproot · BIP86 (default)               | `m/86'/0'/account'/0/index`                    | P2TR, `bc1p…`                                                  |
| [Bitcoin](HELP.md#bitcoin)                      | Native SegWit · BIP84                   | `m/84'/0'/account'/0/index`                    | P2WPKH, `bc1q…`                                                |
| [Bitcoin](HELP.md#bitcoin)                      | Nested SegWit · BIP49                   | `m/49'/0'/account'/0/index`                    | P2SH-P2WPKH, `3…`                                              |
| [Bitcoin](HELP.md#bitcoin)                      | Legacy · BIP44                          | `m/44'/0'/account'/0/index`                    | P2PKH, `1…`                                                    |
| [Avalanche](HELP.md#avalanche)                  | C-Chain (default)                       | `m/44'/60'/account'/branch/index`              | The Ethereum address, `0x…`                                    |
| [Avalanche](HELP.md#avalanche)                  | X-Chain, P-Chain                        | `m/44'/9000'/account'/0/index`                 | `X-avax1…`, `P-avax1…`                                         |
| [Bitcoin Cash](HELP.md#bitcoin-cash)            | Coin type 145 (default)                 | `m/44'/145'/account'/0/index`                  | P2PKH, `bitcoincash:q…`                                        |
| [Bitcoin Cash](HELP.md#bitcoin-cash)            | Coin type 0                             | `m/44'/0'/account'/0/index`                    | P2PKH, `bitcoincash:q…`                                        |
| [BNB Smart Chain](HELP.md#bnb-smart-chain)      | BIP44                                   | `m/44'/60'/account'/branch/index`              | The Ethereum address, `0x…`                                    |
| [Cardano](HELP.md#cardano)                      | Icarus (default), Ledger, Icarus-Trezor | `m/1852'/1815'/account'/role/index`            | `addr1…`, `stake1…`; each type has its own master key          |
| [Cosmos](HELP.md#cosmos)                        | BIP44                                   | `m/44'/118'/account'/branch/index`             | `cosmos1…`                                                     |
| [Dash](HELP.md#dash)                            | Core · BIP44 (default)                  | `m/44'/5'/account'/0/index`                    | P2PKH, `X…`                                                    |
| [Dash](HELP.md#dash)                            | Legacy mobile Core                      | `m/account'/0/index`                           | P2PKH, `X…`                                                    |
| [Dash](HELP.md#dash)                            | Mobile CoinJoin · DIP9                  | `m/9'/5'/4'/account'/0/index`                  | P2PKH, `X…`                                                    |
| [Dash](HELP.md#dash)                            | Multisig cosigner · Purpose48           | `m/48'/5'/account'/0'/0/index`                 | Cosigner key of a P2SH wallet                                  |
| [Dash](HELP.md#dash)                            | Multisig cosigner · Core pkh signer     | `m/44'/5'/account'/0/index`                    | Cosigner key of a P2SH wallet                                  |
| [Dash](HELP.md#dash)                            | Platform payment · DIP17, DIP18         | `m/9'/5'/17'/account'/0'/index`                | `dash1…`                                                       |
| [Dash](HELP.md#dash)                            | Identity · DIP13                        | `m/9'/5'/5'/0'/0'/identity_index'/key_id'`     | Four registration keys per identity                            |
| [Dash](HELP.md#dash)                            | Identity funding · DIP13                | `m/9'/5'/5'/feature'/index`                    | P2PKH of an asset lock, `X…`                                   |
| [Dash](HELP.md#dash)                            | DashPay · DIP15                         | `m/9'/5'/15'/account'/own_id/contact_id/index` | P2PKH on which the contact pays, `X…`                          |
| [Dash](HELP.md#dash)                            | Masternode · DIP9                       | `m/9'/5'/3'/feature'/index`                    | Owner, voting, operator (BLS) and Platform node (Ed25519) keys |
| [Dash](HELP.md#dash)                            | Shielded Orchard · ZIP-32               | `m/32'/5'/account'`                            | `dash1…`, one per diversifier index                            |
| [Dogecoin](HELP.md#dogecoin)                    | BIP44                                   | `m/44'/3'/account'/0/index`                    | P2PKH, `D…`                                                    |
| [Ethereum](HELP.md#ethereum)                    | EOA · BIP44                             | `m/44'/60'/account'/branch/index`              | EIP-55, `0x…`, the same on every EVM network                   |
| [Ethereum Classic](HELP.md#ethereum-classic)    | BIP44                                   | `m/44'/61'/account'/branch/index`              | EIP-55, `0x…`                                                  |
| [Hedera](HELP.md#hedera)                        | Ed25519 (default)                       | `m/44'/3030'/0'/0'/index'`                     | Account alias `0.0.(key)`                                      |
| [Hedera](HELP.md#hedera)                        | ECDSA · BIP44                           | `m/44'/3030'/account'/branch/index`            | Account alias and EVM address `0x…`                            |
| [Injective](HELP.md#injective)                  | BIP44                                   | `m/44'/60'/account'/branch/index`              | `inj1…` and its `0x…` form                                     |
| [Litecoin](HELP.md#litecoin)                    | Native SegWit · BIP84 (default)         | `m/84'/2'/account'/0/index`                    | P2WPKH, `ltc1q…`                                               |
| [Litecoin](HELP.md#litecoin)                    | Nested SegWit · BIP49                   | `m/49'/2'/account'/0/index`                    | P2SH-P2WPKH, `M…`                                              |
| [Litecoin](HELP.md#litecoin)                    | Legacy · BIP44                          | `m/44'/2'/account'/0/index`                    | P2PKH, `L…`                                                    |
| [NEAR](HELP.md#near)                            | `m/44'/397'/i'` (default)               | `m/44'/397'/index'`                            | Implicit account, 64 hex digits                                |
| [NEAR](HELP.md#near)                            | Ledger                                  | `m/44'/397'/0'/0'/index'`                      | Implicit account, 64 hex digits                                |
| [Polygon](HELP.md#polygon)                      | BIP44                                   | `m/44'/60'/account'/branch/index`              | The Ethereum address, `0x…`                                    |
| [Solana](HELP.md#solana)                        | Phantom, Solflare (default)             | `m/44'/501'/index'/0'`                         | Base58 public key                                              |
| [Solana](HELP.md#solana)                        | Ledger                                  | `m/44'/501'/index'`                            | Base58 public key                                              |
| [Stellar](HELP.md#stellar)                      | SEP-0005                                | `m/44'/148'/index'`                            | `G…`                                                           |
| [TON](HELP.md#ton)                              | Trust Wallet (default)                  | `m/44'/607'/index'`                            | W5, v4R2 and v3R2 wallets, `UQ…`                               |
| [TON](HELP.md#ton)                              | Ledger                                  | `m/44'/607'/0'/0'/index'/0'`                   | W5, v4R2 and v3R2 wallets, `UQ…`                               |
| [TON](HELP.md#ton)                              | Telegram wallet                         | –                                              | One key of a TON phrase, without a path                        |
| [Tron](HELP.md#tron)                            | BIP44                                   | `m/44'/195'/account'/branch/index`             | `T…`                                                           |
| [USDC, USDT (Tether)](HELP.md#tokens-and-coins) | The types of the chosen network's coin  | –                                              | The address of that coin, which holds the token                |
| [XRP](HELP.md#xrp)                              | BIP44                                   | `m/44'/144'/account'/branch/index`             | `r…`                                                           |
| [Zcash](HELP.md#zcash)                          | Transparent · BIP44 (default)           | `m/44'/133'/account'/0/index`                  | P2PKH, `t1…`                                                   |
| [Zcash](HELP.md#zcash)                          | Shielded Orchard and Sapling · ZIP-32   | `m/32'/133'/account'`                          | `u1…`, `zs1…`, one per diversifier index                       |

## Account, branch and network

- `account`, `index` and the Dash `identity_index` start at 0. In some wallets a hardened `index'` counts accounts or keys.
- `branch` is the address branch, usually 0. Cardano uses `role` 0 for receive, 1 for change and 2 for the stake key.
- Where supported, change uses `/1` in place of `/0`. This applies to Bitcoin, Bitcoin Cash, Dogecoin, Litecoin, transparent Zcash, Avalanche X-Chain and P-Chain, and Dash Core, legacy mobile and multisig.
- Dash Platform uses the separate hardened key class `1'` for internal results. Dash CoinJoin shows both branches together.
- The Bitcoin and Dash network selector offers testnet. A path with a coin type uses `1'` there. The Avalanche Fuji display is an alternate encoding for the same key.

[Child wallets](guides/DERIVER.md#open-a-bip85-child-wallet) · [Silent Payments](HELP.md#silent-payments) · [Multisig](reference/MULTISIG.md) · [Dash details](reference/DASH_IMPLEMENTATION.md)
