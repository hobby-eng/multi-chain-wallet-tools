# PSBT & Multisig Inspector

[Tool overview](../README.md) · [Documentation](../../../docs/README.md) · [Multisig reference](../../../docs/reference/MULTISIG.md) · [Field help](HELP.md#psbt--multisig-inspector)

The Inspector reads partially signed transactions offline. It can show what the supplied data says
about a payment. It cannot check that an input is still unspent, sign the
transaction or broadcast it.

> [!WARNING]
> This is a review build. Use test data or valueless wallets. Confirm the policy and recovery procedure in the wallets that will actually sign.

## Check a payment

1. Select the coin and network before loading a PSBT in **Inspect PSBT**. Similar address formats
   can belong to different chains.
2. Check each input against the previous transaction or an independent wallet. Missing input values
   can prevent a fee calculation.
3. Compare **every output** with the intended address and amount. Verify change against your own
   wallet. If an output has no recognised address, inspect its script.
4. Review the fee and the size basis. A ratio based on the unsigned transaction's current size can
   differ from the fee rate after signing.
5. Read the warnings, signature requirements, lock conditions and any unknown records. Resolve
   unexpected fields with the creator of the PSBT before signing elsewhere.

## Coins and formats

| Coin         | PSBT   | Networks                         |
| ------------ | ------ | -------------------------------- |
| Bitcoin      | v0, v2 | Mainnet, testnet/signet, regtest |
| Bitcoin Cash | v0     | Mainnet, testnet, regtest        |
| Dash Core    | v0     | Mainnet, testnet                 |
| Dogecoin     | v0     | Mainnet, testnet                 |
| Litecoin     | v0     | Mainnet, testnet, regtest        |

Dash Community includes Dash Core only. Dogecoin supports script decoding but has no descriptor
decoder or watch-only multisig wallet builder. Network selection controls address rendering. A PSBT
may lack enough information to identify its chain.

## Check a policy or public proof

| Task                                 | Where to look                                                                | Check                                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Understand a locking script          | [Decode script or descriptor](HELP.md#decode-script-or-descriptor)           | Script type, keys and spending conditions. Descriptor support varies by coin.                    |
| Recreate a shared address            | [Build multisig policy](HELP.md#build-multisig-policy)                       | Threshold, key order and any timelocks                                                           |
| Compare receive and change addresses | [Multisig wallet from public keys](HELP.md#multisig-wallet-from-public-keys) | Account origins, branch and index                                                                |
| Check a signed message               | [Verify message](HELP.md#verify-message)                                     | Exact message, address and signature format. Transaction signatures need separate checks.        |
| Encrypt or decrypt one private key   | [BIP38 keys](HELP.md#bip38-keys)                                             | Use this separate operation only on a trusted offline computer. Never give it a recovery phrase. |

An address alone cannot tell you whether your signers support the policy. Test the complete signing
and recovery procedure with a valueless wallet.

[Inspector security](../SECURITY.md) · [Transaction fields](HELP.md#inspect-psbt)
