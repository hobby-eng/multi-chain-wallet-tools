# Choosing a backup method

[Documentation](README.md) · [Deriver guide](guides/DERIVER.md) · [Backup controls](HELP.md#backup-and-recovery-methods)

Start in **Recover & Back Up** on a trusted offline computer. Decide whether you want another way to write the same phrase, a password-protected copy or a set of shares that must be combined.

> [!WARNING]
> A re-created phrase can open the wrong wallet if you omit the original BIP39 passphrase. Back it up separately unless you deliberately include it in a Seed Envelope. Keep a known receiving address and the wallet's derivation settings for a recovery test.

## Compare the formats

| Goal                                                             | Method                                                 | What you need to recover                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Scan a paper copy                                                | [SeedQR or CompactSeedQR](HELP.md#seedqr)              | The complete QR code and a compatible reader. Treat the image like the phrase itself.                                                   |
| Write numbers, colours or symbols, print cards or make a pattern | [MnemoCode](HELP.md#mnemocode)                         | The codes and any Seedshift dates. For Original Seedshift, also keep the last word shown by **Encode**.                                 |
| Encrypt a phrase under a password                                | [MHFE](HELP.md#mhfe-encrypted-backup)                  | The container phrase, password and matching settings. Check the result against your wallet. A wrong password can yield plausible words. |
| Record text with an error-correcting checksum                    | [Codex32](HELP.md#codex32-shares)                      | One intact record or enough matching shares for the chosen threshold                                                                    |
| Split the phrase's entropy into word shares                      | [SLIP-39](HELP.md#slip-39-shares)                      | Enough shares from the same set and any share passphrase. Restore the original BIP39 words in the Deriver.                              |
| Require several groups of holders                                | [SSKR](HELP.md#sskr-shares)                            | Enough shares within each required group and enough complete groups                                                                     |
| Give several recipients ways to unlock one backup                | [Gordian Seed Envelope](HELP.md#gordian-seed-envelope) | The envelope and a valid unlock method, such as its password, a recipient key or enough shares                                          |

**Original Seedshift** can return more than one phrase if the [last word](MNEMOCODE_SOURCE.md#the-original-seedshifts-last-word) is missing. Store that word and the exact dates separately from the codes. Masking dates can hide words but cannot authenticate the backup.

Shares from different schemes or different splits cannot be mixed. A threshold of two out of three means any two matching shares can recover the secret. Store them separately.

## Check the backup before relying on it

1. Record one receiving address, its network and [derivation path](DERIVATION_PATHS.md).
2. Make the backup. Store any required password, dates and settings where you can recover them.
3. In a fresh offline session, restore from the backup itself. For shares, test the threshold you chose.
4. Apply the original BIP39 passphrase and derive the recorded address. Compare the entire address. Resolve a mismatch before using the wallet.

## What else can I export?

- [BIP85](guides/DERIVER.md#open-a-bip85-child-wallet) creates child secrets. A child does not restore the parent.
- [BIP38](HELP.md#bip38-encryption-of-private-keys) protects a single private key. It leaves the rest of the wallet outside that backup.
- A [public account descriptor](reference/ACCOUNT_DESCRIPTORS.md) lets you watch an account without its spending keys.
