# Derivation Tool

[Derivation Tool README](README.md) · [Getting started](../GETTING_STARTED.md) · [Field reference](HELP.md) · [Security](../../SECURITY.md#derivation-tool)

Choose **Generate & Derive** to work with a phrase and its addresses. Choose
**Recover & Back Up** to read or create a backup, compare candidate phrases or rebuild a shared
wallet. You can switch between the two without copying words to the clipboard.

| What you have                                | Where to start                                            |
| -------------------------------------------- | --------------------------------------------------------- |
| The original words and a receiving address   | [Recover a wallet](#recover-a-wallet)                     |
| No phrase yet                                | [Generate a new phrase](#generate-a-new-phrase)           |
| A valid phrase, but different addresses      | [Find the missing address](#find-the-missing-address)     |
| Several possible phrases and a known address | [Compare candidates offline](#compare-candidates-offline) |
| A parent wallet and a child index            | [Open a BIP85 child wallet](#open-a-bip85-child-wallet)   |
| A plate, printed codes, QR image or shares   | [Read or create a backup](#read-or-create-a-backup)       |
| Cosigner keys and a wallet policy            | [Rebuild a shared wallet](#rebuild-a-shared-wallet)       |
| A request to prove control of an address     | [Sign or verify a message](#sign-or-verify-a-message)     |
| A wallet to monitor on a connected computer  | [Copy or export results](#copy-or-export-results)         |

[Verify the download](../GETTING_STARTED.md#verify-the-download) before opening it on a trusted
offline computer. If the controls stay locked, open **Release passport** and check the failed
test. The passport also lists the features and coins included in a custom build.

## Recover a wallet

Have a receiving address from the original wallet ready. A past withdrawal record or an invoice
you issued can provide one. You can check it offline, even if it has no balance today.

1. In **Generate & Derive**, enter the original words in **BIP39 recovery phrase** in their
   original order. The **Generate** buttons replace the words with a new phrase.
2. Read **Seed Diagnostic**. For an unfamiliar word, use **Show phrase** to see its position
   and suggested spellings. If the checksum fails, compare the word order with your backup.
   A passing checksum confirms the structure only.
3. Enter the original **BIP39 passphrase** if the wallet used one. Otherwise leave it empty.
   Check the spelling with **Show**. A change in case or an extra space can select another
   wallet without producing an error. The PIN that unlocked your device belongs to the device.
4. Match the original **Coin**, **Network** and **Derivation type**. Start with the
   [wallet's path](../DERIVATION_PATHS.md) when you have it. Choose the account and branch
   that issued the address.
5. Set **Start index** and **Number of results**. Start with a short range. Small requests
   may refresh automatically. **Derive selected results** runs the current selection.
6. In step 03, compare the complete address. Use **Advanced** to read its **Path**.
   Write down the matching network, wallet type, account, branch and index. A public address
   is enough for this comparison. You can leave private keys hidden.

**Receive** usually contains addresses you gave to other people. **Change** can hold funds
sent back to you by a previous payment. If the wallet uses both, enable **Also generate change
addresses** and inspect both result tabs. Each tab has its own row selection.

## Generate a new phrase

Choose a word count your intended wallet accepts. The tool offers **12**, **15**, **18**,
**21** and **24** English BIP39 words.

1. For ordinary generation, leave the optional checkboxes off. Choose the **Generate** button
   with the desired length. Each ordinary draw clears the previous BIP39 passphrase.
2. If you want a passphrase, enter it now. Check it carefully. The words alone cannot restore
   the same wallet if you lose the passphrase.
3. Use **Show phrase** to check your written copy word by word. Open **Mnemonic construction
   details** to inspect the word indexes, entropy and checksum. Treat that information as
   private. Hide the phrase again when you finish.
4. Derive a receiving address and record its path. [Make a backup](#read-or-create-a-backup).
   In a fresh session, restore from the copy and reproduce that address before using the wallet.

### When to change the generation settings

| Option                                            | What changes                                                                                                                                                                                                                                  |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Generate with the MHFE wallet check**           | Enter a nonempty BIP39 passphrase **before** choosing **Generate 24 words**. This experimental mode keeps that passphrase and searches for a phrase with an extra wallet check. To encrypt the words, use [MHFE](#encrypt-words-for-a-plate). |
| **Generate with a chosen word**                   | Choose a position or **Anywhere**. Requiring or excluding words restricts the random choice. For an ordinary wallet, leave this off.                                                                                                          |
| **Generate a phrase the Telegram wallet accepts** | Use the [TON wallet format](../HELP.md#ton) your receiving app expects. A Telegram wallet and a BIP39 wallet can interpret the same words differently.                                                                                        |

For a search, the line below the buttons shows attempts and elapsed time. The
[generation outlook](HELP.md#generation-outlook) estimates a mean time at the measured speed.
It isn't a countdown. **Stop** cancels the search.

## Find the missing address

If none of the visible rows matches, open **Find a known address** above the main results.
Paste the address in **Expected address**, omitting payment amounts and payment URI prefixes.
A Bitcoin Cash address may keep its `bitcoincash:` prefix.

Set **Start index** to 0 and **Indexes to search** to 100 to check indexes 0 through 99 on
each selected branch. Choose **Search**. A match gives the index and full path. To inspect
the row, set the result range to include that index and derive again.

**Not found** applies only to the displayed search range and settings. Check these before
extending the range.

| Symptom                                                  | What to check                                                                                                                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All the words pass, but every address differs            | Confirm the passphrase, including whether the original wallet used one. Then compare the account number with the original path.                                            |
| The first address matches but a later payment is missing | Check the change branch, then continue from the first unchecked index.                                                                                                     |
| The Bitcoin address format differs                       | Compare the original wallet's legacy, nested SegWit, native SegWit or Taproot setting. A prefix alone may fit several scripts.                                             |
| A token balance appears on another chain                 | Match the token's network. The same EVM address can exist on several chains. For balances, use the [Activity Viewer](../activity-viewer/GUIDE.md) with the public address. |
| The address came from a shared wallet                    | A cosigner's own address differs from the shared address. [Rebuild the policy](#rebuild-a-shared-wallet) with every participant's public key.                              |
| The source wallet used a special format                  | Check the [wallet formats](README.md#coins-and-wallet-formats), including the Cardano seed variant, TON phrase type or mobile wallet path.                                 |

For Bitcoin **Silent Payments**, compare the published payment address and the label used.
The receiving wallet needs to scan eligible transactions to find payments. Keep the labels
and the date of first use with the [recovery instructions](HELP.md#silent-payments).

## Compare candidates offline

When a repair has produced several possible phrases for your wallet, **Recover & Back Up →
Wallet Matcher** can compare them with a payment address you already know.

1. Put each candidate on its own numbered line, up to 100 phrases. Enter any BIP39 passphrase
   on the same line in the second box. Leave that line blank for a wallet without one.
2. Enter one or more addresses under **Known payment address**. Choose the original coin,
   network, account and index ranges. Include change if appropriate.
3. Choose **Find wallet matches**. Read the matching phrase number, wallet structure and path.
   Use **Copy public matches** to keep the comparison without the private fields.
4. Reopen the matching phrase in **Generate & Derive** and compare a second known address
   if you have one.

Without a reference address, [Discovery Scanner](../discovery-scanner/GUIDE.md) can check public
activity online. Prefer a [public account export](#copy-or-export-results) when available.
The offline tool itself cannot look up a balance.

## Open a BIP85 child wallet

A child has its own words and addresses. The main address table continues to show the parent.
Keep the two panels separate while you check them.

1. Open the parent in **Generate & Derive**. Check a parent address before creating a child.
   The parent's BIP39 passphrase affects every child.
2. Open **Child seeds · BIP85**. Under **Application**, choose **BIP39 mnemonic**.
   Set **Index** and the word count. Write down both values. Changing either selects a
   different phrase, even with the same parent.
3. Choose **Derive child secret** and record the application path. **Show secret** reveals
   the child words. [Other applications](HELP.md#application-bip85) produce a WIF key,
   a root XPRV or raw bytes instead of a phrase.
4. Choose **Show derived wallet**. Enter the **Child-wallet BIP39 passphrase** only if the
   child uses one. Changing this field changes the child's addresses while its words stay
   the same.
5. Choose the coin, network, account, branch and range **inside the child panel**. Choose
   **Derive child wallet addresses**. Check the path and a receiving address in that panel.
   The main **Find a known address** search still uses the parent.

To check the child independently, start a fresh offline session. Enter the **child words** in
the main recovery field and use **only the child's passphrase**. Select the same wallet settings.
The first address at the same index should match the child panel. This also lets you use the
main search with that child.

Keep a backup of the parent and its passphrase if you need to recreate other children.
A backup of one child restores that child alone.

**Child wallet limits.** Both editions omit Dash **Legacy mobile** and **DashPay** from this panel.
In Multi-Chain the child supports Cardano's Ledger variant and the BIP39 variants of TON.
Telegram's TON phrase uses another derivation method.

[Child wallet settings](HELP.md#derived-wallet-settings) · [BIP85 output formats](HELP.md#bip85-child-seeds)

## Read or create a backup

For a new backup, choose **Use in Recover & Back Up** beside the phrase you intend to protect.
The parent and BIP85 child have separate buttons. Check the **Using …** card in the destination
panel before proceeding. A change to the source ends the link.

For an existing backup, open its method directly in **Recover & Back Up**. Choose the method
that produced it. A QR image, a list of words and a set of shares can each represent several
different formats. See [backup methods](README.md#backup-methods) for the differences.

### Encrypt words for a plate

1. Open **MHFE → Encrypt**. Check the source phrase and select the container length. For a
   12-, 15-, 18- or 21-word phrase, **Same length** fits a plate of that size. A 24-word
   original always needs 24 words.
2. Set a strong container password and choose any repair options. Keep the password separately.
   Record the format, word count and any changed recovery settings shown on the result card.
   The BIP39 passphrase still belongs to the wallet.
3. Choose **Encrypt phrase**. Wait for the tool to recover and check the new container.
   If you cancel or the check fails, discard that copy.
4. Open **Check** and enter the words **from the plate**. Supply the password, original settings
   and a known address or wallet fingerprint. Choose **Rehearse the recovery**.
5. Read what matched. A container fingerprint only identifies the encrypted words. A phrase
   match without the wallet passphrase leaves that passphrase unchecked. **Not verified** means
   the tool lacks confirmation. An ordinary 24-word original has no built-in MHFE wallet check.

To recover the words, use **MHFE → Decrypt** and **Restore phrase**. Compare an original wallet
address before relying on the result. See [MHFE controls](HELP.md#mhfe-encrypted-backup).

### Read codes, QR images or shares

| Method                                                 | Create a copy                                                                                                                        | Check your copy                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [MnemoCode](HELP.md#mnemocode)                         | Use **Encode**, choose a representation and record any masking settings.                                                             | Use **Decode** for a single record or **Restore** for shares. Compare the restored wallet.                                                  |
| [SeedQR](HELP.md#seedqr)                               | Choose numeric Standard or binary Compact to match your reader. Choose **Create SeedQR**, then **Show payload** and **Save as PNG**. | Load the saved image in the decode panel. Confirm the detected format and choose **Restore phrase**.                                        |
| [Codex32](HELP.md#codex32-shares)                      | Choose a single record or a threshold set. Retain the content type.                                                                  | Enter the record or enough matching shares and choose the original content type.                                                            |
| [SLIP-39](HELP.md#slip-39-shares)                      | Record the threshold and whether you used a share passphrase.                                                                        | Use enough shares and the same share passphrase. This panel splits BIP39 entropy. Check compatibility before importing into another wallet. |
| [SSKR](HELP.md#sskr-shares)                            | Choose how many groups must participate and how many shares each group needs.                                                        | Meet each participating group's threshold and the overall group threshold. Keep sets separate.                                              |
| [Gordian Seed Envelope](HELP.md#gordian-seed-envelope) | Select the protection and recipients. Check whether the envelope includes the BIP39 passphrase.                                      | Reopen it using an intended recipient or the original password, as applicable. Check any separately displayed passphrase.                   |

After restoring a phrase, choose **Use in Generate & Derive**. Check the BIP39 passphrase
field and repeat the [known-address comparison](#find-the-missing-address). If a damaged copy
gives several candidates, use [Wallet Matcher](#compare-candidates-offline).

## Rebuild a shared wallet

1. Open **Recover & Back Up → Multisig wallet**. Gather every cosigner's account public key,
   including its origin when available. A 2-of-3 wallet needs all three public keys to reproduce
   its addresses. Prefer public keys to collecting everyone's recovery phrases in one place.
2. Match the original network, address type, signatures required, account path and key order.
   A sorted policy and a policy that keeps entry order can produce different scripts.
3. Set the receive or change range and choose **Build multisig wallet**. Compare known addresses
   from both branches. A signer's individual address cannot stand in for the shared address.

For an existing script or public policy, use the
[PSBT & Multisig Inspector](../psbt-inspector/GUIDE.md). See [multisig formats](../reference/MULTISIG.md)
for script and cosigner path choices.

## Sign or verify a message

Choose the row for the address you want to prove control of. Use the pen button labelled
**Sign or verify a message with this address**. Check the address, path and format. Read the entire message, including spaces and line breaks, before choosing
**Sign message**. The tool checks the signature locally.

To verify, enter the exact original message and signature and use **Verify signature**.
A failed check can result from a changed line ending or a different signature format.
[What to send with a signature](../reference/MESSAGE_SIGNING.md#what-to-send-with-a-signature)

## Copy or export results

Only an export that holds a private value needs **Show private keys**.
**Copy addresses** and **Copy public keys** work while they stay hidden.

- **Selected rows.** Choose the result tab and select the rows. Use **Copy selected** or
  **Save selected**. Check the selected fields before transferring the file.
- **Watch-only account.** On a supported account, open **Account export** and choose
  **Raw descriptors · Scanner / other wallets**. Use **Copy public descriptors** or
  **Save public descriptors**. The export covers both receive (`/0/*`) and change (`/1/*`)
  branches regardless of your row selection. Keep private descriptors on the offline computer.
- **One cosigner.** Copy **Origin-tagged cosigner account xpub** from the account summary.
  The other cosigners and the policy are still required to reconstruct the wallet.

See [account descriptors](../reference/ACCOUNT_DESCRIPTORS.md) for import options. If you need to
protect an individual supported private key, see [BIP38](HELP.md#bip38-encryption-of-private-keys).

Choose **Clear all** after use. Close the tab, including when you used the desktop launcher.
The tool cannot remove files you exported or erase another application's clipboard history.
