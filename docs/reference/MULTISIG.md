# Reconstructing a multisig wallet

[Deriver guide](../../apps/key-derivation/docs/GUIDE.md) · [Inspector guide](../../apps/psbt-inspector/docs/GUIDE.md) · [Account descriptors](ACCOUNT_DESCRIPTORS.md)

To reproduce an address you need the full policy. A 2-of-3 wallet requires
**all three public keys** to recreate its script, even though two signers can spend from it.

## Choose a tool

| Input                                                | Tool                                                                                                                          | Use                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Fixed public keys                                    | Inspector → [Build multisig policy](../../apps/psbt-inspector/docs/HELP.md#build-multisig-policy)                             | Check one script and its address                |
| Account extended public keys                         | Inspector → [Multisig wallet from public keys](../../apps/psbt-inspector/docs/HELP.md#multisig-wallet-from-public-keys)       | Compare a range of receive and change addresses |
| Recovery phrases or a mix of phrases and public keys | Deriver → [Recover & Back Up → Multisig wallet](../../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) | Recover the cosigners' account keys offline     |

Prefer public inputs. Bringing several cosigners' recovery phrases together on
one computer defeats their separation.

## Reproduce an address

1. Match the original network, script type and threshold. Use the original descriptor if available.
2. Enter each cosigner once. An origin such as `[fingerprint/path]` records how the account key was
   derived. Don't derive that path again from the account key.
3. In the Deriver, match each phrase to the passphrase on the same numbered line. Keep a blank line
   for an empty passphrase or public key.
4. Match the original key order. **As entered** preserves order. A sorted policy sorts the keys as
   its script requires. Changing the order can change the address.
5. Compare a known receive address and a known change address at their original indexes. Confirm
   that the signing wallets can import and spend from the policy with a valueless test wallet.

## Dash

| Cosigner profile     | Mainnet origin         | Testnet origin         |
| -------------------- | ---------------------- | ---------------------- |
| Dash Core pkh signer | `m/44'/5'/account'`    | `m/44'/1'/account'`    |
| Purpose48            | `m/48'/5'/account'/0'` | `m/48'/1'/account'/0'` |

The Deriver shows an **Origin-tagged cosigner account xpub**. The Inspector can also extract the
account key from a checksummed public Dash Core `pkh` signer descriptor. A signer's own P2PKH
address belongs to that signer alone.

Shared masternodes have separate owner, refund and reward records. Consensus protects their
collateral, so an m-of-n script cannot reconstruct ownership.

The shared script produces a Core P2SH address and a Platform P2SH address in the Deriver. Compare
like with like. For Dash Core, record the shared `sh(sortedmulti(…))` or `sh(multi(…))` descriptor.
Check the Purpose48 `0'` convention against your original wallet.

## Bitcoin in the Multi-Chain Deriver

| Type              | What to match                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| P2SH              | Original wallet convention, including Trezor's `m/48'/0'/account'/0'` or Electrum's `m/45'/0` on mainnet |
| P2SH-P2WSH        | BIP48 script type `1'`                                                                                   |
| P2WSH             | BIP48 script type `2'`                                                                                   |
| Taproot `multi_a` | Script threshold and keys. The Deriver uses an unspendable internal key and a single script leaf.        |
| Taproot MuSig2    | All cosigners must participate. The wallet derives from the aggregate key.                               |

For Taproot, check whether the original wallet used the proposed BIP48 `3'` path or BIP87. Confirm
signer support before relying on either form. The Inspector checks the data you provide offline and
cannot prove that you still control the required keys.

## Timed policies in the Inspector

Use **Build multisig policy** to check whether a threshold or the group of eligible signers changes
after a lock. For Bitcoin P2WSH and Taproot, the presets use each key once.

- Decaying multisig is one `thresh()` of the keys with one timelock for each signature the
  threshold drops. In a 3-of-3 policy that drops to 2-of-3, one lock can take the place of one
  signature.
- Expanding multisig is one `thresh()` in which extra keys count only after the lock. The later
  threshold cannot exceed the initial threshold.

Legacy P2SH and the other coins use separate branches for these presets. Check that the original
wallet supports the output and the lock type. Dogecoin lacks relative locks here.

The Inspector can display the participant, nonce and partial-signature fields of a MuSig2 PSBT. It
checks their structure. It cannot coordinate a signing round or verify partial signatures.
