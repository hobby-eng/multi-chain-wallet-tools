# Deriver field reference

[Overview](../README.md) · [User guide](GUIDE.md) · [Standards, key formats and coins](../../../docs/HELP.md)

## Contents

- [Key Derivation tool](#key-derivation-tool)
  - [Backup and recovery methods](#backup-and-recovery-methods)
    - [BIP38 encryption of private keys](#bip38-encryption-of-private-keys)
    - [BIP85 child seeds](#bip85-child-seeds)
    - [Codex32 shares](#codex32-shares)
    - [Controls shared by the backup panels](#controls-shared-by-the-backup-panels)
    - [Gordian Seed Envelope](#gordian-seed-envelope)
    - [MHFE encrypted backup](#mhfe-encrypted-backup)
    - [MnemoCode](#mnemocode)
    - [SeedQR](#seedqr)
    - [Shamir secret sharing](#shamir-secret-sharing)
    - [SLIP-39 shares](#slip-39-shares)
    - [SSKR shares](#sskr-shares)
  - [Clear and Clear all](#clear-and-clear-all)
  - [Colour theme switch](#colour-theme-switch)
  - [Desktop version](#desktop-version)
  - [Generate & Derive](#generate--derive)
  - [Message signing and verification](#message-signing-and-verification)
  - [Multisig wallet from recovery phrases](#multisig-wallet-from-recovery-phrases)
  - [Release passport (Deriver)](#release-passport-deriver)
  - [Silent Payments](#silent-payments)
  - [Wallet Matcher](#wallet-matcher)

## Key Derivation tool

Choose **Generate & Derive** for [phrase input, addresses and key exports](#generate--derive).
**Recover & Back Up** opens the [backup panels](#backup-and-recovery-methods),
[Wallet Matcher](#wallet-matcher) and the
[multisig wallet](#multisig-wallet-from-recovery-phrases). If a control is missing, check which
features the build includes in the [Release passport](#release-passport-deriver).

<a id="deriver-recover-and-back-up"></a>

<a id="method-overview"></a>

### Backup and recovery methods

**Recover & Back Up** shows one tab for each method included in your build. If all the panels were
left out, the mode is hidden. The [backup comparison](../README.md#backup-methods) explains which
format to choose and what to keep.

Enter a BIP39 phrase or use the [linked phrase](#linked-phrase-from-generate--derive) from
**Generate & Derive**. Most panels use **Encode** to make a backup and **Decode** to read it back.
After decoding, compare the [fingerprint](../../../docs/HELP.md#key-fingerprint) and a known
address with the original wallet.

<a id="feature-bip38-encrypt"></a>

#### BIP38 encryption of private keys

This option encrypts the private keys shown in the derivation results under a password, as
[BIP38](../../../docs/HELP.md#bip38-passphrase-protected-private-key) strings (`6P…`) of the
non-EC-multiplied kind with a compressed public key (flag 0xE0).

It applies to the P2PKH results: Bitcoin Legacy, Dash Core, legacy mobile and Dash Mobile CoinJoin,
Litecoin Legacy, Dogecoin, and Bitcoin Cash under coin type 145 or 0; it is hidden for others.

BIP38 hashes the key's P2PKH address into the string, so each coin's string differs; for Bitcoin
Cash that is the legacy form of the address, which is Bitcoin's, as Bitcoin Cash
wallets with BIP38 read it.

The derivation worker computes each displayed key again and encrypts it, with a visible count;
nothing is stored. Copy selected, Copy all displayed fields and Save selected write each encrypted
string where the page shows it, after the address in Simple mode and after the Basic fields in
Advanced mode, together with the row's unencrypted private key: such a file is no encrypted backup.

BIP38 suits single keys: a paper wallet, a key for a BIP38 importer, a sweep key kept apart from
the phrase, which itself gets no protection. scrypt slows each guess but cannot
save a weak password.

The string's 4-byte address hash lets anyone check, without the password, whether it belongs to a
given address and then look up that address's balance. A forgotten password loses that copy of the
key, which the phrase can still derive again.

The Inspector's [BIP38 decryption](../../psbt-inspector/docs/HELP.md#bip38-keys) and other
importers of non-EC-multiplied BIP38 keys read the strings. A tool that switches to uncompressed
keys in its BIP38 mode, such as Ian Coleman's BIP39 tool, shows different
Legacy P2PKH addresses for the same key.

<a id="deriver-bip38-enable"></a>

##### Encrypt private keys using BIP38 and this password

Turns encryption on for the current result and shows the password field; turning it off stops a
running encryption. It is offered only for P2PKH keys: Bitcoin Legacy, the Dash Core P2PKH
families, Litecoin Legacy, Dogecoin and Bitcoin Cash under both of its coin types,
on the networks each derives.

<a id="deriver-bip38-passphrase"></a>

<a id="deriver-bip38-show-passphrase"></a>

##### BIP38 password and Show

Encryption starts when you leave the field or press Enter. The password is normalised to Unicode
NFC, so visually equal spellings give the same result. Make it long: one scrypt run per guess does
not save a short password. Show reveals or hides it for checking first, since after a typo the
intended password decrypts none of the keys.

<a id="deriver-bip38-status"></a>

<a id="deriver-bip38-error"></a>

##### BIP38 status and error lines

The status line shows "Encrypting n of N…", then "Encrypted N generated private keys. Press Show
private keys to view or copy them." A change of the results or the password discards the encrypted
keys and starts again.

So does another result tab, such as Change: the keys encrypted are always those of the rows shown.
The error line says why encryption stopped: the self-test has not passed, the address branch is no
longer available, or the worker failed; keys encrypted before the failure stay in the results until
the next attempt or a change of the results or the password.

With an empty password, or a result type that has no BIP38 encoding, nothing starts.

<a id="feature-bip85"></a>

<a id="deriver-bip85-fields"></a>

#### BIP85 child seeds

**Child seeds · BIP85** opens a panel between steps 01 and 02. You can keep using the parent
wallet in steps 02 and 03. See [how to open a child wallet](GUIDE.md#open-a-bip85-child-wallet).

- **Parent input.** The phrase and BIP39 passphrase in **Generate & Derive** select the parent.
  Changing either produces different children.
- **Refresh.** With a complete parent phrase, opening the panel derives the child immediately.
  After an edit the worker waits 300 ms. Press **Enter** in a child field to skip the wait.
- **Clear.** Closing the panel or choosing **Clear** removes the child secret, its addresses and
  its passphrase. The link to **Recover & Back Up** also closes.

The parent can reproduce every child. A child cannot restore its parent or its siblings.
For a forgotten index, try from zero upward. [Wallet Matcher](#wallet-matcher) can compare
candidate child phrases with a known address.

See [BIP85](../../../docs/HELP.md#bip85-deterministic-entropy) for the derivation rules and
[COLDCARD](https://coldcard.com/docs/bip85/) for another implementation.

<a id="deriver-bip85-application"></a>

##### Application (BIP85)

Each application has its own path under `m/83696968'`, so one index gives unrelated secrets: "BIP39
mnemonic" an English phrase, "WIF private key" a secp256k1 key from the first 32 bytes, "Root XPRV"
a master xprv at `m/83696968'/32'/index'` (first 32 bytes the chain code, last 32 the key), and
"Hex entropy" raw bytes.

<a id="deriver-bip85-index"></a>

##### Index (BIP85)

From 0 to 2,147,483,647 (2^31 − 1), the path's last hardened step, so index 0 and 1 give unrelated
children. Record it with the application and its parameters. In the rare case that an index derives
an invalid secp256k1 key, the panel refuses it and asks for the next index. The parent phrase, its
BIP39 passphrase and the index together make the child: change any of the three and
you get another child.

<a id="deriver-bip85-words"></a>

##### Mnemonic words (BIP85)

12, 15, 18, 21 or 24 words, from 16, 20, 24, 28 or 32 bytes. The count is in the path
`m/83696968'/39'/0'/words'/index'` (`0'` is English), so 12- and 24-word children at one index are
unrelated wallets.

<a id="deriver-bip85-wif-encoding"></a>

##### WIF encoding (BIP85)

The [WIF](../../../docs/HELP.md#wif-wallet-import-format) version byte: Bitcoin mainnet 0x80,
Bitcoin testnet 0xEF, Dash mainnet 0xCC or Dash testnet 0xEF. The path `m/83696968'/2'/index'` and
the compressed key stay the same, so the key can be imported into either coin.

The Dash Community Edition offers the Dash versions only. Only the version byte differs between the
strings, so record which one you exported: a wallet of another coin or network expects its own.

<a id="deriver-bip85-bytes"></a>

##### Entropy bytes (BIP85)

Choose 16–64 bytes of raw entropy for a program that expects a hexadecimal secret. The default is
32 bytes. The length is part of `m/83696968'/128169'/bytes'/index'`. At the same index, selecting
32 bytes gives a different result from truncating the 64-byte output.

<a id="deriver-bip85-derive"></a>

<a id="deriver-bip85-error"></a>

##### Derive child secret and its errors

**Derive child secret** runs immediately after the startup self-test has passed. Changing a parent
field, starting another request or choosing **Clear** cancels the pending result.

If the child wallet closes with an error, check the parent phrase and the selected output format.

- **Index** accepts integers from 0 to 2,147,483,647.
- **Mnemonic** and **Entropy bytes** require a supported word count or byte length.
- **WIF** needs a one-byte version and a valid secp256k1 private key.

<a id="deriver-bip85-path"></a>

##### Application path (BIP85)

The result's full path, such as `m/83696968'/39'/0'/12'/0'` for the first 12-word English child.
Not secret alone, it locates the child with the parent phrase; record it so that another BIP85
implementation can reproduce the child.

<a id="deriver-bip85-result"></a>

<a id="deriver-bip85-output"></a>

<a id="deriver-bip85-show-secret"></a>

##### Derived secret (BIP85)

The child secret beside its path: an English phrase, a WIF key or xprv in Base58Check, or
lower-case hex. Whoever reads it controls the child wallet. It stays concealed until "Show secret"
(then "Hide secret") or the derivation panel's "Show private keys" reveals it; Clear, a new source
or a reset of the page's shared reveal state conceals it again.

**⚠ A child secret is a full wallet secret, and the parent phrase and passphrase derive it again: the parent backup protects every child.**

<a id="deriver-bip85-recovery-source-menu"></a>

##### Use in Recover & Back Up (child phrase)

For a BIP39 child only: sends it as a [linked phrase](#linked-phrase-from-generate--derive), by the
same in-memory reference as the main phrase, to a panel of the build (Wallet Matcher, SeedQR, MHFE,
SLIP-39 shares, SSKR, Seed Envelope, Codex32 or MnemoCode).

<a id="deriver-bip85-open-wallet"></a>

##### Show derived wallet

For a BIP39 child only: opens or closes a workspace below that derives addresses and keys from the
child phrase, with its own optional passphrase, and leaves the parent phrase in
Generate & Derive in place.

<a id="deriver-bip85-child-passphrase"></a>

###### Child-wallet BIP39 passphrase

An optional second BIP39 passphrase, for the child wallet. It changes the child seed and everything
derived from it, not the child's words. It is case-sensitive, hidden until shown, and follows the
[BIP39 passphrase](#bip39-passphrase) rules.

It is the second level: BIP85 first makes the child phrase from the parent phrase, its passphrase
and the index, and this passphrase then applies to the child phrase as any
BIP39 passphrase applies to its phrase.

<a id="deriver-bip85-wallet-controls"></a>

###### Derived wallet settings

The edition's coins with the main panel's Coin, Network, Derivation type, Account, Branch, Start
index and Number of results (at most 200 per branch, and fewer where the range would pass the
type's last index), and change and CoinJoin where the coin has them.

USDT (Tether) and USDC come with the same [Network picker](#network-of-a-stablecoin) and fee note
as in the main panel, and their tabs are those of the chosen network's coin. From a BIP39 seed the
child wallet omits TON's Telegram wallet tab and offers only Cardano's Ledger tab, as a note says.

Dash has eight of its ten tabs here: Legacy mobile is missing because the panel has no
[Show legacy mobile Core addresses](#show-legacy-mobile-core-addresses) box, and DashPay because it
has no [identity ID fields](#identity-id-fields).

For those two, enter the child phrase as the [recovery phrase](#bip39-recovery-phrase) in Generate
& Derive and the child-wallet passphrase as its [BIP39 passphrase](#bip39-passphrase): the main
panel then derives the same child wallet and offers both tabs, Legacy mobile once
its box is ticked.

The child phrase replaces the parent phrase in that field. Bitcoin offers Silent Payments; no coin
offers Child seeds.

<a id="deriver-bip85-wallet-results"></a>

###### Derived wallet results

Derive child wallet addresses fills it like the main [results](#derived-results): Simple and
Advanced modes, Show private keys, receive, change and CoinJoin tabs, row selection, clipboard
export, Save selected and a descriptor export where the coin has one. Sensitive exports wait for
Show private keys.

<a id="feature-codex32"></a>

#### Codex32 shares

The Codex32 panel writes a secret as a [BIP93](../../../docs/HELP.md#bip93-codex32) string:
Bech32-style text under the prefix `ms` whose long checksum, as BIP93 states, detects any error of
up to 8 characters and corrects up to 4 substituted or 8 unreadable characters.

The secret stays unsplit or is split with [Shamir sharing](#shamir-secret-sharing) over GF(32),
threshold 2 to 9, up to 31 shares. The code is
[rust-codex32](https://github.com/apoelstra/rust-codex32) in WebAssembly, checked with the BIP93
vectors; nothing is stored.

Every step also works by hand: the booklet
[Codex32: An Illustrated Secret Sharing Guide](https://secretcodex32.com/) has paper volvelles
(rotating wheels such as the Recovery Wheel) and worksheets, so a share set can be checked years
later without trusting any computer, though the person computing sees the secret.

The panel stores BIP39 entropy (16, 20, 24, 28 or 32 bytes), which restores the words without the
BIP39 passphrase, or the 64-byte BIP32 master seed, which restores the wallet but not the words. A
string does not say which it holds.

**Check the secret type before importing into another wallet.** BIP93 treats the stored bytes as
a BIP32 master seed. Passing 16–32 bytes of BIP39 entropy directly to such a wallet opens a
different wallet. For the same wallet in a BIP93 reader that accepts 64 bytes, choose
**BIP32 master seed**.

Codex32 guards against the loss or theft of single places, like other Shamir schemes, and against
copying errors better than any other method here; it does not encrypt. A string damaged beyond the
correction bound is lost, and a wrong content choice on restore silently gives the wrong wallet.

The booklet's site noted in 2022 that no Bitcoin wallet imported Codex32 yet, so count on this
tool, rust-codex32 and paper as readers. The shares do not combine with SLIP-39 or SSKR shares.

<a id="deriver-codex32-source"></a>

##### BIP39 recovery phrase (Codex32)

The English BIP39 phrase to back up, 12 to 24 words, or a
[linked phrase](#linked-phrase-from-generate--derive) with its own passphrase. Codex32 encodes its
entropy or its seed, as Backup content chooses.

<a id="deriver-codex32-secret-type"></a>

##### Backup content (Codex32)

"BIP39 entropy · restores the recovery phrase" leaves the BIP39 passphrase out. "BIP32 master seed
· includes the BIP39 passphrase" applies it exactly and stores the 64-byte seed; PBKDF2 cannot be
reversed, so neither words nor passphrase come back.

With the entropy, the backup holds the phrase's entropy and checksum length, and the separate BIP39
passphrase must be kept apart. With the master seed, the exact Unicode passphrase is applied first
and the resulting 64-byte wallet seed is stored.

<a id="deriver-codex32-passphrase"></a>

##### BIP39 passphrase (Codex32)

The [BIP39 passphrase](#bip39-passphrase) that makes the 64-byte master seed, case-sensitive and
taken exactly as typed. It is disabled for "BIP39 entropy", which does not include a passphrase.

<a id="deriver-codex32-identifier"></a>

##### Four-character identifier (Codex32)

Four Bech32 characters (no `b`, `i`, `o` or `1`), `safe` by default, in every string of the set. It
ties a set's records together and tells sets apart; BIP93 asks for a distinct one per secret and
share set. It is visible, not secret. Examples: `safe`, `fund`, `cash`, `2026`. Every share of one
set takes the same identifier, and each new set a new one.

<a id="deriver-codex32-threshold"></a>

<a id="deriver-codex32-count"></a>

##### Shares required and created (Codex32)

"Shares required", from 2 to 9, is written into each share as its threshold character. "Shares
created" runs from the threshold up to 31, the number of share indices BIP93 has besides `s`, and
the shares get the indices `a`, `c`, `d` and so on. The page draws threshold − 1 shares at random
and interpolates the rest. Both fields are disabled for an unsplit secret.

<a id="deriver-codex32-unsplit"></a>

##### One unsplit Codex32 secret

"Create one unsplit Codex32 secret" writes the whole secret as one string with threshold `0` and
share index `s`, and disables the two share fields. Its checksum reveals and can correct miscopied
characters, which makes the string a sturdier transcription than the words alone.

Nothing is split, though: anyone who reads it has the wallet, as with the phrase. Use shares when
no single place should hold the whole secret.

<a id="deriver-codex32-content-warning"></a>

##### Codex32 content warning

For BIP39 entropy, "Recovery-phrase backup": the original words come back, and any BIP39 passphrase
must be kept separately. For the master seed, "One-way source conversion": the wallet seed comes
back, not the words or passphrase.

<a id="deriver-codex32-create"></a>

<a id="deriver-codex32-show-records"></a>

<a id="deriver-codex32-create-result"></a>

##### Create records (Codex32)

Checks the identifier, makes one unsplit record or the shares, and says "One unsplit Codex32 …
record created." or "t-of-n Codex32 … shares created. Store the complete shares separately." Each
record is a concealed card ("Share 1" …) holding an `ms1…` string and its QR code with Copy and
Save PNG, plus "Copy all"; strings are 48 to 74 characters for 16 to 32 bytes and 127 for a 64-byte
seed. "Show records" or "Hide records" toggles them.

Write each share by hand in full: the checksum corrects a missing character only within its limits.
Two runs give incompatible random sets.

<a id="deriver-codex32-shares"></a>

##### Codex32 secret or shares

One complete `ms1…` string per line: one unsplit secret (index `s`) or at least threshold-many
shares of one set, with the same identifier, threshold and length and different indices. "Import QR
images" reads them from images.

<a id="deriver-codex32-restore-type"></a>

##### Interpret decoded content as

Shows the restored bytes as BIP39 entropy, turned into the English phrase, or as a BIP32 master
seed in hexadecimal; choose the type used for the backup. BIP93 software always reads a master
seed, so records made here as entropy open another wallet there, and its records read here as
entropy give another wallet's phrase, as the warning under the choice says.

<a id="deriver-codex32-restore"></a>

<a id="deriver-codex32-restore-result"></a>

##### Restore (Codex32)

Checks every checksum, interpolates the shares back to the secret `s` (or reads one unsplit record)
and decodes it: BIP39 entropy into the [restored phrase](#restored-phrase), a master seed into
hexadecimal with "Show seed", Copy and a note that it is not the original BIP39 phrase.

Mismatched identifiers, repeated indices, too few shares or a bad checksum are refused without
quoting any character of the records. Shares beyond the threshold must fit the others: a share of
another set with the same identifier and threshold is refused with "the shares do not
all belong to one Codex32 set".

Exactly threshold-many shares of two such sets cannot be told apart and give a wrong secret, so
compare the fingerprint.

#### Controls shared by the backup panels

The SeedQR, SLIP-39, SSKR, Seed Envelope and Codex32 panels share these controls. The long
operation line also covers MHFE, and the linked phrase also serves the Wallet Matcher,
[MHFE](#mhfe-encrypted-backup) and [MnemoCode](#mnemocode).

<a id="deriver-recovery-busy"></a>

##### Long operation line

Above the panels, names a long operation while it runs, such as a SLIP-39 restore or an MHFE job:
"… is running. Other long operations wait until it ends or you press Cancel there." Their buttons
stay disabled until it ends or is cancelled.

<a id="deriver-recovery-operation-tabs"></a>

##### Encode and Decode tabs

Encode turns a BIP39 phrase into the panel's backup form; Decode reads that form back into the
phrase. Each tab keeps its own fields and results; editing a result's inputs, Clear
or leaving the page removes it.

<a id="deriver-recovery-secret-toggles"></a>

##### Show and Hide buttons

Phrase fields, share fields and created records start concealed, each with its own Show button that
toggles it. Copy and Save PNG are disabled, and QR codes hidden, while a result is concealed.
Resetting the page's shared reveal state conceals everything again.

<a id="deriver-recovery-seed-diagnostic"></a>

##### Seed Diagnostic of a source phrase

While the source phrase is shown and the self-test has passed, a
[Seed Diagnostic](#seed-diagnostic) checks the words and checksum locally and shows the wallet's
[fingerprint](../../../docs/HELP.md#key-fingerprint) to match the backup to its wallet.

In Seed Envelope and Codex32 its label says which wallet the backup restores: the one without a
BIP39 passphrase, or the one with the passphrase that goes into the backup. Fingerprints can be
shown openly. They do not reveal the phrase.

<a id="deriver-recovery-share-cards"></a>

##### Created shares and records

Encode shows each share or record as a card with its label, its concealed text and QR code, Copy
and Save PNG; Show reveals the text and the QR code together. "Copy all" copies several cards one
per line, only while all are shown. New inputs empty the cards, so no old set
stays beside new fields.

**⚠ Clipboard contents and on-screen QR codes can be read by other programs or cameras. Prefer writing shares by hand on an offline computer.**

<a id="deriver-slip39-qr-form"></a>

<a id="deriver-sskr-qr-form"></a>

<a id="deriver-codex32-qr-form"></a>

<a id="deriver-envelope-qr-form"></a>

##### QR codes of shares and records

"Ordinary QR codes" puts each share's or record's own QR code in its card, in SLIP-39, Shamir
shares (SSKR), Codex32 and Seed Envelope. "Hidden in decoy QR codes", only in builds with
[MnemoCode](#mnemocode), keeps each one as the hidden record of its own MnemoCode QR showing a
decoy, as the [hidden SeedQR](#qr-form-seedqr) does: scanners show the decoy, and this Deriver, or
MnemoCode's `qr-open`, reads the share.

Its card then shows that decoy QR in place of its own QR code, and Save PNG saves the PNG as
MnemoCode made it. **Import QR images** under a restore field reads the hidden share of such a PNG.
It is camouflage, not encryption: anyone who knows the format reads each share.

Put nothing private in the decoys, and print each saved PNG at actual size: a QR rebuilt from the
visible text loses the share.

<a id="deriver-slip39-decoy"></a>

<a id="deriver-sskr-decoy"></a>

<a id="deriver-codex32-decoy"></a>

<a id="deriver-envelope-decoy"></a>

##### Decoys of shares and records

The decoy's kind and fields, as for the [hidden SeedQR](#decoy-seedqr): contact card, website,
plain text, Wi-Fi network, email, phone number or location. **Generate** fills the fields with
invented values and gives every other share its own invented values of the same kind,
so that the QR codes differ.

A kind repeats a value only when a set has more shares than it has values: plain text, with its 20
notes, beyond 20 shares, Location, with its 29 landmarks, beyond 29, a website beyond about 100 and
an email beyond about 160 (an SSKR set may have 256 shares, a Codex32 set 31); the other kinds draw
from far more values.

Values you type are the decoy of every share. Each decoy and its share must fit one QR code (at
most 2,324 bytes at version 40-M), which a long Seed Envelope record may not.

<a id="deriver-recovery-qr-import"></a>

##### Import QR images

On Decode tabs, "Import QR images" ("Import QR image" in SeedQR) reads QR codes from image files
chosen on this computer, decodes them locally and fills the field, one share or record per line.

It takes JPEG, WebP, GIF and BMP files of up to 20 MiB and 4,096 pixels a side, which it reads from
the file's header before the browser decodes the picture, and PNG files of up to 16 MiB, 4,096
pixels a side and 8 megapixels; scale a larger photo down first.

A refusal, such as a file without a QR code, appears in the result area.

<a id="deriver-recovery-restored-phrase"></a>

##### Restored phrase

Decode shows the restored BIP39 phrase concealed, with "Show phrase", Copy and "Use in Generate &
Derive", which moves it there to check its addresses. While shown, a Seed Diagnostic gives its
fingerprint to compare with the original wallet. They do not reveal the phrase. A passphrase stored
in a Seed Envelope appears below with its own Show and Copy.

<a id="deriver-linked-phrase"></a>

##### Linked phrase from Generate & Derive

When Generate & Derive holds a phrase, the phrase fields of the recovery panels (Wallet Matcher,
SeedQR, MHFE, SLIP-39, SSKR, Seed Envelope, Codex32 and MnemoCode, as far as the build has them)
offer "Import from Generate & Derive"; Generate & Derive offers the same link as "Use in Recover &
Back Up" beside the phrase and a BIP85 child phrase.

A card titled "Using …" then replaces the field and refers to the phrase held in the page, without
copying it. The card of a new MHFE container sends its container phrase the same way, with
[Use in Recover & Back Up](#use-in-recover--back-up-new-container).

As the card's "?" explains, the phrase and its passphrase stay inside this page: nothing goes to
the operating system's clipboard or over the network. "Show phrase" puts the words in a read-only
field in the card, hidden again when the source changes, the card is replaced or the window loses
focus. "Enter another phrase" restores the ordinary field; a change or clear of the source also
ends the link and asks for the source again.

Each card says what the panel takes: MHFE and MnemoCode back up only the mnemonic entropy, not the
BIP39 passphrase. A linked phrase is no safer than typed text, since both live in page memory,
which the browser cannot guarantee to erase.

<a id="feature-gordian-envelope"></a>

#### Gordian Seed Envelope

The Seed Envelope panel stores the entropy of a BIP39 phrase in a
[Gordian Envelope](https://datatracker.ietf.org/doc/draft-mcnally-envelope/), Blockchain Commons'
deterministic CBOR container carried as `ur:envelope/…`, in its Seed Envelope profile: the type
"seed", an optional name and note, and optionally the BIP39 passphrase.

Any one of several permits opens it: a password, a recipient private key or a quorum of SSKR
shares. It is the only method here that encrypts and can also split. The code is Blockchain Commons
[bc-envelope-rust](https://github.com/BlockchainCommons/bc-envelope-rust) and
[bc-components-rust](https://github.com/BlockchainCommons/bc-components-rust) in WebAssembly.

With a permit, a random 32-byte content key encrypts the wrapped envelope as one subject with IETF
ChaCha20-Poly1305 ([RFC 8439](https://www.rfc-editor.org/rfc/rfc8439)), the name, note and
passphrase included.

A password permit wraps that key under a 32-byte key from Argon2id at the Blockchain Commons
defaults (19 MiB, 2 iterations, 1 lane, a 16-byte random salt per permit); a recipient permit uses
X25519 key agreement; an SSKR permit splits the content key into one envelope record per share.

Without a permit the envelope is plain, unencrypted CBOR, and the panel refuses
to include the passphrase.

Entropy and passphrase stay together, and permits give independent ways in, such as a password for
yourself, a key for an heir and shares for trustees; a finder without a permit sees only the
encrypted envelope and its permits. One satisfied permit opens everything.

Argon2id at 19 MiB and 2 iterations, fixed for interoperability, costs an attacker little per
guess, so the password must itself be long and random. A lost password, key or SSKR quorum with no
other permit loses the wallet, with no hint or partial recovery; records of
different envelopes do not combine.

Blockchain Commons tools such as
[seedtool-cli](https://github.com/BlockchainCommons/seedtool-cli-rust) read the envelope, though
this tool's tests do not include seedtool's envelopes. Other software keeps this tool's own
passphrase assertion, `ckd-bip39-passphrase`, as an unknown assertion and does not apply it.

<a id="deriver-envelope-source"></a>

##### BIP39 recovery phrase (Seed Envelope)

The English BIP39 phrase whose entropy goes into the envelope, 12 to 24 words, which is 16, 20, 24,
28 or 32 bytes. A [linked phrase](#linked-phrase-from-generate--derive) with
its passphrase can take its place.

<a id="deriver-envelope-name"></a>

<a id="deriver-envelope-note"></a>

##### Name and note (Seed Envelope)

Optional `name` and `note` assertions, such as "Savings 2026" and where the other parts are kept.
Both are encrypted with the seed when a permit is used and readable by anyone otherwise. Leading
and trailing spaces are dropped, an empty field adds nothing, and the passphrase
never belongs in the note.

<a id="deriver-envelope-password"></a>

##### Container password (Seed Envelope)

Adds a password permit, keyed by Argon2id (19 MiB, 2 iterations, 1 lane, random salt). Those
parameters are fixed for compatibility, so offline guessing can find a short or guessable password;
use a long random one.

<a id="deriver-envelope-public-keys"></a>

##### Recipient public keys

Optional X25519 public keys, one `ur:` key per line, each adding a recipient permit that its
private key opens. Keys without a contributory agreement, such as low-order points, are refused.
"Derive recipient key pair" can fill one in.

<a id="deriver-envelope-group-threshold"></a>

<a id="deriver-envelope-sskr-groups"></a>

##### SSKR permit groups

Optional groups for an SSKR permit, each with "Shares required" and "Shares created" (1 to 16) and
Remove; "Add group" adds a 2-of-3 group, up to 16. "SSKR groups required", from 1 to 16, sets how
many completed groups open the envelope; [How SSKR groups work](#how-sskr-groups-work) explains the
two thresholds.

Each share becomes a record, and any quorum of records opens the envelope without password or key.

<a id="deriver-envelope-recipient-section"></a>

##### Recipient key derivation

The folded section "Derive recipient key pair" derives an X25519 key pair from a BIP39 wallet's
full 64-byte seed by Blockchain Commons `PrivateKeyBase`. A key from the protected wallet itself is
convenient access control, not an independent backup: losing the wallet loses the key.

<a id="deriver-envelope-recipient-source"></a>

<a id="deriver-envelope-bip39-passphrase"></a>

###### Key source and its passphrase (recipient key)

"Current or linked wallet" uses the phrase above with the BIP39 passphrase field below it, or the
linked phrase with its own passphrase. "Manually entered BIP39 phrase" uses another wallet typed in
here, for example that of the person who will open the envelope.

The key depends on the 64-byte seed, so another passphrase gives another key pair; the passphrase
serves only this derivation and is not stored in the envelope.

<a id="deriver-envelope-recipient-mnemonic"></a>

<a id="deriver-envelope-recipient-manual-passphrase"></a>

###### Manual recipient phrase and passphrase

The phrase and BIP39 passphrase of another wallet, which together form the 64-byte seed of the
X25519 key pair. The phrase is concealed until shown with its Show button; leave the passphrase
empty if that wallet has none. Neither is stored in the envelope.

<a id="deriver-envelope-derive-recipient"></a>

<a id="deriver-envelope-show-recipient-keys"></a>

<a id="deriver-envelope-recipient-result"></a>

###### Derive recipient key pair

Derives the X25519 key pair from the chosen source as two concealed cards, "Recipient private key"
and "Recipient public key", UR strings with their QR codes, Copy and Save PNG, and adds the public
key to "Recipient public keys" if missing. "Show keys" or "Hide keys" toggles them.

Only a new key source, phrase or passphrase derives the pair again. The private key opens every
envelope made for this recipient, so keep it as secret as a recovery phrase; the public key can go
to whoever makes envelopes for you.

<a id="deriver-envelope-include-passphrase"></a>

<a id="deriver-envelope-included-passphrase"></a>

##### Include the BIP39 passphrase in encrypted content

Stores the passphrase typed in "BIP39 passphrase to protect" as an extra assertion inside the
encrypted content, so the envelope restores both recovery factors; a linked phrase brings its own
passphrase instead. It needs at least one permit, and anyone who satisfies any permit obtains both.
Check the passphrase with care: the envelope stores exactly what is typed.

<a id="deriver-envelope-create"></a>

<a id="deriver-envelope-show-records"></a>

<a id="deriver-envelope-create-result"></a>

##### Create envelope

Builds the envelope: without a permit a plain, unencrypted Seed Envelope; with permits the seed
encrypted once and the content key wrapped by each permit. The result is one concealed card "Seed
Envelope record", or with SSKR groups one "SSKR Envelope record n" per share, each a
`ur:envelope/…` string and its QR code with Copy and Save PNG; keep SSKR records apart like shares.
"Show records" or "Hide records" toggles them, and a record is only as safe to show
as its permits are strong.

Errors appear here instead.

<a id="deriver-envelope-records"></a>

<a id="deriver-envelope-unlock-password"></a>

<a id="deriver-envelope-private-key"></a>

##### Records and permit to open the envelope

The record to open, or several SSKR Envelope records, one per line, which "Import QR images" can
read from images. A password permit needs the container password, and a wrong one is reported as
"This password does not unlock the envelope."; a recipient permit needs the recipient's X25519
private key as a `ur:` string, and a key that is not one of the recipients is
reported as not unlocking it.

Each permit given is tried on its own, the recipient key first, then the password, then the records
alone, and the first that opens the envelope wins: a stale recipient key or an unrelated password
does not stop a valid one.

Every line must belong to one envelope: a record of another envelope, before or after, is refused
with "The records do not all belong to one envelope. Restore one envelope at a time: its record, or
its SSKR shares." Two envelopes of the same seed and passphrase give the same wallet and are
accepted together.

When none opens it, the message is that of the first permit tried. The records and the private key
are concealed together and shown with one Show button.

<a id="deriver-envelope-restore"></a>

<a id="deriver-envelope-restore-result"></a>

##### Restore phrase (Seed Envelope)

Opens the envelope with the given records and permit and checks that its content is a seed of 16 to
32 bytes. The [restored phrase](#restored-phrase) appears concealed and, if the envelope held one,
the BIP39 passphrase with "Show passphrase", Copy and the note "This passphrase was stored inside
the encrypted Seed Envelope content." "Use in Generate & Derive" then brings both.

<a id="feature-mhfe"></a>

#### MHFE encrypted backup

MHFE (Memory-Hard Feistel Encryption) encrypts an English BIP39 seed phrase under a password into a
container phrase that is itself a valid BIP39 phrase; the right password gives
back the exact phrase.

This panel runs MHFE's own browser package, with a tab for each task of the mhfe program;
[MHFE's documentation](https://github.com/hobby-eng/mhfe/blob/main/docs/README.md) explains the
formats, checks and settings, and the [specification](https://github.com/hobby-eng/mhfe-spec)
defines them.

MHFE is an experimental construction by this project's author, not
reviewed by independent cryptographers.

The security results of MHFE's specification are proved in EasyCrypt and in Lean 4 for an idealized
model, and a Lean proof shows that the Rust cipher code of a development commit computes what the
specification says.

Both editions embed MHFE's 0.8.0 browser package unchanged (release
[v0.8.0](https://github.com/hobby-eng/mhfe/releases/tag/v0.8.0), checked against its signed
`SHA256SUMS`; see [the vendored package](../../../packages/recovery-mhfe-wasm/README.md)).

MHFE makes no seed phrases; Generate & Derive draws them, with or without the
[MHFE wallet check](#generate-with-the-mhfe-wallet-check). Without
[the native program's protections](https://github.com/hobby-eng/mhfe/blob/main/docs/BROWSER-PACKAGE.md#what-the-command-line-tool-has-and-the-browser-does-not),
the page conceals secrets, empties password fields as an operation starts, stores nothing and ends
each worker after its operation, but the browser cannot guarantee that typed and
shown text is erased.

Close the tab when done.

**⚠ Keep the original backup until a rehearsal in [Check](#mhfe-check), from the container you wrote down, matches your wallet.**

<a id="deriver-mhfe-self-check-status"></a>

##### Startup check of MHFE

When the panel first opens, it stays inert and shows "Checking MHFE before its fields open…" while
the quick self-check of every class of MHFE's browser package runs on public test data. A wrong
answer keeps the panel closed for the rest of the session, and the line names the failed part; a
worker that could not start is tried again at the next opening.

<a id="deriver-mhfe-mode-notice"></a>

##### Recovery and speed notice

Says that a recovery needs the password, plus the PIM and memory level if they were changed. It
names the mode, as the [build passport](#release-passport-deriver) does: "Slow mode" in a page
opened as a file, which cannot be cross-origin isolated, so the four Argon2 lanes run one after
another, about 4 to 7 minutes per recovery.

The executable version, `Wallet_Key_Derivation_Tool_Desktop-<platform>`
(`Dash_Community_Key_Derivation_Tool_Desktop-<platform>` in the Dash Community Edition), serves the
page with the headers four threads need, as `mhfe serve` does: "Fast mode", about 1 to 2 minutes.
An encryption takes about twice as long.

<a id="deriver-mhfe-encode"></a>

##### MHFE: Encrypt

Encrypts a BIP39 phrase into a container, as
[`mhfe encrypt`](https://github.com/hobby-eng/mhfe#mhfe-encrypt) does: 12 rounds, then 12 more that
recover the new container to make sure no memory error or other fault changed it. Once the
container is checked, its card lists what to keep. Then rehearse the recovery in Check, typing the
container from your written copy rather than from the screen.

<a id="deriver-mhfe-source"></a>

###### BIP39 recovery phrase to encrypt

12, 15, 18, 21 or 24 English BIP39 words with a valid checksum. Show reveals them while you check,
and hints below help with spelling. A phrase from Generate & Derive can be
[linked](#linked-phrase-from-generate--derive) instead of typed. Only the mnemonic is encrypted,
never a BIP39 passphrase.

<a id="deriver-mhfe-container-length"></a>

###### Container length: 24 words or the same length

A list beside Repair words and Password. A 12- to 21-word phrase can use either format; for a typed
24-word phrase the list shows 24 words, locked, since such a phrase always gives 24 words.

**Same length (12–21 words)** (`MHFE-BIP39-LP-EXPERIMENTAL-4`), selected at first, fits a plate
with room for only 12 to 21 words, but shows the length, catches fewer copying errors and gives any
password a valid phrase, shown as not verified: confirm it by address or fingerprint.

**24 words** (`MHFE-BIP39-256-EXPERIMENTAL-3`) hides the phrase's length, and the built-in check it
carries for such a phrase reports a wrong password, though not a wrong wallet. More:
[24 words or the same length](https://github.com/hobby-eng/mhfe#24-words-or-the-same-length).

<a id="deriver-mhfe-repair-words"></a>

###### Repair words for the container phrase

Extra BIP39 words, computed from the finished container and kept on a separate card, that mend its
unreadable or miscopied words without the password. Encrypt and Change password list "No repair
words", selected at first, then 2, 4, 6 or 8, each with how many unreadable or wrong words it
repairs; Repair starts at four.

The card appears only after the creation check passes, headed `MHFE-REPAIR-1` with cells numbered
`1/4` to `4/4`. Guard it like the container, apart from it; a new password or new settings need a
new card. How many words each count repairs:
[`mhfe repair`](https://github.com/hobby-eng/mhfe#mhfe-repair).

<a id="deriver-mhfe-encrypt-password-kind"></a>

###### The container password: type your own, or let MHFE make one

A list: **Type my own** (typed twice, selected at first), **Five dice words**,
**Five words and a check word**, or **Random characters**. A made kind turns the password field
read-only and puts **Generate** beside it. MHFE makes the words with the browser's cryptographic
generator inside its worker.

This page makes random characters itself, with the same generator, from the length and kinds of
characters chosen below the list (see
[Random characters: length and kinds](#random-characters-length-and-kinds)). See
[Kinds of password](#kinds-of-password).

<a id="deriver-mhfe-encrypt-password"></a>

###### MHFE password and Confirm password

The password that locks the container. It is not the wallet's BIP39 passphrase: choose a different
one, never the same text, so that knowing one does not give the other. One line of text in any
language, 1 to 1,024 bytes after Unicode NFKD normalisation; tabs, line breaks and other control
characters are refused.

Case and spaces count, so lowercase words with single spaces are easiest to retype. One **Show** at
the end of the second field's title shows both fields, and **Hide** conceals both; leaving the page
or Clear conceals them too.

The note below rates a password under about 50 bits as weak; four, better five, dice words make a
strong one. The field comes after the PIM and memory level, at the bottom of the tab. This is not
the wallet's BIP39 passphrase: never use one text for both.

<a id="deriver-mhfe-made-password"></a>

###### Generated password

**Generate** makes a password of the kind chosen and puts it into the password field, read-only and
concealed until **Show**. The field's "?" says what was made, such as "5 words from the EFF list,
about 64.6 bits" or "16 characters (a–z, A–Z, 0–9, symbols, no look-alikes), about 102.5 bits", and
that it is never stored: write it down apart from the container, then type it back from that copy
into "Type the generated password back", as mhfe asks.

The page uses the password only once the copy matches exactly, and empties a wrong copy. Generate
again replaces it, shown at once if you pressed **Show**; another kind, another length, kind of
character or look-alike choice, Clear, or a memory level the page does not run drops it.

The result card says who made the password, MHFE or this page, and how, never the password itself.
Change password works the same way for its new password.

<a id="deriver-mhfe-character-options"></a>

###### Random characters: length and kinds

For **Random characters**, a row under the kind of password holds **Length**, four checkboxes,
**a–z**, **A–Z**, **0–9** and **symbols**, and **Avoid look-alike characters**,
all ticked at first.

**Symbols** includes all 32 printable ASCII punctuation marks. **Avoid look-alike characters**
removes `0`, `O`, `1`, `l`, `I`, the vertical bar, the backtick and the double quote. With symbols
off and the other three groups enabled, that leaves the same 57 characters as `mhfe password --chars`.

Length lists only the lengths that give at least 64 bits with the characters chosen, about as
strong as five dice words, up to 64 characters; it starts at 16. Unticking a kind or avoiding
look-alikes can raise the shortest length, and a length below it moves up: digits alone start at 22
without look-alikes, at 20 with them.

One kind always stays ticked. Every kind ticked appears at least once in the password, and the bits
shown count only such passwords; the summary adds "no look-alikes" when they are avoided. Some
symbols are hard to type on other keyboard layouts: leave them out if you may
type the password elsewhere.

This page makes the password with the browser's cryptographic generator, drawing each character
without bias, not MHFE. The Password tab has the same row.

<a id="deriver-mhfe-password-review"></a>

###### Repair the password with its check word?

The MHFE password of a tab that opens a container is the container's own password, not the wallet's
BIP39 passphrase. A check-word repair is asked in any tab when six typed words do not fit their
check word, or one of them is `?`.

It offers the possible repairs, and a form in lowercase words with single spaces, beside the
password as typed; **Show words** reveals them. Nothing changes until you choose (see
[a check word](https://github.com/hobby-eng/mhfe#a-check-word)).

When you forget a word of a check-word password, type `?` in its place in the password field, and
the review offers the words that fit.

<a id="deriver-mhfe-pim"></a>

###### PIM (custom pass multiplier)

A list beside the memory level: 0, the default, then 1, 2, 3, 5, 10, 20, 50, 100, 200 and 500, each
with the time it gives, and **Another…**, which shows a field for any whole number up to 1023.

A PIM multiplies the time of every encryption and recovery, yours included, by PIM + 1: a recovery
here takes about 8 to 14 minutes at PIM 1 in slow mode (2 to 4 in fast mode) and about 2 to 4 days
at PIM 1023 (17 to 34 hours in fast mode). The PIM's "?" shows the figure for the
highest PIM in the page's mode.

The container does not record the PIM: write it down with the password. Whether a PIM is worth it:
[Settings: PIM and memory level](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level).

<a id="deriver-mhfe-memory-level"></a>

###### Memory level (MEM)

The memory of each Argon2id call: 2 GiB at level 0, the default, growing to 3 TiB at level 21, with
the time. This page runs level 0 only, as
[explained below](#why-the-page-runs-memory-level-0-only).

A container opens only at its own level, which it does not record: write the level down with the
password, and pick one the computer you will recover on can provide. Every level:
[Settings: PIM and memory level](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level).

<a id="deriver-mhfe-memory-note"></a>

###### Why the page runs memory level 0 only

The memory level's "?" in each tab says it: a browser gives WebAssembly at most 4 GiB, and the
reference Argon2 code allows at most 2 GiB in such 32-bit builds. Above level 0 each tab's heavy
button is off and its work refuses the level before reading any secret, since a page that passed no
level would use level 0 and give another phrase.

<a id="deriver-mhfe-command"></a>

###### The mhfe command with these settings

Encrypt, Decrypt, Check, Change password and Hidden wallets show it once the PIM or the memory
level is above 0: the [mhfe program's](https://github.com/hobby-eng/mhfe#getting-started) command
for the tab's settings, such as
`mhfe encrypt --pim 1 --mem 0 --new-password words --repair-words 4`, with **Copy**; the "?" beside
its title says what mhfe will ask, with the tab's notes.

With random characters chosen, the "?" adds that mhfe makes its own sixteen characters, letters and
digits without look-alike characters, since it has no option for the length and kinds chosen here;
with only **a–z**, **A–Z** and **0–9** ticked and **Avoid look-alike characters** on, the page uses
the same characters.

It carries settings only, since mhfe asks for the phrase, container, password, passphrase, address
or fingerprint at its own prompts; the command itself, with its PIM and MEM, does stay in the shell
history. In mhfe 0.8.0, hidden wallets are part of `mhfe decrypt`.

Run it as mhfe recommends: on a trusted, non-persistent live system from a
USB stick, network disconnected.

<a id="deriver-mhfe-encrypt"></a>

###### Encrypt and Cancel

**Encrypt** starts only when pressed and empties the password fields as it starts; the status line
counts 12 rounds to encrypt and 12 to check. **Cancel** stops the worker at once, and a container
whose check did not finish is marked not verified: do not use it. Like every heavy button of the
panel, it is off while another long operation runs.

<a id="deriver-mhfe-encrypt-result"></a>

###### Encrypt result: container, check, what to keep

After 12 rounds the container appears concealed, "Checking the container…", so you can copy it by
hand during the check; Copy, copying from its field and
[Use in Recover & Back Up](#use-in-recover--back-up-new-container) wait for the check. The card
shows no QR code of the container or of the repair words.

Then it shows the suite, what to keep (container, password, any wallet BIP39 passphrase, repair
words, changed settings or word count), the next step and the repair card. Its fingerprint is the
container's own, not your wallet's; Decrypt shows the fingerprint of the words you type, so a
miscopied word shows before the long recovery.

A failed check marks the container WRONG: cross it out.

<a id="deriver-mhfe-container-source-menu"></a>

###### Use in Recover & Back Up (new container)

On the card of a new container, in Encrypt and Change password. It sends the container phrase as a
[linked phrase](#linked-phrase-from-generate--derive) to MnemoCode, SeedQR, SLIP-39 shares, SSKR,
Seed Envelope or Codex32, as far as the build has them, without using the clipboard.

It opens with Copy, once the container is verified, and works while the container is concealed. The
Wallet Matcher and MHFE are left out: the container is not the wallet's phrase, and it is already
encrypted. A backup made from it opens the wallet only with the MHFE password.

The link ends when the card goes: on a new run, an edit of the tab's fields, Clear
or leaving the page.

<a id="deriver-mhfe-decode"></a>

##### MHFE: Decrypt

Turns a container back into its seed phrase with its password and settings, as
[`mhfe decrypt`](https://github.com/hobby-eng/mhfe#mhfe-decrypt) does; 24 words mean the default
format, 12 to 21 a same-length one. Only a passing built-in check marks a reading verified; compare
any other with your wallet. All questions come before the work, and the phrase is shown: recover on
a trusted offline computer.

<a id="deriver-mhfe-container"></a>

###### Encrypted MHFE container

The container as written, 12 to 24 words, pasted or typed; no tab of the panel reads a QR image.
Four letters of a word are enough, and `?` marks a word that cannot be read. Before the long work
the tab shows the words in full where they differ from the typing, the suite
and the container's own fingerprint.

Check, Change password ("Old MHFE container") and Hidden wallets ("MHFE container,
24 words") have the same field.

<a id="deriver-mhfe-marked-container"></a>

###### Words marked ? in a container

For words marked `?` the tab asks for the repair words: type them as written on the card, with `?`
for a word you cannot read, and press **Use the words above**. They repair the container phrase
without the password.

If you have none, or lost or forgot them, **No repair words** opens
[the search for the missing words](#no-repair-words-searching-for-the-missing-words) in their
place. For words that are not a container phrase the tab offers **Type it again** or
**Repair it with its repair words**.

A repaired or found container phrase is used only after **Use it**. To go back to the repair words,
edit the container phrase.

<a id="deriver-mhfe-missing-words"></a>

###### No repair words: searching for the missing words

MHFE tries each word the checksum allows at each `?` and asks what you know to pick the candidate:
an address or the master key fingerprint of the container's own wallet, an address or the
fingerprint of your wallet (the original seed phrase's), the original seed
phrase's passphrase, or nothing.

The field after it takes only the form you chose. The container's own wallet is the wallet of the
container phrase itself, read as an ordinary BIP39 phrase, not the wallet you encrypted: its
fingerprint, taken without a BIP39 passphrase, is on the container's card from Encrypt, and an
address of it is one you derived from the container phrase earlier.

An address or the fingerprint of your original wallet never matches it. It is compared without the
password, fast, for one or two missing words. The other answers cost a full recovery per candidate
and find one word: the tab asks for the password, PIM and memory level, and states the candidates
and the time first.

For two missing words an address is searched in the first account's first 50 receiving and change
addresses, or as many as you type. MHFE compares addresses of its own coins only; for any other
coin, such as Hedera or Solana, the tab names the coins it compares, and the master key fingerprint
works for every coin.

While the search runs, its line shows the candidates tried, the time elapsed and an
estimate of the time left.

While the search is open the tab shows only what the chosen answer needs, and nothing of the
restore. A refusal, a search that finds nothing, **Cancel** or **Not now**, which withdraws the
time stated for a long search, keeps your answers. Editing the container phrase closes the search.

Decrypt, Check, Change password, Hidden wallets and [Repair](#mhfe-repair) offer the same search.
More: [without the repair words](https://github.com/hobby-eng/mhfe#without-the-repair-words).

<a id="deriver-mhfe-decrypt-password"></a>

###### MHFE password (Decrypt)

The password the container was made with, emptied as the recovery starts. A forgotten word of a
check-word password can be typed as `?` for the
[check word review](#repair-the-password-with-its-check-word) to restore. Without a built-in check,
a wrong password gives another phrase, shown as not verified.

<a id="deriver-mhfe-decrypt-more-passwords"></a>

###### Add another password

Decodes the container with several passwords in one run, as mhfe's private prompt does. Each has
its own field, check word review and PIM (the first password's until changed; the memory level
stays 0), and its phrase appears under it when ready. Every other password opens a wallet of its
own, such as a hidden wallet. A stated 12- to 21-word length allows the
container's own password only.

<a id="deriver-mhfe-decrypt-source-words"></a>

###### How many words does your original seed phrase have?

"Detect automatically", the default, tries the built-in checks of 12, 15, 18 and 21 words in a
24-word container, otherwise returning the 24-word reading. Choose the length for a 24-word
original, or when Encrypt told you to note it; a same-length container allows only its own. If
several lengths pass by chance, about one container in four billion, every candidate is shown.

<a id="deriver-mhfe-decrypt-check-passphrase"></a>

###### BIP39 passphrase of the original seed phrase, for the 16-bit check

Every 24-word reading is tested against the
[MHFE wallet check](#generate-with-the-mhfe-wallet-check) with this passphrase, or none, as the
container cannot show whether the phrase was drawn with it. A pass makes the password very likely
right but does not identify the wallet. A failure matters only for a phrase made with the check.
The passphrase serves this test only and is not kept.

<a id="deriver-mhfe-decrypt"></a>

###### Restore phrase and Cancel

**Restore phrase** runs 12 rounds per password, each a 2 GiB Argon2id call; the status line shows
the round, the time and a line per password. **Cancel** stops the worker at once.

<a id="deriver-mhfe-decrypt-result"></a>

###### Decrypt result

Each phrase appears concealed, with its status (verified or not verified), its fingerprint computed
without a BIP39 passphrase and, for a 24-word reading, the 16-bit check. To test another
passphrase, change it above and recover again.

A 24-word reading that passes the 16-bit check is shown as recovered, not as not verified: a wrong
password passes it only about 1 time in 65,536. The check does not show which wallet it is, so
compare the fingerprint or a receiving address.

**Done: remove the phrase from the screen** clears them; then close the page.

<a id="deriver-mhfe-check"></a>

##### MHFE: Check

Rehearses a recovery against your wallet without showing the phrase, as
[`mhfe check`](https://github.com/hobby-eng/mhfe#mhfe-check) does; type the container from your
written copy. It takes as long as a recovery and starts only when you press the button.

The answer is **matches**, **does not match** or **not verified**, and a mismatch cannot say which
input was wrong. Keep the reference apart from the container.

<a id="deriver-mhfe-check-passphrase"></a>

###### BIP39 passphrase of the wallet (Check)

The wallet's own BIP39 passphrase, or empty if it has none. The tab compares the wallet with it
first, then without it; a match without it confirms the phrase only and says that the passphrase is
not confirmed. Change password takes only a reference of the wallet with its passphrase.

The passphrase is part of the wallet, not the container password. Keep the address or fingerprint
you compare with apart from the container.

<a id="deriver-mhfe-check-reference"></a>

###### What should the recovered seed phrase be compared with?

- **A receiving address** (recommended) checks the wallet and its passphrase.
- **The master key fingerprint**, eight hex digits, is quick but only 32 bits.
- **The container's built-in check** confirms the password, not the wallet, for a 12- to 21-word
  phrase.
- **The phrase + passphrase check**, for a phrase drawn with the MHFE wallet check, is evidence;
  the result stays not verified.

The last two need a 24-word container.

<a id="deriver-mhfe-check-words"></a>

###### How many words does the original seed phrase have? (built-in check)

The length whose built-in check is tested, or detection; a matching length takes precedence over a
stated one. When none matches, the tab asks during the work for an address or fingerprint of a
24-word original and offers **Compare**, while **It has fewer words** ends the check as not
matching. Change password asks the same for the old container.

<a id="deriver-mhfe-address-reference"></a>

###### Which coin, receiving address, and the exact derivation path

Used by Check, Change password and the missing-word search. **Autodetect**, the first choice, reads
the coin from the address's form and searches every coin that has it, such as each EVM coin for
`0x…`; choosing a coin narrows the search.

**I know the exact derivation path** searches only the path you type, such as `m/84'/0'/0'/0/5`,
instead of the usual range of accounts 0 to 9 and the first 100 receiving and change addresses. The
tab states the coins and range first. The Dash Community Edition offers Dash only.

More:
[supported wallet references](https://github.com/hobby-eng/mhfe/blob/main/docs/CLI.md#supported-wallet-references).

Check and Change password list every coin of the [Wallet Matcher](#wallet-matcher), USDT and USDC
included. MHFE compares an address it reads inside its WebAssembly, as `mhfe check` does, and the
phrase never leaves it.

Any other address, such as a Solana, Cardano or TON address, a shielded Zcash or Dash address or a
0x address chosen as BNB Smart Chain or USDT, is compared after the recovery: MHFE recovers the
phrase as Decrypt does, and the derivation worker searches the address as the Matcher does, in
MHFE's range of accounts 0 to 9 and the first 100 receiving and change addresses.

The result names the path and the variant but never shows the phrase. The page wipes its copy of
the phrase and the seeds when the search ends, on Cancel and on an error too, as far
as a browser allows.

Such an address takes no single path, and the mhfe command cannot name it: its "?" suggests the
fingerprint, or `mhfe decrypt` and the Wallet Matcher. In Change password the search takes the
place of the owner's comparison that MHFE offers there.

Where MHFE offers none (`LENGTH_DIFFERS` with no length to compare), confirm by an address of a
coin MHFE compares or by the fingerprint.

<a id="deriver-mhfe-fingerprint-reference"></a>

###### Master key fingerprint, eight hex digits

The wallet's BIP32 [master key fingerprint](../../../docs/HELP.md#key-fingerprint), for Check and
Change password. It depends on the passphrase typed with it, and a wrong phrase matches about once
in four billion, so an address is stronger. Fingerprints may be noted openly. They
do not reveal the phrase.

<a id="deriver-mhfe-check-run"></a>

###### Rehearse the recovery

Runs 12 rounds and the comparison after emptying the password field; **Cancel** stops it. The
result gives the verdict, the path where an address was found and the original phrase's own checks
that passed, but never the phrase.

<a id="deriver-mhfe-rekey"></a>

##### MHFE: Change password

Puts the same phrase into a new container with a new password, new settings or both, as
[`mhfe rekey`](https://github.com/hobby-eng/mhfe#mhfe-rekey) does: recovery, confirmation,
encryption and check, 36 rounds. The format stays the same.

**⚠ The old container still opens the wallet with the old password until every copy of it is destroyed. Other passwords of the old container open different wallets on the new one: keep the old container and those passwords until you have moved their funds.**

<a id="deriver-mhfe-rekey-old"></a>

###### Old container, its words and its password

The old container (with `?` marks, repair words or the search, as in Decrypt), the original
phrase's length or detection, the old password, and the old container's PIM and memory level.

<a id="deriver-mhfe-rekey-reference"></a>

###### How should the recovered seed phrase be confirmed?

By **a receiving address** (recommended), **the master key fingerprint**, or
**Show me the phrase**, which compares it with a written record, not memory. The tab asks whether
the wallet has a BIP39 passphrase only to complete the list of what to keep, and the passphrase is
typed before an address or fingerprint.

An address or fingerprint is compared with the wallet with that passphrase only; a match of the
wallet without it would say nothing of funds under the passphrase. An address of a coin that MHFE
does not compare is searched by this page, as
[the coin choice](#which-coin-receiving-address-and-the-exact-derivation-path) explains.

<a id="deriver-mhfe-rekey-new"></a>

###### New container password, PIM, memory level and repair words

The new password comes the same four ways as in Encrypt and must differ from the old one. The new
PIM and memory level are chosen apart from the old ones, and the new container gets new repair
words, since the old card does not fit it.

<a id="deriver-mhfe-rekey-run"></a>

###### Change the password, and the result

**Change the password** runs the 36 rounds; **Cancel** stops them. "Show me the phrase" pauses
after recovery for the comparison. The result is a card like Encrypt's, with a note on the old
backup, a fingerprint for rehearsing the new container, its repair card and
[Use in Recover & Back Up](#use-in-recover--back-up-new-container).

<a id="deriver-mhfe-wallets"></a>

##### MHFE: Hidden wallets

On a 24-word container every other password opens another valid 24-word wallet. This tab shows the
wallet a password opens, to keep as a hidden wallet behind one you could disclose; nothing is
stored, as the same inputs always give the same wallet. A same-length container
opens no hidden wallets.

What can stay hidden:
[hidden wallets and decoys](https://github.com/hobby-eng/mhfe/blob/main/docs/HOW-IT-WORKS.md#hidden-wallets-and-decoys).

**⚠ Fund a hidden wallet only from sources linked neither to you nor to the main wallet. Change password or new settings change every hidden wallet. Run the Self-test with the published vectors on this computer before funding one.**

<a id="deriver-mhfe-wallets-main-passphrase"></a>

###### BIP39 passphrase of the main wallet

The main wallet's BIP39 passphrase, or empty, asked at each session start. It serves only to refuse
a password whose wallet would pass the main wallet's checks: a shorter phrase's built-in check, or
by chance (once in 65,536) the 16-bit check with this passphrase. Choose another password then.

It belongs to the main wallet and is not the container password; leave the field empty if the main
wallet has no passphrase.

<a id="deriver-mhfe-wallets-session"></a>

###### Start session and Close session

**Start session** reads the container and settings and reserves 2 GiB of Argon2 memory in a worker.
That memory and the passwords used stay in the session until **Close session** discards them; after
10 minutes without use the session closes itself. Nothing in it is listed or counted,
on screen or in a status line.

<a id="deriver-mhfe-wallets-password"></a>

###### Hidden wallet password and Open wallet

A password typed twice, with its strength note and check word review; one **Show** reveals both
fields. **Open wallet** recovers its wallet in 12 rounds and shows the phrase and its fingerprint.
There is no need to write the phrase down, since the container and this password give it again.

Use a separate strong password for each wallet. Every password other than the container's own opens
a hidden wallet of its own, so a mistyped password opens another wallet instead of failing.

<a id="deriver-mhfe-repair"></a>

##### MHFE: Repair

The Repair tab repairs the words of a container phrase from its repair words, and makes repair
words for a container you already have, as
[`mhfe repair`](https://github.com/hobby-eng/mhfe#mhfe-repair) and `mhfe repair-words` do. Both are
quick and need no Argon2 and no password.

Without repair words, the tab searches for the words marked `?` itself, as `mhfe repair` does, by
what you know of the wallet: see
[the missing-word search](#no-repair-words-searching-for-the-missing-words), which Decrypt offers
too. Its result is the container phrase found, never the seed phrase.

<a id="deriver-mhfe-repair-container"></a>

###### Repair a container phrase

Type the container with `?` for unreadable words, and the card as written (`MHFE-REPAIR-1 1/4 …` or
the words alone, `?` where needed). **Repair the container phrase** shows the result, every change
and its fingerprint, with **Use in Decrypt**.

With the repair words left empty, it opens the search for the words marked `?` instead. The search
shows the container phrase it finds, each word found and the container's fingerprint, with
**Use in Decrypt** to restore it there; typing repair words closes the search.

Neither a repair nor a search confirms the wallet: correct the written copy, then rehearse.

<a id="deriver-mhfe-repair-make"></a>

###### Make repair words

Type a container and press **Make repair words** for 2, 4, 6 or 8 words, four recommended, to keep
on a card apart from the container phrase. They fit only this container (see
[repair words](#repair-words-for-the-container-phrase)). Making them takes no Argon2 work and no
password. The card repairs this container phrase without the password, so keep it as carefully as
the container, in another place.

<a id="deriver-mhfe-password"></a>

##### MHFE: Password

Makes a password from the EFF list of 7,776 words, as
[`mhfe password`](https://github.com/hobby-eng/mhfe#mhfe-password) does, with the browser's
cryptographic generator in the MHFE worker or real dice, or of random characters, which this page
makes with the same browser generator.

Nothing is stored: write it down apart from the container. Choose dice words and how many, words
with a check word, which have a fixed length, or random characters with their
[length and kinds](#random-characters-length-and-kinds).

<a id="deriver-mhfe-password-kinds"></a>

###### Kinds of password

**Dice words** from the [EFF large wordlist](https://www.eff.org/dice) give about 64.6 bits for
five and are easy to type years later. **Words and a check word** add a sixth word computed from
five, which lets MHFE repair one mistyped word or restore one forgotten word typed as `?`; it adds
no strength and is as secret as the rest.

**Random characters** use the kinds of characters you tick, without look-alike characters unless
you allow them, at a length of at least 64 bits; this page makes them, and with letters and digits
only and look-alikes avoided it uses the alphabet of `mhfe password --chars`.

MHFE rates a password below about 50 bits as weak. More:
[`mhfe password`](https://github.com/hobby-eng/mhfe#mhfe-password).

<a id="deriver-mhfe-password-count"></a>

###### Number of words

1 to 32 dice words, 5 by default. A password with a check word always has five words and the check
word, so the field is hidden for it; random characters take their
[length and kinds](#random-characters-length-and-kinds) instead. A count rated weak brings a
warning with its bits.

<a id="deriver-mhfe-password-dice"></a>

###### Roll real dice

Ticked, dice replace the computer's generator entirely: for each word, roll five six-sided dice and
type the numbers from 1 to 6 (such as `41356`), separating the groups with spaces. Dice make words
only, not random characters. The computer's random generator is then not used at all: the page only
turns each group of five rolls into its word of the EFF list.

<a id="deriver-mhfe-password-make"></a>

###### Make a password

Makes a password of the chosen kind and count and shows it, concealed until shown, with its
strength; with a check word, the last word is the check word. Each press replaces the previous
password, shown at once if the previous one was shown, and nothing is stored or sent.

<a id="deriver-mhfe-selftest"></a>

##### MHFE: Self-test

Compares every part of MHFE in this browser with known answers, Argon2id at 1, 64 and 256 MiB with
both builds included, as [`mhfe self-test`](https://github.com/hobby-eng/mhfe#mhfe-self-test) does;
[the full self-test](https://github.com/hobby-eng/mhfe/blob/main/docs/BROWSER-PACKAGE.md#the-full-self-test)
lists the parts.

It takes a few seconds and up to 256 MiB, uses no secret and starts only on request. What a page
cannot check, such as locked memory, is listed as not available. Passing tests do not establish
cryptographic security.

<a id="deriver-mhfe-selftest-vectors"></a>

###### Also run the published vectors

Encrypts the suite 3 vector `zero-12` and recovers the suite 4 vector `same-length-zero-12` at the
full 2 GiB cost, about three minutes in fast mode and eight in slow mode. They catch faults that
show only at full size, and the report names the first round where the computation differed. Run
them before you fund a hidden wallet. The self-test without them takes seconds and up to 256 MiB.

<a id="deriver-mhfe-selftest-run"></a>

###### Run MHFE self-test

Lists each part as passed, a warning, not available in a browser, or FAILED; **Cancel** stops it.
After any failure, use neither this browser nor this computer for a real phrase: verify the
download, try another computer and report the failure. The page's [full self-test](#full-self-test)
runs the same check without the published vectors.

<a id="feature-mnemocode"></a>

#### MnemoCode

[MnemoCode](https://github.com/hobby-eng/mnemocode), a separate program by this project's author,
writes a BIP39 seed phrase as word numbers, Unicode codes, colours or a cross-stitch legend,
optionally masked with dates (Seedshift); its
[documentation](https://github.com/hobby-eng/mnemocode/blob/main/docs/README.md) explains the
formats, shares and searches.

The panel runs MnemoCode's WebAssembly, release 0.3.0, vendored byte for byte and checked against
its signed release ([MnemoCode source](../../../docs/MNEMOCODE_SOURCE.md)); the page adds no
network behaviour. Shares also need the `sskr` feature, cards and the heirs' sheet the
`mnemocode-cards` feature.

Both editions include the panel.

**⚠ Representations and date shifts are obfuscation, not encryption, and not authenticated: a backup can reveal the wallet. A wrong date can give another valid phrase without any error, so keep every date separately in exact `DD-MM-YYYY` form, with a fingerprint or address of the original wallet.**

<a id="deriver-mnemocode-encode"></a>

##### MnemoCode: Encode

Encode is one pipeline in seven stages: the seed phrase, the Seedshift, the form (five kinds of
codes or Embroidery), the split, the form's details (repair words, cards or the pattern's picture),
the extras (the masked phrase, the sheet for heirs) and last the dates, as MnemoCode asks them,
with one **Encode**.

Stage 5 also offers a QR code of the backup, ordinary or hidden in a decoy QR, and the result ends
with a check of the written copy. See MnemoCode's
[Encode](https://github.com/hobby-eng/mnemocode#1-encode).

<a id="deriver-mnemocode-source"></a>

###### BIP39 recovery phrase to encode

12, 15, 18, 21 or 24 English BIP39 words with a valid checksum, typed, imported from a text file or
QR image, or [linked from Generate & Derive](#linked-phrase-from-generate--derive). Show reveals
it. A BIP39 passphrase is not backed up.

<a id="deriver-mnemocode-mode"></a>

###### Transformation mode

**Direct** writes the phrase as it is, without dates. **MnemoCode Seedshift** shifts every word by
the dates and recalculates the checksum, giving a valid phrase of another wallet.
**Original Seedshift** shifts every whole word as the original program did; MnemoCode adds a
checksum-valid last word and shows the original one to remember.

Seedshift takes up to one date per three words. The "?" beside the field leads to MnemoCode's
README. See [Transformation modes](https://github.com/hobby-eng/mnemocode#transformation-modes).

<a id="deriver-mnemocode-representation"></a>

###### Representation

1 English BIP39 words, 2 BIP39 word numbers, 3 mapped Unicode code points, 4 colour Unicode code
points, or 5 `#RRGGBB` colours. Encode offers 1 and 2 only with Seedshift; 3 to 5 print as cards,
and 3 is shown as codes, never characters.

Encode also offers 6 **Embroidery**, a [cross-stitch pattern](#cross-stitch-pattern-pdf) whose
legend holds the phrase. Decode's **Auto-detect** reads a record's header, or accepts other input
only when exactly one representation gives a complete 12- to 24-word phrase.

See [Backup formats](https://github.com/hobby-eng/mnemocode#backup-formats).

<a id="deriver-mnemocode-repair-select"></a>

###### Add repair words? Do the codes end with repair words?

Encode can add 3 or 6 repair words to English words, word numbers or Unicode codes made with Direct
or MnemoCode Seedshift; the Original Seedshift, colours, shares, cards and patterns take none.
Decode, Re-encode and Forgotten's date search ask whether raw codes end with them; an MNC2 record
says so. They are as secret as the codes. See
[Repair words](https://github.com/hobby-eng/mnemocode#repair-words).

<a id="deriver-mnemocode-show-masked-words"></a>

###### Also show the masked phrase after Seedshift as English words

Off by default, for Seedshift. Ticked, the result also shows the masked phrase as English words,
beside one copy, the shares or a pattern alike: the valid phrase of a decoy wallet, which still
needs the dates. It is never written to a record or share file. Where the codes are English words
already, they are not shown twice. Keep the words apart from the dates.

<a id="deriver-mnemocode-dates"></a>

###### Seedshift dates

`DD-MM-YYYY` dates (`23-09-2026`), separated by spaces or new lines, in any order, up to one per
three words; Encode's split, cards, pattern and heirs' sheet reuse them. In Restore and Forgotten,
`?` marks what is forgotten: `?3-09-2026`, `15-?-2025`, `05|15-09-2026`, or `?` for a whole date.
No record or share stores them. Wrong dates give no error, only another valid phrase,
so keep them exactly.

<a id="deriver-mnemocode-encode-run"></a>

###### Encode and its result

The summary line above the button names what the choices make, such as
`Phrase → MnemoCode Seedshift → #RRGGBB colors → QR code → cards (PDF)`. **Encode** makes all of it
in one go, and the result comes in blocks, each with its title and its buttons on one row.

The first says `Backup made`, with the Seedshift, the form and the number of words, and saves a
backup without a split as one ZIP (`backup.zip`), with a line listing what it holds; the shares of
a split each get their own Save button.

**What to write down** shows the codes of the chosen form, hidden until **Show**, repair words
last; colours come with swatches labelled the same way as the codes, and the Original Seedshift
adds its word to remember.

**Copy** copies the codes as one line and **Save record** saves the MNC1 or MNC2 record, which
holds no dates. **Fingerprints** gives the original and the encoded
fingerprint (empty BIP39 passphrase).

Then come the masked phrase, if you asked for it, the QR code, if you chose one, and the check of
your written copy.

<a id="deriver-mnemocode-encode-fingerprints"></a>

###### Fingerprints of a new backup

The original fingerprint is that of your wallet: the BIP32 master key fingerprint of the seed
phrase with an empty BIP39 passphrase. The encoded one is that of the codes read as a phrase; with
Seedshift that is the masked phrase, a decoy that no wallet check matches.

Note the encoded one beside the written codes: Decode shows the fingerprint of the codes you type,
so a miscopied code shows at once. Neither reveals the phrase. Where the codes fail the BIP39
checksum, there is no encoded fingerprint.

<a id="deriver-mnemocode-backup-check"></a>

###### Check what you wrote down

Folded under the result. After a record or split, type the codes, record or shares again from
paper, not the screen, with the dates, and press **Check backup**. It says whether they restore
this phrase, without showing it, and names each code repair words put right,
a miswritten repair word too.

It checks the transcription, not the wallet. A split's shares are checked in the same way, as many
as restore the phrase.

<a id="deriver-mnemocode-split"></a>

###### Split into Shamir shares

Splits the phrase, with the mode and dates above, into standard [SSKR shares](#sskr-shares): 2 of
3, 2 of 4, 3 of 4, 3 of 5, 4 of 6, 5 of 7, or **Other**, any threshold from 2 to 16 shares. Without
Seedshift, other SSKR tools restore them too. With Seedshift the shares hold the masked phrase, so
they still need the dates. A build without the `sskr` feature has no split.

<a id="deriver-mnemocode-shamir-shares"></a>

###### How should each share be written? (Shamir shares)

Bytewords and Compact UR (`ur:sskr/…`) are the standard forms other SSKR tools read; word numbers,
Unicode codes, `#RRGGBB` colours and colour Unicode codes write a share as Encode writes a phrase,
for this page and MnemoCode.

With Seedshift the shares hold the masked phrase; none stores the mode, dates or BIP39 passphrase.
Each share shows the set identifier, thresholds and phrase length, so keep
shares private and apart.

See [Share formats](https://github.com/hobby-eng/mnemocode/blob/main/docs/SSKR.md#share-formats)
and [Shamir secret sharing](#shamir-secret-sharing).

<a id="deriver-mnemocode-split-extras"></a>

###### Show the original phrase, or the complete backup, beside the shares

"Also show the original wallet seed phrase before Seedshift" shows a copy needing no shares or
dates (only any BIP39 passphrase); "Also show the complete backup in the selected representation"
shows the masked backup that was split. Both are off by default and never in a share file; keep
them apart from the shares. With Direct the complete backup is the phrase
itself in that representation.

<a id="deriver-mnemocode-split-run"></a>

###### The shares of a split

With a share set chosen in **Shamir shares**, **Encode** makes the shares and checks that they
restore the phrase; **Show shares** reveals each with its number and contents. Each share has its
own Save button and its own text file (`share-1.txt`, `share-2.txt` …), so that the shares are
stored apart from the start, and the sheet for heirs, where it is asked for, is saved
on its own too.

Printed cards of shares are one file of every share's sheets, as MnemoCode draws them: keep that
file apart from the shares as well.

<a id="feature-mnemocode-cards"></a>

###### Printable cards (PDF, PNG or JPEG)

The `mnemocode-cards` feature has MnemoCode draw cards that look like design samples: the encoded
phrase in representation 3, 4 or 5, the shares of a split, or the shares that
[Forgotten](#repairing-shares) wrote again.

Card files keep the codes in XMP metadata, which Decode, Re-encode and Restore read; a photograph
or scan is not read. Builds without the feature lack card and heirs controls; MnemoCode's file
keeps its card module.

**⚠ The cards are not Shamir shares: every real card is needed, and without Seedshift anyone who knows MnemoCode reads the phrase from them.**
Print at actual size. See
[Cards and QR codes](https://github.com/hobby-eng/mnemocode#cards-and-qr-codes).

<a id="deriver-mnemocode-encode-qr"></a>

###### QR code of the backup

**No QR code**, an **Ordinary QR code**, or **Hidden in a decoy QR**, as MnemoCode's Encode asks
it. The QR code holds the codes as written, or one share each with a split; a cross-stitch pattern
has its legend's QR code instead.

A decoy QR shows ordinary scanners only the text you choose, a contact card, website, plain text,
Wi-Fi network, email, phone number or place, and this page and MnemoCode read
the codes hidden behind it.

That is camouflage, not encryption: see
[hidden QR records](https://github.com/hobby-eng/mnemocode/blob/main/docs/HIDDEN_QR.md). Cards
print the same choice on their sheets, but a hidden one there shows the contact printed on the
cards, as MnemoCode makes it, and separate business cards print none.

The result's **QR code** block shows each image hidden until **Show**, with **Save as PNG** while
shown; a backup's ZIP holds it as `qr-code.png`.

**Generate**, beside the decoy's kind, fills its fields with invented values, a new set on each
click: names and companies from fixed lists, `.example` addresses and phone numbers reserved for TV
and radio drama, as [Decoy (SeedQR)](#decoy-seedqr) describes. The lists ship with this tool, so
change at least one field.

<a id="deriver-mnemocode-card-source"></a>

###### Print as cards

Offered where the backup prints as cards: one copy in Unicode codes or colours, or shares written
in them. Choose PDF, PNG or JPEG, and **Encode** prints the backup it makes: one copy's codes, or
one sheet per share of the split, or with **One QR card for each share** each share as a QR code.
The cards' file goes into the backup's ZIP, or gets its own Save button beside the shares.

<a id="deriver-mnemocode-card-layout"></a>

###### File format, page size, orientation, template and title

PDF, PNG or JPEG; an A6, A5 or A4 collection sheet or separate 90 × 50 mm business cards;
landscape, portrait or the best fit; one of MnemoCode's 13 designs; and a sheet title, by default
the invented studio name. The "?" beside the file format says what the choice saves: one sheet, or
a numbered file for each card in one ZIP file. Separate cards print no QR code.

<a id="deriver-mnemocode-card-qr"></a>

###### QR code on sample cards

[Preview cards](#mnemocode-preview-cards) offers no QR code or an ordinary one in the cards, as
MnemoCode's preview does; it holds the sample's codes without the extra cards. Separate business
cards print none. Encode's cards have no list of their own: they print the QR code of
[Encode's QR choice](#qr-code-of-the-backup), and a hidden one there shows the
contact printed on the cards.

<a id="deriver-mnemocode-card-details"></a>

###### Print my own details, and the texts around the cards

Unticked, the cards show an invented person and company, kept until the phrase changes or the page
reloads. Ticked, you enter a name, company, role, email, phone, website, location and the printed
texts (studio name, slogan, subtitle, footer, code label). An empty field keeps the invented value;
`-` leaves the text off. The details are decoration: the printed codes are the recovery data.

<a id="deriver-mnemocode-stitch"></a>

###### Cross-stitch pattern (PDF)

Choose **6 · Embroidery** as Encode's Representation: its picture, fabric and size come before the
dates, and **Encode** makes a pattern in place of the codes. It hides the phrase, masked with the
dates or, with Direct, as it is, in the legend of a cross-stitch pattern made from your picture
(PNG, JPEG or WebP, up to 40 MiB and 60 megapixels); the legend does not say which.

Choose the fabric (Aida 11, 14, 16 or 18, or linen 28) and the size (a sheet from A6 to A2, or a
width), up to 800 stitches high; a flat picture of a few colours cannot hold a phrase. A share set
chosen in **Shamir shares** makes one pattern per share, 2 to 16.

The pattern is made in a worker, which **Cancel** stops. The result saves the PDF, the legend line
as text and as a QR code image (`cross-stitch-legend.png`, or `share-N-pattern.pdf` and
`share-N-qr.png` for each share). See
[Embroidery](https://github.com/hobby-eng/mnemocode#embroidery).

<a id="deriver-mnemocode-heirs"></a>

###### Instructions for heirs (PDF)

A sheet telling heirs how to restore the backup with this page: what they need, the steps and
wallet basics. It holds no codes, dates or fingerprint. Tick it and choose A5 (148 × 210 mm) or A6
(105 × 148 mm); it fills itself in from the choices above (one encoded copy, Shamir shares, a
pattern, or patterns of shares, the Seedshift, how many dates, the phrase's length, also of a
phrase linked from Generate & Derive), as its line under the size says, and
**Encode** makes it with the backup.

Keep it apart from the backup. See
[A guide for heirs](https://github.com/hobby-eng/mnemocode/blob/main/docs/HEIRS.md).

<a id="deriver-mnemocode-reencode"></a>

##### MnemoCode: Re-encode

Re-encode makes a new backup from an old one without typing the seed phrase: it restores the
original phrase, asks you to confirm it, and hands it to Encode. The old backup remains usable. See
MnemoCode's [Re-encode](https://github.com/hobby-eng/mnemocode#2-re-encode).

<a id="deriver-mnemocode-reencode-input"></a>

###### Old record or raw representation

A record names its mode and representation (an MNC2 record also its repair words); raw codes take
the old mode, representation, word count, repair words and dates below. Shares, one per line, are
first restored as in Restore; if several phrases result, choose one by fingerprint. Once its phrase
is confirmed, Encode takes it with the same options as a new backup.

<a id="deriver-mnemocode-files"></a>

###### From files or a folder

Decode, Re-encode and Restore read files or a folder as MnemoCode's Autodetect does: only .pdf,
.png, .jpg and .jpeg files, at most 1,024, up to 6 folders deep, 64 MiB each. The backups and share
sets found are listed, nothing secret, and the chosen one fills the tab. **Cancel** stops between
files. A file over 64 MiB is named and set aside.

<a id="deriver-mnemocode-word-count"></a>

###### How many words does the seed phrase have?

"Read every code typed", the default, reads all the codes. Cards end with random decoy codes: when
typing codes from cards, choose the phrase's word count to leave them out. Records, QR codes and
other files are read whole. Asked in Re-encode, Decode and Forgotten's date search. An MNC2 record
is refused where the count chosen differs from its own.

<a id="deriver-mnemocode-last-word"></a>

###### The last word Encode asked you to remember

Shown, concealed, for the Original Seedshift in Decode, Re-encode and Restore. With it the phrase
comes back exactly; without it, codes whose last word keeps the checksum give one or two phrases
with their fingerprints, and the wallet tells which. Codes of the original Seedshift program decode
exactly without it. Encode, Split and Embroidery name the word when they make
an Original Seedshift backup.

<a id="deriver-mnemocode-reencode-read"></a>

###### Read old backup

Reads the old backup and shows the restored phrase's original fingerprint; shares are restored in a
worker with progress and **Cancel**. A valid checksum is no confirmation: the next
step asks for one.

<a id="deriver-mnemocode-reencode-confirm"></a>

###### Confirm the old phrase

Tick **I recognise this seed phrase or its fingerprint** (fingerprint for an empty BIP39
passphrase), or open "Or compare the phrase with the wallet" and **Check the wallet** with a
fingerprint, address or key. Only then is **Continue with stages 2 to 7 in Encode** enabled; it
fills Encode without showing the phrase and opens it. A valid checksum alone confirms nothing:
wrong dates also give a valid phrase.

<a id="deriver-mnemocode-recognise-wallet"></a>

###### How can MnemoCode recognise the wallet?

Only the wallet tells which of several candidates is yours; Re-encode, Decode's code search,
Restore, share repair and Forgotten ask how to recognise it. Each check computes a candidate's
BIP39 seed (PBKDF2, 2,048 iterations), slowing a search.

- **Fingerprint**: the BIP32 master key fingerprint, eight hex digits such as `73c5da0a`; with
  Seedshift the original one, never the encoded one. Its 32 bits make it a filter, not proof: a
  wrong candidate passes about once in four billion.
- **Address**: it names its coin and is looked for on that coin's wallet paths, from the place
  below.
- **Another key of the wallet**: a master or account extended public key (xpub, ypub, zpub, tpub…),
  a compressed public key in hex, or a WIF private key.
- **It cannot**: every candidate is listed (in share repair, each fitting set with its
  fingerprint).

An address, public key or WIF identifies the wallet far more firmly. A WIF can spend the funds; it
stays in this offline page's search worker. The Dash Community Edition offers the fingerprint and a
Dash address only. See
[Exact local recovery checks](https://github.com/hobby-eng/mnemocode#exact-local-recovery-checks).

<a id="deriver-mnemocode-wallet-location"></a>

###### Account, branch, index and how many addresses

Where an address, public key or WIF is looked for: account and index (0 by default) and branch (0
receiving, 1 change, or another normal BIP32 branch). "Compare with how many addresses from this
place" takes 20 by default, at most 1,000 or the addresses left to the final index, for a wallet
that skipped addresses.

<a id="deriver-mnemocode-wallet-network"></a>

###### Network (MnemoCode)

Mainnet, the default, or Testnet for a test wallet, for an extended key, public key or WIF, which
may not name their network as an address does. It changes the addresses
compared, not the candidates.

<a id="deriver-mnemocode-wallet-passphrase"></a>

###### BIP39 passphrase, if the wallet has one

The wallet's BIP39 passphrase, on one line and at most 256 bytes, separate from the Seedshift
dates. A passphrase with a line break is refused, because Generate & Derive, where a found wallet
opens, takes it on one line. Every candidate check uses it, so a wallet with one
is never found without it.

A candidate list for the Discovery Scanner stores it. Leave it empty for a wallet without one. It
stays in this page and leaves it only inside such a list, which the Scanner opens.

<a id="deriver-mnemocode-decode"></a>

##### MnemoCode: Decode

Decode reads a record, raw codes, a QR image, a cross-stitch legend or its PDF, or card files back
into the seed phrase with the mode, representation and dates used. Repair words or a search fill
codes marked `?`; shares go to Restore. See MnemoCode's
[Decode](https://github.com/hobby-eng/mnemocode#3-decode).

<a id="deriver-mnemocode-decode-input"></a>

###### Record or raw representation

Paste a record or raw codes, or import a local QR image. A record names its mode and representation
(MNC2 also its repair words), never the dates; enter them below for Seedshift. Raw codes take the
choices below, and the line under the field names the form they most look like.

Type `?` for each unreadable code. It also reads a cross-stitch legend line, typed, from the
pattern's PDF or from its QR code, and a share's legend, which goes to Restore.

<a id="deriver-mnemocode-decode-input-kind"></a>

###### Share or encoded seed phrase?

Asked when Decode is pressed for marked text that could be either, as MnemoCode cannot tell from
the text, in the select **Are these the codes of a share?**. **A Shamir share** opens Restore with
it as the first share; **The encoded seed phrase** keeps it in Decode, which
searches its `?` codes.

Text that is certainly a share goes to Restore by itself, without the question, and so does a
share's QR image or a share pattern's legend.

<a id="deriver-mnemocode-decode-run"></a>

###### Restore phrase (Decode) and its result

**Restore phrase** shows the phrase concealed, its original fingerprint for an empty BIP39
passphrase (they do not reveal the phrase), the places repair words replaced or filled, and a
warning if the checksum fails. If the first codes already form a valid phrase, it notes that cards
end with decoys. Original Seedshift without the last word gives one or two phrases.

<a id="deriver-mnemocode-missing-codes"></a>

###### Codes that cannot be read

"How can MnemoCode tell the right codes?" offers the **encoded fingerprint** noted with the record,
checked before the dates are undone; the **wallet**, checked after, which also searches a `?` in a
date; or a list. Optional limits apply when a long search asks first; **Search**
and **Cancel** run it in a worker.

<a id="deriver-mnemocode-restore"></a>

##### MnemoCode: Restore

Restore combines Shamir shares from Split or another SSKR tool into the seed phrase and undoes any
Seedshift used before the split. Shares may be typed in mixed forms or read from QR images, cards,
patterns, files and folders, and damaged ones marked. It needs the `sskr` feature. See MnemoCode's
[Restore from shares](https://github.com/hobby-eng/mnemocode#5-restore-from-shares).

<a id="deriver-mnemocode-restore-mode"></a>

###### Was Seedshift used before it was split?

**No Seedshift** for standard shares; **MnemoCode Seedshift** asks for its dates,
**Original Seedshift** for its dates and the word to remember. Shares store neither, and with a
wrong answer they still combine, into another valid phrase, so **Restore phrase** waits until you
choose. Compare the restored phrase's original fingerprint with your wallet's.

<a id="deriver-mnemocode-restore-shares"></a>

###### Shamir shares (Restore)

Type at least the threshold of shares, one per line, in any form: Bytewords, `ur:sskr/…`, word
numbers, Unicode codes or colours; a duplicate counts once. Mark an unreadable element with a lone
`?`, or each unreadable digit of a colour or word Unicode code, as in `#B5?0??` or `4E?0`; colour
Unicode codes, word numbers and Bytewords take only whole-element marks. A share
from another set is named.

Marked shares are searched together, at most 2^40 (about a trillion) combinations; up to 12 hours
on this computer starts at once and can be stopped, longer only if you agree. Several fitting sets
each show a fingerprint. The help beside the field gives MnemoCode's measured repair times (Intel
Core i7-1260P). See
[Damaged shares](https://github.com/hobby-eng/mnemocode/blob/main/docs/SSKR.md#damaged-shares).

<a id="deriver-mnemocode-candidate-list"></a>

###### Save the candidates for the Discovery Scanner

The Deriver saves encrypted candidates as `candidates.age`. The plaintext file `candidates.mncl`
exposes the phrases to anyone who can read it. Without a wallet reference, Restore and Forgotten
can save the candidates for the
[Discovery Scanner](../../discovery-scanner/docs/HELP.md#seed-phrase-search) to
[import](../../discovery-scanner/docs/HELP.md#import-a-mnemocode-candidate-list) and check online,
encrypted to its one-time `age1…` key or with a passphrase of at least 12 characters (scrypt, work
factor 2^18, about 256 MiB and a few seconds), or under Advanced unencrypted
after a second confirmation.

**⚠ The file holds real seed phrases, your wallet's own if the recovery is right, with any BIP39 passphrase given. Keep an unencrypted list only on this offline computer and delete it after use.**

<a id="deriver-mnemocode-search-settings"></a>

###### Search limits

Optional limits, as MnemoCode's command line takes them: the combinations tried before asking and,
for a date search, the candidates shown and the progress interval. Left blank, a search asks first
above 12 hours; a smaller allowance asks sooner, still covering every combination.

Candidates shown changes only what is displayed: the wallet comparison and a candidate file still
cover the whole search. A restore or repair of shares also takes the
share combinations tried before asking.

<a id="deriver-mnemocode-restore-run"></a>

###### Restore phrase (Restore) and its result

A live line under the shares says how many of the shares their set needs are there, as MnemoCode
reads each share. Once complete shares of one set are enough, the Seedshift question is answered
and, for MnemoCode Seedshift, the dates are typed and left, the restore starts by itself.

**Restore phrase** starts it for the Original Seedshift, whose last word it asks for, and for
shares or dates marked with `?`, `*` or `|`. It combines the shares in a worker with progress,
elapsed time and **Cancel**, and shows the phrase concealed with its original fingerprint, the
repaired shares and, without a wallet reference, every fitting phrase.

Shares and dates giving no checksum-valid phrase are refused, naming the fields to check.

<a id="deriver-mnemocode-forgotten"></a>

##### MnemoCode: Forgotten

Forgotten searches, in the order of MnemoCode's recovery menu, for a word of the phrase, a code of
the encoded phrase, a digit of a Seedshift date or a code of a share, in a worker with progress and
Cancel. See MnemoCode's [Recovery](https://github.com/hobby-eng/mnemocode#6-recovery).

<a id="deriver-mnemocode-forgotten-kind"></a>

###### What is forgotten?

**A word of the seed phrase** searches forgotten or missing words;
**A code of the encoded seed phrase** opens Decode (**Open Decode**); **A digit of a date**
searches Seedshift dates of codes; **A code of a Shamir share** repairs marked shares, with the
`sskr` feature only. Each answer shows only the fields it needs, with its own "?"
where a field needs one.

<a id="deriver-mnemocode-forgotten-words"></a>

###### Forgotten words

Type the phrase with `?` for each forgotten word, `ab*` for one that began with ab, or `rich|rice`
for one of a few. If you do not know where a word is missing, choose "No" and type the rest: every
place and word is tried.

Only phrases with a valid [checksum](../../../docs/HELP.md#why-the-last-word-is-constrained) count:
about 128 for one forgotten word of 12, about 8 of 24, about 262,144 for two, and about 1,500 for
one missing word of 12 at an unknown place.

At most 16,777,216 (2^24) combinations are searched; known first letters narrow a larger search.
The checksum does not identify the wallet: [recognise it](#how-can-mnemocode-recognise-the-wallet)
or save the candidates.

<a id="deriver-mnemocode-forgotten-date"></a>

###### A digit of a date

Paste the record or codes, choose the Seedshift mode and, for raw codes, the representation, word
count and repair words, and mark the forgotten parts of the dates with `?` (see
[Seedshift dates](#seedshift-dates)).

Every date search needs a wallet reference, as wrong dates give valid phrases; none exceeds
2,147,483,648 attempts. A record names its own mode and representation; the selectors
are for raw codes.

<a id="deriver-mnemocode-repair-shares"></a>

###### Repairing shares

Type the shares with `?` for unreadable codes or digits, as in Restore. They come back whole, in
their own form or the one under "Write the shares as", without showing the phrase. Shares written
as Unicode codes or colors can be printed under the result: choose a file format in
**Print these shares as cards**, then the sheet and design, and press **Save cards**.

Several shares are saved as one ZIP with a folder for each, numbered as on the page. The cards hold
the repaired shares themselves, not a new split, so each belongs to the same set
as your other shares.

Below the threshold each share is repaired from its own checks, and one that fits several ways is
shown in each; several fitting sets each show their phrase's fingerprint, and none is chosen. A
share whose mark nothing settles is left out, not guessed.

For a Seedshift-masked phrase, give the mode and dates: the wallet is checked after unmasking, but
the repaired shares still hold the masked phrase. **Repair the shares** tries at most 2^40
combinations, asking first above 12 hours; **Cancel** stops it. See
[Checking and rewriting repaired shares](https://github.com/hobby-eng/mnemocode/blob/main/docs/SSKR.md#checking-and-rewriting-repaired-shares).

<a id="deriver-mnemocode-forgotten-search"></a>

###### Search (Forgotten) and its result

**Search** runs the word or date search with the wallet question and limits above, in a worker with
progress and **Cancel**, and lists the fitting candidates with fingerprints, or the wallet's match
with any dates found. Correct the written copy, then check the wallet.

<a id="deriver-mnemocode-preview"></a>

##### MnemoCode: Preview cards

Preview cards draws MnemoCode's card designs with a random sample phrase, so that you can compare
them before Encode prints your own. It never reads your seed phrase: each file gets a new sample
phrase, masked with fixed public dates, and what it saves is a sample, not a backup.

Choose the phrase's length (12 to 24 words), then the sheet and orientation, one design or
**Every design, on sheets**, the title, no QR code or an ordinary one in the cards, your own
details, and PDF, PNG or JPEG.

These settings work as they do for Encode's cards; every design needs a sheet size, since separate
business cards come in the business designs only. **Save preview** saves one file, or a ZIP of
images where there are several pages.

See MnemoCode's [Preview cards](https://github.com/hobby-eng/mnemocode#7-preview-cards).

<a id="deriver-mnemocode-table"></a>

##### MnemoCode: Word table

The Word table looks up the public mapping of each BIP39 word to its number, 1 to 2,048, and the
Unicode code of representation 3, and exports dictionaries and MnemoCode's English manual recovery
guide for use without MnemoCode. See MnemoCode's
[Word lookup](https://github.com/hobby-eng/mnemocode#8-word-lookup).

<a id="deriver-mnemocode-table-lookup"></a>

###### Look up (Word table)

Choose a word (abandon), a word number from 1 to 2,048 or a four-digit hexadecimal Unicode code
(`5BF6`), type it and press **Look up**: the row shows the number, the English word and the code. A
lookup reveals nothing of your phrase. The table is public: every BIP39 word with its number and
the character MnemoCode's Unicode form writes for it.

<a id="deriver-mnemocode-table-export"></a>

###### Public dictionary export

**Save selected dictionary** saves the original tab-separated table (English words and Unicode
codes) or a numbered MnemoCode dictionary as text; **Save manual recovery guide** saves MnemoCode's
[recovery guide](https://github.com/hobby-eng/mnemocode/blob/main/docs/MANUAL_RECOVERY.md);
**Save full recovery set (.zip)** saves all of them in one ZIP file.

They hold only public reference material for a recovery without this page; keep your dates and any
BIP39 passphrase apart from them.

<a id="deriver-mnemocode-self-test"></a>

##### MnemoCode: Self-test

Checks this copy of MnemoCode before you trust it with a seed phrase: word lists, published vectors
in every form, round trips, dates, candidate lists (MNCL, age and scrypt) and the backup check,
with shares and cards where the build has them. It uses only public test data, runs only on
**Run the self-test**, and lists each part. The page's full self-test runs these checks too.

<a id="feature-seedqr"></a>

#### SeedQR

The SeedQR panel converts an English BIP39 phrase into the QR payload of
[SeedSigner's SeedQR](https://github.com/SeedSigner/seedsigner/blob/dev/docs/seed_qr/README.md) and
back, so that an air-gapped signing device can read the phrase from paper with its camera.

Standard SeedQR writes each word's index in the English list as four digits (`abandon` is `0000`)
in numeric mode, 48 digits for 12 words and 96 for 24. CompactSeedQR stores the entropy without the
checksum (16 bytes for 12 words, 32 for 24) in byte mode. Codes use error-correction level L;
nothing is stored.

The page draws codes with [uqr](https://github.com/unjs/uqr) and reads QR images with
[paulmillr/qr](https://github.com/paulmillr/qr).

A QR reads in one step, completely or not at all, which avoids typing errors and keypad entry. It
is a transcription, not a protection: no encryption, passphrase or split. Phone cameras decode the
Standard form into digits that map to words with the public list, so whoever sees or photographs
the QR has the wallet; do not photograph, upload or print it on a networked printer,
or show it near cameras.

When no single sheet should hold the wallet, use a [split](#shamir-secret-sharing) or an encrypted
form such as [MHFE](#mhfe-encrypted-backup) or Seed Envelope.

SeedSigner's specification documents 12 and 24 words only (Standard 25×25 and 29×29 modules,
Compact 21×21 and 25×25). This tool also writes 15, 18 and 21 words (60 to 84 digits, or 20, 24 and
28 bytes), which a device may refuse, or misread as a compact payload of unexpected length.

SeedQR has no field for a language. Level L restores only about 7 % of damaged modules, so printed
digits or written words are the fallback for a creased or faded print.

<a id="deriver-seedqr-source"></a>

##### BIP39 recovery phrase (SeedQR)

The English BIP39 phrase to encode, 12, 15, 18, 21 or 24 words, or a
[linked phrase](#linked-phrase-from-generate--derive). Its checksum is checked first. The BIP39
passphrase is never part of a SeedQR.

<a id="deriver-seedqr-qr-form"></a>

##### QR form (SeedQR)

"Ordinary SeedQR" makes a normal SeedQR. "Hidden in a decoy QR", only in builds with
[MnemoCode](#mnemocode), keeps a Standard SeedQR as the hidden record of a MnemoCode
QR showing a decoy.

Scanners and wallets such as SeedSigner see the decoy; this Deriver, or MnemoCode's `qr-open` and
then SeedQR decoding, reads the record. It is camouflage, not encryption: anyone who knows the
format reads the phrase, so protect it first, for example by encoding the container phrase of an
MHFE backup instead of the seed phrase.

Put nothing private in the decoy, and print the saved PNG at actual size.

<a id="deriver-seedqr-format"></a>

##### SeedQR format

"Standard SeedQR · numeric" (four digits per word) and "CompactSeedQR · binary" (the entropy bytes)
restore the same phrase. Standard is easier to check by eye but needs a larger QR; some readers
handle Compact's raw bytes badly. Only Standard can be hidden in a decoy, so Compact is disabled
for that form.

<a id="deriver-seedqr-decoy"></a>

##### Decoy (SeedQR)

The visible text of a hidden SeedQR: contact card, website, plain text, Wi-Fi network, email, phone
number or location, each with its fields. Decoy and record must fit one QR code (at most 2,324
bytes at version 40-M).

A hidden SeedQR is camouflage, not encryption: a raw-codeword tool can detect its padding, and
anyone who knows the public format reads the record and so has the phrase. Protect the phrase
first, for example by hiding the container phrase of an MHFE backup instead of the seed phrase.

Only this Deriver, or MnemoCode's qr-open followed by SeedQR decoding, reads the record; SeedSigner
and other wallets show the decoy or reject the code, and some scanners reject the nonstandard
padding. Only Standard SeedQR can be hidden, because CompactSeedQR is raw bytes rather than text.

Put nothing private in the decoy, and print the saved PNG at actual size: a QR rebuilt from the
visible text loses the record.

**Generate**, beside the decoy's kind, fills every field of that kind with invented values and
replaces what was there; each click draws a new set. A contact gets a whole name, a company and a
job title that suits it, from the invented identities that MnemoCode prints on its business cards.

Websites and email addresses end in `.example`, which RFC 2606 reserves for examples, so no real
company can own them. Phone numbers come from the ranges that the UK regulator Ofcom keeps for TV
and radio drama: London 020 7946 0000 to 0999 and mobile 07700 900000 to 900999.

A plain text is a short everyday note. A Wi-Fi network has a home or router-style name and a
password like a router sticker's, or is an open network without one; WEP, which
phones warn about, is never drawn.

A location is a well-known landmark, such as the Eiffel Tower or the Sydney Opera House, at the
coordinates of its Wikipedia article. The lists ship with this open-source tool, so anyone can
check a decoy against them, and anyone who knows the `.example` ending or the drama ranges can tell
that such an address or number is invented.

Change at least one field to make the decoy harder to recognise.

<a id="deriver-seedqr-create"></a>

<a id="deriver-seedqr-show-payload"></a>

<a id="deriver-seedqr-create-result"></a>

##### Create SeedQR

Makes the SeedQR of the current phrase in the chosen form and format: a card "Standard SeedQR" or
"CompactSeedQR" with the payload (the digits, or the bytes in hexadecimal) and its QR code, or for
a hidden SeedQR the decoy QR with its decoy, hidden record, the PNG itself and "Save the decoy QR
as PNG", since only that exact image carries the record.

The result starts concealed, its QR code hidden; "Show payload" or "Hide payload" toggles the
payload and the image together. **Save as PNG** appears beside them while an ordinary SeedQR is
shown, and saves its QR code. Errors, such as an invalid checksum, appear here instead.

<a id="deriver-seedqr-restore-format"></a>

<a id="deriver-seedqr-payload"></a>

##### Decoded QR payload and format

The payload is 48, 60, 72, 84 or 96 digits, read as "Standard SeedQR · numeric digits", or 16, 20,
24, 28 or 32 bytes of entropy in hexadecimal, read as "CompactSeedQR · hexadecimal bytes".

Paste it from a QR reader or import an image, which sets the format itself: a QR whose whole text
is the digits is read as Standard, whichever segments carry them, and 16 to 32 raw entropy bytes
are read as Compact only when they are the whole content of the QR.

A QR that mixes raw bytes with other data and holds no Standard SeedQR is refused: "This QR code
holds no SeedQR: it mixes raw bytes with other data." A hidden SeedQR's PNG is read by its hidden
record, not the decoy.

<a id="deriver-seedqr-restore"></a>

<a id="deriver-seedqr-restore-result"></a>

##### Restore phrase (SeedQR)

Decodes the payload in the chosen format and checks the BIP39 checksum of the resulting words. An
index above 2047, a wrong length or a bad checksum is refused with the reason; otherwise the
[restored phrase](#restored-phrase) appears, removed again when the payload or format changes.

<a id="method-shamir"></a>

#### Shamir secret sharing

[Shamir's secret sharing](https://dl.acm.org/doi/10.1145/359168.359176) (Adi Shamir, 1979) splits a
secret into n shares so that any k of them rebuild it and fewer than k say nothing about it: the
"k-of-n" threshold.

The secret is the constant term of a random polynomial of degree k − 1 and each share a point on
it; k points fix the polynomial, while fewer fit every possible secret equally well. SLIP-39 and
SSKR compute byte by byte in GF(256), Codex32 character by character in GF(32), the field of its
32-character alphabet, which makes hand computation possible.

Each share still shows its metadata: the set identifier (15 bits in SLIP-39, 16 bits in SSKR, four
characters in Codex32), the threshold and, in SLIP-39 and SSKR, the group structure with the
share's group and index, and the secret's length, which tells a 12-word phrase from a 24-word one.

A finder learns that it belongs to a wallet backup and how many more shares to look for, so keep
shares as private as the phrase.

Splitting the words by hand is dangerous. Three cards of 8 words from a 12-word phrase, any two
covering all 12, leave 4 words unknown per card: 2,048^4 = 2^44 combinations, about 2^40 after the
BIP39 checksum, within reach of a determined attacker with a few graphics cards.

Halves of a 24-word phrase leave 12 words to guess, out of reach, but then losing one card loses
the wallet. Shamir shares avoid both problems.

Shamir sharing does not encrypt: any k shares give the secret to whoever holds them, and the
computers that make and restore the shares see it whole, so both should be offline and trusted.

SLIP-39 and SSKR shares carry a digest that detects a wrong combination when the threshold is 2 or
more, but nothing proves a share genuine before restore, so rehearse a restore
and compare the fingerprint.

[SLIP-39](#slip-39-shares), [SSKR](#sskr-shares), [Codex32](#codex32-shares), the SSKR permit of
[Seed Envelope](#gordian-seed-envelope) and the shares of [MnemoCode](#mnemocode) use Shamir
sharing, and shares of different schemes cannot be combined.

<a id="feature-slip39"></a>

#### SLIP-39 shares

The SLIP-39 panel splits the entropy of a BIP39 phrase into
[SLIP-39](../../../docs/HELP.md#slip-39-shamirs-secret-sharing-for-mnemonic-codes) word shares with
a threshold: in a 2-of-3 set any two shares restore the phrase and one alone gives nothing.

A 3-word RS1024 checksum in each share catches miscopied words. The entropy, 16 to 32 bytes, is the
master secret; SLIP-39 refuses less than 128 bits and an odd number of bytes,
which every BIP39 length passes.

Encode makes one group (group threshold 1) of at most 16 shares with a random 15-bit identifier and
iteration exponent 1, which is 20,000 PBKDF2 iterations in all (5,000 per round); Decode also reads
multi-group sets made by other software.

Nothing is stored, and the entropy buffers are overwritten after use as far as JavaScript allows.
The code is Trezor's reference
[python-shamir-mnemonic](https://github.com/trezor/python-shamir-mnemonic), ported
to the browser by this project.

A k-of-n set gives nothing to someone holding fewer than k shares and survives the loss of up to n
− k shares. With the default 2-of-3, one stolen share gives nothing and one lost share costs
nothing; a 2-of-2 set is lost with either share, and a 1-of-1 set is its one share.

In a set of several groups, made by other software, each group follows its own threshold and the
set needs its group threshold of complete groups. A quorum in the wrong hands gives the phrase,
unless the set was made with a SLIP-39 passphrase that the finder does not know.

That passphrase cannot be verified: a wrong or missing one restores another valid-looking phrase
without an error, so compare the fingerprint. Sets do not combine even for the same phrase, and the
BIP39 passphrase is not included.

**⚠ This panel and a Trezor read the same shares as different wallets. Restore this panel's shares with this tool and use the phrase; restore a wallet created on a Trezor with the Trezor's own recovery.**

The panel turns the master secret back into BIP39 words, whose seed comes from PBKDF2 over the
words and the BIP39 passphrase. A Trezor uses the decrypted master secret directly as its BIP32
seed (SLIP-39: a wallet "MUST use the BIP-0032 master seed as the SLIP-0039 master secret"), so
these shares open a different, empty wallet there, and Trezor shares restore here to a valid phrase
that does not open the Trezor wallet.

A Trezor applies its device passphrase as the SLIP-39 passphrase. Any SLIP-39 reader accepts the
shares, but only a tool that also treats the master secret as BIP39 entropy gets the phrase back.

SLIP-39 itself calls BIP-39 and SLIP-39 incompatible; this mapping is deliberate, so that an
existing BIP39 wallet can be split. For several groups, use [SSKR](#sskr-shares) or
[MnemoCode](#mnemocode).

<a id="deriver-slip39-source"></a>

##### BIP39 recovery phrase (SLIP-39)

The English BIP39 phrase whose entropy is split, 12 to 24 words, or a
[linked phrase](#linked-phrase-from-generate--derive). The wallet's BIP39 passphrase is not part of
the shares and must be kept separately.

<a id="deriver-slip39-threshold"></a>

<a id="deriver-slip39-count"></a>

##### Shares required and created (SLIP-39)

"Shares required" runs from 1 to 16 (default 2) and "Shares created" from the threshold up to 16
(default 3). Any threshold-many shares restore the phrase; fewer reveal nothing about it beyond the
metadata. SLIP-39 allows a threshold of 1 only with exactly one share; for copies of a single
share, make one share and copy it. Keep the shares in different places.

<a id="deriver-slip39-create-passphrase"></a>

##### SLIP-39 passphrase (Encode)

An optional passphrase, unrelated to the BIP39 passphrase, that encrypts the master secret before
the split; printable ASCII only (code points 32 to 126). Without it a restore silently gives
another phrase, so record it as carefully as the shares.

<a id="deriver-slip39-format"></a>

##### SLIP-39 format

"Current SLIP-39 · extendable" (recommended) keeps the identifier out of the encryption, so more
share sets of the same secret and passphrase can be made later. "Legacy SLIP-39 · non-extendable"
salts with the identifier, for older software without the extendable flag. Both restore here.

<a id="deriver-slip39-create"></a>

<a id="deriver-slip39-show-shares"></a>

<a id="deriver-slip39-create-result"></a>

##### Create shares (SLIP-39)

Splits the phrase and shows "t-of-n SLIP-39 shares created. Store the shares separately." above one
concealed [card](#created-shares-and-records) per share ("Share 1", "Share 2" …), each 20 words for
16 bytes of entropy or 33 for 32 bytes, and "Copy all". "Show shares" or "Hide shares" toggles
them, with their QR codes; Copy and Save PNG work only while they are visible.

Each run draws new random values, so never mix shares of two runs. Errors, such as a threshold
above the count, appear here instead.

<a id="deriver-slip39-shares"></a>

##### SLIP-39 shares (Decode)

One complete share per line, any order, one group or several. Shares of another set are refused:
one with another identifier, and any extra share or complete group that does not fit the others,
which catches two sets that happen to share an identifier.

A group with fewer shares than its threshold takes no part in the restore, so it is not checked
against the others. A warning above the passphrase says that Trezor-made shares give a phrase here
that does not open the Trezor wallet.

<a id="deriver-slip39-restore-passphrase"></a>

##### SLIP-39 passphrase (Decode)

The SLIP-39 passphrase used when the shares were made, printable ASCII only; leave it empty if none
was used. A wrong one is not detected and restores another valid phrase, so compare the result's
fingerprint with your wallet. No error is shown either way, so a phrase on screen does not prove
that the passphrase was right. Letter case and spaces count, exactly as they were
typed when the shares were made.

<a id="deriver-slip39-restore"></a>

<a id="deriver-slip39-restore-cancel"></a>

<a id="deriver-slip39-restore-result"></a>

##### Restore phrase and Cancel (SLIP-39)

If the shares ask for more PBKDF2 work than a default backup, the button shows the hash iterations
and becomes "Restore anyway". The restore runs in a worker under the line "Restoring SLIP-39
shares…"; Cancel terminates the worker, restores nothing and frees the
long-operation slot for other operations.

A 4-byte share digest catches a wrong combination of shares, not a wrong passphrase. The result is
the [restored phrase](#restored-phrase) or the reason the shares were refused.

<a id="feature-sskr"></a>

#### SSKR shares

The SSKR panel (tab "Shamir shares (SSKR)") splits the entropy of a BIP39 phrase into Blockchain
Commons SSKR shares (Sharded Secret Key Reconstruction,
[BCR-2020-011](https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md))
in one or more groups, with a threshold of shares inside each group and a
threshold of groups across them.

[MnemoCode](#mnemocode)'s WebAssembly makes and reads the shares with Blockchain Commons
[bc-sskr-rust](https://github.com/BlockchainCommons/bc-sskr-rust), with randomness from the
browser's `crypto.getRandomValues`.

Each share holds a 5-byte header (a 16-bit set identifier, the group threshold, count and index,
the member threshold and index) and a value as long as the secret.

Groups add structure against loss or theft: with two groups required, group 1 "2 of 3" held by
family and group 2 "3 of 5" by friends, no circle restores the wallet alone and each can lose some
shares. SSKR does not encrypt.

BCR-2020-011 drops SLIP-39's passphrase on purpose and leaves encryption to a higher layer, so any
quorum gives the phrase, and every share shows its thresholds and the secret's length. The BIP39
passphrase is not included; [Seed Envelope](#gordian-seed-envelope) with an
SSKR permit protects both.

Too few completed groups lose the secret, and shares of two splits do not combine, because their
identifiers differ. A Bytewords share with a miscopied word fails its checksum rather than giving a
wrong result, and MnemoCode's [share repair](#repairing-shares) (the Forgotten tab)
can search for a missing word.

The secret is the BIP39 entropy, as BCR-2020-011 intends, so Blockchain Commons tools such as
[seedtool-cli](https://github.com/BlockchainCommons/seedtool-cli-rust) restore the same phrase,
though this tool's tests do not include shares made by seedtool.

SSKR is not compatible with SLIP-39, although its header follows SLIP-39's layout.

<a id="deriver-sskr-source"></a>

##### BIP39 recovery phrase (SSKR)

The English BIP39 phrase whose entropy is split, or a
[linked phrase](#linked-phrase-from-generate--derive). Only the entropy goes into the shares; the
wallet's BIP39 passphrase must be kept separately.

<a id="deriver-sskr-encoding"></a>

##### Share encoding (SSKR)

"Compact UR · best for QR" writes each share as a short `ur:sskr/…` string. "Bytewords · full
words" writes the same standard share as four-letter Bytewords with a CRC-32 checksum, easier to
copy by hand. Decode reads both, mixed. Both carry the same standard SSKR share data, so the choice
affects only how a share is written down or scanned: Compact UR for QR codes, Bytewords for paper.

<a id="deriver-sskr-group-threshold"></a>

<a id="deriver-sskr-groups"></a>

##### Groups required and share groups (SSKR)

"Groups required" counts the completed groups that restore the secret, from 1 (any one) to the
number of groups (all), at most 16. The table has one row per group with "Shares required" (member
threshold) and "Shares created" (member count), each 1 to 16, and Remove; "Add group" adds a 2-of-3
group, and one such group is the default. A threshold of 1 needs exactly one share.

<a id="deriver-threshold-groups"></a>

##### How SSKR groups work

SSKR has two levels of thresholds. A group, a separate set of shares, is completed when its own
"Shares required" of its "Shares created" are present; the secret is restored when the completed
groups reach "Groups required" (in Seed Envelope, "SSKR groups required").

Shares of different groups cannot fill one group's threshold, and a group needs at least 2 shares
unless it has only one. The SSKR panel and Seed Envelope share this editor; in Seed Envelope the
groups protect the content key, so the records restore the envelope, not the phrase directly.

<a id="deriver-sskr-create"></a>

<a id="deriver-sskr-show-shares"></a>

<a id="deriver-sskr-create-result"></a>

##### Create shares (SSKR)

Checks the groups and splits the phrase, group by group, in the chosen encoding into concealed
[cards](#created-shares-and-records) numbered across all groups, with Copy, QR and "Copy all".
"Show shares" or "Hide shares" toggles them; a Compact UR share fits a QR code well.

Each run uses new random values, so shares of two runs do not combine. Errors appear here instead,
for example a group threshold above the number of groups, or a group of several shares
of which one is enough.

A group threshold of 1 is allowed, as in the default of one 2-of-3 group: it says that one complete
group restores the phrase, and that group still needs two of its shares.

<a id="deriver-sskr-shares"></a>

##### SSKR shares (Decode)

One share per line, in Compact UR, Bytewords or any other form MnemoCode writes, mixed, or imported
from `ur:sskr` QR codes. Input is limited to MnemoCode's input size; the largest set, 16 groups of
16 shares in Bytewords, is 58,879 characters. Each line is read on its own, so a set may mix shares
written in different forms.

<a id="deriver-sskr-restore"></a>

<a id="deriver-sskr-restore-result"></a>

##### Restore phrase (SSKR)

Combines the shares in MnemoCode's WebAssembly into the [restored phrase](#restored-phrase). If not
every share confirms the phrase, or no digest does, MnemoCode's warning appears under it. Too few
shares, shares of different sets or damaged shares are refused with MnemoCode's reason.

<a id="deriver-clear-all"></a>
<a id="deriver-clear-tab"></a>

### Clear and Clear all

**Clear all** in the top bar empties the whole page, in both modes and every tab, and leaves it as
a fresh load shows it, except for the colour theme, the Simple or Advanced view of results, the
mode and tab that are open, and the full self-test of the release passport.

**Clear tab**, at the right end of a tab's heading line, does the same for that tab alone, and
leaves the other tabs as they are: Generate & Derive, or one panel of Recover & Back Up, MHFE and
MnemoCode with all of their operation tabs. Neither asks for confirmation.

The other tools follow the same rule, and a line of their own says what was cleared. The Inspector
has **Clear tab** in the heading of each tab, which puts the tab's fields back, Coin and Network
included, and in BIP38 keys clears Encrypt and Decrypt together, and **Clear all** in its top bar.

The Viewer and the Scanner have no tabs to clear one by one: their **Clear all** is in the top bar,
and it keeps the coin and the scan settings chosen.

Clearing puts every field back to the value it starts with and removes the results, the files and
QR images read, the passwords Generate made and every secret shown with Show. It stops the work
that runs there: a derivation, a Wallet Matcher search, an MHFE Argon2 run or
search, a MnemoCode search.

MHFE's Self-test tab stops its run too and drops its report, but a wrong answer stays shown. The
full self-test of the release passport belongs to no tab: Clear all leaves it running
and keeps its result.

A phrase linked into a panel from Generate & Derive is unlinked, as "Enter another phrase" does;
the Clear of Generate & Derive leaves those links in place, but they can no longer be read and ask
for the source again. Generate & Derive goes back to the coin and derivation
settings it opens with.

The mode and tab you are in stay open, and a line under the mode tabs says what was cleared. The
browser cannot guarantee that the strings are erased from its memory, so close the
page when you are done.

<a id="deriver-theme-switch"></a>

### Colour theme switch

Three buttons in the top bar, Default, Dark and Light, set the page's colours. Every page opens
with the Default theme, whatever the system prefers, and keeps it until a button is pressed. The
choice lasts until the page is closed, and nothing is stored. The other tools have the same switch.

### Desktop version

`Wallet_Key_Derivation_Tool_Desktop-<platform>`
(`Dash_Community_Key_Derivation_Tool_Desktop-<platform>` in the Dash Community Edition) is the
whole Deriver in a small program. It checks the SHA-256 of the page it carries, serves that page to
this computer only, at an address such as `http://127.0.0.1:43827/`, and opens it in your browser.

Served this way, the page may run MHFE's four Argon2 lanes at once: the passport's
[MHFE fast mode](#derivation-runtime-and-mhfe-fast-mode) reads "Active", and a recovery takes about
1 to 2 minutes instead of 4 to 7.

On Linux, from the folder that holds it:

```bash
./Wallet_Key_Derivation_Tool_Desktop-linux-x86_64
```

Keep its window open while you use the page. Ctrl+C or closing the window stops it; close the
browser tab as well. With `--no-browser` it opens no browser and prints the address
for you to open.

When your browser is already open, Chrome or Chromium hands the address to the open window, and the
process it started for that ends at once. On its way out that process may print lines such as:

```text
Opening in existing browser session.
ERROR:content/zygote/zygote_linux.cc:662] write: Broken pipe (32)
ERROR:content/zygote/zygote_main_linux.cc:197] Failed sending zygote boot message: Broken pipe (32)
```

They come from the browser, not from the tool, and are harmless: its helper process lost its
parent, which had already passed the page to your open window. The page opens in a new tab as
usual. `--no-browser` avoids them.

<a id="feature-derive"></a>

### Generate & Derive

The main panel takes an English BIP39 recovery phrase, typed or generated, and an optional BIP39
passphrase, and derives keys and addresses for the chosen coin, derivation type,
account and index range.

Its steps are numbered 01 (phrase and passphrase), 02 (protocol and derivation settings) and 03
(results and exports). Between 01 and 02, the optional [Child seeds](#bip85-child-seeds) block
derives BIP85 children of the phrase without taking the place of 02 and 03.

Everything runs in the page and its Web Workers, which send and store nothing. The browser cannot
guarantee that its memory is erased, and a compromised browser or operating system can read what
you type, so use an offline, trusted computer and test with an empty wallet first.

Generation, derivation and address search stay disabled until the startup
[self-test](#self-test-badge) passes. The Dash Community Edition offers Dash only,
without TON or Silent Payments.

<a id="deriver-recovery-phrase"></a>

#### BIP39 recovery phrase

12, 15, 18, 21 or 24 English BIP39 words separated by spaces. The page checks each word against the
2,048-word list and the checksum, suggests nearby words for an unknown one, and derives a complete,
valid phrase at once.

The text is hidden by default and whenever the window loses focus or the tab is hidden, which
guards only against someone looking at the screen. See
[The recovery phrase](../../../docs/HELP.md#the-recovery-phrase).

<a id="deriver-show-phrase"></a>

#### Show phrase

Reveals the phrase and everything drawn from it: the chosen word fields, the Seed Diagnostic's
words, indexes and entropy, and the master fingerprint. Press it again to hide them; losing window
focus or hiding the tab hides them too. Copy works only while the phrase is shown.

<a id="deriver-word-count"></a>

#### Word count

The line under the field counts the words, such as "12 words", and stays visible while they are
hidden. A count other than 12, 15, 18, 21 or 24 is not a BIP39 phrase.

<a id="deriver-generate-buttons"></a>

#### Generate buttons

Each draws a new random phrase of that length with `crypto.getRandomValues()` into the phrase
field. A new phrase is a new wallet, so an ordinary draw empties the passphrase field and says so;
only the [MHFE wallet check](#generate-with-the-mhfe-wallet-check) keeps the passphrase.

With that check or the [Telegram phrase](#generate-a-phrase-the-telegram-wallet-accepts) ticked,
only Generate 24 words is enabled. Write the phrase down and check your copy against the screen
before you fund the wallet.

<a id="deriver-copy-phrase"></a>

#### Copy recovery phrase

Copies the phrase, only while it is shown. The page cannot take it back: clipboard history,
clipboard managers and synchronised clipboards may keep it. Writing the phrase down
by hand is safer.

<a id="deriver-recovery-source-menu"></a>

#### Use in Recover & Back Up

Passes the phrase and its passphrase to a Recover & Back Up panel of the build (Wallet Matcher,
SeedQR, MHFE, SLIP-39, SSKR, Seed Envelope, Codex32, MnemoCode) as an in-memory reference that
expires when the phrase changes; see
[Linked phrase from Generate & Derive](#linked-phrase-from-generate--derive). Only a checksum-valid
phrase is offered, and a build without such panels has no menu.

<a id="deriver-generation-progress"></a>

#### Generation progress and Stop

The line under the buttons states what a draw looks for and its average number of tries, then
counts tries and time and, once the speed is known, the average time at that speed, an estimate
rather than a countdown; at the end, the tries needed. Stop ends a draw without taking a phrase, as
do Clear and any change to the options, chosen words, phrase or passphrase. A failed draw is
reported in red below.

<a id="deriver-wallet-check"></a>

#### Generate with the MHFE wallet check

Draws a new 24-word phrase that carries a recovery check for [MHFE](#mhfe-encrypted-backup), the
optional profile `MHFE-WALLET-CHECK-SEED-1` of the
[MHFE specification](https://github.com/hobby-eng/mhfe-spec/blob/main/README.md#optional-source-profile-a-recovery-check-for-new-24-word-phrases);
the container itself is unchanged.

A phrase passes when the SHA-256 digest of its BIP39 seed, made with the passphrase in the field,
under that domain tag begins with 16 zero bits, as one phrase in 2^16 = 65,536 does. The page
checks the profile's test vector first and refuses a random source that repeats its bytes; MHFE's
wallet module checks the result again.

The passphrase must be non-empty and at most 8,192 bytes of UTF-8. Without a secret passphrase,
anyone who sees the phrase, or the phrase an MHFE password guess recovers, could test it; with one,
someone holding the container must search MHFE password and passphrase as pairs.

Theorem 5 of the specification proves this when every word comes from the draw, the secrets are
independent, all funds stay under the passphrase and the wallet without it stays unused. The page
warns when MHFE rates the passphrase weak.

The check takes 16 of the 256 random bits. Tries follow a geometric distribution: 1 search in 20
takes more than about three times the average, which the Deriver's README puts at about 1 minute in
Chromium and 1.5 in Firefox on two threads; the [outlook line](#generation-outlook) gives this
computer's estimate.

A worker gives up after 2^22 draws, or 2^30 with the Telegram condition, 64 times the average,
which a working generator reaches with odds of about e^-64; the page then says "No phrase passed
the wallet check in time. Generate again."

A wrong password or passphrase still passes about once in 65,536, so compare a known address or the
master fingerprint too. A passing phrase also shows how it was drawn: MHFE's deniability results
cover uniformly random phrases only, and a decoy opened by another password fails the check about
65,535 times in 65,536 with the real passphrase.

Use the option for a new wallet under MHFE whose strong, independent passphrase holds all funds;
never with a decoy, without a passphrase, or with the
[Telegram option](#why-not-the-telegram-phrase-with-the-wallet-check). It is
absent from builds without MHFE.

See [The wallet check and its proof](../SECURITY.md#the-wallet-check-and-its-proof).

<a id="deriver-draw-threads"></a>

#### Threads

How many workers draw for the MHFE wallet check, from 1 to what the browser reports, locked during
a draw. The default two use the browser's WebCrypto and were fastest on the test laptop; more
threads compute in JavaScript, help only with power to spare, and always add heat.

One thread follows the specification's sequential procedure exactly; with several, the first worker
to find a phrase wins, which the specification covers only approximately
(see the Deriver's SECURITY.md).

<a id="deriver-ton-phrase"></a>

<a id="deriver-ton-phrase-note"></a>

#### Generate a phrase the Telegram wallet accepts

Draws a BIP39 phrase that also passes the check of a
[TON phrase](../../../docs/HELP.md#ton-phrase-ton-crypto), the 24-word phrase without BIP39's
checksum that the Telegram wallet and TON's own wallets keep, so it is valid for both.

About one phrase in 256 passes, and a check costs a 256th of the key's work, so the draw is quick.
It draws 24 words only and combines with a chosen word, and with the MHFE wallet check at about
2^24 = 16,777,216 draws, which is
[not recommended](#why-not-the-telegram-phrase-with-the-wallet-check).

TON's key comes from the words alone, without the BIP39 passphrase. An ordinary draw with this
option empties the passphrase field, and the TON · Telegram wallet tab, which the page opens after
a draw if TON is shown, refuses a passphrase rather than ignore it.

[Telegram wallet](../../../docs/HELP.md#ton-telegram-wallet-ton-phrase) and
[TON](../../../docs/HELP.md#ton) explain that tab and why Trust Wallet's and Ledger's TON addresses
differ. A note under the option says "This BIP39 phrase is also a TON phrase" when the Telegram
wallet accepts the phrase, or marks one that passes TON's check but fails BIP39's checksum as
TON-only, derived by that tab alone.

Under MHFE, TON's check sets aside about 255 of 256 wrong passwords, and tells a decoy from the
real phrase about 255 times in 256, without the passphrase; once the Telegram wallet has a history,
its address does so outright
([details](../SECURITY.md#a-phrase-the-telegram-wallet-accepts-protected-with-mhfe)).

The option suits one phrase for the Telegram wallet and BIP39 wallets without MHFE decoys. Only
builds with TON have it.

<a id="deriver-ton-wallet-check"></a>

#### Why not the Telegram phrase with the wallet check

With both options ticked, the Telegram option is marked "Not recommended". The
[MHFE wallet check](#generate-with-the-mhfe-wallet-check) assumes all funds sit under the
passphrase, so that someone holding the container must try password and passphrase as pairs.

The Telegram wallet's key ignores the passphrase, so once used its address tests every password
guess, and TON's check sets aside about 255 of 256 wrong passwords, and a decoy, before any
passphrase is tried; the specification places such a check outside its proof.

Keep a separate Telegram phrase, or draw with the wallet check alone and hold TON at its
[Ledger](../../../docs/HELP.md#ton-ledger) or
[Trust Wallet](../../../docs/HELP.md#ton-trust-wallet) path in a wallet that accepts the
passphrase. The combination also takes about 2^24 draws instead of 2^16.

<a id="deriver-chosen-word"></a>

#### Generate with a chosen word

Draws a random phrase that contains one chosen word, at a chosen position or anywhere, and never
one ruled-out word. The page sets the word's bits where its position allows and rejects draws until
a phrase fits, so the result is even among all phrases that meet the wishes; the checksum is always
calculated. The option is marked "Not recommended": an ordinary Generate button
gives a stronger phrase.

Against someone who knows the wishes, a fixed word costs about 11 bits and a word anywhere about 11
− log2(N) for N words; a word never to use costs 0.008 bits for 12 words and 0.017 for 24. A fixed
last word also needs about 2^CS draws, since its CS checksum bits must match
([From random bits to words](../../../docs/HELP.md#from-random-bits-to-words)). The panel rounds
the bits left down to tenths.

| Words | Entropy ENT | Checksum CS | Fixed word (any position) | Draws for a fixed last word | Word anywhere |
| ----- | ----------- | ----------- | ------------------------- | --------------------------- | ------------- |
| 12    | 128         | 4           | 117                       | about 16                    | about 120.6   |
| 15    | 160         | 5           | 149                       | about 32                    | about 152.9   |
| 18    | 192         | 6           | 181                       | about 64                    | about 185.2   |
| 21    | 224         | 7           | 213                       | about 128                   | about 217.4   |
| 24    | 256         | 8           | 245                       | about 256                   | about 249.6   |

With a check on top, one line counts both: with the MHFE wallet check (16 bits) a 24-word phrase
keeps about 240 bits, 229 with a fixed word, 228 adding a word never to use, and about 233 with a
word anywhere; TON's check takes 8 more. Any wish on top of a check is "Not recommended".

The figures assume the word is known or guessed, as a meaningful word can be; if nobody can guess
it, the phrase is as strong as a random one, so never write it beside the phrase or tell anyone.

Under MHFE the word tests passwords: a wrong password recovers a phrase with the word in place only
about once in 2,048 (anywhere: once in 85 for 24 words, once in 170 for 12), so someone who knows
it rules out about 99.95% of wrong passwords offline (about 99% for a word anywhere) and tells your
wallet from a decoy, passphrase or not.

Choose no word for a wallet with a decoy. With the MHFE wallet check any wish takes the phrase
outside MHFE's proof, known or not, and the Telegram condition has already taken 8 bits. Even
without MHFE or decoys, and with a word nobody could link to you stored apart, an ordinary phrase
is stronger ([A chosen word](../SECURITY.md#a-chosen-word)).

<a id="deriver-chosen-word-fields"></a>

<a id="deriver-chosen-word-strength"></a>

#### Chosen word, word never to use and random bits left

The position menu offers Anywhere, Word 1 to Word 23 and Last word, refusing a position past a
phrase's length. The word field takes one BIP39 word with suggestions by first letters, Clear
empties the row, and "A word never to use" takes one word.

The fields are hidden like the phrase, with a warning once a word is chosen. A bar and five cells
give the random bits left per length, such as "≈ 120.5 / 128 bits", or a dash and the reason; with
the MHFE wallet check or the Telegram option ticked, the outlook line replaces them.

<a id="deriver-generation-outlook"></a>

#### Generation outlook

With an option that checks the phrase ticked, this line gives the random bits kept and what took
the rest, such as "About 240 of 256 random bits kept (16 for the MHFE wallet check)", as a "Not
recommended: …" warning when chosen words take more than the checks.

Then comes the average time measured here with the chosen threads, such as "about 1 min 4 s with 4
threads". Each try succeeds by chance, so a draw has no fixed end and can take longer.

<a id="deriver-seed-diagnostic"></a>

<a id="deriver-mnemonic-construction"></a>

#### Seed Diagnostic

Checks the phrase locally as you type: word count, every word on the English list, checksum and
NFKD normalization. A complete phrase adds the entropy and checksum sizes and, while shown, the
BIP32 master [fingerprint](../../../docs/HELP.md#key-fingerprint) with the current passphrase,
which changes with the passphrase and so confirms it.

Fingerprints may be shown openly. They do not reveal the phrase. An unknown word is reported by
position, with suggestions while shown. The folded Mnemonic construction details show, for a valid
phrase while shown, the entropy in hex and binary, the checksum supplied and expected, the combined
bit string, the word indexes (0 to 2047) and each word's position, index in decimal and hex, 11-bit
group and role, all as secret as the phrase.

<a id="deriver-bip39-passphrase"></a>

<a id="deriver-passphrase-notes"></a>

#### BIP39 passphrase

**⚠ If you forget the passphrase, you lose access to the coins. Nobody can recover it, not this tool, not a wallet maker.**

The BIP39 passphrase, sometimes called the 25th word, is an optional second secret that selects a
wallet together with the phrase
([how it enters the seed](../../../docs/HELP.md#from-words-to-the-seed)); it is not an application
password, a PIN or an extra recovery word.

Every passphrase gives a different, valid wallet, and a wrong one gives no error, only a wallet
with no funds. The field is case-sensitive and hidden until Show; read it before you rely on it.

A permanent warning under it says that a typing mistake, another letter case or Caps Lock gives a
different wallet, and that a forgotten passphrase cannot be restored from the phrase. The MHFE
wallet check makes the field required and adds a warning when MHFE's password
module rates the passphrase weak.

The page uses the passphrase exactly as typed, on one line, with Unicode NFKD normalization as the
only change. Letter case and Caps Lock change the wallet, as do spaces at either end, double
spaces, the keyboard layout, and look-alike characters that NFKD keeps apart: Latin `a` and
Cyrillic `а`, Latin `o` and Greek `ο`, the hyphen `-` and the dashes `–` and `—`, the quotes `'`
and `’`, which smartphones and word processors often swap in.

NFKD does merge an accented letter typed as one character or with a combining accent, a no-break
and an ordinary space, full-width and ordinary letters, and `ﬁ` and `fi`.

A wallet that skips NFKD, or uses an older Unicode table, can derive a different seed for some
characters. The page uses its own Unicode 18.0.0 tables rather than the browser's `normalize()`,
whose version varies; MHFE's specification gives U+209D, which Unicode 18.0.0 normalizes to `w`
while earlier software kept it. Printable ASCII is normalized the same everywhere.

The Seed Diagnostic's fingerprint and the notice "Addresses derived with a BIP39 passphrase" tell
which wallet you see; write the fingerprint or a first address down with the backup and compare it
when you restore. Keep the passphrase apart from the phrase, in a form you can still read and type
exactly years from now.

<a id="deriver-show-private-keys"></a>

#### Show private keys

Reveals or hides the private and privacy-sensitive values of the results: private keys in WIF or
hex, extended private keys, and the summary card's account and master secrets. Their copy buttons
and exports work only while they are shown, and losing window focus hides them again. A revealed
root or account secret exposes every address of the account.

<a id="deriver-coin"></a>

#### Coin

The coin to derive. The Multi-Chain Edition lists every coin of its build. Avalanche, BNB Smart
Chain and Polygon have entries of their own so that you can find them by name, though their 0x
address is the Ethereum address of the same phrase; the other EVM networks, such as Arbitrum One or
Base, share Ethereum's entry.

USDT (Tether) and USDC add a [Network](#network-of-a-stablecoin) picker. A new coin derives at once
with the derivation type last chosen for it in this session, or its default. See
[Coins and networks](../../../docs/HELP.md#coins-and-networks).

<a id="deriver-network"></a>

#### Network

Mainnet or Testnet, for Bitcoin and Dash only; every other coin derives mainnet. Testnet uses coin
type 1', testnet address prefixes and WIF version 0xEF instead of 0x80 (Bitcoin) or 0xCC (Dash).
Testnet coins have no value; never send mainnet funds to a testnet address.

<a id="deriver-token-network"></a>

#### Network of a stablecoin

For USDT (Tether) and USDC, this picker replaces Mainnet and Testnet with the networks of the token
whose coin the build derives: first those where the issuer mints it, then "BNB Smart Chain ·
Binance-Peg (bridged by Binance)".

The tabs and rows become that network's coin's: your Ethereum address on Base or Arbitrum One, your
Avalanche C-Chain address, your T… account on Tron, your Phantom or Ledger address on Solana. A new
network keeps the wallet type where it has one.

On BNB Smart Chain the note under the picker warns first that Tether or Circle does not issue the
token there: Binance mints it against tokens it holds, and only Binance redeems it. See
[USDT (Tether)](../../../docs/HELP.md#usdt-tether), [USDC](../../../docs/HELP.md#usdc) and
[Tokens and coins](../../../docs/HELP.md#tokens-and-coins).

<a id="deriver-stablecoin-fees"></a>

#### Fees of a token transfer

The note under the Network picker names the coin that pays the chosen network's fees: ETH on
Ethereum, Arbitrum One, OP Mainnet and Base, AVAX on Avalanche's C-Chain, BNB on BNB Smart Chain,
POL on Polygon, and so on.

A token transfer is paid in that coin, never in the token
([Tokens and coins](../../../docs/HELP.md#tokens-and-coins)); the
[USDT (Tether)](../../../docs/HELP.md#usdt-tether) and [USDC](../../../docs/HELP.md#usdc) tables
give it per network.

Stellar and the XRP Ledger also lock a reserve in their coin for each trustline or trust line, and
NEAR a storage deposit for each token an account registers with.

Some wallets send gasless, with a service paying the fee and taking its cost from the tokens, such
as [GasFree](https://gasfree.io) on Tron, Tonkeeper's
[gasless transfers](https://docs.ton.org/standard/wallets/gasless) from W5 wallets on TON, or
[EIP-7702](https://eips.ethereum.org/EIPS/eip-7702) paymasters on EVM networks. These belong to the
sending wallet; the Deriver neither signs nor sends.

<a id="deriver-derivation-type"></a>

#### Derivation type

Each tab is one wallet convention: a [derivation path](../../../docs/HELP.md#derivation-path), a
curve, a key tree and an address form, which differ between coins and often between wallets of one
coin. One phrase gives unrelated addresses under each tab, so pick the tab of the wallet that holds
your funds and compare the [path preview](#standard-derivation-path).

In `m/44'/0'/a'/c/i`, `'` marks a
[hardened step](../../../docs/HELP.md#hardened-and-normal-derivation), `a` is the account, `c` the
branch (0 receive, 1 change) and `i` the index; `b` is the Address branch of the account-based
coins and `role` Cardano's role (0 receive, 1 change, 2 stake key).

The Ed25519 coins (Hedera's Ed25519 keys, NEAR, Solana, Stellar and TON's BIP39 tabs) use
[SLIP-10](../../../docs/HELP.md#slip-10-key-derivation-on-other-curves), hardened at every level.

The tabs of each coin, in short; the coin's own section gives the paths, address formats, standards
and the tab selected first:

- [Bitcoin](../../../docs/HELP.md#bitcoin): Legacy BIP44, Nested SegWit BIP49, Native SegWit BIP84
  and Taproot BIP86, whose addresses begin with 1, 3, bc1q and bc1p.
- [Avalanche](../../../docs/HELP.md#avalanche): C-Chain at Ethereum's coin type 60, the same 0x
  address as Ethereum; X-Chain and P-Chain at coin type 9000, with X-avax1… and P-avax1… addresses
  of one key.
- [Bitcoin Cash](../../../docs/HELP.md#bitcoin-cash): BIP44 at coin type 145, or at Bitcoin's coin
  type 0, which wallets made around the 2017 fork kept.
- [BNB Smart Chain](../../../docs/HELP.md#bnb-smart-chain): BIP44 at Ethereum's coin type 60; the
  0x address is the Ethereum address.
- [Cardano](../../../docs/HELP.md#cardano): Icarus for Yoroi, Lace, Daedalus, Trust Wallet and
  Trezor; Ledger for Ledger devices and BitBox02, always with other addresses; Icarus-Trezor for 24
  words on older Trezor firmware.
- [Cosmos](../../../docs/HELP.md#cosmos): BIP44 at coin type 118, with cosmos1… accounts.
- [Dash](../../../docs/HELP.md#dash): Core BIP44 for Dash Core and the Dash mobile wallets; the
  other tabs give multisig cosigner keys and Platform, identity, DashPay, masternode and shielded
  keys.
- [Dogecoin](../../../docs/HELP.md#dogecoin): BIP44 at coin type 3, with D… addresses.
- [Ethereum](../../../docs/HELP.md#ethereum): EOA, BIP44 at coin type 60; the same 0x address is
  yours on every EVM network.
- [Ethereum Classic](../../../docs/HELP.md#ethereum-classic): BIP44 at coin type 61; a wallet that
  keeps it at Ethereum's coin type 60 shows the Ethereum addresses.
- [Hedera](../../../docs/HELP.md#hedera): the Hedera SDK's Ed25519 and ECDSA keys; the network
  numbers the account (0.0.N) when it is created.
- [Injective](../../../docs/HELP.md#injective): BIP44 at Ethereum's coin type 60, with inj1…
  accounts.
- [Litecoin](../../../docs/HELP.md#litecoin): Legacy, Nested SegWit and Native SegWit at coin type
  2, whose addresses begin with L, M and ltc1q.
- [NEAR](../../../docs/HELP.md#near): keys at m/44'/397'/i', and the NEAR Ledger app's at
  m/44'/397'/0'/0'/i'; the address is the key's implicit account.
- [Polygon](../../../docs/HELP.md#polygon): BIP44 at Ethereum's coin type 60; the 0x address is the
  Ethereum address.
- [Solana](../../../docs/HELP.md#solana): Phantom and Solflare derive account i at
  m/44'/501'/i'/0', Ledger at m/44'/501'/i'.
- [Stellar](../../../docs/HELP.md#stellar): SEP-0005 accounts at m/44'/148'/i'.
- [TON](../../../docs/HELP.md#ton): Telegram wallet reads a TON phrase; Trust Wallet and Ledger
  derive TON keys from a BIP39 phrase.
- [Tron](../../../docs/HELP.md#tron): BIP44 at coin type 195, with T… accounts.
- [USDT (Tether)](../../../docs/HELP.md#usdt-tether) and [USDC](../../../docs/HELP.md#usdc): pick
  the [Network](#network-of-a-stablecoin) first; the tabs are then that network's own coin's, whose
  address receives the token.
- [XRP](../../../docs/HELP.md#xrp): BIP44 at coin type 144, with r… accounts; Ledger Live counts
  accounts with the Account field.
- [Zcash](../../../docs/HELP.md#zcash): Transparent BIP44 gives t1… addresses; Shielded ZIP-32
  gives Orchard and Sapling addresses (u1…, zs1…).

A matching coin type does not guarantee another wallet's account layout, so compare a first address
before you move funds.

<a id="deriver-legacy-mobile"></a>

#### Show legacy mobile Core addresses

Dash only, in both editions. Adds the Legacy mobile · Core tab, `m/a'/c/i`: hardened account,
branch and index directly under the master key, without Dash Core's `44'/5'` levels. Old mobile
wallets built on DashSync (Dash Wallet and others) used this layout, which no BIP or DIP defines.

It is an ordinary P2PKH tab with change, network choice and [Account export](#account-export); its
`X…` addresses differ from Core's. It is hidden by default; turn it on only if an old wallet's
funds are missing from the Core tab, since otherwise it shows addresses that look empty.

See [Legacy mobile](../../../docs/HELP.md#dash-legacy-mobile-core).

<a id="deriver-coinjoin"></a>

#### Show Dash Mobile CoinJoin · DIP9 addresses

Dash only, under Core · BIP44. Dash mobile wallets keep coins mixed with CoinJoin at
`m/9'/5'/4'/a'/c/i` (testnet `m/9'/1'/4'/a'/c/i`),
[DIP9](../../../docs/HELP.md#dip9-feature-derivation-paths)'s feature purpose `9'` and CoinJoin
feature `4'`. The box adds a Dash Mobile CoinJoin tab to Derivation type.

Open that tab: the path preview then shows both paths, and the results hold these two branches
alone, under External (branch 0), which the mobile wallets use, and Internal (branch 1), kept for
compatibility, each with its own selection, exports and account export.

The other derivation types never list CoinJoin addresses. Turn it on if mixed coins are missing.
See [CoinJoin](../../../docs/HELP.md#dash-coinjoin-dip9).

<a id="deriver-protocol-text-controls"></a>

#### Identity ID fields

Dash's DashPay · DIP15 tab takes your identity ID and the contact's, each Base58 or 64 hexadecimal
digits decoding to 32 bytes. The two must differ; together they select the chain on which that
contact pays you ([DashPay](../../../docs/HELP.md#dashpay-dip15)). Other tabs show no fields here.

<a id="deriver-account"></a>

#### Account

Most tabs follow BIP44's layout, `m/purpose'/coin'/account'/branch/index`: the account is its third
level, always hardened, from 0 to 2,147,483,647, followed by the
[branch](#branch-address-branch-and-role) and the [index](#start-index-and-number-of-results).

Most wallets start at account 0 and open the next account only after the previous one has been
used. Some Dash paths place the account differently: first on
[legacy mobile](../../../docs/HELP.md#dash-legacy-mobile-core) (`m/account'/branch/index`); fourth,
after a feature level, on [Platform](../../../docs/HELP.md#dash-platform-dip17-and-dip18),
[DashPay](../../../docs/HELP.md#dashpay-dip15) and the Core tab's
[CoinJoin](../../../docs/HELP.md#dash-coinjoin-dip9) addresses; third on
[Purpose48 multisig](../../../docs/HELP.md#dash-multisig-purpose48), but with the
script type `0'` after it.

On the [identity funding](../../../docs/HELP.md#dash-identity-funding-dip13) tab the field holds
the identity index of the bound top-up key. Hedera's Ed25519 tab, the tabs of NEAR, Solana and
Stellar, TON's three tabs and Dash's identity and masternode tabs have no Account field;
[Start index and number of results](#start-index-and-number-of-results) gives their paths.

<a id="deriver-branch"></a>

#### Branch, Address branch and Role

The level after the account, in three forms. Coins that keep change apart derive branch 0, their
receive addresses, and with [Also generate change addresses](#also-generate-change-addresses) also
branch 1, their change addresses, in a result tab of its own: Bitcoin, Litecoin, Dogecoin, Bitcoin
Cash, Zcash's transparent tab, Avalanche's X-Chain and P-Chain, and Dash's Core,
legacy mobile and multisig tabs.

The account-based coins have no change: their "Address branch" picks one branch, 0, the common
path, or 1, an alternate path, and only that branch is derived. These are Ethereum, Ethereum
Classic, Avalanche's C-Chain, BNB Smart Chain, Polygon, Tron, XRP, Cosmos,
Injective and Hedera's ECDSA keys.

Cardano's "Role (CIP-1852)" picks 0 receive, 1 change or 2 the stake key
([Cardano roles](../../../docs/HELP.md#cardano-roles-cip-1852)). Two Dash tabs differ:
[Platform](../../../docs/HELP.md#dash-platform-dip17-and-dip18) uses the hardened key class `0'` or
`1'` as its branch, and [Purpose48 multisig](../../../docs/HELP.md#dash-multisig-purpose48) has the
script type `0'` between the account and the branch.

The other tabs have no branch level.

<a id="deriver-start-index"></a>

<a id="deriver-result-count"></a>

#### Start index and number of results

Start index is the first index derived, and 0 shows a wallet's first addresses; Number of results
is how many indexes are derived from there (20 when the page opens), in visible batches
that can be cancelled.

Both carry over between the tabs of one coin, so Dash's identity, identity funding and masternode
tabs open with the number of the tab you come from. The last index derived is start + number − 1.

It may reach the tab's highest index but not pass it: 2,147,483,647 on every tab but Dash's
shielded Orchard tab, whose diversifier index goes up to 4,294,967,295. On most tabs, then, one
result from 2,147,483,647 is allowed, while two from there, or one from 2,147,483,648, are refused.

Some tabs rename the fields, such as "Start Identity index" or "First diversifier index"; TON's
[Telegram wallet](../../../docs/HELP.md#ton-telegram-wallet-ton-phrase) has neither, since a TON
phrase gives one key and no path.

In BIP44's layout the index is the last level, a normal one, as in `m/44'/0'/0'/0/7` for index 7.
These tabs place it elsewhere, and each one's section gives the whole path:

| Tab                                                                                                                                                                                            | Where index i stands                                                                                | Path                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [NEAR](../../../docs/HELP.md#near), [Solana Ledger](../../../docs/HELP.md#solana-ledger), [Stellar](../../../docs/HELP.md#stellar), [TON Trust Wallet](../../../docs/HELP.md#ton-trust-wallet) | third level, hardened                                                                               | `m/44'/397'/i'`, `m/44'/501'/i'`, `m/44'/148'/i'`, `m/44'/607'/i'`                                     |
| [Solana Phantom and Solflare](../../../docs/HELP.md#solana-phantom-and-solflare)                                                                                                               | third level, hardened, before a fixed `0'`                                                          | `m/44'/501'/i'/0'`                                                                                     |
| [Hedera Ed25519](../../../docs/HELP.md#hedera-ed25519), [NEAR Ledger](../../../docs/HELP.md#near-ledger)                                                                                       | fifth level, hardened                                                                               | `m/44'/3030'/0'/0'/i'`, `m/44'/397'/0'/0'/i'`                                                          |
| [TON Ledger](../../../docs/HELP.md#ton-ledger)                                                                                                                                                 | fifth level, hardened, before a fixed `0'`                                                          | `m/44'/607'/0'/0'/i'/0'`                                                                               |
| [Dash identity](../../../docs/HELP.md#dash-identity-dip13)                                                                                                                                     | the identity index, hardened, before the four key IDs                                               | `m/9'/5'/5'/0'/0'/i'/key_id'`                                                                          |
| [Dash identity funding](../../../docs/HELP.md#dash-identity-funding-dip13)                                                                                                                     | last, after the funding feature; hardened on the invitation key of the DIP13 text and Dash Core v24 | `m/9'/5'/5'/feature'/i`, bound top-up `m/9'/5'/5'/2'/identity_index'/i`, invitation `m/9'/5'/5'/3'/i'` |
| [Dash masternode keys](../../../docs/HELP.md#dash-masternode-keys-dip9)                                                                                                                        | last, after the key's sub-feature; hardened on the Platform node key                                | `m/9'/5'/3'/sub_feature'/i`, Platform node `m/9'/5'/3'/4'/i'`                                          |
| [DashPay](../../../docs/HELP.md#dashpay-dip15)                                                                                                                                                 | last, after the two identity IDs                                                                    | `m/9'/5'/15'/account'/(your ID)/(contact ID)/i`                                                        |
| [Dash shielded Orchard](../../../docs/HELP.md#dash-shielded-orchard-zip-32)                                                                                                                    | the account's diversifier index, not a path level                                                   | `m/32'/5'/account'`, diversifier i                                                                     |
| [Zcash shielded](../../../docs/HELP.md#zcash-shielded-orchard-and-sapling-zip-32)                                                                                                              | the account's diversifier index, not a path level                                                   | `m/32'/133'/account'`, diversifier i                                                                   |

The Dash paths show the mainnet coin type 5; on testnet it is 1.
[Legacy mobile](../../../docs/HELP.md#dash-legacy-mobile-core),
[Platform](../../../docs/HELP.md#dash-platform-dip17-and-dip18) and
[Purpose48 multisig](../../../docs/HELP.md#dash-multisig-purpose48) keep the index last; only their
[account](#account) and [branch](#branch-address-branch-and-role) levels differ.

A request of 10,000 or more results, receive and change together, first asks for confirmation with
a memory estimate, and an automatic derivation that size is skipped. The limit protects the
browser; the protocol sets none.

<a id="deriver-path-preview"></a>

#### Standard derivation path

A read-only preview of the exact path, such as `m/84'/0'/0'/0/0…19`, with the change path when
change addresses are ticked. Its fixed levels come from the code that derives the keys, and there
is no free-path mode. Compare it with your wallet's path.

<a id="deriver-change-addresses"></a>

#### Also generate change addresses

Shown for Bitcoin, Litecoin, Dogecoin, Bitcoin Cash, Zcash transparent, Avalanche's X-Chain and
P-Chain, and Dash's Core, legacy mobile, Platform and multisig tabs. It also derives the internal
branch `/1` (hardened `1'` on Dash Platform) into a result tab of its own, Change addresses.

Change keys spend funds like receive keys. The branch follows the coin and tab: Dash Platform uses
its hardened class `1'`, and Dash's multisig tab derives the change cosigner keys of the shared
P2SH scripts, not single-signer addresses.

<a id="deriver-derive-actions"></a>

#### Derive and Cancel

Derive selected results runs the derivation and confirms a large request; a complete pasted or
generated phrase, or a new passphrase, coin or tab, derives automatically. Large selections ask for
confirmation first. The results arrive in visible batches, and a long range can
take much processor time and memory.

Cancel stops a running derivation. The tab's [Clear](#clear-and-clear-all), beside Show phrase,
empties the phrase, passphrase, options and results and stops running work.

<a id="deriver-messages"></a>

#### Status and error messages

The status line shows progress, the batches done, a skipped automatic request or the large-request
confirmation. The error line says why a derivation was refused: an invalid phrase, a value out of
range, a passphrase that the TON phrase does not use, or a failed self-test. Error texts never
repeat a word of the phrase.

<a id="deriver-results"></a>

#### Derived results

Step 03, titled with the derivation type and, with change or CoinJoin tabs, the branch shown. It
holds the result tabs, exports, account summary, notices and the table or cards. Only the visible
page is kept: 200 rows in Simple mode or 24 cards in Advanced mode, with Previous and Next.

<a id="deriver-display-mode"></a>

#### Simple and Advanced

Simple shows a table row per index with a selection box, the path and the main fields, usually
address, public key and private key. Advanced shows a card per index with every field, such as
child private keys in hex, child xprv and xpub, and script or Taproot details, under the Account
and root details card.

Exports follow the mode. One switch serves the page, above these results, the child wallet's, the
Wallet Matcher's and the Multisig wallet's, and Advanced darkens the background.

<a id="deriver-result-tabs"></a>

#### Receive, Change and CoinJoin result tabs

Receive addresses (branch 0) and Change addresses (branch 1) when change is ticked, and, while the
Dash Mobile CoinJoin derivation type is open, External and Internal in their place. Each tab has
its own selection, paging and exports, so equal indexes on different branches never mix.

<a id="deriver-export"></a>

#### Selection and clipboard export

Tick rows, or use Select all, Select none and Invert selection; a counter shows how many are
selected. Clipboard format offers structured text, plain values or TSV. Copy addresses, Copy public
keys, Copy private keys, Copy selected, Copy all displayed fields and Save selected
act on the selected rows.

Simple mode exports only the fields it shows, and private values need private keys shown. Clipboard
history may keep a copy.

**Copy addresses** takes every payment address that the rows show. Advanced mode adds separate
destinations, the addresses of a TON key's other wallet contracts and Cardano's enterprise address,
and other forms of the same address: Injective's `0x…`, Bitcoin Cash's legacy address and
Litecoin's old `3…` address. Structured text and TSV name each one; plain values
keep the order shown.

<a id="deriver-account-export"></a>

#### Account export

The **Account export** button beside Select all opens a dialog for Bitcoin's four address types and
Dash's Core, legacy mobile and CoinJoin P2PKH accounts. A BIP85 child wallet has it for the same
types except legacy mobile, which [its panel leaves out](#derived-wallet-settings).

Whatever rows are selected, it holds the account's two checksummed, ranged output descriptors,
`/0/*` for the receive branch and `/1/*` for change, in the Export format chosen:
**Core wallet console command**, one `importdescriptors` command for Bitcoin Core or Dash Core, or
**Raw descriptors · Scanner / other wallets**, the two lines alone, which the Discovery Scanner and
other descriptor wallets read.

**Copy public descriptors** and **Save public descriptors** give the watch-only form;
**Copy private descriptors** and **Save private descriptors** give unencrypted keys that can spend,
once private keys are shown. A descriptor is not a full seed backup.

See
[Output descriptor and account export](../../../docs/HELP.md#output-descriptor-and-account-export)
and [account descriptors](../../../docs/reference/ACCOUNT_DESCRIPTORS.md).

<a id="deriver-account-summary"></a>

#### Account and root details

The card above the rows. In Simple mode it is a public card, Account details, with the master xpub,
the account path (on Dash Platform the DIP17 key-class path, one hardened level below the account),
the master key fingerprint (the first 4 bytes of HASH160 of the master public key) and the tab's
own public fields.

Advanced mode adds the master xprv, the master private key in hex and compressed public key, and
the account xprv and xpub. Private values stay hidden until revealed, and revealing them exposes
the whole account. Fingerprints may be shown openly. They do not reveal the phrase.

See [Master and account keys](../../../docs/HELP.md#seed-master-key-and-account-keys).

On Dash's two multisig tabs the card holds the **Origin-tagged cosigner account xpub**, with its
copy button and **Save**: one cosigner's account key with its origin, such as
`[fingerprint/48h/5h/0h/0h]xpub…` for Purpose48's account 0, and no descriptor.

It names no script, threshold or other cosigner, so a wallet watches the shared wallet only once
the other cosigners' keys and the policy are added, as the
[Multisig wallet](#multisig-wallet-from-recovery-phrases) panel and the Inspector's
[Multisig wallet from public keys](../../psbt-inspector/docs/HELP.md#multisig-wallet-from-public-keys)
do.

The Core pkh signer tab also shows **Dash Core public pkh descriptor · receive** and
**Dash Core public pkh descriptor · change**, single-key descriptors of that signer's own
addresses, not of the shared wallet.

These keys cannot spend, but they reveal addresses and their history; share them
only with software you trust.

<a id="deriver-result-notices"></a>

#### Result notices

Notes on the derivation type: what it does not derive, how wallets label its keys, or the coin's
address rules. With a BIP39 passphrase in use, a callout says that the addresses belong to the
phrase together with that passphrase, so that an unintended passphrase does not go unnoticed.

<a id="deriver-column-path"></a>

#### Path column

Each row's derivation path, such as `m/84'/0'/0'/0/5`; where each tab puts the index is listed
under [Start index and number of results](#start-index-and-number-of-results). In Advanced mode it
heads the card. Your wallet must use the same path to reach the same key.

<a id="deriver-column-address"></a>

#### Address column

The receiving address in the coin's own format
([Keys and formats](../../../docs/HELP.md#keys-and-formats)), with a copy button, a payment QR
button (with the coin's URI scheme where it has one, savable as PNG) and, where the build signs
messages, [Sign or verify a message](#message-signing-and-verification). Dash multisig cosigner
tabs show keys instead.

<a id="deriver-column-public-key"></a>

#### Public key column

The public key in hex: the 33-byte compressed secp256k1 key for Bitcoin-like coins, 32 bytes for
Ed25519 coins, or the coin's own form. It cannot spend but identifies the address and links it to
its owner; treat it as wallet-linking metadata.

<a id="deriver-column-private-key"></a>

#### Private key column

Hidden until Show private keys. [WIF](../../../docs/HELP.md#wif-wallet-import-format) for Bitcoin,
Dash and similar coins, with hex too in Advanced mode; other coins use their own form, such as
Solana's Base58 keypair or Stellar's `S…` secret seed. Anyone with it can spend the address's
funds. For Taproot the WIF is the untweaked BIP32 child key, which another wallet may turn into a
different address.

<a id="deriver-column-extended-keys"></a>

#### Child xprv and xpub

Advanced cards of BIP32 coins show the row's child xprv, which holds the private key and chain code
and derives everything below it, hidden until private keys are shown, and its child xpub, which
reveals the public descendants. See [Extended keys](../../../docs/HELP.md#extended-keys).

<a id="deriver-address-search"></a>

#### Find a known address

Checks whether a known address belongs to the phrase with the selected coin, type, account and
passphrase. Its fields sit in step 03, directly above the address table. The worker derives the
branches the results show (receive, change when ticked, or the two CoinJoin branches) over the
index range and compares each with the typed address, read by the coin's own address rules, the
ones the Wallet Matcher uses: a CashAddr may be typed with or without `bitcoincash:` and a Bech32
address in capitals, the letter case of a 0x address does not matter, and a Base58 address must
match letter for letter; nothing leaves the page.

An Injective account, USDC on Injective included, is found by its `inj1…` address or by its `0x…`
form. Tabs with keys but no address keep Search off: Dash's two multisig cosigner tabs, Identity
DIP13 and TON's Telegram wallet.

Silent Payments replaces the main results with a panel of its own and has no search; the search
stays usable while the [Child seeds](#bip85-child-seeds) block is open, and it searches the main
phrase, not the child. For several phrases, accounts or coins, use the
[Wallet Matcher](#wallet-matcher).

<a id="deriver-expected-address"></a>

#### Expected address

The address as your wallet or a block explorer shows it, without a payment URI prefix such as
`bitcoin:`; a Bitcoin Cash address may keep its `bitcoincash:`. An address of another coin, network
or derivation type is simply not found, so check those settings first.

<a id="deriver-search-start"></a>

<a id="deriver-search-count"></a>

#### Search range (known address)

Start index is the first address index searched in each branch, from 0 up to the type's highest;
leave it at 0 unless the wallet gave out many addresses or an earlier search covered the lower
ones. Indexes to search sets how many follow, from 1 to 5,000 (default 100). The time grows with
that number and the number of branches.

<a id="deriver-search-address"></a>

<a id="deriver-search-result"></a>

#### Search and its result (known address)

Search starts with the fields as they are and stays off until the startup self-test passes.
Changing the phrase, passphrase, coin, type or search fields stops a running search, so an answer
always belongs to the fields shown.

A progress line counts the addresses checked; the answer is "Found at index n of the receive
addresses" with the full path, or "Not found" with the range and branches searched. It names the
branch the way the type does: the receive or change addresses, the CoinJoin external or internal
addresses, the receive, change or stake addresses of the chosen Cardano role, and "the selected
addresses" on a type without a receive branch, such as Ethereum.

Where an index holds several keys, such as a Dash masternode's owner and voting keys, the answer
names the key and gives its own path: "Found at index 0 of the selected addresses: Owner key at
m/9'/5'/3'/2'/0." Errors, such as an empty address or a range beyond the type's highest index,
appear in the error line.

<a id="feature-message-signing"></a>

### Message signing and verification

A pen button beside an address in the results opens "Sign or verify a message". It signs a text
with that address's private key to prove control of the address, and verifies signatures for it.

The key stays in the derivation worker and only the signature comes back; verification uses public
data only, here or in the Inspector's
[Verify message](../../psbt-inspector/docs/HELP.md#verify-message).

After a restore, a signature proves control to a support desk, an heir's lawyer or a counterparty
without moving funds, and one that verifies against the expected address confirms that the restore
gave the right wallet.

Each coin offers the formats its wallets use; the first is the default.

| Coin and address type                                                                       | Formats                                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bitcoin Legacy P2PKH                                                                        | [BIP-322](../../../docs/HELP.md#bip322-generic-signed-messages) full; compact P2PKH ([BIP137](../../../docs/HELP.md#bip137-compact-message-signatures)) |
| Bitcoin Nested SegWit / Native SegWit / Taproot                                             | BIP-322 full · P2SH-P2WPKH / BIP-322 simple · P2WPKH / BIP-322 simple · P2TR                                                                            |
| Dash Core, legacy mobile, CoinJoin                                                          | Dash Core compact P2PKH                                                                                                                                 |
| Litecoin legacy, nested, native                                                             | Litecoin compact (Core, BIP137)                                                                                                                         |
| Dogecoin, Bitcoin Cash, Zcash t1                                                            | compact P2PKH of each coin                                                                                                                              |
| Ethereum (every EVM network), Ethereum Classic, Avalanche C-Chain, BNB Smart Chain, Polygon | `personal_sign` ([EIP-191](../../../docs/HELP.md#eip-191-signed-data))                                                                                  |
| Tron                                                                                        | `signMessageV2` ([TIP-191](../../../docs/HELP.md#tip-191-tron-signed-messages))                                                                         |
| Solana                                                                                      | raw-bytes `signMessage`; off-chain message, solana-sdk/CLI v0                                                                                           |
| Stellar                                                                                     | [SEP-53](../../../docs/HELP.md#sep-53-stellar-message-signing) signed message                                                                           |
| NEAR                                                                                        | [NEP-413](../../../docs/HELP.md#nep-413-near-message-signing) `signMessage`                                                                             |
| TON                                                                                         | TON Connect `signData`, text or binary                                                                                                                  |
| Cosmos; Injective                                                                           | [ADR-036](../../../docs/HELP.md#adr-036-cosmos-arbitrary-message-signing); Injective ADR-036 or EIP-191                                                 |
| Hedera                                                                                      | `hedera_signMessage` ([HIP-820](../../../docs/HELP.md#hip-820-hedera-message-signing)), Ed25519 or ECDSA                                                |
| Cardano                                                                                     | [CIP-30](../../../docs/HELP.md#cip-8-and-cip-30-cardano-message-signing) `signData` (CIP-8 COSE_Sign1)                                                  |

BIP-322 signatures are built with btcutil's BIP-322 code and verified against the address before
they are shown; full signatures start with `ful`, simple ones with `smp`. Solana's off-chain
message is the version 0 that solana-sdk and the Solana CLI's `sign-offchain-message` write; the
version 0 of Anza's specification adds an application domain and the signers, and the specification
recommends version 1, so a wallet that follows it will not verify this signature.

A message is at most 64 KiB of UTF-8 text, signed exactly as typed.

A signature binds the exact message, and a message can be worded to look like something else, so
sign only text you have read in full. It proves control at the time of signing, not
that the funds are still there.

A compact Bitcoin signature is also valid for the Bitcoin Cash address of the same key, and a
verifier that expects another format, such as legacy compact instead of BIP322, may refuse a
signature. The Dash Community Edition offers the Dash compact format only.

<a id="deriver-message-signing-open"></a>

#### Sign or verify a message (row button)

The pen button beside an address, labelled "Sign or verify a message with this address". It appears
only where the coin and type have a signing format, and opens the dialog for that
row's address and path.

<a id="deriver-message-signer-context"></a>

<a id="deriver-message-signer-format-select"></a>

<a id="deriver-message-signer-notes"></a>

#### Address, Derivation path, Format and its notes

The dialog's top lines give the signing address, its path and the format with its standard, such as
"Bitcoin BIP-322 simple · P2WPKH"; check that the address is the one the verifier expects.

Signature format offers the choices where there are several: Bitcoin legacy (BIP-322 full or
BIP137), Solana (raw or off-chain), TON (text or binary), Injective (ADR-036 or EIP-191); pick what
the verifier expects.

Notes say who verifies the format and what else the signature is valid for: BIP-322 is the current
Bitcoin standard and BIP137 serves software without it, Litecoin Core verifies only `L…` addresses,
and Zcash signs transparent addresses only.

<a id="deriver-message-signer-message"></a>

<a id="deriver-message-signer-inputs"></a>

#### Message and format inputs

The exact text, up to 64 KiB of UTF-8; spaces and line breaks are signed as entered, so the
verifier must use the identical text. For TON's binary format the field takes bytes in
hex, as its label then says.

Some standards sign extra fields with it: NEAR's Recipient, Nonce (32 random bytes, filled in) and
optional Callback URL, and TON's Domain and Timestamp (the current time, filled in). The verifier
must use the same values.

<a id="deriver-message-signer-sign"></a>

<a id="deriver-message-signer-error"></a>

#### Sign message and signing errors

Sign message signs in the derivation worker and checks the signature against the address before
showing it; meanwhile the button reads "Signing…". The key is wiped from the worker after use, as
far as JavaScript allows.

The error line says why signing was refused: an empty or too long message, text that is not
well-formed, an input the standard refuses, a self-test that has not passed, or a signature that
did not verify. It never repeats the message.

<a id="deriver-message-signature-output"></a>

<a id="deriver-message-signature-copy"></a>

<a id="deriver-message-signature-verification"></a>

#### Signature, Copy and local verification

The signature, labelled by format: Base64 for BIP-322, compact and Stellar SEP-53 signatures, a
Base64 SignatureMap for Hedera, 0x hex (r, s, v) for EIP-191 and TIP-191, Base58 for Solana, JSON
for NEAR, TON and ADR-036, COSE hex for Cardano.

Copy puts it on the clipboard; it is public data meant for the verifier, but other programs can
read the clipboard, so paste it promptly, with the exact message. The line "Verified locally
against the selected address" and the format, such as "BIP-322 simple", confirms that this page's
verifier accepts it; check it with the software that will verify it as well.

<a id="deriver-message-verification-signature"></a>

<a id="deriver-message-verification-verify"></a>

<a id="deriver-message-verification-result"></a>

#### Verify a signature

Paste a signature someone gave you for this address and the message above; compact signatures are
recognised when pasted. Verify signature checks it in the selected format from public data alone,
with no private key and no network, and answers "Valid for" or "Not valid for this address", with
the format; a malformed signature is reported in the error line.

A valid signature shows that the key signed the message, not who holds the key today. Make sure the
signer used this format before you conclude that a signature is invalid.

<a id="deriver-message-signer-close"></a>

#### Close (message signer)

Closes the dialog. The message, signature and verification fields are cleared on closing or when
another row is opened, so nothing of one address carries over to the next.

<a id="feature-multisig"></a>

### Multisig wallet from recovery phrases

A multisig wallet needs m of n cosigner keys to spend, so that no single key, device or person
controls the funds. This panel, in the Deriver's Recover & Back Up mode, rebuilds such a wallet
from its cosigners, for example after its coordinator software is gone: for each address the script
and every cosigner's child public key (and, for a phrase cosigner, its child private key), and the
wallet's watch-only descriptor.

It does not sign. The descriptor imports as a watch-only wallet into wallets that read output
descriptors, such as Bitcoin Core, and spending goes through a PSBT
([Inspect PSBT](../../psbt-inspector/docs/HELP.md#inspect-psbt)) and the cosigners'
own wallets or devices.

Each address puts all cosigners' child keys at `branch/index`, in the key order, into
`OP_m <keys> OP_n OP_CHECKMULTISIG` or a Tapscript `multi_a` leaf under
[BIP341](../../../docs/HELP.md#bip341-taproot)'s unspendable internal key; MuSig2 aggregates the
sorted account keys into one key ([BIP327](../../../docs/HELP.md#bip327-musig2)) whose
[BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) node derives each address.

A run takes 2 to 20 cosigners, at most 15 for P2SH (520-byte redeem script), and up to 1,000
addresses. See also [BIP67](../../../docs/HELP.md#bip67-sorted-multisig-keys),
[BIP48](../../../docs/HELP.md#bip48-multi-script-multisig-hierarchy),
[BIP87](../../../docs/HELP.md#bip87-generic-multisig-hierarchy),
[descriptors](../../../docs/HELP.md#bip380-to-bip394-output-script-descriptors) (BIP386, BIP387,
[BIP390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki)) and
[DIP18](../../../docs/HELP.md#dip17-and-dip18-dash-platform-payment-keys-and-addresses).

A backup needs more than the phrases. Spending needs m private keys, but finding the addresses
needs all n public keys, the script type, the threshold, the derivation paths and the key order.

Often m phrases survive while the other cosigners' extended public keys and the descriptor do not,
and the addresses cannot be rebuilt. Keep the descriptor, which holds no private key, with every
cosigner's backup. With fewer than m private keys left, the funds cannot be spent.

Every cosigner's phrase on one page undoes the protection while the page is open: enter extended
public keys for the cosigners whose phrases need not be there, keep private keys hidden and work
offline. Keys are derived in a worker and nothing is stored.

A wrong key order or path gives other addresses without any error, so compare the first address
with one you know. The Dash Community Edition offers Dash P2SH only.

<a id="deriver-multisig-show-lists"></a>

<a id="deriver-multisig-cosigners"></a>

<a id="deriver-multisig-passphrases"></a>

#### Cosigners and their passphrases

One cosigner per numbered line, 2 to 20: a BIP39 recovery phrase, or an account xpub or tpub,
optionally written `[fingerprint/path]xpub…`. Other lines are refused by number, and so are two
cosigners with the same account key, which would silently lower the real threshold.

The passphrase list holds each phrase's optional passphrase on its line number; a passphrase beside
an xpub or without a cosigner is refused. Show seed phrases reveals both lists, concealed at first
because a line may be a complete phrase; xpubs are not secret but reveal the wallet's addresses.

<a id="deriver-multisig-scheme"></a>

#### Address type (Multisig)

Bitcoin P2WSH (`bc1q…`), the default, P2SH-P2WSH (`3…`), legacy P2SH (`3…`), Taproot `multi_a`
(`bc1p…`, script path) or Taproot MuSig2 (`bc1p…`, key path, n-of-n), or Dash P2SH (a Core `7…`
address and, from the same script hash, a Platform `dash1s…` address), the only type of the Dash
Community Edition.

The same keys give different addresses in each form, so choose the one the wallet used. MuSig2's
descriptor standard, BIP390, is still a draft.

<a id="deriver-multisig-network"></a>

#### Network (Multisig)

Mainnet or Testnet. It sets the address prefixes, the key versions accepted for cosigners (xpub or
tpub) and the coin type of the cosigner paths: `1'` on testnet instead of `0'` for
Bitcoin or `5'` for Dash.

<a id="deriver-multisig-required"></a>

#### Signatures required

The threshold m: how many cosigners must sign to spend, from 1 to the number of cosigners. It is
part of the script, so a wrong value gives other addresses. For Taproot MuSig2 it is fixed to the
number of cosigners, because every participant signs the one aggregate key.

<a id="deriver-multisig-path"></a>

<a id="deriver-multisig-account"></a>

#### Cosigner path and account

The path on which each phrase derives its account key, offered per address type: Dash Core signer
`m/44'/5'/account'` or Purpose48 `m/48'/5'/account'/0'`; for Bitcoin BIP48 `m/48'/0'/account'/2'`
(P2WSH), `…/1'` (P2SH-P2WSH), Trezor legacy `…/0'` and Electrum legacy `m/45'/0` (P2SH); for
Taproot the proposed BIP48 `…/3'` or BIP87 `m/87'/0'/account'`.

The account number, from 0 to 2,147,483,647 and usually 0, applies to every phrase cosigner. An
extended public key already is an account key and ignores both.

<a id="deriver-multisig-order"></a>

#### Key order (Multisig)

"Sorted (BIP67, sortedmulti)" orders the child keys by their bytes, as descriptor wallets do; "As
entered (createmultisig)" keeps the order of the cosigner lines, as Dash Core's and Bitcoin Core's
createmultisig and addmultisigaddress do. The order changes every address.

Taproot `multi_a` sorts the x-only keys; MuSig2 always sorts before aggregation. Check the order
against the wallet that made the multisig before you trust an address.

<a id="deriver-multisig-branch"></a>

<a id="deriver-multisig-start"></a>

<a id="deriver-multisig-count"></a>

#### Addresses, start index and number (Multisig)

Addresses picks Receive (branch 0) or Change (branch 1) of every cosigner's account; each address
uses all cosigners' child keys at `branch/index` (see
[Receive and change addresses](../../../docs/HELP.md#receive-and-change-addresses)).

Start index is the first address index, from 0 to 2,147,483,647, and Number of addresses how many
follow, from 1 to 1,000 (default 20); the range must end at or before index 2^31 − 1, BIP32's last
non-hardened index.

Each address derives one child key per cosigner, so many addresses with many cosigners take longer.

<a id="deriver-multisig-run"></a>

<a id="deriver-multisig-status"></a>

#### Build multisig wallet and its status

Build multisig wallet works in the derivation worker; cosigner phrases become seeds only for this
request and are wiped afterwards. Any edit revokes the shown result, so the addresses on screen
always belong to the fields above. The worker builds 50 addresses at a time.

While it works, the status line counts the addresses built and shows the time elapsed and the time
left, such as "Building the multisig wallet · 150 of 1000 addresses · 3 s elapsed · about 17 s
left"; Cancel beside the button stops the build before its next 50 and keeps nothing of it ("Build
cancelled.").

The status line then shows the wallet's title and number of addresses, such as "Bitcoin P2WSH
multisig · 2 of 3: 20 addresses.", or the reason for a refusal, such as a repeated cosigner or too
many keys for P2SH. A failed copy is reported there, a successful one on its button.

<a id="deriver-multisig-advanced"></a>

<a id="deriver-multisig-show-private-keys"></a>

#### Simple, Advanced and private keys (Multisig)

The page's one [Simple and Advanced](#simple-and-advanced) switch: Advanced adds the script in hex,
the public keys in script order (for MuSig2, the address's aggregate key) and
each cosigner's child path.

Show private keys reveals the child private keys of phrase cosigners in WIF and, in Advanced mode,
as raw 32-byte hex. Cosigners given as extended public keys have none here, and MuSig2 shows none,
since each participant signs with its account key in a MuSig2 session.

<a id="deriver-multisig-summary"></a>

<a id="deriver-multisig-results"></a>

<a id="deriver-multisig-notices"></a>

#### Multisig summary, addresses and notices

The summary gives the signatures required ("2 of 3"), the key order, the watch-only descriptor with
its checksum (such as `wsh(sortedmulti(2,…/0/*,…))#…`), which imports into a watch-only wallet or
the Discovery Scanner, and each cosigner's account key with its key origin where known.

Each "Address #n" entry shows the address (for Dash, the Core and the Platform form) and each
cosigner's child public key with what it can show, or for MuSig2 each cosigner's participant key,
since its addresses derive from the aggregate key; compare the first addresses with the original
wallet before trusting the rest.

The notices repeat that every phrase in one place undoes multisig's protection, and either that the
key order changes the address or that MuSig2 is n-of-n, looks like a single-key Taproot address and
has a draft descriptor standard few wallets sign with.

<a id="deriver-release-passport"></a>

### Release passport (Deriver)

The "Release passport" at the end of the page says which build is running and whether its
self-tests passed; compare its version, edition, profile and fingerprint with the release you meant
to download. The full self-test's results and the licences each fold into a line of their own.

The Dash Community Edition shows the same passport for its build, with Dash's coins and features
and the credit of the Dash mark.

<a id="deriver-passport-self-test-status"></a>

#### Self-test badge

"Self-test running…" next to the title while the startup checks run, then passed or failed.
Generation, derivation, signing and backup actions stay disabled until known public test vectors
pass. If it fails, do not use this copy of the tool.

<a id="deriver-passport-version"></a>

<a id="deriver-passport-edition"></a>

#### Version, edition and build profile

The release version and date of the source this page was built from (unreleased sources show the
version they would carry), to compare with the release notes of the download. Then the edition name
(Multi-Chain Wallet Tools or Dash Community Edition) and the build profile id (`multi-chain` or
`dash-community`), which decides the coins and features a build may contain.

<a id="deriver-passport-runtime"></a>

<a id="deriver-passport-mhfe-runtime"></a>

#### Derivation runtime and MHFE fast mode

Key derivation runs in a dedicated Web Worker, a separate thread of the page that holds seeds and
keys only while it works; the page's other parts receive results, not seeds. MHFE fast mode says
whether MHFE runs its Argon2 lanes in parallel: "Active · n threads" in the executable version,
"Inactive · 1 thread · use the executable version" in the HTML file, or "Not active · not in this
build" without [MHFE](#mhfe-encrypted-backup).

<a id="deriver-passport-coins"></a>

#### Included coins and features

The coins and features the build contains, or "profile default" for a standard release. A custom
build lists exactly its selection, which explains a feature missing from the page.

<a id="deriver-passport-randomness"></a>

#### Randomness & seed

The randomness source (Web Crypto `getRandomValues`), the seed derivation (PBKDF2-HMAC-SHA512 with
2048 rounds), the normalization of phrase and passphrase (the page's own NFKD tables, of the
Unicode version shown) and the 2048-word BIP39 English wordlist, each read from the
code that uses it.

A startup health check draws twice from the source: the draws must differ, and neither may be one
repeated byte or contain 8 zero bytes in a row. It catches a missing, constant or partly filled
source but cannot prove that a source is unpredictable; a failure reads "Failed: Web Crypto
randomness health".

<a id="deriver-passport-key-trees"></a>

<a id="deriver-passport-crypto-libraries"></a>

#### Key trees and crypto libraries

Key trees lists the build's key-derivation schemes with their curves, as far as its coins need
them: BIP32 · secp256k1, SLIP-10 · Ed25519, ZIP-32 · Sapling (Jubjub), ZIP-32 · Orchard (Pallas)
and CIP-1852 · BIP32-Ed25519 (see [Elliptic curves](../../../docs/HELP.md#elliptic-curves)).

Crypto libraries names the main cryptographic libraries with their versions, such as noble-curves
and noble-hashes, scure-bip32 and bip39, noble-ciphers and the Orchard WebAssembly modules, read
from the passport's dependency list at build time so that the two agree.

<a id="deriver-passport-fingerprint"></a>

#### Source and build fingerprint

A SHA-256 over the source tree the page was built from (the build configuration, `apps`,
`packages`, `test` and `tooling`), the same for both editions of one source. It is not the HTML
file's checksum, which the release lists in `SHA256SUMS`.

<a id="deriver-passport-self-test"></a>

<a id="deriver-passport-self-test-failure"></a>

#### Self-test and failed checks

The Self-test cell gives the startup self-test's result, number of checks and time, such as "191
passed · 1.7 s", then "Full: not run" or "Full: running…". The startup self-test covers the
randomness check, BIP39 vectors, the backup methods and the derivation worker's vectors;
[SELF_TESTS.md](../../../docs/SELF_TESTS.md) lists every check.

A failed check, at startup, in the full self-test or in a backup method's own self-test, shows in
red in the cell and under the grid as "Failed:" and its name, such as "Failed: Solana Ledger ·
m/44'/501'/i'". The page then closes its controls; do not use this copy.

<a id="deriver-passport-full-self-test"></a>

<a id="deriver-passport-full-results"></a>

#### Full self-test

Run the full self-test repeats the startup checks with the slower vectors of the build's features,
then its backup methods' self-tests, on public test data only, and waits
while another long operation runs.

The line below gives the summary, such as "Every check passed: 290 checks in 9.0 s", or names the
failed check. The folded line "Full self-test results (n)", or "(n passed, 1 failed)", holds a
table of every check with its mark, details and time; a failed check is the last row, in red, and
the table opens by itself.

<a id="deriver-passport-notes"></a>

#### Passport notes

The folded line "MIT licence · third-party licences" holds the embedded dependency versions and
licences, the upstream attributions, the project licence and the release's checksum file name,
noting that the checksum detects transfer corruption only and that build-provenance attestations
link release bytes to tagged source.

<a id="feature-silent-payments"></a>

### Silent Payments

A [BIP352](../../../docs/HELP.md#bip352-silent-payments) Silent Payment address is one reusable
Bitcoin address, `sp1…` (`tsp1…` on testnet and signet), from which each payer's wallet makes a new
Taproot output that only you can find and spend. Outsiders cannot link these outputs to the address
or to each other, and the payer needs no interaction with you.

"Show Silent Payments · BIP352", offered only while Bitcoin is the coin, adds a tab of that name
with its own panel. It derives the scan key at `m/352'/0'/a'/1'/0` and the spend key at
`m/352'/0'/a'/0'/0` from the BIP39 seed (coin type `1'` on testnet and signet) and returns public
data only; the private keys stay in its worker.

It does not scan the blockchain and cannot: that takes a wallet that reads every eligible
transaction with the scan private key, which sees every incoming payment but cannot spend it. The
public keys are not addresses and there is no address list to pre-generate, so a block explorer
will not find the balance.

The phrase restores the keys and the address, not the payments. A restoring wallet must scan every
eligible transaction since the wallet's first use and finds labelled payments only for the labels
it scans for, so note the start date and the labels you published.

Restored into a wallet without BIP352 receiving, the phrase looks empty. Turn the option on only if
your Bitcoin wallet supports BIP352, to check its address or to publish one. The Dash Community
Edition has no Silent Payments; the Multi-Chain Edition's [BIP85 child wallet](#bip85-child-seeds)
offers the same tab.

<a id="deriver-sp-network"></a>

<a id="deriver-sp-account"></a>

#### Silent Payments network and account

Mainnet uses coin type `0'` in the scan and spend paths and the prefix `sp`; Testnet / Signet uses
`1'` and `tsp`, for coins of no value. The choice is separate from the main Network field.

The account `a` of the scan path `m/352'/0'/a'/1'/0` and the spend path `m/352'/0'/a'/0'/0` starts
at 0, and each account gives an independent reusable address; wallets that support BIP352 normally
use account 0, so use another only if yours does.

<a id="deriver-sp-labels"></a>

#### Receive labels

Optional label numbers from 1 upward, separated by commas, at most 200, such as "1, 2, 3". Each
gives another reusable address that a BIP352 scanner recognises as yours while telling payers
apart. Leave the field blank for the base address alone. Label 0 is reserved for change.

A label tells payers apart, such as 1 for one person and 2 for a web shop. The change address of
label 0 is shown apart under the results and is never given out as an address to pay.

<a id="deriver-sp-results"></a>

#### Silent Payments results

After Derive Silent Payment info: the base address and one per label, the change address (label 0)
with a warning not to publish it, and the scan and spend paths with their public keys. The spend
public key is privacy-sensitive and hidden until revealed. Share only the `sp1…`
addresses to be paid.

<a id="feature-wallet-matcher"></a>

### Wallet Matcher

The Wallet Matcher, in the Deriver's Recover & Back Up mode, finds which of several candidate BIP39
phrases, each with its passphrase, produced an address you know, and on which path. It is a
recovery method, not a backup format: it shows which phrase and path belong to
an address before you rely on them.

Typical cases are old paper backups and one known address, a restored wallet that looks empty
because its software used another path, a [BIP85](#bip85-child-seeds) child whose index was not
written down, and a phrase restored from [shares](#shamir-secret-sharing) or an
[encrypted container](#mhfe-encrypted-backup) that should be confirmed before funds move.

For each line the page makes the seed of phrase and passphrase (for Cardano's Icarus variants,
their own CIP-3 root), derives the receive addresses, and the change addresses when asked, of every
compatible path of the coin over the account and index ranges, and compares each
with every known address.

A match reports the line, the wallet structure (named like the derivation tabs), the account,
branch and index, and the full [derivation path](../../../docs/HELP.md#derivation-path). Workers in
the page run the search, and nothing leaves it.

A run takes at most 100 phrases (65,536 characters), 1,000 known addresses, 21 accounts and 5,000
indices per branch.

All candidates sit in one page, so a compromised computer would see them all; work offline. The
Matcher guesses no passphrases or missing words. "No match" can mean an account or index outside
the ranges, a wrong passphrase or the wrong coin, so widen one thing at a time.

For public keys or balance lookups, use the Discovery Scanner's
[Seed phrase search](../../discovery-scanner/docs/HELP.md#seed-phrase-search) or
[Public key search](../../discovery-scanner/docs/HELP.md#public-key-search), which query public
providers; for an identity by its Identity ID or DPNS name, use
the Scanner's proof-verified search.

<a id="deriver-matcher-show-lists"></a>

<a id="deriver-matcher-phrases"></a>

<a id="deriver-matcher-passphrases"></a>

#### Phrases and passphrases (Matcher)

One English BIP39 phrase per numbered line, at most 100, each checked when its seed is made, so a
wrong word or checksum is reported for its line. A phrase
[linked](#linked-phrase-from-generate--derive) from Generate & Derive replaces the
list, with its passphrase.

Each optional passphrase goes on its phrase's line number (line 3 belongs to phrase 3); one without
a phrase is refused, and two passphrases need the phrase entered twice. Show seed phrases reveals
both lists, concealed at first because together they hold every candidate secret.

<a id="deriver-matcher-addresses"></a>

#### Known payment address

The addresses to look for, one per numbered line, at most 1,000 of up to 512 characters, each
recognised by its form for the selected coin and network; the list holds public addresses only and
is never concealed.

Builds with Dash also take the 40-character HASH160 of a Dash Identity's MASTER authentication
public key and search the identity funding addresses, and the field's label names it while Dash is
the coin or every coin is searched; finding an Identity from its Identity ID or DPNS name needs the
proof-verified Discovery Scanner.

A Zcash unified address is split into its receivers, each searched on its own and each found its
own match: an Orchard or Sapling receiver at any diversifier index of the searched accounts, a
transparent one among the receive addresses of the range.

A shielded match's private keys are its account's viewing keys and Sapling spending key, which
spends from every Sapling address of the account; no Orchard spending key is shown. Cardano base,
enterprise and stake addresses are matched with the keys of their role, and a base address is found
only when its stake key belongs to the same wallet.

USDT and USDC have no addresses of their own: the search compares the addresses of their networks'
coins, and a note under the fields says so while one is chosen.

<a id="deriver-matcher-coin"></a>

#### Coin (Matcher)

Every compatible path of this coin is searched, such as Bitcoin's Legacy, Nested SegWit, Native
SegWit and Taproot accounts, or Dash Core, CoinJoin, Identity funding and Platform. The Dash
Community Edition searches Dash only. "Search every supported coin and derivation profile"
overrides this choice.

USDT (Tether) and USDC are on the list too. A token has no addresses of its own
([tokens and coins](../../../docs/HELP.md#tokens-and-coins)), so choosing one searches the
addresses of its networks' coins, and the note under the fields names them.

A 0x address is searched once for each coin whose tabs give it (Ethereum, Avalanche's C-Chain, BNB
Smart Chain, Polygon and, for USDC, Hedera's ECDSA keys), so one address can give several matches
with the same path; a T… address is searched under Tron, and so on.

Each match names the token, its networks on that coin and the coin's derivation type, such as "USDC
on Ethereum, Arbitrum One, OP Mainnet, Base · Ethereum EOA · BIP44". USDC on Injective is found by
the account's inj1… address. An address that none of the token's networks uses is refused with its
line number.

<a id="deriver-matcher-network"></a>

#### Network (Matcher)

Mainnet or Testnet. It sets the address prefixes and, for most coins, the coin type in the path
(usually `1'` on testnet), so an address is never found on the other network's paths. Choose the
network of the known addresses.

<a id="deriver-matcher-account-start"></a>

<a id="deriver-matcher-account-end"></a>

#### Account range (Matcher)

Account start and Account finish give an inclusive range from 0 to 2,147,483,647 of at most 21
accounts per run: the finish may not be below the start or more than 20 above it. Most wallets use
account 0 only, and a wallet with several numbers them 0, 1, 2 and so on. Every account multiplies
the work, so start with account 0 and widen only when nothing matches.

<a id="deriver-matcher-index-start"></a>

<a id="deriver-matcher-index-count"></a>

#### Index range (Matcher)

Index start is the first address index searched in each branch, from 0 to 2,147,483,647; leave it
at 0 unless the wallet used many addresses or a previous search covered the lower indices. Indices
per branch sets how many consecutive indices each branch of each account derives, from 1 to 5,000
(default 120). The time grows with phrases × accounts × paths × branches × this number.

<a id="deriver-matcher-search-change"></a>

<a id="deriver-matcher-force-all"></a>

#### Search change addresses and every coin

Search change addresses adds each account's change branch where the coin has one, for Dash
including Dash Core, CoinJoin and Platform; turn it on when the known address could be a change
address made when a wallet sent funds.

Search every supported coin and derivation profile searches every coin and profile of the build,
change branches included, instead of the selected coin's paths: for an address whose coin or wallet
you do not know. It is much slower.

<a id="deriver-matcher-run"></a>

<a id="deriver-matcher-cancel"></a>

<a id="deriver-matcher-status"></a>

#### Find wallet matches, Cancel and status

Find wallet matches starts the search, with progress shown as "Checking n/N addresses", "Preparing
n/N seed phrases" and "Scanning n/N wallet structures"; an edit of any field stops it, so a result
always belongs to the fields shown.

Cancel says "Search cancelled." and shows no result at all, so a stopped search cannot pass for one
without matches. A finished search reports "n matches found.", an error such as a phrase line with
a wrong checksum or a passphrase line without a phrase, or that no supplied address was found in
the selected ranges.

<a id="deriver-matcher-results"></a>

#### Matcher results

One row per match: Seed (the phrase's line), Known target (the address, or the receiver of a
unified address, that was found), Wallet structure and Path. For USDT or USDC, Wallet structure
names the token and its networks on that address before the coin's derivation type. "Copy public
matches" and "Save public matches" export the table as TSV without any secret. "Show private keys"
derives each matched path's private fields again into a "Matched private keys" column, the main
private key in Simple mode and every private field in Advanced, which "Copy private matches" and
"Save private matches" export.

When the match is one of several keys at one index, such as a Dash identity funding key or an
identity key, Wallet structure ends with that key's role and Path gives the key's own path.

Simple mode shows and exports that key alone; Advanced mode adds the index's other keys after it,
each field and column named by its key's role, with the key's path. For a Zcash shielded match
these are the account's viewing keys and Sapling spending key; no Orchard spending key is shown.
