# Signing and verifying messages

[Deriver guide](../../apps/key-derivation/docs/GUIDE.md) · [Inspector guide](../../apps/psbt-inspector/docs/GUIDE.md) · [Signing controls](../../apps/key-derivation/docs/HELP.md#message-signing-and-verification)

## Sign with a derived address

1. Derive the address and choose the sign icon on its row.
2. Confirm the address and format. Read the exact message, including spaces and line breaks. Sign
   only text you understand.
3. The Deriver verifies the signature locally before showing it. Send the address, message and
   signature together with any required context, such as a domain or nonce.

## Verify a message

Use the same dialog to verify against a derived address. For a supported public proof you can also
use **Verify message** in the Inspector without entering a recovery phrase.

A valid signature shows that the message matches the signing key under the selected scheme. Check
the message's purpose and date. It doesn't prove the signer's identity or
authorise a different payment.

## Formats in the Deriver

| Coin                                | Address types                                             | Formats                                                                                                                                         | Signature                                     |
| ----------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Bitcoin                             | P2PKH, P2SH-P2WPKH, P2WPKH, P2TR                          | BIP-322 (full for P2PKH and P2SH-P2WPKH, simple for P2WPKH and P2TR). Compact BIP137 for P2PKH                                                  | Base64                                        |
| Dash                                | P2PKH of the Dash Core, legacy mobile and CoinJoin paths  | Dash Core `signmessage` (compact)                                                                                                               | Base64                                        |
| Litecoin                            | P2PKH, P2SH-P2WPKH, P2WPKH                                | Litecoin Core `signmessage` (compact) for P2PKH. The same signature with BIP137's typed header for SegWit, as Trezor writes it                  | Base64                                        |
| Dogecoin                            | P2PKH                                                     | Dogecoin Core `signmessage` (compact)                                                                                                           | Base64                                        |
| Bitcoin Cash                        | P2PKH, as CashAddr or in its legacy form                  | Bitcoin's compact `signmessage`, as Bitcoin Cash Node, Electron Cash and Trezor write it                                                        | Base64                                        |
| Zcash                               | transparent t1 P2PKH                                      | zcashd's and Zallet's `signmessage` (compact)                                                                                                   | Base64                                        |
| Ethereum                            | its EOA address, on every EVM network                     | EIP-191 `personal_sign`, as eth-account, viem and MetaMask write it                                                                             | 0x hex r‖s‖v                                  |
| Avalanche, BNB Smart Chain, Polygon | the C-Chain's, BNB Smart Chain's and Polygon's 0x address | EIP-191 `personal_sign`                                                                                                                         | 0x hex r‖s‖v                                  |
| Ethereum Classic                    | its address at coin type 61                               | EIP-191 `personal_sign`                                                                                                                         | 0x hex r‖s‖v                                  |
| Tron                                | its T… address                                            | TronWeb's `signMessageV2` (TIP-191), as TronLink signs                                                                                          | 0x hex r‖s‖v                                  |
| Solana                              | its address, which is the public key                      | Raw bytes with `signMessage` (Phantom, Solflare) or Solana SDK/CLI v0 off-chain message                                                         | Base58                                        |
| Stellar                             | its account ID (G…)                                       | SEP-53, as Freighter, the Stellar SDKs and stellar-cli sign                                                                                     | Base64                                        |
| NEAR                                | its implicit account                                      | NEP-413 `signMessage`, with the recipient, a nonce and an optional callback URL                                                                 | JSON (`accountId`, `publicKey`, `signature`)  |
| TON                                 | each wallet address of the row: W5, v4R2 and v3R2         | TON Connect's `signData` for text and binary, with the app's domain and the timestamp                                                           | JSON, TON Connect's response                  |
| Cosmos Hub                          | its cosmos1 address                                       | ADR-036 as Keplr's `signArbitrary` writes it (SHA-256)                                                                                          | JSON (`pub_key`, `signature`)                 |
| Injective                           | its inj1 address                                          | ADR-036 as Keplr's `signArbitrary` writes it for an Ethermint chain (Keccak-256). EIP-191 `personal_sign` as a second choice, as MetaMask signs | JSON (`pub_key`, `signature`) or 0x hex r‖s‖v |
| Hedera                              | the Ed25519 key's alias, and the ECDSA key's EVM address  | HIP-820 `hedera_signMessage`, as HashPack and the other WalletConnect wallets sign. ASCII text only                                             | Base64 SignatureMap                           |
| Cardano                             | a base, enterprise or stake address                       | CIP-30 `signData` (CIP-8 COSE_Sign1), as CIP-30 wallets return it                                                                               | JSON with hex `signature` and `key`           |

XRP has no signing option in this tool. The Zcash option covers transparent addresses only.

## When verification fails

- **Bitcoin and Bitcoin Cash** can share a compact signature for the same key and message. Include
  the chain name in the message if it matters. Litecoin Core checks legacy addresses. SegWit needs
  a compatible verifier.
- **EVM** signatures use no chain ID here. The dialog reads UTF-8 text. A wallet that reads a
  leading `0x` as bytes can sign a different message.
- **NEAR and TON** require the original context. NEAR checks an implicit account locally. TON needs
  the wallet address, domain and timestamp. The dialog does not support TON cell payloads or
  `ton_proof`.
- **Hedera** accepts ASCII text for signing. Wallets disagree about how to count non-ASCII
  characters.
- **Cardano** uses the payment key for base and enterprise addresses and the stake key for stake
  addresses. The dialog checks the protected address and the derived public key. It requires
  deterministic CBOR and verifies hashed or detached payloads only on input.
