# Key Derivation Tool

[Documentation](../README.md) · [Supported coins](../SUPPORTED_COINS.md) · [Field help](../HELP.md#key-derivation-tool)

Use the Deriver offline to reproduce addresses from a recovery phrase. If you know an address from your wallet, match it before exporting any private keys. You don't need a balance lookup for this check.

## Try a public example

> [!WARNING]
> Anyone can use these test phrases. Never send funds to their addresses.

1. Open **Generate & Derive** and paste the following [BIP84 test phrase](https://bips.dev/84/#test-vectors) into **BIP39 recovery phrase**. Leave **BIP39 passphrase** empty.
2. Under **Protocol & derivation**, choose **Bitcoin**, **Mainnet** and **Native SegWit · BIP84**. The default Bitcoin type is Taproot.
3. Choose the receive branch. Set **Account** and **Start index** to `0` and **Number of results** to `1`.
4. Click **Derive selected results**. Compare both the path and the complete address.

```text
abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about
```

| Expected result | Bitcoin                                      |
| --------------- | -------------------------------------------- |
| Path            | `m/84'/0'/0'/0/0`                            |
| Address         | `bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu` |

### Dash in either edition

Use **Clear all** before switching examples. Paste the [Dash test phrase](../../packages/coin-protocols/tests/dash-core.test.ts) below. Choose **Dash**, **Mainnet** and **Core BIP44 · P2PKH**. Use the same blank passphrase, receive branch, account, index and count as above.

```text
all all all all all all all all all all all all
```

| Expected result | Dash Core                            |
| --------------- | ------------------------------------ |
| Path            | `m/44'/5'/0'/0/0`                    |
| Address         | `XdTw4G5AWW4cogGd7ayybyBNDbuB45UpgH` |

## Recover a wallet

1. Enter your original phrase on a trusted offline computer. If the wallet used a BIP39 passphrase, enter it exactly. A typo can produce a different wallet without an error.
2. Match the original wallet's coin, network and [derivation path](../DERIVATION_PATHS.md). Check the address type and account before increasing the search range.
3. Under **Find a known address**, paste the **Expected address**, set the range and choose **Search**. Try the change branch if the wallet used it. A miss rules out only the settings you tested.

For several possible phrases, use **Recover & Back Up → Wallet Matcher**. Put each phrase on its own line. Put its passphrase on the same numbered line in the second box, leaving a blank line for a wallet without one. The matcher compares addresses locally. Only the [Scanner](DISCOVERY_SCANNER.md) asks online services about activity.

**TON** has a separate Telegram wallet phrase mode. A 24-word phrase can have different meanings in TON and BIP39 wallets. Choose the mode from the wallet that created it. See [TON formats](../HELP.md#ton).

## Generate a new phrase

Choose a word count under **Generate & Derive**. Ordinary generation clears the BIP39 passphrase field. If you plan to use a passphrase, set it for the new wallet and check the address again.

- **Generate with the MHFE wallet check** uses 24 words and keeps the passphrase you entered for the check. The search can take time. You can stop it.
- **Generate with a chosen word** constrains the random choice. Anyone who knows the word and its position has less to guess. Leave it off unless you need that constraint.

Keep a [recoverable backup](../BACKUP_METHODS.md) and verify it before receiving funds.

## Open a BIP85 child wallet

1. Start with the parent wallet and its original BIP39 passphrase.
2. In **Child seeds · BIP85**, select a BIP39 mnemonic. Choose the index and word count, then **Derive child secret**.
3. Choose **Show derived wallet**. In the child panel, enter the **Child-wallet BIP39 passphrase** only if the child uses one. Derive and read the addresses there. The main result table still belongs to the parent.

Record the child type, index and word count. To recreate the same addresses you also need the original parent wallet and any child passphrase. A backup of the child phrase restores that child without the parent.

**Child wallet limits.** Both editions omit Dash **Legacy mobile** and **DashPay** from this panel. In Multi-Chain the child supports Cardano's Ledger variant and the BIP39 variants of TON. Telegram's TON phrase uses another derivation method.

[Child wallet controls](../HELP.md#deriver-bip85-wallet-controls) · [BIP85 formats](../HELP.md#bip85-child-seeds)

## Copy or export results

Only an export that holds a private value needs **Show private keys**. **Copy addresses** and **Copy public keys** work while they stay hidden.

- For watch-only use, open **Account export** on a supported account and choose the public version. Private descriptors can contain unencrypted spending keys.
- For a shared wallet, copy **Origin-tagged cosigner account xpub** from the cosigner summary. It identifies one cosigner. You still need the other public keys and the policy.

Use **Clear all** when finished. It cannot remove exported files or copies held by other applications.

[Account descriptors](../reference/ACCOUNT_DESCRIPTORS.md) · [Multisig](../reference/MULTISIG.md) · [Message signing](../reference/MESSAGE_SIGNING.md) · [Security](../../apps/key-derivation/SECURITY.md)
