# Derivation paths

The table lists every derivation type of the Key Derivation Tool with its mainnet path for receiving. A coin first opens with the type marked as its default. A coin's name links to its section of the help, which gives the wallets that use each type, the address formats and the standards. The Dash Community Edition has the Dash rows only.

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

In the paths, `'` marks a hardened level. `account`, `index` and the Dash `identity_index` start at 0. `branch` is the Address branch of the account-based coins: 0, the common path, or 1. Cardano's `role` is 0 for receive addresses, 1 for change and 2 for the stake key. Where the path ends in a hardened `index'`, or has it before a fixed `0'`, that level counts the wallet's accounts or keys.

Change addresses use branch `/1` in place of `/0` and are derived on request for Bitcoin, Bitcoin Cash, Dogecoin, Litecoin, Zcash's transparent type, Avalanche's X-Chain and P-Chain, and Dash's Core, legacy mobile and multisig types. Dash Platform's optional internal results use the separate hardened key class `1'`. Dash's CoinJoin type shows its external branch 0 and its internal branch 1 together.

Bitcoin and Dash also offer testnet, which uses coin type `1'` and its own address encoding; every other coin derives mainnet only. BIP85 child phrases, Silent Payments (BIP352) and multisig wallets have tabs or options of their own. Advanced Dash recovery families, exact semantics, and authoritative references are documented in [How Dash support works](DASH.md) and the [detailed Dash reference](reference/DASH_IMPLEMENTATION.md).
