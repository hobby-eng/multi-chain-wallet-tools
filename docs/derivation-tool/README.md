# Derivation Tool

The Derivation Tool creates and restores wallets offline. A single recovery phrase can lead to many
accounts across Bitcoin, Ethereum, Cardano, Solana, Litecoin, Dash, Zcash and other networks.
The wallet format, path and passphrase determine which addresses you see.

[User guide](GUIDE.md) · [Field reference](HELP.md) · [Wallet formats](#coins-and-wallet-formats) · [Backup methods](#backup-methods) · [How it works](#how-it-works)

**Before entering secrets**, [verify the download](../GETTING_STARTED.md) and disconnect
from the network. The Derivation Tool keeps its controls locked if a cryptographic startup check fails.
The **Release passport** identifies the failed check.

1. **Generate a phrase.** Choose 12, 15, 18, 21 or 24 English BIP39 words. The browser supplies
   the randomness. [Optional generation settings](GUIDE.md#generate-a-new-phrase) include
   a chosen word and the MHFE wallet check. A chosen word makes the phrase easier to guess.
2. **Inspect its construction.** **Seed Diagnostic** checks the word list, word count and checksum.
   **Mnemonic construction details** shows each word's index and the bits that encode the entropy
   and checksum. A valid checksum can't tell you whether the BIP39 passphrase was typed correctly.
3. **View addresses and keys.** Choose a coin, network, account and index range. Where supported,
   compare receiving and change addresses. Copy addresses and public keys with private keys hidden.
   **Advanced** adds paths and key details for the selected wallet type.
4. **Derive child wallets.** [BIP85](GUIDE.md#open-a-bip85-child-wallet) creates child
   phrases, WIF keys, root extended private keys or raw bytes. **Show derived wallet** opens
   the child's address list below its phrase. The parent passphrase affects which child phrase
   you get. The child's own passphrase selects the wallet that phrase opens.
5. **Find a known address.** Search the selected range or use **Wallet Matcher** to compare
   several candidate phrases offline, each with its own passphrase. A match shows the exact path.
6. **Sign or verify a message.** Select a supported address. The Derivation Tool signs the text with that
   row's private key and verifies the signature before displaying it. See
   [message formats by coin](../reference/MESSAGE_SIGNING.md).
7. **Rebuild a shared wallet.** Combine cosigners' account keys or phrases with the original
   [multisig policy](../reference/MULTISIG.md). A
   [public account descriptor](../reference/ACCOUNT_DESCRIPTORS.md)
   lets you check activity on a second computer without transferring spending keys.
8. **Protect a phrase or key.** Encrypt a word backup, split it among several holders or change
   how you record it. [BIP38](HELP.md#bip38-encryption-of-private-keys) protects one
   private key. It doesn't back up the other keys in a wallet.

## Coins and wallet formats

| Wallet family                                                  | What to check                                                                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Bitcoin and Litecoin                                           | Match the address type, account and receive or change branch. Bitcoin also offers Taproot.                                         |
| Bitcoin Cash, Dogecoin and Dash                                | Check the address encoding and the wallet's path. On Dash, Core payments, Platform payments and Identity keys use different paths. |
| Ethereum and other EVM networks                                | The same key can give you the same address on several networks. A token balance belongs to one network.                            |
| Avalanche                                                      | C-Chain uses an EVM address. X-Chain and P-Chain use their own address prefixes.                                                   |
| Cardano                                                        | Match the wallet's key derivation method and distinguish payment addresses from stake addresses.                                   |
| Solana, Stellar, XRP, Tron, Cosmos, Injective, NEAR and Hedera | Match the wallet's account numbering, key type and address format.                                                                 |
| TON                                                            | Choose the Telegram wallet phrase format or a BIP39 wallet variant. The word count alone won't tell you which one you have.        |
| Zcash                                                          | Distinguish transparent addresses from shielded receivers and unified addresses.                                                   |

[All supported networks](../../README.md#supported-coins-and-networks) · [Paths by wallet type](../DERIVATION_PATHS.md)

## Backup methods

**Password protection for a steel plate.** The author of this project developed
[MHFE](https://github.com/hobby-eng/mhfe), an experimental encryption scheme for recovery phrases.
Its [specification](https://github.com/hobby-eng/mhfe-spec) describes how to restore the
original words. The encrypted backup itself is a list of words you can stamp on a plate.

- A 24-word phrase always produces 24 words.
- A 12-, 15-, 18- or 21-word phrase can keep its length or use a 24-word container.
- Someone who reads the plate can try passwords offline. Choose a strong, unique password
  and store it separately. Keep the [recovery settings](HELP.md#mhfe-encrypted-backup).
  MHFE encrypts the words only. A wallet's BIP39 passphrase is a separate secret.

**Alternative ways to record words.** [MnemoCode](https://github.com/hobby-eng/mnemocode)
can encode each word as a number, a Unicode code or a colour. For a less conspicuous backup,
you can embed the codes in the legend of a cross-stitch pattern. Keep the legend intact.
Changing the notation or masking it with dates leaves the underlying phrase unencrypted.

| Goal                                              | Method                                                 | What you need to recover                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Save a phrase as a QR image                       | [SeedQR or CompactSeedQR](HELP.md#seedqr)              | A QR image file or its decoded data. Keep both private.                                                            |
| Disguise the words                                | [MnemoCode](HELP.md#mnemocode)                         | The codes and any masking information. See Original Seedshift below.                                               |
| Encrypt a phrase under a password                 | [MHFE](HELP.md#mhfe-encrypted-backup)                  | The encrypted words, password and original settings.                                                               |
| Record text with an error-correcting checksum     | [Codex32](HELP.md#codex32-shares)                      | One intact record or enough matching shares for the chosen threshold                                               |
| Split the phrase's entropy into word shares       | [SLIP-39](HELP.md#slip-39-shares)                      | Enough shares from the same set and any share passphrase. Restore the original BIP39 words in the Derivation Tool. |
| Require several groups of holders                 | [SSKR](HELP.md#sskr-shares)                            | Enough shares within each required group and enough complete groups                                                |
| Give several recipients ways to unlock one backup | [Gordian Seed Envelope](HELP.md#gordian-seed-envelope) | The envelope and a valid unlock method, such as its password, a recipient key or enough shares                     |

**Original Seedshift** can return more than one phrase if the
[last word](../MNEMOCODE_SOURCE.md#the-original-seedshifts-last-word) is missing. Store
that word and the exact dates separately from the codes. Masking dates can hide words but cannot
authenticate the backup.

Shares from different schemes or different splits cannot be mixed. A threshold of two out of three
means any two matching shares can recover the secret. Store them separately.

**Test the backup offline.** Restore from the actual plate, card, file or required set of shares
in a fresh session. Apply the original BIP39 passphrase and compare a complete receiving address
at a known path. An incorrect MHFE password can produce a plausible phrase.

[Security and memory limits](SECURITY.md) · [Startup and full self-tests](../SELF_TESTS.md#key-derivation-tool)

## How it works

**Recovery phrase → wallet keys → addresses.** All three steps run on your computer.

1. **Input.** The page checks the words and checksum. If you supply a BIP39 passphrase, the
   Derivation Tool uses it with the phrase to create the wallet seed.
2. **Calculation.** A background task uses the selected coin, account and path to derive a range
   of addresses and keys. It sends the results back in small batches so the page stays responsive.
3. **Results.** The page keeps receiving and change addresses separate. A BIP85 child wallet
   has its own results, so opening it leaves the parent's address list in place.
4. **Display and clearing.** Hiding a key removes the visible text. The Derivation Tool still needs the
   result if you choose to show it again. **Clear all** discards the results and cancels pending
   work. The browser may retain copies in memory.

For an online balance check, you can transfer a single address to the Viewer. To search a supported
account, transfer its [public descriptors](../reference/ACCOUNT_DESCRIPTORS.md) to the
Scanner. Neither operation requires transferring private keys.

<details>
<summary>Derivation Tool source code by step</summary>

The page lives in [the Derivation Tool source folder](../../apps/key-derivation/src). It calls reusable code
in [packages](../../packages). A shared package is a library that the build includes in the page.

| Step         | Code                                                                                                                                                                                                                                 | Responsibility                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Input        | [Diagnostic panel](../../apps/key-derivation/src/ui/mnemonic-diagnostic-feature.ts) → [MnemonicInspection](../../packages/crypto-core/src/mnemonic-inspection.ts)                                                                    | Checks the phrase and gives the panel its diagnostic data.                |
| Calculation  | [Main wallet](../../apps/key-derivation/src/ui/main-derivation.ts) and [child wallet](../../apps/key-derivation/src/ui/bip85-child-derivation.ts) → [DerivationStream](../../packages/coin-protocols/src/coins/derivation-stream.ts) | Requests batches from the worker and discards undelivered rows.           |
| Results      | [DerivationResults](../../packages/shared-ui/src/derivation-results.ts)                                                                                                                                                              | Keeps each result set and its selected rows.                              |
| Private data | [DerivationSecrets](../../packages/crypto-core/src/secrets.ts)                                                                                                                                                                       | Holds private fields and invalidates access when the result is discarded. |
| Display      | [RenderedSecrets](../../apps/key-derivation/src/ui/secrets.ts)                                                                                                                                                                       | Controls the copy of a secret shown in the page.                          |

</details>
