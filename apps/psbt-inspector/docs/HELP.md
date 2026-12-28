# PSBT & Multisig Inspector field reference

[Overview](../README.md) · [User guide](GUIDE.md) · [Standards, key formats and coins](../../../docs/HELP.md)

## Contents

- [PSBT & Multisig Inspector](#psbt--multisig-inspector)
  - [Build multisig policy](#build-multisig-policy)
  - [Decode script or descriptor](#decode-script-or-descriptor)
  - [BIP38 keys](#bip38-keys)
  - [Inspect PSBT](#inspect-psbt)
  - [Multisig wallet from public keys](#multisig-wallet-from-public-keys)
  - [Release passport (Inspector)](#release-passport-inspector)
  - [Verify message](#verify-message)
  - [What the Inspector reads](#what-the-inspector-reads)

<a id="inspector-overview"></a>

## PSBT & Multisig Inspector

Choose **Inspect PSBT** for a transaction or **Decode script** for a script or descriptor.
**Build multisig policy** shows the conditions for spending. **Multisig wallet** derives addresses
from cosigner keys. The available tabs depend on the [coin and format](GUIDE.md#coins-and-formats).

**Verify message** checks a public signature. Only **BIP38 keys** handles private keys. The
Inspector cannot sign or broadcast a transaction.

<a id="feature-policy-builder"></a>

### Build multisig policy

Builds one spending script and funding address from public keys: plain M-of-N, or a policy with
timelocks, a hashlock or several paths, such as "two of three keys now, or one recovery
key after a year".

It creates no PSBT and signs nothing
([multisig](../../key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) itself is
explained with the Deriver). The policy is written as Miniscript, compiled with BitcoinerLab
Miniscript and checked against the wrapper's consensus limits and Bitcoin Core's Miniscript rules;
the result is the address, a watch-only descriptor, the script, a safety analysis
and what wallets must support.

The address alone cannot rebuild the policy. Back up the script, the keys in their exact order and
the locks, and for HD cosigners every master [fingerprint](../../../docs/HELP.md#key-fingerprint),
account xpub and the derivation convention.

Many wallets cannot sign custom branches automatically, so test a spend of every path with a small
amount before funding. The Dash Community Edition builds Dash P2SH policies
only, without custom Miniscript.

<a id="inspector-builder-chain"></a>

#### Chain and network (policy builder)

**Coin** is Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin (Dash only in the Dash Community
Edition). Bitcoin Cash, Dash and Dogecoin policies use Legacy P2SH, Litecoin's Native P2WSH or
Legacy P2SH. Dogecoin has no relative locks, so its CSV choices are disabled.

**Network** is Mainnet, Testnet (Testnet / Signet for Bitcoin, Testnet / Chipnet for Bitcoin Cash,
which share address prefixes) or Regtest; Dash and Dogecoin have no Regtest here. It changes only
the address prefix, not the script.

<a id="inspector-output-wrapper"></a>

#### Output wrapper

How the script becomes an address, and its limits. Bitcoin offers every form, Litecoin Native P2WSH
and Legacy P2SH, and Bitcoin Cash, Dash and Dogecoin only **Legacy P2SH**.

- **Native P2WSH** (`bc1q…`, Litecoin `ltc1q…`): the usual multisig choice on a coin with SegWit,
  with a witness script of up to 10,000 bytes and plain multisig up to 20 keys.
- **Legacy P2SH** (`3…`; Dash mainnet `7…`, Litecoin `M…`, Dogecoin `9…` or `A…`, Bitcoin Cash
  `bitcoincash:p…` with its legacy `3…` form): a script of at most 520 bytes, about 15 keys in
  plain multisig at 34 bytes per compressed key. Bitcoin Cash's May 2025 upgrade raised its own
  limits; the page keeps 520 bytes on every coin.
- **Taproot P2TR · Tapscript policy**: one script leaf behind an unspendable "nothing up my sleeve"
  internal key, so no key-path signature can bypass the policy
  ([BIP341](../../../docs/HELP.md#bip341-taproot)); keys become x-only and multisig uses `multi_a`.
- **Taproot P2TR · MuSig2 key path**: one aggregate key
  ([BIP327](../../../docs/HELP.md#bip327-musig2)) that all participants sign together. With no
  script it is N-of-N only, without timelock, and every signer needs the MuSig2 nonce and
  partial-signature protocol.

<a id="inspector-policy-shape"></a>

#### Policy shape

Each shape is a set of spending paths, named in its label. A "now" path is open at once, a "later"
path only after the [timelock](#additional-condition-timelocks).

- **Plain / HODL multisig**: M-of-N; an optional lock delays every spend.
- **HTLC-like**: M-of-N plus a 32-byte secret ([hashlock](#hashlock-commitment)) now, or fallback
  keys later.
- **Staged recovery**: one primary key now, a first recovery key after the first lock, a second
  after the second.
- **Recovery key**: M-of-N now, or one recovery key later.
- **Recovery multisig**: M-of-N now, or R-of-K recovery keys later.
- **Flexible multisig**: a primary M-of-N now, or a backup committee later.
- **Decaying multisig**: M-of-N now, a lower threshold of the same keys later. Over Bitcoin's P2WSH
  and Taproot, where Bitcoin Core's Miniscript allows no repeated key, it is one `thresh()` of the
  keys and one timelock for each signature the threshold drops; Legacy P2SH and the other coins
  keep two branches.
- **Expanding multisig**: M-of-N now, the same keys plus additional ones later. Over Bitcoin's
  P2WSH and Taproot it is one `thresh()` in which each additional key counts only after the
  timelock, so the later threshold is at most the immediate one.
- **Escalating timelocked recovery**: M-of-N now, recovery keys after the first lock, emergency
  keys after the second.
- **Custom Bitcoin Miniscript**: your own fragment (Multi-Chain Edition, Bitcoin only).

Any timelock or hashlock, even on plain multisig, needs wallets and signers that support the exact
Miniscript policy.

A hashlock makes the policy a contract between parties, such as a swap, not ordinary multisig
recovery. OP_RETURN outputs cannot be spent, and vault or cancel covenants are not offered.

Dash runs timelocks and hashlocks in P2SH scripts, but Dash Core's wallet does not sign a custom
branch on its own, and other wallets may not sign or recover one either: rehearse the signing and
recovery of each path before funding.

<a id="inspector-key-order"></a>

#### Key order (Inspector)

The order of the public keys is part of the script, so another order gives another address.
**BIP67 sorted order** ([BIP67](../../../docs/HELP.md#bip67-sorted-multisig-keys)), the default,
sorts the keys by their bytes, so every cosigner gets the same address however
the keys were listed.

**Supplied order** keeps the order entered; choose it only to match an existing wallet built in
that exact order. For Taproot the keys are x-only, and the options read
**Lexicographic x-only order** and **Supplied x-only order**; MuSig2 always sorts.

Which fragment holds the keys, such as `sortedmulti()`, `multi_a()` or a decaying policy's
`thresh()`, depends on the preset, and **Requirement** names it. The
[multisig wallet](#multisig-wallet-from-public-keys) offers the same choice.

<a id="inspector-required-signatures"></a>

#### Required signatures

The M in M-of-N: how many of the listed keys must sign on the immediate path, from 1 to the number
of keys. A policy takes at most 20 keys, the limit of one CHECKMULTISIG script. Staged recovery
fixes it at 1; MuSig2 sets it to the number of participants, because all must sign.

<a id="inspector-timelocks"></a>

#### Additional condition (timelocks)

A timelock delays a spending path
([BIP65, BIP68 and BIP112](../../../docs/HELP.md#bip65-bip68-and-bip112-timelocks)).

- An **absolute** lock (`after(n)`) opens at a block height (**Spend after block height**, below
  500,000,000) or a time (**Spend after Unix time**, 500,000,000 or more, in seconds), the same for
  every coin at the address. The spending transaction must not use a final sequence number. Unix
  time is compared with the median time of the last 11 blocks, which lags the clock
  ([BIP113](https://github.com/bitcoin/bips/blob/master/bip-0113.mediawiki)).
- A **relative** lock (`older(n)`) counts from each coin's confirmation, so every payment waits the
  full delay: **Spend N blocks after confirmation** up to 65,535 blocks, or
  **Relative time after confirmation** in 512-second units, up to 65,535 (about 388 days), rounded
  up so it is never shorter than asked. Dogecoin has not activated these relative locks (BIP68 and
  BIP112), so the page refuses them for Dogecoin; Bitcoin, Bitcoin Cash, Dash and Litecoin enforce
  both kinds.

**Lock value** takes a whole number from 1 to 2,147,483,647; **Time unit** (seconds, minutes,
hours, days or 30-day months) applies to relative time.

<a id="inspector-public-keys"></a>

#### Compressed public keys

The keys of the immediate path, one per line, 1 to 20: 33-byte compressed secp256k1
[public keys](../../../docs/HELP.md#public-key) in hex, starting with `02` or `03`. Each must be a
valid point, and none may repeat.

An account xpub is refused here; the [multisig wallet](#multisig-wallet-from-public-keys) takes
xpubs. The label changes with the shape, as in "Primary compressed public key · exactly one" for
staged recovery.

<a id="inspector-recovery-keys"></a>

#### Recovery keys and their threshold

The keys of the delayed path, one per line, and **Recovery/backup required signatures**, the R of
R-of-K. The label names their role: timelocked fallback keys (HTLC-like), the one recovery key,
backup committee keys, additional expansion keys (expanding multisig) or recovery keys. A decaying
multisig reuses the primary keys and asks only for the threshold.

<a id="inspector-second-lock"></a>

#### Second recovery lock

For staged and escalating recovery: the lock of the last fallback path, of the same kinds as the
[first lock](#additional-condition-timelocks), with its value and, for relative time, its unit. It
should open after the first lock, to keep the fallback order.

<a id="inspector-hashlock"></a>

#### Hashlock commitment

The HTLC-like immediate path also needs a 32-byte secret, the preimage, whose hash equals this
digest; spending publishes it, which is how a swap's other party learns it. **Hashlock commitment**
picks the hash their contract expects: `sha256` or `hash256` (double SHA-256) for 32-byte digests
(64 hex digits), `ripemd160` or `hash160` (SHA-256, then RIPEMD-160) for 20-byte
ones (40 hex digits).

**Commitment digest hex** takes the digest; a digest of another length is refused. Miniscript
requires a preimage of exactly 32 bytes; the
[preimage calculator](#preimage-and-htlc-commitment-calculator) makes one. A hashlock is no backup:
if the preimage is lost, that path can never be used again.

<a id="inspector-ranged-keys"></a>

#### Concrete output for ranged descriptor

For staged recovery a key may be ranged, such as `[fingerprint/48'/0'/0'/2']xpub…/<0;1>/*`. Pick
the first or second multipath branch, usually receive (0) or change (1), and the **Wildcard index**
replacing `*`, 0 to 2,147,483,647; Scure BIP32 derives those child keys for the address shown.

Bitcoin's P2WSH and Taproot descriptors keep the whole range, so a wallet can import every address.
A P2SH address, and a Litecoin P2WSH one, exports as a `raw()` descriptor of that one address, so
keep the ranged keys to make the others; in the Dash Community Edition every policy is P2SH.

<a id="inspector-emergency-keys"></a>

#### Emergency or second recovery keys

For escalating recovery: **Emergency compressed public keys**, one per line, and
**Emergency required signatures**, used after the [second lock](#second-recovery-lock). For staged
recovery the field takes exactly one **Second delayed recovery compressed public key**, with no
threshold.

<a id="inspector-custom-miniscript"></a>

#### Custom Bitcoin Miniscript

In the Multi-Chain Edition, for Bitcoin only. **Bitcoin script context** is SegWit v0 P2WSH
(`multi`, compressed keys) or a Taproot script path (`multi_a`, x-only keys, one leaf behind the
standard unspendable NUMS internal key).

**Custom Miniscript fragment** takes the policy, such as
`andor(pk(02…),sha256(…),and_v(v:pk(03…),older(144)))`. BitcoinerLab validates types and compiles
key checks, timelocks, the four hashlocks, AND/OR/threshold combinators and the wrappers
`a s c t d v j n l u`.

Before it builds anything, the page refuses what Bitcoin Core would refuse as a `wsh()` or `tr()`
descriptor: a hashlock digest that is not exactly 32 bytes (sha256, hash256) or 20 bytes
(ripemd160, hash160) of hex; a timelock or threshold not written in decimal digits; a policy whose
top level is not type B; one that is not sane (a path without a signature, a malleable witness, a
repeated key, in whichever letter case it is written, or height and time locks mixed in one path);
one that no witness can satisfy; and one over the resource limits (in P2WSH 3,600 script bytes, 100
witness items and 201 opcodes, in Tapscript 1,000 stack items).

<a id="inspector-preimage-calculator"></a>

#### Preimage and HTLC commitment calculator

Type a phrase (kept in this page, masked until **Show**) and press **Calculate**. A phrase of
exactly 32 UTF-8 bytes becomes the preimage as it is; any other length is hashed with
SHA-256 to 32 bytes.

The page shows the bytes, the preimage, the rule applied, and the `sha256()`, `hash256()`,
`ripemd160()` and `hash160()` commitments; **Use in HTLC** copies the commitment
into the hashlock field.

A MuSig2 output has no script to hold a hashlock, so with that address type selected the page asks
for another one first. The hashlock path needs the preimage and the signatures of the primary
threshold, such as 2-of-3; the delayed path has its own lock and keys.

Keep the phrase secret all the same: whoever learns it meets the preimage half of the first path.

<a id="inspector-policy-results"></a>

#### Generated policy

**Build address and scripts** reports each branch separately. Compare its funding address and
threshold with the wallet you intend to use.

| Result                                                                           | What to check                                                                            |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Requirement**                                                                  | Each spending path and its key order                                                     |
| **Wallet compatibility**                                                         | Signer requirements. Custom P2SH policies carry the label **ADVANCED CUSTOM**.           |
| **Portable output descriptor**                                                   | The wrapper (`sh`, `wsh` or `tr`) and checksum                                           |
| **Policy expression**                                                            | `after` gives a height or Unix time. `older` gives a delay in blocks or seconds.         |
| **Miniscript fragment**, **Compiled Script ASM**, **Miniscript safety analysis** | The expression, instructions and analysis for the selected script                        |
| **Policy script / Tapscript leaf**                                               | The redeem or witness script or the selected leaf. A MuSig2 key-path output has no leaf. |
| **scriptPubKey**                                                                 | The output script that corresponds to the funding address                                |

Custom P2SH policies and custom policies for coins other than Bitcoin export a `raw(…)` descriptor
of the scriptPubKey. It can watch the output. Keep the original policy for spending.

<a id="inspector-dash-import"></a>

#### Dash Core import commands

For Dash policies the page writes **Full policy descriptor · Dash Core v21+**, an
`importdescriptors` command for the GUI console, only for a plain multisig, `sh(multi(…))` or
`sh(sortedmulti(…))`; **Legacy wallet only · importmulti**, a `dash-cli importmulti` command with
the redeemScript, for every policy; **Fallback · descriptor wallet watch address only**, which
imports only the address, so the wallet sees payments to it but cannot solve the policy; and
**RPC request JSON**, `importdescriptors` for a plain multisig and `importmulti` for any other
policy, saved with **Save RPC JSON**.

All of them use `timestamp:"now"`. A descriptor import scans the chain from its timestamp, so for
an address that has already received funds give an early timestamp or `0`. The importmulti command
also sets `rescan:false` and scans nothing, whatever the timestamp: run `rescanblockchain` after it
to find earlier payments.

<a id="feature-script-decoder"></a>

<a id="feature-descriptor-decoder"></a>

### Decode script or descriptor

**Decode script** lists the byte offset, operation and pushed data for each instruction in raw
Script hex. It shows spending conditions for recognised multisig, single-key,
hashlock and timelock patterns.

For an [output descriptor](../../../docs/HELP.md#bip380-to-bip394-output-script-descriptors), the
policy tree shows the keys, preimages and locks that each branch requires. Check the wrapper,
checksum and wildcard (`*`). When compilation succeeds, compare the script and address at the
selected branch and index.

| Network               | What the tab can interpret                                                                                                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bitcoin               | Wallet descriptors, Taproot, [MuSig2](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki) and Miniscript with BitcoinerLab safety analysis. A [rawtr()](https://github.com/bitcoin/bips/blob/master/bip-0394.mediawiki) output key may commit to hidden scripts. |
| Bitcoin Cash and Dash | Legacy `pk()`, `pkh()`, `sh()`, `multi()`, `sortedmulti()`, `addr()`, `raw()` and supported legacy Miniscript fragments. Unsupported SegWit, Taproot, Schnorr and MuSig2 PSBT fields remain unknown records.                                                                 |
| Litecoin              | Legacy and SegWit (`wpkh()` and `wsh()`). Litecoin Core descriptors omit Taproot and MuSig2.                                                                                                                                                                                 |
| Dogecoin              | Raw Script only. `OP_CHECKSEQUENCEVERIFY` acts as `OP_NOP3` because BIP112 is inactive. It imposes no delay.                                                                                                                                                                 |

The tab refuses arbitrary address expansion and descriptors containing private keys. A valid
[Silent Payments descriptor](https://github.com/bitcoin/bips/blob/master/bip-0392.mediawiki)
requires a private scan key. Supplying two public keys instead makes `sp()` invalid.

<a id="inspector-script-chain"></a>

#### Chain and network (script decoder)

**Coin** chooses the script rules and address format: Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or
Litecoin (Dash only in the Dash Community Edition). A redeem script shows its P2SH address in the
coin's form, with Bitcoin Cash's legacy form or Litecoin's old `3…` form beside it, and its P2WSH
address on Bitcoin and Litecoin.

**Network** chooses the address prefixes: Mainnet, Testnet or Regtest, without Regtest
for Dash and Dogecoin.

<a id="inspector-script-role"></a>

#### Input represents

The same bytes mean different things in each role, so tell the page which kind you pasted. A
**Redeem / witness script** is what a spender reveals, such as multisig `52 21… 21… 52 ae`; the
page adds the addresses that commit to it, P2SH (its HASH160) and, for Bitcoin
and Litecoin, P2WSH (its SHA-256).

A **scriptPubKey** is an output's locking script as an explorer shows it, such as `0020…` (P2WSH)
or `a914…87` (P2SH), decoded as it stands with the address it pays to. The wrong choice gives a
correct but useless result, such as the address of a script nobody will use.

Dash, Dogecoin and Bitcoin Cash have no witness scripts, so for them, and in the Dash Community
Edition, the choice is between **Redeem script**, which adds the
P2SH address, and **scriptPubKey**.

No address is offered for a script that no input could spend, and a **Wrapped address** line says
why: it starts with OP_RETURN, holds an opcode the coin keeps disabled or always invalid, runs a
reserved or undefined opcode on every path, leaves an OP_IF without its OP_ENDIF, holds more than
201 opcodes where the coin counts them, pushes more than the coin allows, or is itself an output
script such as P2SH.

Coins sent to such an address would be lost. A Tapscript leaf, with x-only keys or OP_CHECKSIGADD,
gets no P2SH or P2WSH either: it belongs in a Taproot output.

<a id="inspector-descriptor-branch"></a>

#### Descriptor multipath branch and wildcard index

A ranged descriptor stands for many addresses: `<0;1>` in a key path gives two branches, usually
receive and change, and a trailing `*` a range of indexes. To decode one output,
**Descriptor multipath branch** picks **First / receive** or **Second / change**, and
**Descriptor wildcard index** replaces `*` with 0 to 2,147,483,647, the last unhardened
[BIP32](../../../docs/HELP.md#bip32-hierarchical-deterministic-wallets) index.

Script, address and the Miniscript safety analysis follow that choice, since the analysis reads the
keys derived there; the policy still describes the whole descriptor. A **Repeated public key** row
names the key expressions that give one key on the branch shown, or for `<0;1>` on the other
branch, such as `xpub…/<0;1>/*` and `xpub…/0/*` on the first branch.

Descriptors without `<0;1>` or `*`, and raw scripts, ignore both. So
`wsh(sortedmulti(2,[…]xpub…/<0;1>/*,…))` with Second and 5 gives the sixth change address.

<a id="inspector-script-input"></a>

#### Script hex or output descriptor

One raw script in hex, or one output descriptor, preferably with its 8-character checksum after
`#`: for example `522102…53ae`, `tr(xpub…/0/*,multi_a(…))#…` (Multi-Chain Edition) or
`sh(sortedmulti(…))#…` (Dash Community Edition). The field holds at most 65,536 characters.

**Decode script** decodes it and **Clear tab** in the heading empties the field and puts the tab's
settings back. A descriptor with private keys is refused. A descriptor shows as a policy tree with
its logical requirements and wrappers; raw Script is decoded operation by operation, with a
template inferred only where it is certain.

<a id="inspector-script-results"></a>

#### Decoded script results

**Recognized policy** gives the spending paths in words, with each nested condition in parentheses
and each key by its shortened form, or a raw script's inferred template. **Compiled ASM** shows
readable operations.

**Direct classification** gives the script type, the address it pays to where there is one and its
size in bytes, or a descriptor's type, checksum and range. Wrapper addresses (P2SH, P2WSH) follow,
and for a descriptor its spending-path cards, policy tree and structure.

**Operations** lists every operation with its offset and meaning.

<a id="feature-bip38-decrypt"></a>

### BIP38 keys

Two sub-tabs, Encrypt first. **Encrypt** makes
[BIP38](../../../docs/HELP.md#bip38-passphrase-protected-private-key) encrypted keys, the `6P…`
strings of paper wallets and some exports, from private keys under a password; **Decrypt** recovers
the private keys from such strings.

The keys and the password stay in this page, and scrypt takes about 16 MiB of memory per key. The
page derives the address and checks it against the address hash in the key, so a wrong password
fails instead of giving a wrong key, and so does a coin or network whose address differs.

Where two write the same address, such as Bitcoin and Bitcoin Cash in its legacy form, the hash
matches for both and does not tell which one the key was made for. Only keys without EC
multiplication (prefix bytes `0x01 0x42`) are supported; keys made from an
intermediate code are refused.

Sweep a recovered key into a new wallet address rather than importing it.

<a id="inspector-bip38-inputs"></a>

#### Coin, network, keys and password

**Coin** (Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin; Dash Core alone in the Dash
Community Edition) and **Network** are the original ones, which set the address and WIF version:
BIP38 hashes the coin's own P2PKH address, so on mainnet a Litecoin or Dogecoin key
fails as a Bitcoin one.

Coins that share an address version decrypt each other's keys: Bitcoin Cash, whose legacy address
is Bitcoin's, and the testnets of Bitcoin, Bitcoin Cash and Litecoin. A Bitcoin Cash key is taken
to hash the legacy address, as BIP38's paper wallets wrote it; a key whose generator hashed the
CashAddr text is refused as a wrong password.

**Encrypted private keys · BIP38 · one per line** takes up to 200 keys starting with `6P`,
separated by lines, spaces, commas or semicolons, with repeats read once. **BIP38 password** is
masked until **Show**.

**Decrypt keys** works one key at a time ("Decrypting 3 of 10…"); **Clear tab** in the heading
empties the fields and results of both sub-tabs and puts their settings back.

<a id="inspector-bip38-results"></a>

#### Recovered keys (BIP38)

One card per key, with **Verified P2PKH address** (for Bitcoin Cash its CashAddr, with the
**Legacy address** that BIP38 hashed below it), **Public-key encoding** (compressed or
uncompressed), **Private key · WIF** ([format](../../../docs/HELP.md#wif-wallet-import-format)) and
**Private key · hexadecimal**, each with a copy button; the private keys stay hidden until
**Show private keys**.

A failed key shows "could not be decrypted with this password and network". Check the address
against your backup before importing.

<a id="inspector-bip38-encrypt-inputs"></a>

#### Encrypt: coin, keys and password

**Coin** and **Network** choose the P2PKH address that BIP38 hashes into the encrypted key, as on
Decrypt: a key encrypted for Litecoin reads as a wrong password in a Bitcoin wallet. Bitcoin Cash
keys hash the legacy form of the address, as Bitcoin Cash wallets with BIP38 read them.

**BIP38 password** and **Confirm password** must match, and both are masked until **Show**, as the
private keys are. **Encrypt keys** works one key at a time ("Encrypting 3 of 10…"), and each
encrypted key is decrypted again before it shows: one that does not give back its key is refused.

When it ends, the passwords are emptied and the key field is masked again; **Clear tab** in the
heading empties the fields and results of both sub-tabs and puts their settings back. A weak
password is the weak point: anyone with the encrypted key can test guesses against its address
hash, slowed only by scrypt.

Losing the password loses the key.

<a id="inspector-bip38-plain-keys"></a>

**Private keys · WIF or hexadecimal · one per line** takes up to 200 keys, masked until **Show**. A
[WIF](../../../docs/HELP.md#wif-wallet-import-format) key must carry the WIF version of the coin
and network chosen, and its last byte says whether its public key is compressed; the encrypted key
keeps that choice, so it gives the same address.

A key of 64 hexadecimal digits is read as one with a compressed public key, the
form wallets make today.

<a id="inspector-bip38-encrypt-results"></a>

#### Encrypted keys (BIP38)

One card per key, with **Encrypted private key · BIP38** (`6P…`), the **Verified P2PKH address** it
encrypts for (for Bitcoin Cash its CashAddr, with the **Legacy address** that BIP38 hashed below
it) and **Public-key encoding**, each with a copy button.

An encrypted key needs its password, so the cards show openly. A failed key shows why: a key in
another form, a WIF of another coin or network, or "could not be encrypted".

<a id="feature-psbt-decoder"></a>

### Inspect PSBT

Decodes a partially signed transaction
([BIP174](../../../docs/HELP.md#bip174-and-bip370-partially-signed-transactions); version 2,
[BIP370](../../../docs/HELP.md#bip174-and-bip370-partially-signed-transactions), carries the
transaction in separate fields) so you see what a signer is about to sign.

PSBTs of Bitcoin Cash, Dash, Dogecoin and Litecoin are read in version 0 only, each with the fields
its own implementation defines; any other field is kept and shown as unknown. The page checks the
`70736274ff` magic bytes and the key-value maps, names every known field (BIP174, BIP370, Taproot
fields of [BIP371](https://github.com/bitcoin/bips/blob/master/bip-0371.mediawiki), MuSig2 fields
of [BIP373](https://github.com/bitcoin/bips/blob/master/bip-0373.mediawiki)) and keeps unknown and
proprietary records visible.

It checks relationships inside the PSBT, such as a supplied previous transaction against the input
it funds, but verifies no signatures and queries no blockchain. Before signing a PSBT someone else
prepared, compare its outputs, amounts, fee and change paths with what you expect.

<a id="inspector-psbt-chain"></a>

#### Coin and network (Inspect PSBT)

**Coin** chooses the parser and its chain rules; you must choose it, because a PSBT does not say
which chain it belongs to. **Network** sets how output scripts show as addresses: Mainnet, Testnet
(Testnet / Signet for Bitcoin, Testnet / Chipnet for Bitcoin Cash, which share prefixes) or
Regtest, which Dash and Dogecoin do not have here.

The envelope gives no safe hint of the chain, so the page never guesses it. What
each coin's PSBT can hold:

- **Bitcoin**: version 0 and 2 with every field of BIP174, BIP370, BIP371 (Taproot) and BIP373
  (MuSig2). Amounts in BTC and sat.
- **Bitcoin Cash**: [Bitcoin Cash Node](https://gitlab.com/bitcoin-cash-node/bitcoin-cash-node)'s
  format, whose input UTXO record (type `0x00`) is the previous output alone, its amount and
  script, not the whole previous transaction, so the page cannot bind it to the input it funds. No
  SegWit or Taproot. Addresses show in [CashAddr](../../../docs/HELP.md#cashaddr) with the legacy
  form beside them, signatures must carry `SIGHASH_FORKID` (`0x40`), and a partial signature may be
  Schnorr. An output with CashTokens shows its token category, NFT and fungible amount on a
  **Tokens** row, and its address from the script after the token data. A 32-byte P2SH output
  (P2SH32) is named with its 256-bit CashAddr, and a decoded redeem script shows its P2SH32 address
  beside its P2SH one. Amounts in BCH and sat.
- **Dash**: Dash Core's version 0, without SegWit or Taproot, with its special transactions.
  Amounts in DASH and duffs.
- **Dogecoin**: Dogecoin Core has no PSBT commands; PSBTs come from libraries such as
  [libdogecoin](https://github.com/dogecoinfoundation/libdogecoin), whose format the page follows:
  version 0, the fields of BIP174 without the witness ones, legacy scripts only. Amounts in DOGE
  and koinu.
- **Litecoin**: Litecoin Core's version 0 with BIP174's first fields, SegWit and Taproot outputs
  (`ltc1…`) and P2SH addresses in the `M…` form with the old `3…` form beside them. Litecoin Core
  writes no MWEB data into a PSBT and defines no MWEB field, so any such record shows as an unknown
  field and is not decoded. Amounts in LTC and litoshis.

<a id="inspector-psbt-input"></a>

#### PSBT in Base64 or hexadecimal

Base64 (starting `cHNidP8`) or hexadecimal (starting `70736274ff`), at most 16 MiB once decoded.
**Inspect PSBT** decodes it and **Clear tab** in the heading empties the field and puts Coin and
Network back. Changing the text, chain or network hides the previous result, so the result always
matches the current fields.

<a id="inspector-psbt-summary"></a>

#### Decoded package summary

The chain parser, PSBT version, input and output counts, how many input values were supplied, the
signing state (unsigned, partly signed or finalised), whether every input has UTXO information, how
many inputs, and outputs where any, carry
[BIP32](../../../docs/HELP.md#bip32-hierarchical-deterministic-wallets) key origins for the
signers, and how many unknown or pass-through records were kept.

Unknown records open the raw maps automatically.

<a id="inspector-psbt-accounting"></a>

#### Transaction accounting and fee

**Supplied input total** and **Output total** sum the amounts.
**Fee from supplied UTXOs (not chain-verified)**, inputs minus outputs, appears only when every
input carries its previous output; a PSBT without inputs says so instead.

**Fee / current unsigned size** gives it per virtual byte (vB) of the unsigned transaction on
Bitcoin and Litecoin, and per byte on Bitcoin Cash, Dash and Dogecoin, which have no
SegWit and so no virtual size.

It is in the coin's smallest unit (sat, duffs, koinu or litoshis), and signatures enlarge the
transaction, so it is not the final rate. All amounts come from the PSBT,
unchecked against the blockchain.

If outputs exceed inputs, the fee reads "Negative" with the shortfall and the matrix row "Supplied
inputs cover the outputs" **Failed**; BIP174 treats this as no decoding error, so the PSBT is still
shown, but it cannot be valid until its inputs or outputs change.

<a id="inspector-psbt-verification-matrix"></a>

#### Verification matrix

One table for the global map and one per input. Each row names a relationship and its status:
**Internally verified** (checked against data inside this PSBT),
**Not verified**, **Failed** or **N/A**.

The rows cover the UTXO binding, PSBT framing and field schema, redeem and witness script
commitments, hash preimages, MuSig2 participant aggregation, Taproot control blocks, PSBT v2
locktime requirements and transaction-modifiable flags, and whether the supplied
inputs cover the outputs.

A coin gets only the rows of the fields its PSBT format defines: Dash, Dogecoin and Bitcoin Cash,
whose PSBTs have no witness script, get a "Redeem script commitment" row; hash preimages are
checked for Bitcoin and Dash, and Taproot control blocks, PSBT v2 locktimes and the
transaction-modifiable flags for Bitcoin only.

One more row appears, as **Failed**, only when an output of the previous transaction that the input
does not spend holds more than the coin's whole supply: no such transaction exists. Those three
coins have no SegWit: a redeemScript in the form of a witness program is named by its form only and
runs as ordinary Script.

Signature fields are checked for structure only, so "Not verified" is expected there. The rows that
do not apply are named together on one **Not applicable** line. A PSBT of more than four inputs
folds each input's checks to one line with their counts, and its signing commitments to one line
with its sighash; a block with a failed check, or with an unusual sighash, stays open. "Not
verified" alone keeps a block folded, as signatures are never verified offline.

<a id="inspector-psbt-signing-commitments"></a>

#### Signing commitments and transaction mutability

Per input: whether it is signed, the protocol (ECDSA for legacy and SegWit v0, Schnorr for Taproot,
[BIP341](../../../docs/HELP.md#bip341-taproot)), the sighash type (`SIGHASH_DEFAULT`, `ALL`,
`NONE`, `SINGLE`, with or without `ANYONECANPAY`) and what the signature commits to (this input,
the other inputs and sequences, the outputs, the input amount), plus replace-by-fee signalling,
locktime and relative locktime.

An unsigned input without a sighash field leaves the type to its signer. A finalized input has no
such field, since the finalizer clears it: its signatures and their types are in the final scripts,
which the page does not read.

An unusual sighash is flagged "⚠ Unusual or inconsistent signing policy": it lets others change
parts of the transaction after you sign.

On Bitcoin Cash every input uses BIP143's digest with `SIGHASH_FORKID`, which commits the input
amount; a sighash without that flag is marked invalid, and `SIGHASH_UTXOS` also commits every spent
output. Bitcoin Cash Node and Dash Core replace no transaction, so their RBF row says so; Dogecoin
enforces no relative lock (BIP68), so its inputs have no relative locktime row.

Legacy `SIGHASH_SINGLE`, unlike its SegWit and Taproot forms, commits the output at the input's
index and the earlier outputs only as blank placeholders, fixing their number but
not their amounts and scripts.

Pay to Anchor (P2A, version 1 with a two-byte program), a version 2 program or a version 1 program
inside P2SH reads "Witness vN · no signature hash defined": BIP141 gives such versions no spending
rules, and BIP341 covers only native version 1 with a 32-byte program.

A version 0 program must have 20 or 32 bytes; one of another length, native or inside P2SH, reads
"Invalid witness v0 program of N bytes · no spend can satisfy it", and no commitment is named for
it.

<a id="inspector-psbt-transaction"></a>

#### Unsigned transaction, inputs and outputs

**Unsigned transaction** shows the transaction ID, serialized size, version and locktime, with
virtual size and weight on Bitcoin and Litecoin, the networks with SegWit, and the Dash transaction
type and special payload on Dash: for a version 0 PSBT, of the transaction it carries; for a
version 2 PSBT, of the one BIP370 builds from its records, under
**Unsigned transaction (PSBT v2)**.

A version 2 PSBT whose inputs' required locks cannot be met together has no such transaction and
shows only **Inputs and outputs (PSBT v2)**. Each input shows its previous output `txid:vout`, its
sequence in hex and decimal, its value and the referenced output; each output its amount, script
type, address, script ASM and scriptPubKey.

<a id="inspector-psbt-raw-maps"></a>

#### Raw and advanced PSBT maps

The exact key-value records of the global, input and output maps, with field name, key data, value
and interpretation. Unknown and proprietary fields are listed unchanged, so nothing in
the PSBT is hidden.

Extended public keys, key origins, partial signatures, Taproot keys and leaves and MuSig2
participant fields are decoded where the field type is known. The transaction-modifiable flags of a
version 2 PSBT are read one by one, each set or clear: inputs modifiable, outputs modifiable and
Has SIGHASH_SINGLE, with any undefined bits named apart.

<a id="feature-multisig-wallet"></a>

### Multisig wallet from public keys

Builds a watch-only multisig wallet from cosigners' public material
([multisig](../../key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) itself is
explained with the Deriver).

One compressed child public key per cosigner gives one address; account xpubs or Dash Core signer
descriptors give receive and change ranges with descriptors and import commands. It serves Bitcoin,
Bitcoin Cash, Dash and Litecoin; Dogecoin Core has no descriptor wallet, so Dogecoin P2SH multisig
is built in [Build multisig policy](#build-multisig-policy).

At each index, every cosigner's child key at that branch and index goes into one multisig script,
hashed into a P2SH or P2WSH address; results rebuild on any change of keys, threshold, network,
order, wrapper, branches or range.

All cosigners must use the same keys, order, wrapper and derivation family, or addresses differ:
compare receive and change addresses with each before funding. Public keys do not contain or
recover private keys.

For Dash the page follows the [Purpose48](../../../docs/HELP.md#dash-multisig-purpose48) P2SH paths
`m/48'/5'/account'/0'` (testnet `m/48'/1'/account'/0'`), or combines
[Dash Core signer](../../../docs/HELP.md#dash-multisig-core-pkh-signer) `pkh(…/0/*)` descriptors
from `listdescriptors` into `sh(sortedmulti(…))`.

The Dash Community Edition builds P2SH only.

<a id="inspector-wallet-settings"></a>

#### Multisig wallet settings

**Coin** and **Network** work as in the other panels; mainnet needs `xpub`, testnet `tpub`.
**Output wrapper** is Legacy P2SH (1 to 15 keys) or, for Bitcoin and Litecoin, Native P2WSH (1 to
20 keys; Litecoin Core imports at most 15). **Key order** is
[BIP67 sorted or supplied order](#key-order-inspector).

**Required signatures** runs from 1 to the number of keys. **Start index** and
**End index for xpub ranges** default to 0 and 19, the first 20 entries, and allow at most 200
addresses per branch at once. Each takes a whole number; a blank field is refused, not read as 0.

**Branches** are **Receive /0** and **Change /1**.

<a id="inspector-wallet-keys"></a>

#### Compressed child public keys or account xpubs

One cosigner per line; the page detects the input type. If every line is a compressed child public
key, it builds one concrete address, so take each signer's child key at the same
agreed branch and index.

If every line is an xpub or tpub (optionally with its key origin `[fingerprint/path]`) or a
checksummed public signer descriptor, it derives a ranged wallet. Never paste a private descriptor.
See [extended keys](../../../docs/HELP.md#extended-keys).

<a id="inspector-wallet-results"></a>

#### Multisig wallet outputs

A table of addresses with their use, path and address. **Simple** shows those columns; **Advanced**
adds the public keys, scriptPubKey and redeem script of each row. When both branches are built, the
**Receive addresses** and **Change addresses** tabs switch between them; a wallet of one branch
shows its rows without tabs. **Select all**, **Select none** and **Invert selection** select rows.

<a id="inspector-wallet-export"></a>

#### Copy and save (multisig wallet)

**Clipboard format** chooses human-readable structured text, plain values or a tab-separated table.
**Copy addresses**, **Copy public keys** and **Copy selected** copy the selected rows of both
branches; **Copy all displayed fields** copies the shown tab in the shown mode. **Save selected**
saves the selected rows as `multisig-wallet-selected.txt` or `.tsv`.

<a id="inspector-wallet-import"></a>

#### Descriptors and import commands

Advanced mode shows the receive and change descriptors, an **Import command** that creates a blank
watch-only descriptor wallet and runs `importdescriptors` over the chosen range (the same request
as **Import JSON**), and **Derivation details** with every key origin and the index range.

The command uses `timestamp "now"`; for a wallet already in use, replace it with the time of its
earliest use and rescan. It runs with `bitcoin-cli` or `dash-cli`. Litecoin Core v0.21 has no
descriptor wallets, so for Litecoin the command creates a blank watch-only legacy wallet and
imports the same descriptors over the range with `importmulti`, each address watch-only.

That wallet takes multisig scripts of at most 15 keys, so for a Litecoin P2WSH wallet of 16 to 20
keys the page gives no import command or JSON and says why; the addresses,
descriptors and scripts stay the same.

Bitcoin Cash Node has no descriptor wallet, so for Bitcoin Cash the page gives no import command
and leaves **Import JSON** out: keep the descriptors, redeem scripts and key origins instead.

<a id="inspector-release-passport"></a>

### Release passport (Inspector)

Identifies the build; the
[Deriver's passport](../../key-derivation/docs/HELP.md#release-passport-deriver) explains its rows.
The Inspector's runtime row reads "offline main thread", and every workflow stays blocked until the
build's features pass their known-answer tests; [SELF_TESTS.md](../../../docs/SELF_TESTS.md) lists
the checks.

Below the grid, folded lines hold the full self-test's results and the embedded libraries with
their licences, and the line "What this build reads" sums up in its "?" what the build inspects and
makes ([What the Inspector reads](#what-the-inspector-reads)).

<a id="inspector-passport-coins"></a>

#### Included coins (Inspector)

The coins this build reads, by name: Bitcoin, Bitcoin Cash, Dash, Dogecoin and Litecoin in the
Multi-Chain Edition, Dash alone in the Dash Community Edition. A custom build lists exactly the
coins it was built with, which explains a coin missing from a tab's menu.

<a id="inspector-passport-full-self-test"></a>

#### Run the full self-test (Inspector)

Repeats the startup checks with the slower vectors, such as BIP-322 and BIP38, on public test data
only. The line under the button gives the summary, "Every check passed: n checks in t s", or names
the check that failed, and the Self-test cell's "Full:" line shows the result.

<a id="inspector-passport-full-results"></a>

#### Full self-test results (Inspector)

The folded line "Full self-test results (n)", which appears once the full self-test has run and
reads "(n passed, 1 failed)" after a failure. Its table lists every check with its time; a failed
check is the last row, in red, and the table then opens by itself.

<a id="feature-message-verification"></a>

### Verify message

Checks that whoever controls an address signed this exact text
([message signing](../../key-derivation/docs/HELP.md#message-signing-and-verification)); no private
key is asked for. For Bitcoin, the pinned btcutil verifier and its Script engine check
[BIP322](../../../docs/HELP.md#bip322-generic-signed-messages) legacy, simple, full and
proof-of-funds signatures; a `smp`, `ful` or `pof` prefix names the format, and unprefixed simple
signatures from before BIP322 was final are accepted. 65-byte compact signatures
([BIP137](../../../docs/HELP.md#bip137-compact-message-signatures)) are checked for P2PKH only, as
BIP322 allows; on a P2SH, SegWit or Taproot address a compact signature, Electrum's or Trezor's
alike, gets "Compact signature format not accepted for this address type" instead of
a VALID or INVALID result.

For Dash, Dash Core compact P2PKH signatures are checked with the domain
`DarkCoin Signed Message:\n`. For Litecoin, compact signatures use `Litecoin Signed Message:\n`:
Litecoin Core's for `L…` addresses, and BIP137's typed headers for its `M…`
and `ltc1…` SegWit addresses.

For Bitcoin Cash, compact P2PKH signatures use Bitcoin's domain, as Bitcoin Cash Node and Electron
Cash write them, and one signature proves the CashAddr and its legacy form. For Dogecoin, Dogecoin
Core compact P2PKH signatures use `Dogecoin Signed Message:\n`.

VALID means only that the signature matches the address and the exact bytes of the message: it does
not prove who you are talking to, and one extra space fails.

<a id="inspector-verify-inputs"></a>

#### Coin, address, message and signature

**Coin** is Bitcoin, Bitcoin Cash, Dash Core, Dogecoin or Litecoin, and **Network** sets the
address prefixes. **Claimed signer address** is the address the signer claims, and
**Exact message** the text exactly as signed.

**Signature** is Base64; a compact signature must decode to 65 bytes with a header byte from 27 to
34, or to 42 for Litecoin's BIP137 headers. **Verify signature** runs the check, **Clear tab** in
the heading empties the fields and puts Coin and Network back, and any edit
hides the previous result.

<a id="inspector-verify-results"></a>

#### Verification result (Inspector)

**Result** reads VALID or INVALID for the claimed address and exact message. **Format** names the
format, such as BIP-322 simple, full or proof of funds, Bitcoin compact P2PKH (BIP137), or Dash
Core compact P2PKH with a compressed or uncompressed key.

**Message domain** gives the BIP322 tagged hash or the signed-message prefix. **Address checked**
and **Recovered public key** show the key that a compact signature recovers; a BIP322 proof is
checked by running its scripts, so no key is recovered from it.

**Time constraints** lists a BIP322 proof's timelocks, or "Not applicable".

<a id="inspector-scope"></a>

### What the Inspector reads

The passport's line "What this build reads" sums this section up in its "?". A custom build names
only the reading and building workflows it contains, and a build with only Verify message or BIP38
keys has no such line. The Dash Community Edition names only the Dash part described in the
[chapter's introduction](#psbt--multisig-inspector), without Custom Bitcoin Miniscript
or Scure BTC Signer.

[Inspect PSBT](#inspect-psbt) reads Bitcoin PSBTs of version 0
([BIP174](../../../docs/HELP.md#bip174-and-bip370-partially-signed-transactions)) and version 2
(BIP370), naming the Taproot fields of BIP371 and the MuSig2 fields of BIP373, and version 0 PSBTs
of Bitcoin Cash, Dash, Dogecoin and Litecoin in the formats of Bitcoin Cash Node, Dash Core,
libdogecoin and Litecoin Core ([what each holds](#coin-and-network-inspect-psbt)).

[Decode script or descriptor](#decode-script-or-descriptor) reads raw Script in hex, operation by
operation, and output descriptors with Miniscript: for Bitcoin the usual wallet descriptors,
Taproot, MuSig2 `musig(…)` keys and Miniscript trees with hashlocks and timelocks, for Bitcoin Cash
and Dash the legacy descriptors and Miniscript fragments, and for Litecoin those with its SegWit
descriptors; Dogecoin has no descriptors.

BitcoinerLab Miniscript adds a safety analysis of the Miniscript it recognises.
[Verify message](#verify-message) and [BIP38 keys](#bip38-keys) read signed messages and
BIP38-encrypted keys.

The Inspector makes two things from public keys. [Build multisig policy](#build-multisig-policy)
makes one spending script: plain M-of-N, or paths that open after a CLTV or CSV timelock (CLTV only
on Dogecoin) or with a hashlock preimage.

Its presets follow the templates of wallets such as Nunchuk: Plain / HODL multisig with a lock is
Nunchuk's Zen HODL, M-of-N after the lock, and the flexible, decaying, expanding, staged and
escalating presets cover the usual recovery shapes.

In the Multi-Chain Edition, Custom Bitcoin Miniscript takes any other exact policy tree. Check that
your wallets import the descriptor and can sign every path before funding;
[Policy shape](#policy-shape) says why hashlocks and custom Dash branches need more care.

[Multisig wallet from public keys](#multisig-wallet-from-public-keys) makes watch-only wallets,
with the same addresses, descriptors and import commands every time for the
same cosigners and settings.

The Inspector never signs or broadcasts a transaction and sends nothing over the network. It makes
no MuSig2 secret nonce and no partial signature, so it cannot take part in a MuSig2 signing round.
It does not expand a descriptor into arbitrary addresses: it decodes the one branch and index you
choose. Descriptors with private keys are not supported.

The passport lists Scure BTC Signer (`@scure/btc-signer`) among its libraries. Despite the name,
the Inspector uses only its public-key routines: MuSig2 key sorting and aggregation
([BIP327](../../../docs/HELP.md#bip327-musig2)) and Taproot output keys with their tweaks.

With them it computes and cross-checks the addresses of `musig(…)` descriptors, their
[BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) aggregate keys and the
Taproot outputs of its policies. It calls none of the library's signing code.
