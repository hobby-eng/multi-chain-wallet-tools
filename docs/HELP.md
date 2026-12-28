# Standards, keys and networks

[Documentation](README.md)

Field references by tool

[Deriver](../apps/key-derivation/docs/HELP.md) · [Discovery Scanner](../apps/discovery-scanner/docs/HELP.md) · [Activity Viewer](../apps/activity-viewer/docs/HELP.md) · [PSBT & Multisig Inspector](../apps/psbt-inspector/docs/HELP.md)

## Contents

<details>
<summary>Browse standards, curves, keys, phrases and coins</summary>

- [Standards](#standards)
  - [ADR-036: Cosmos arbitrary message signing](#adr-036-cosmos-arbitrary-message-signing)
  - [BIP16: Pay to script hash](#bip16-pay-to-script-hash)
  - [BIP21: Payment URIs](#bip21-payment-uris)
  - [BIP32: Hierarchical deterministic wallets](#bip32-hierarchical-deterministic-wallets)
  - [BIP38: Passphrase-protected private key](#bip38-passphrase-protected-private-key)
  - [BIP39: Recovery phrases](#bip39-recovery-phrases)
  - [BIP43: Purpose field](#bip43-purpose-field)
  - [BIP44: Multi-account hierarchy](#bip44-multi-account-hierarchy)
  - [BIP45: P2SH multisig hierarchy](#bip45-p2sh-multisig-hierarchy)
  - [BIP48: Multi-script multisig hierarchy](#bip48-multi-script-multisig-hierarchy)
  - [BIP49: Nested SegWit accounts](#bip49-nested-segwit-accounts)
  - [BIP65, BIP68 and BIP112: Timelocks](#bip65-bip68-and-bip112-timelocks)
  - [BIP67: Sorted multisig keys](#bip67-sorted-multisig-keys)
  - [BIP84: Native SegWit accounts](#bip84-native-segwit-accounts)
  - [BIP85: Deterministic entropy](#bip85-deterministic-entropy)
  - [BIP86: Single-key Taproot accounts](#bip86-single-key-taproot-accounts)
  - [BIP87: Generic multisig hierarchy](#bip87-generic-multisig-hierarchy)
  - [BIP93: Codex32](#bip93-codex32)
  - [BIP137: Compact message signatures](#bip137-compact-message-signatures)
  - [BIP141: Segregated Witness](#bip141-segregated-witness)
  - [BIP173 and BIP350: Bech32 and Bech32m](#bip173-and-bip350-bech32-and-bech32m)
  - [BIP174 and BIP370: Partially signed transactions](#bip174-and-bip370-partially-signed-transactions)
  - [BIP322: Generic signed messages](#bip322-generic-signed-messages)
  - [BIP327: MuSig2](#bip327-musig2)
  - [BIP340: Schnorr signatures](#bip340-schnorr-signatures)
  - [BIP341: Taproot](#bip341-taproot)
  - [BIP352: Silent Payments](#bip352-silent-payments)
  - [BIP380 to BIP394: Output script descriptors](#bip380-to-bip394-output-script-descriptors)
  - [CIP-3: Cardano wallet key generation](#cip-3-cardano-wallet-key-generation)
  - [CIP-5: Bech32 prefixes for Cardano](#cip-5-bech32-prefixes-for-cardano)
  - [CIP-8 and CIP-30: Cardano message signing](#cip-8-and-cip-30-cardano-message-signing)
  - [CIP-11 and CIP-1852: Cardano HD wallets and the stake key](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)
  - [CIP-19: Cardano addresses](#cip-19-cardano-addresses)
  - [DIP2: Special transactions](#dip2-special-transactions)
  - [DIP9: Feature derivation paths](#dip9-feature-derivation-paths)
  - [DIP13: Identities in HD wallets](#dip13-identities-in-hd-wallets)
  - [DIP14 and DIP15: DashPay and 256-bit child indexes](#dip14-and-dip15-dashpay-and-256-bit-child-indexes)
  - [DIP17 and DIP18: Dash Platform payment keys and addresses](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)
  - [DIP28: Evolution masternodes](#dip28-evolution-masternodes)
  - [EIP-55: Checksummed Ethereum addresses](#eip-55-checksummed-ethereum-addresses)
  - [EIP-155: Chain IDs](#eip-155-chain-ids)
  - [EIP-191: Signed data](#eip-191-signed-data)
  - [HIP-820: Hedera message signing](#hip-820-hedera-message-signing)
  - [NEP-413: NEAR message signing](#nep-413-near-message-signing)
  - [SEP-5: Stellar key derivation](#sep-5-stellar-key-derivation)
  - [SEP-23: Stellar StrKey](#sep-23-stellar-strkey)
  - [SEP-53: Stellar message signing](#sep-53-stellar-message-signing)
  - [SLIP-10: Key derivation on other curves](#slip-10-key-derivation-on-other-curves)
  - [SLIP-39: Shamir's secret sharing for mnemonic codes](#slip-39-shamirs-secret-sharing-for-mnemonic-codes)
  - [SLIP-44: Registered coin types](#slip-44-registered-coin-types)
  - [SLIP-132: Extended key version bytes](#slip-132-extended-key-version-bytes)
  - [TIP-191: Tron signed messages](#tip-191-tron-signed-messages)
  - [TON phrase (ton-crypto)](#ton-phrase-ton-crypto)
  - [ZIP-32: Shielded HD wallets](#zip-32-shielded-hd-wallets)
  - [ZIP-173: Bech32 for Zcash](#zip-173-bech32-for-zcash)
  - [ZIP-316: Unified addresses and viewing keys](#zip-316-unified-addresses-and-viewing-keys)
- [Elliptic curves](#elliptic-curves)
  - [BLS12-381](#bls12-381)
  - [Curves, signatures and addresses by coin](#curves-signatures-and-addresses-by-coin)
  - [Ed25519](#ed25519)
  - [Jubjub](#jubjub)
  - [Pallas and Vesta](#pallas-and-vesta)
  - [secp256k1](#secp256k1)
- [Keys and formats](#keys-and-formats)
  - [Avalanche X-Chain and P-Chain addresses](#avalanche-x-chain-and-p-chain-addresses)
  - [Base58Check](#base58check)
  - [Cardano addresses and keys](#cardano-addresses-and-keys)
  - [CashAddr](#cashaddr)
  - [Checksums](#checksums)
  - [Cosmos and Injective addresses](#cosmos-and-injective-addresses)
  - [Dash masternode key forms](#dash-masternode-key-forms)
  - [Dash Platform address](#dash-platform-address)
  - [Dash shielded address](#dash-shielded-address)
  - [Derivation path](#derivation-path)
  - [Extended keys](#extended-keys)
  - [Hardened and normal derivation](#hardened-and-normal-derivation)
  - [Hedera keys and account alias](#hedera-keys-and-account-alias)
  - [Hex](#hex)
  - [Key fingerprint](#key-fingerprint)
  - [NEAR implicit account and keys](#near-implicit-account-and-keys)
  - [Output descriptor and account export](#output-descriptor-and-account-export)
  - [Private key](#private-key)
  - [Public key](#public-key)
  - [Receive and change addresses](#receive-and-change-addresses)
  - [Seed, master key and account keys](#seed-master-key-and-account-keys)
  - [Solana address and key](#solana-address-and-key)
  - [Tokens and coins](#tokens-and-coins)
  - [TON address](#ton-address)
  - [Tron address](#tron-address)
  - [WIF (Wallet Import Format)](#wif-wallet-import-format)
  - [XRP classic address](#xrp-classic-address)
  - [Zcash address and key forms](#zcash-address-and-key-forms)
- [The recovery phrase](#the-recovery-phrase)
  - [What a recovery phrase is](#what-a-recovery-phrase-is)
  - [From random bits to words](#from-random-bits-to-words)
  - [Why the last word is constrained](#why-the-last-word-is-constrained)
  - [The word list](#the-word-list)
  - [From words to the seed](#from-words-to-the-seed)
  - [12 or 24 words](#12-or-24-words)
  - [Mistakes in the words and what they do](#mistakes-in-the-words-and-what-they-do)
- [Coins and networks](#coins-and-networks)
  - [Arbitrum One](#arbitrum-one)
  - [Avalanche](#avalanche)
  - [Base](#base)
  - [Bitcoin](#bitcoin)
  - [Bitcoin Cash](#bitcoin-cash)
  - [BNB Smart Chain](#bnb-smart-chain)
  - [Cardano](#cardano)
  - [Cosmos](#cosmos)
  - [Dash](#dash)
  - [Dogecoin](#dogecoin)
  - [Ethereum](#ethereum)
  - [Ethereum Classic](#ethereum-classic)
  - [Gnosis](#gnosis)
  - [Hedera](#hedera)
  - [Injective](#injective)
  - [Litecoin](#litecoin)
  - [NEAR](#near)
  - [OP Mainnet](#op-mainnet)
  - [Polygon](#polygon)
  - [Solana](#solana)
  - [Stellar](#stellar)
  - [TON](#ton)
  - [Tron](#tron)
  - [USDC](#usdc)
  - [USDT (Tether)](#usdt-tether)
  - [XRP](#xrp)
  - [Zcash](#zcash)

</details>

## Standards

A standard here is a published design document that wallets follow so that one phrase gives the
same keys and addresses everywhere; nothing obliges a wallet to adopt one. Each entry says what the
standard defines, the part the tools use and where. Only standards that the tools
implement or name are listed.

An entry notes when its standard was still a Draft in its repository's index on 2026-12-13, and
names the editions only when the Dash Community Edition uses the standard too; otherwise only the
Multi-chain edition does. The series:

- BIPs, Bitcoin Improvement Proposals: [bitcoin/bips](https://github.com/bitcoin/bips).
- SLIPs, SatoshiLabs Improvement Proposals, for what reaches beyond Bitcoin:
  [satoshilabs/slips](https://github.com/satoshilabs/slips).
- EIPs and ERCs for Ethereum: [eips.ethereum.org](https://eips.ethereum.org/).
- ZIPs for Zcash: [zcash/zips](https://github.com/zcash/zips).
- CIPs for Cardano: [cardano-foundation/CIPs](https://github.com/cardano-foundation/CIPs).
- DIPs for Dash: [dashpay/dips](https://github.com/dashpay/dips).
- SEPs for Stellar:
  [stellar/stellar-protocol](https://github.com/stellar/stellar-protocol/tree/master/ecosystem).
- NEPs for NEAR: [near/NEPs](https://github.com/near/NEPs).
- TIPs for Tron: [tronprotocol/tips](https://github.com/tronprotocol/tips).
- HIPs for Hedera:
  [hashgraph/hedera-improvement-proposal](https://github.com/hashgraph/hedera-improvement-proposal).
- ADRs, the Cosmos SDK's architecture decision records:
  [cosmos/cosmos-sdk](https://github.com/cosmos/cosmos-sdk/tree/main/docs/architecture).

TON's 24-word phrase has no proposal document; its reference implementation,
[ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts), is the
specification ([TON phrase](#ton-phrase-ton-crypto)).

<a id="standard-adr36"></a>

### ADR-036: Cosmos arbitrary message signing

[ADR-036](https://github.com/cosmos/cosmos-sdk/blob/main/docs/architecture/adr-036-arbitrary-signature.md),
still a Draft, signs a message inside a transaction-shaped document that no chain accepts: an empty
chain ID, account number and sequence 0, a zero fee (gas 0, no amount) and one `sign/MsgSignData`
message with the signer's address and the data.

The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) matches
Keplr's `signArbitrary` byte for byte (message in Base64, JSON with sorted keys and no whitespace),
hashes with SHA-256 for [Cosmos](#cosmos) and Keccak-256 for [Injective](#injective), and returns
Keplr's StdSignature.

<a id="standard-bip16"></a>

### BIP16: Pay to script hash

[BIP16](https://github.com/bitcoin/bips/blob/master/bip-0016.mediawiki) defines pay to script hash
(P2SH): an output commits to the HASH160 of a redeem script, which the
spender reveals and satisfies.

[BIP13](https://github.com/bitcoin/bips/blob/master/bip-0013.mediawiki) gives P2SH its own address
version, 3… on Bitcoin and 7… on Dash. A redeem script holds at most 520 bytes, so a P2SH multisig
has at most 15 compressed keys.

The Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) handles
P2SH for Bitcoin and Dash. The Inspector's
[script decoder](../apps/psbt-inspector/docs/HELP.md#decode-script-or-descriptor) and
[policy builder](../apps/psbt-inspector/docs/HELP.md#build-multisig-policy) handle it for Bitcoin,
Bitcoin Cash, Dash, Dogecoin and Litecoin, and its
[multisig wallet](../apps/psbt-inspector/docs/HELP.md#multisig-wallet-from-public-keys) for all of
these but Dogecoin.

The Dash Community Edition handles Dash only.

<a id="standard-bip21"></a>

### BIP21: Payment URIs

[BIP21](https://github.com/bitcoin/bips/blob/master/bip-0021.mediawiki) defines the `bitcoin:` URI
that a wallet opens from a link or QR code: the scheme, which tells the paying wallet the coin,
then the address and optional parameters such as an amount.

The payment QR codes of the Deriver's receive addresses and of the Inspector's multisig wallet hold
`scheme:address` with no amount, using `bitcoin:`, `ethereum:` (ERC-681), `dash:`, `litecoin:`,
`dogecoin:`, `zcash:` ([ZIP-321](https://github.com/zcash/zips/blob/main/zips/zip-0321.rst)) or
`solana:` (Solana Pay), and the bare address for other coins.

<a id="standard-bip32"></a>

### BIP32: Hierarchical deterministic wallets

[BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki) turns one seed into a tree
of secp256k1 keys: HMAC-SHA512 of the seed under the key "Bitcoin seed" gives the master key and
chain code, and each child comes from its parent and a 32-bit index, hardened from 2^31 on
([extended keys](#extended-keys), [hardened derivation](#hardened-and-normal-derivation)).

The Deriver derives every secp256k1 coin this way, at most 50 rows per worker call. The Scanner's
[watch-only discovery](../apps/discovery-scanner/docs/HELP.md#public-key-search) derives from an
account or branch xpub, and the Inspector reads BIP32 key origins.

<a id="standard-bip38"></a>

<a id="format-bip38"></a>

### BIP38: Passphrase-protected private key

[BIP38](https://github.com/bitcoin/bips/blob/master/bip-0038.mediawiki) encrypts one secp256k1
private key under a passphrase. The passphrase, normalised to Unicode NFC, goes through scrypt (N =
16384, r = 8, p = 8) to 64 bytes, salted with the address hash: the first 4 bytes of
SHA-256(SHA-256) of the key's P2PKH address.

The first 32 bytes mask the key, the other 32 encrypt it with AES-256, and decryption checks the
address hash, which catches a wrong passphrase or network. The result is 58 characters of
Base58Check beginning 6P: the type bytes 0x01 0x42, a flag (0xE0 compressed, 0xC0 uncompressed),
the address hash and 32 bytes of ciphertext.

The EC-multiplied form (0x01 0x43) of some paper-wallet generators is refused.

The Deriver's
[BIP38 encryption](../apps/key-derivation/docs/HELP.md#bip38-encryption-of-private-keys) writes
compressed P2PKH keys of Bitcoin, Dash, Litecoin, Dogecoin and Bitcoin Cash, and the Inspector's
[BIP38 keys](../apps/psbt-inspector/docs/HELP.md#bip38-keys) tab decrypts keys of either flag and
encrypts keys of either, in both editions, for every coin it reads, each with its own address.

The address hash lets anyone who knows the address test guessed passphrases, so a weak one can be
found despite scrypt. **⚠ Losing the passphrase loses the key: there is no recovery path.**

<a id="standard-bip39"></a>

### BIP39: Recovery phrases

[BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) encodes 128 to 256 bits of
entropy as 12, 15, 18, 21 or 24 words of a 2,048-word list, with a checksum in the last word, and
stretches the phrase and an optional passphrase into the 64-byte seed of a
[BIP32](#bip32-hierarchical-deterministic-wallets) tree by PBKDF2-HMAC-SHA512
([the recovery phrase](#the-recovery-phrase)).

The Deriver's [Generate & Derive](../apps/key-derivation/docs/HELP.md#generate--derive) panel and
the Scanner's [seed discovery](../apps/discovery-scanner/docs/HELP.md#seed-phrase-search) start
from this seed.

Cardano's Icarus master uses the entropy instead ([CIP-3](#cip-3-cardano-wallet-key-generation)),
and the [TON phrase](#ton-phrase-ton-crypto) has no BIP39 checksum.

<a id="standard-bip43"></a>

### BIP43: Purpose field

[BIP43](https://github.com/bitcoin/bips/blob/master/bip-0043.mediawiki) reserves the first path
level, `m/purpose'`, for the number of the standard that defines the rest of the
[BIP32](#bip32-hierarchical-deterministic-wallets) tree, so another purpose means other addresses
([derivation paths](#derivation-path)).

The tools use 44, 49, 84 and 86 for Bitcoin's single-key types, 48, 87 and 45 for multisig, 352
([BIP352](#bip352-silent-payments)), 83696968 ([BIP85](#bip85-deterministic-entropy)), 1852
([CIP-1852](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)), 9
([DIP9](#dip9-feature-derivation-paths)) and 32 ([ZIP-32](#zip-32-shielded-hd-wallets)).

Dash's legacy mobile path `m/account'` has no purpose level.

<a id="standard-bip44"></a>

### BIP44: Multi-account hierarchy

[BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki) lays out
`m/44'/coin_type'/account'/change/address_index`, hardened at the first three levels, with the coin
type from [SLIP-44](#slip-44-registered-coin-types) and `change` 0 for receive and 1 for change
([receive and change](#receive-and-change-addresses)).

Its gap limit of 20 unused addresses in a row is also the Scanner's
([gap limit](../apps/discovery-scanner/docs/HELP.md#gap-limit-and-large-scans)). The Deriver uses
it for every secp256k1 coin, for Bitcoin and Litecoin as their legacy address type.

The Ed25519 coins keep its shape but harden every level
([SLIP-10](#slip-10-key-derivation-on-other-curves)).

<a id="standard-bip45"></a>

### BIP45: P2SH multisig hierarchy

[BIP45](https://github.com/bitcoin/bips/blob/master/bip-0045.mediawiki) defines
`m/45'/cosigner_index/change/address_index` for P2SH multisig, each cosigner on its own branch
numbered by the sorted key order ([BIP67](#bip67-sorted-multisig-keys)).

The tools follow it only as Electrum's legacy multisig does, at `m/45'/0`: the path stops at the
cosigner level, 0 for every cosigner, so it is only partly BIP45-compatible and every cosigner
wallet must use it.

The Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) offers
it for Bitcoin legacy P2SH, and the Inspector notes that Dash Electrum uses it.

<a id="standard-bip48"></a>

### BIP48: Multi-script multisig hierarchy

[BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki) lays out
`m/48'/coin_type'/account'/script_type'/change/address_index` for multisig cosigners with
[BIP67](#bip67-sorted-multisig-keys) sorted keys: script type 1' for P2SH-wrapped P2WSH and 2' for
native P2WSH, the default.

Wallets also use 0' for Trezor's legacy P2SH and 3' for Taproot, a proposed extension
([bitcoin/bips#1473](https://github.com/bitcoin/bips/pull/1473)), both outside the text; the
Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) offers
all four for Bitcoin.

Dash, which has only P2SH, uses 0' in the "Purpose48" option, `m/48'/5'/account'/0'`, so confirm
that every signer supports it.

<a id="standard-bip49"></a>

### BIP49: Nested SegWit accounts

[BIP49](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki) derives P2WPKH nested in
P2SH ([BIP16](#bip16-pay-to-script-hash)) in the [BIP44](#bip44-multi-account-hierarchy) layout
under purpose 49', so that wallets knowing only P2SH can pay it; the addresses begin with 3 on
Bitcoin and M on Litecoin.

The Deriver's [Nested SegWit](#bitcoin-nested-segwit-bip49) tab derives them for Bitcoin and
[Litecoin](#litecoin-nested-segwit-bip49), and the Scanner checks the Bitcoin layout and also reads
the ypub form of [SLIP-132](#slip-132-extended-key-version-bytes).

<a id="standard-bip65"></a>

### BIP65, BIP68 and BIP112: Timelocks

[BIP65](https://github.com/bitcoin/bips/blob/master/bip-0065.mediawiki) adds
`OP_CHECKLOCKTIMEVERIFY`, an absolute lock: values below 500,000,000 count blocks, larger ones
seconds since 1970.

[BIP68](https://github.com/bitcoin/bips/blob/master/bip-0068.mediawiki) makes an input's sequence
number a relative lock from transaction version 2 on: the low 16 bits hold the delay, bit 22
switches to units of 512 seconds and bit 31 disables it.

[BIP112](https://github.com/bitcoin/bips/blob/master/bip-0112.mediawiki)'s `OP_CHECKSEQUENCEVERIFY`
enforces that delay in a script. The Inspector's
[policy builder](../apps/psbt-inspector/docs/HELP.md#build-multisig-policy) writes them as
`after()` and `older()`, its decoders read them, and its PSBT decoder marks relative-lock
sequences, in both editions
([timelocks](../apps/psbt-inspector/docs/HELP.md#additional-condition-timelocks)).

<a id="standard-bip67"></a>

### BIP67: Sorted multisig keys

[BIP67](https://github.com/bitcoin/bips/blob/master/bip-0067.mediawiki) sorts the compressed public
keys of a multisig script by their bytes (`sortedmulti` in a descriptor), so that every cosigner
builds the same address whatever order the keys were typed in.

The Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) and the
Inspector sort by default and can keep the entered order instead
([key order](../apps/psbt-inspector/docs/HELP.md#key-order-inspector)); Taproot
`multi_a` sorts by the x-only keys.

The Inspector's self-test checks BIP67's vector for Bitcoin and Dash Core's for Dash.

<a id="standard-bip84"></a>

### BIP84: Native SegWit accounts

[BIP84](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki) derives native SegWit
P2WPKH in the [BIP44](#bip44-multi-account-hierarchy) layout under purpose 84', a version 0 witness
program in Bech32 ([BIP173](#bip173-and-bip350-bech32-and-bech32m)): bc1q… on
Bitcoin, ltc1q… on Litecoin.

The Deriver's [Native SegWit](#bitcoin-native-segwit-bip84) tab derives them for Bitcoin and for
[Litecoin](#litecoin-native-segwit-bip84), whose default variant it is. The Scanner checks the
Bitcoin layout and, in watch-only mode, reads the zpub form of
[SLIP-132](#slip-132-extended-key-version-bytes).

Messages use [BIP322](#bip322-generic-signed-messages)'s simple form, or BIP137 for Litecoin.

<a id="standard-bip85"></a>

### BIP85: Deterministic entropy

[BIP85](https://github.com/bitcoin/bips/blob/master/bip-0085.mediawiki) derives independent secrets
from a [BIP32](#bip32-hierarchical-deterministic-wallets) master key: a hardened key at an
application's path under purpose 83696968', then HMAC-SHA512 of its private key under the key
"bip-entropy-from-k". Each application cuts the 64 bytes as it needs:

- BIP39 phrase, `m/83696968'/39'/0'/words'/index'` (0' is English): 16, 20, 24, 28 or 32 bytes as
  12 to 24 words.
- WIF, `m/83696968'/2'/index'`: the first 32 bytes as a compressed key.
- xprv, `m/83696968'/32'/index'`: the chain code from the first 32 bytes, the key from the last 32.
- Hex, `m/83696968'/128169'/bytes'/index'`: 16 to 64 bytes, 32 by default.

The length is part of the path, so a 12-word and a 24-word child at one index are unrelated. The
[child seeds panel](../apps/key-derivation/docs/HELP.md#bip85-child-seeds), in both editions,
explains what a child does and does not back up.

<a id="standard-bip86"></a>

### BIP86: Single-key Taproot accounts

[BIP86](https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki) derives single-key Taproot
in the [BIP44](#bip44-multi-account-hierarchy) layout under purpose 86'. The key is tweaked with an
empty script tree ([BIP341](#bip341-taproot)), so only the key can spend, and the address is a
version 1 witness program in Bech32m (bc1p…).

The Deriver's [Taproot](#bitcoin-taproot-bip86) tab shows the internal x-only key, the TapTweak
hash, the output key and the tweaked private key of each row. The Scanner checks this layout and
reads `tr(…)` descriptors.

<a id="standard-bip87"></a>

### BIP87: Generic multisig hierarchy

[BIP87](https://github.com/bitcoin/bips/blob/master/bip-0087.mediawiki) defines
`m/87'/coin_type'/account'` as one cosigner account for any multisig script type; the descriptor,
not the path, names the script.

As [BIP48](#bip48-multi-script-multisig-hierarchy) has no Taproot script type, the Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) offers
BIP87 or BIP48's proposed 3' for Bitcoin's Taproot multisig, both `tr(H, sortedmulti_a(…))` and
MuSig2 ([BIP327](#bip327-musig2)).

Every cosigner must use the same path, or the wallet will not find the keys it expects.

<a id="standard-bip93"></a>

### BIP93: Codex32

[BIP93](https://github.com/bitcoin/bips/blob/master/bip-0093.mediawiki), still a Draft, writes a
secret as a codex32 string in the Bech32 alphabet: `ms1`, a threshold (`0`, or `2` to `9`), a
four-character identifier, a share index, the data and a checksum of 13 characters for secrets of
16 to 32 bytes or 15 for 64 bytes.

The checksum detects any error of up to 8 characters and corrects up to 4 substituted or up to 8
unreadable ones. Threshold 0 with index `s` is an unsplit secret. Shares come from Shamir sharing
over GF(32) ([Shamir secret sharing](../apps/key-derivation/docs/HELP.md#shamir-secret-sharing)):
threshold − 1 shares are random, the others (`a`, `c`, `d` …) are interpolated, and any
threshold-many give back `s`, by computer or by hand on paper worksheets.

BIP93 takes the secret to be the BIP32 master seed itself; the
[codex32 panel](../apps/key-derivation/docs/HELP.md#codex32-shares), in both editions, explains
what that means for its two contents.

<a id="standard-bip137"></a>

### BIP137: Compact message signatures

[BIP137](https://github.com/bitcoin/bips/blob/master/bip-0137.mediawiki) describes the compact
signature of Bitcoin Core's `signmessage` over the message under "Bitcoin Signed Message:\n", with
a header byte that names the address type: 27–30 uncompressed, 31–34
compressed, 35–38 P2SH-P2WPKH, 39–42 P2WPKH.

The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) writes it
for Bitcoin's legacy P2PKH and, with the typed SegWit headers, for Litecoin; the Inspector's
[message verification](../apps/psbt-inspector/docs/HELP.md#verify-message)
verifies Bitcoin's P2PKH form.

Dogecoin and Bitcoin Cash read headers 27–34 as their Core does, Zcash only 31–34 as Zallet does,
and Dash signs under "DarkCoin Signed Message:\n".

<a id="standard-bip141"></a>

### BIP141: Segregated Witness

[BIP141](https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki) moves signatures into a
witness. Its version 0 outputs are P2WPKH (`0x0014` and a 20-byte key hash) and P2WSH (`0x0020` and
the 32-byte SHA-256 of a script), signed as
[BIP143](https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki) defines.

The Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) builds
P2WSH and P2SH-P2WSH wallets, and the Inspector decodes witness scripts and labels version 0
signatures "SegWit v0 / BIP143".

Dash has no SegWit, so the Inspector does not read SegWit fields in a Dash PSBT and keeps them as
unknown records, as Dash Core does.

<a id="standard-bip173"></a>

<a id="standard-bip350"></a>

<a id="format-bech32"></a>

### BIP173 and BIP350: Bech32 and Bech32m

[BIP173](https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki) defines Bech32: a
human-readable part (HRP) naming the network or kind of data, the separator 1, data in a
32-character alphabet (`qpzry9x8gf2tvdw0s3jn54khce6mua7l`) and a six-character checksum that
detects any error in up to four characters.

An address has at most 90 characters, all lowercase or all uppercase.
[BIP350](https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki)'s Bech32m changes one
checksum constant, because Bech32 could miss a q inserted or deleted before a final p.

Witness version 0 keeps Bech32 (bc1q…, tb1q…, ltc1q…; 42 characters for P2WPKH); version 1 and
later need Bech32m (Taproot bc1p…, 62 characters). Other formats reuse the encoding:

| HRP                                   | Encoding                               | Format                                                                                                                                                             |
| ------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| cosmos, inj                           | Bech32                                 | [Cosmos and Injective accounts](#cosmos-and-injective-addresses)                                                                                                   |
| avax, fuji                            | Bech32                                 | [Avalanche X-Chain and P-Chain addresses](#avalanche-x-chain-and-p-chain-addresses)                                                                                |
| addr, stake, acct_xvk…                | Bech32, no length limit                | [Cardano addresses and keys](#cardano-addresses-and-keys) ([CIP-5](#cip-5-bech32-prefixes-for-cardano))                                                            |
| zs, zxviews, secret-extended-key-main | Bech32, no length limit                | [Zcash Sapling](#zcash-address-and-key-forms) ([ZIP-173](#zip-173-bech32-for-zcash))                                                                               |
| u, uview, uivk                        | Bech32m with F4Jumble, no length limit | [Zcash unified encodings](#zcash-address-and-key-forms) ([ZIP-316](#zip-316-unified-addresses-and-viewing-keys))                                                   |
| sp, tsp                               | Bech32m                                | [Silent Payment address](#bip352-silent-payments)                                                                                                                  |
| dash, tdash                           | Bech32m                                | [Dash Platform](#dash-platform-address) ([DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)) and [Dash shielded](#dash-shielded-address) addresses |

In the Dash Community Edition, Bech32m appears only in Dash Platform and Orchard addresses. A
string for the wrong network or coin still has a valid checksum, so check the HRP too.

<a id="standard-bip174"></a>

<a id="standard-bip370"></a>

### BIP174 and BIP370: Partially signed transactions

[BIP174](https://github.com/bitcoin/bips/blob/master/bip-0174.mediawiki) defines the PSBT, which
carries an unsigned transaction between the wallets that create, check and sign it: the magic bytes
`psbt` and 0xFF, then a global map and a map per input and output of typed key-value pairs such as
previous outputs, scripts, BIP32 key origins and partial signatures.

[BIP371](https://github.com/bitcoin/bips/blob/master/bip-0371.mediawiki) adds Taproot fields.
[BIP370](https://github.com/bitcoin/bips/blob/master/bip-0370.mediawiki), version 2, drops the
global unsigned transaction: inputs and outputs carry their own fields, inputs may require lock
times, and a flag byte says whether inputs or outputs may still be added.

The Inspector's [PSBT decoder](../apps/psbt-inspector/docs/HELP.md#inspect-psbt) reads Taproot
key-path and script-path signatures (input types 0x13 and 0x14) and keeps fields
it does not interpret.

For version 2 (global field 0xFB) it computes the lock time from the inputs as BIP370 does, height
winning when both units are possible, builds the unsigned transaction BIP370 defines, with its
transaction ID, size and fee rate, explains each modifiable flag and reports undefined bits.

For Dash, in both editions, it reads only Dash Core's version 0 and keeps SegWit and Taproot fields
as unknown records, as Dash Core does, so the Dash Community Edition reads no version 2 PSBT.

A Dash transaction ID is Dash Core's: for an asset unlock (a Platform withdrawal) of payload
version 2 it leaves out the quorum signing info, so a PSBT that spends a withdrawal
names it by that ID.

<a id="standard-bip322"></a>

### BIP322: Generic signed messages

[BIP322](https://github.com/bitcoin/bips/blob/master/bip-0322.mediawiki) signs a message for any
address by proving that its script could spend a virtual transaction committing to the message: the
"simple" form is the witness, the "full" form the whole transaction, needed for
scripts without a witness.

A verifier answers valid, invalid or inconclusive, the last for proofs relying on rules reserved
for future upgrades. The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) uses the
full form for legacy and nested SegWit and the simple form for native SegWit and Taproot, checking
each signature first; the Inspector's
[message verification](../apps/psbt-inspector/docs/HELP.md#verify-message) uses
a pinned local btcutil-js 0.5.0.

<a id="standard-bip327"></a>

### BIP327: MuSig2

[BIP327](https://github.com/bitcoin/bips/blob/master/bip-0327.mediawiki) lets n signers make one
Schnorr signature for one aggregate key, which looks like a single-key Taproot output and costs no
more on chain but needs every cosigner (n-of-n).

[BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) derives child keys from
the aggregate with the chain code SHA256("MuSig2MuSig2MuSig2"), and
[BIP373](https://github.com/bitcoin/bips/blob/master/bip-0373.mediawiki) adds PSBT fields for
participants, nonces and partial signatures.

The Deriver's
[multisig panel](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) derives
MuSig2 addresses by BIP328, and the Inspector analyses `musig()` descriptors and recognises the
BIP373 fields (input types 0x1A, 0x1B, 0x1C; output type 0x08).

Neither tool makes nonces or partial signatures.

<a id="standard-bip340"></a>

### BIP340: Schnorr signatures

[BIP340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki) defines Schnorr signatures
on [secp256k1](#secp256k1): 64-byte signatures, 32-byte x-only public keys without the parity byte,
and tagged hashes, SHA-256(SHA-256(tag) ‖ SHA-256(tag) ‖ data).

Being linear, they allow batch verification and key aggregation. The nonce comes from the key, the
message and 32 bytes of auxiliary randomness, which guards against fault and side-channel attacks
and leaves the nonce safe if it fails; the Noble signer draws fresh bytes each time, so two
signatures of one message differ and both verify.

The Deriver uses BIP340 for Taproot keys and the tweak, Taproot
[BIP322](#bip322-generic-signed-messages) messages, the key order of `multi_a` and the
[Silent Payments](#bip352-silent-payments) label hash "BIP0352/Label".

<a id="standard-bip341"></a>

### BIP341: Taproot

[BIP341](https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki) defines witness version 1
outputs: an internal key tweaked by its TapTweak hash and, optionally, the Merkle root of a script
tree, spent by a signature for the tweaked key (key path) or by revealing one script (script path).

[BIP342](https://github.com/bitcoin/bips/blob/master/bip-0342.mediawiki) defines those scripts,
Tapscript, with `OP_CHECKSIGADD` for multisig. The Deriver's `tr(H, sortedmulti_a(…))` multisig
puts one leaf under BIP341's provably unspendable key H, so only the script can spend.

The Inspector decodes Taproot descriptors and trees (at most 128 levels deep) and labels signatures
"Taproot / BIP341".

<a id="standard-bip352"></a>

<a id="format-silent-payment"></a>

### BIP352: Silent Payments

[BIP352](https://github.com/bitcoin/bips/blob/master/bip-0352.mediawiki) defines a reusable address
of two public keys, scan and spend, from which each payer makes a fresh Taproot output that
outsiders cannot link to it.

The receiver scans the chain with the scan private key, so a light wallet needs a server that it
shares the scan key with or that sends it data to scan. Labels, 32-bit numbers, give further
addresses; label 0 is reserved for change.

The address is Bech32m with HRP sp (tsp on testnet): version 0 and the 33-byte compressed scan and
spend keys, 116 characters beginning `sp1q` on mainnet. Wallets without BIP352 reject it. The
Deriver's [Silent Payments tab](../apps/key-derivation/docs/HELP.md#silent-payments)
derives it for Bitcoin.

<a id="standard-bip380"></a>

### BIP380 to BIP394: Output script descriptors

[BIP380](https://github.com/bitcoin/bips/blob/master/bip-0380.mediawiki) defines output script
descriptors, a text naming exactly which scripts a wallet watches, with key origins
`[fingerprint/path]` (`h` or `'` for hardened) and an eight-character checksum after `#`.

Its relatives define the expressions:
[381](https://github.com/bitcoin/bips/blob/master/bip-0381.mediawiki) `pk`, `pkh`, `sh`;
[382](https://github.com/bitcoin/bips/blob/master/bip-0382.mediawiki) `wpkh`, `wsh`;
[383](https://github.com/bitcoin/bips/blob/master/bip-0383.mediawiki) `multi`, `sortedmulti`;
[384](https://github.com/bitcoin/bips/blob/master/bip-0384.mediawiki) `combo`;
[385](https://github.com/bitcoin/bips/blob/master/bip-0385.mediawiki) `raw`, `addr`;
[386](https://github.com/bitcoin/bips/blob/master/bip-0386.mediawiki) `tr`;
[387](https://github.com/bitcoin/bips/blob/master/bip-0387.mediawiki) `multi_a`, `sortedmulti_a`;
[389](https://github.com/bitcoin/bips/blob/master/bip-0389.mediawiki) multipath keys such as
`<0;1>`; [390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki) `musig()`, a Draft;
[392](https://github.com/bitcoin/bips/blob/master/bip-0392.mediawiki) `sp()`, a Draft;
[394](https://github.com/bitcoin/bips/blob/master/bip-0394.mediawiki) `rawtr()`.

The Deriver exports descriptors ([account export](#output-descriptor-and-account-export)), the
Scanner's watch-only discovery takes one, and the Inspector's
[descriptor decoder](../apps/psbt-inspector/docs/HELP.md#decode-script-or-descriptor),
[multisig wallet](../apps/psbt-inspector/docs/HELP.md#multisig-wallet-from-public-keys) and
[policy builder](../apps/psbt-inspector/docs/HELP.md#build-multisig-policy) read and write them,
with at most one multipath tuple per key.

For Dash only the legacy expressions apply.

<a id="standard-cip3"></a>

### CIP-3: Cardano wallet key generation

[CIP-3](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/README.md) lists how
Cardano wallets turn a BIP39 phrase into a master key, so one phrase opens
different wallets in different apps.

Icarus takes PBKDF2-HMAC-SHA512 of the passphrase, salted with the phrase's entropy rather than
BIP39's seed, 4096 rounds, 96 bytes; Icarus-Trezor is the variant of older Trezor firmware for 24
words, and Ledger's method starts from BIP39's seed.

Children follow Khovratovich and Law's
[BIP32-Ed25519](https://input-output-hk.github.io/adrestia/static/Ed25519_BIP.pdf) on the extended
key, a 64-byte kL ‖ kR (the hashed and clamped scalar and the nonce prefix) with
a 32-byte chain code.

A child adds 8 times a 28-byte tweak to kL, which keeps the scalar a multiple of the cofactor and
below 2^255 for up to 2^20 levels. Normal derivation therefore works, unlike in
[SLIP-10](#slip-10-key-derivation-on-other-curves): an account public key (acct_xvk) derives every
address of the account.

The Deriver's [Cardano](#cardano) tabs offer the three masters but no Byron-era ones.

<a id="standard-cip5"></a>

### CIP-5: Bech32 prefixes for Cardano

[CIP-5](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0005/README.md) fixes the
[Bech32](#bip173-and-bip350-bech32-and-bech32m) prefixes of Cardano's texts: `addr` and `stake` for
addresses, and for keys prefixes such as `root_xsk`, `acct_xsk`, `acct_xvk`, `addr_xvk`, `addr_vk`
and `stake_vk`, where `_sk` or `_xsk` marks a secret key and `_vk` or `_xvk` a public one.

The Deriver shows Cardano keys under these prefixes without BIP173's length limit
([Cardano addresses and keys](#cardano-addresses-and-keys)); the Activity Viewer takes only
`addr1…` and `stake1…` texts and refuses a public key, which names no address, and the connected
tools' public-input guard refuses any secret-key prefix.

<a id="standard-cip8"></a>

### CIP-8 and CIP-30: Cardano message signing

[CIP-8](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0008/README.md) signs a message
as a COSE_Sign1 structure whose protected header names the EdDSA algorithm and the address, with an
optional "hashed" mode over the message's BLAKE2b-224.

[CIP-30](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0030/README.md)'s `signData`,
the dApp bridge of Eternl, Lace, Yoroi and other browser wallets, returns it with a
COSE_Key of the signer.

The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) signs a
base or enterprise address with its payment key and a reward address with its stake key, the
message as UTF-8 text, not hashed.

Verification accepts a key only when its hash is the address's own and reads the structure
strictly. It refuses a payload marked "hashed": `signData` signs the message itself, and the
signature does not cover that flag.

<a id="standard-cip11"></a>

<a id="standard-cip1852"></a>

### CIP-11 and CIP-1852: Cardano HD wallets and the stake key

[CIP-1852](https://github.com/cardano-foundation/CIPs/blob/master/CIP-1852/README.md) gives Shelley
wallets `m/1852'/1815'/account'/role/index` below the [CIP-3](#cip-3-cardano-wallet-key-generation)
master: role 0 for receive addresses, 1 for change and 2 for the stake key; later CIPs add roles 3
to 5 for governance keys.

[CIP-11](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0011/README.md) puts the stake
key on role 2 with index 0 only; as the stake key is half of every base address, another index
would give other base addresses.

The Deriver derives roles 0, 1 and 2 ([roles](#cardano-roles-cip-1852)) but not 3 to 5 (CIP-105's
DRep and committee keys), and the Scanner's seed discovery scans the same layout.

<a id="standard-cip19"></a>

### CIP-19: Cardano addresses

[CIP-19](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0019/README.md) defines Shelley
addresses: a header byte with the address type and the network, then 28-byte BLAKE2b-224 hashes of
the payment and stake keys ([Cardano addresses and keys](#cardano-addresses-and-keys)).

Plain keys give types 0 (base: payment and stake), 6 (enterprise: payment only, so no staking
rewards) and 14 (reward: stake only). The Deriver writes all three on mainnet, the
[Wallet Matcher](../apps/key-derivation/docs/HELP.md#wallet-matcher) reads a pasted one strictly,
and the Scanner and the Activity Viewer look them up through their provider.

<a id="standard-dip2"></a>

### DIP2: Special transactions

[DIP2](https://github.com/dashpay/dips/blob/master/dip-0002.md) lets a Dash transaction of version
3 carry a type number and an extra payload after the lock time, used by masternode registrations,
coinbase data and other special transactions.

The Inspector's [PSBT decoder](../apps/psbt-inspector/docs/HELP.md#inspect-psbt) reads the version,
the type and the payload, as its own field, in a Dash Core PSBT's transaction and in the previous
transactions it carries.

It follows Dash Core v24.0.6: the payload has a length prefix and exists only when the version is 3
or more and the type is not 0, so a payload without its length or with a byte after it is refused.

Its self-test frames a [DIP4](https://github.com/dashpay/dips/blob/master/dip-0004.md) coinbase
payload and reads an asset-lock PSBT. In both editions.

<a id="standard-dip9"></a>

### DIP9: Feature derivation paths

[DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md) gives Dash
`m/9'/coin_type'/feature'/…` for Dash-only key families: 3' masternode keys, 4' CoinJoin, 5'
identities ([DIP13](#dip13-identities-in-hd-wallets)), 15' and 16' DashPay
([DIP15](#dip14-and-dip15-dashpay-and-256-bit-child-indexes)) and 17' Platform payments
([DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)).

A wallet that scans only BIP44 does not see them. The Deriver derives the
[CoinJoin](#dash-coinjoin-dip9) chains, which the Scanner also scans, and the
[masternode](#dash-masternode-keys-dip9) keys: 1' voting, 2' owner, 3' the [BLS](#bls12-381)
operator key and 4' the Evonode node key ([DIP28](#dip28-evolution-masternodes)).

In both editions.

<a id="standard-dip13"></a>

### DIP13: Identities in HD wallets

[DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md) derives Dash Platform identity
keys under feature 5'. Authentication keys are at
`m/9'/5'/5'/0'/key_type'/identity_index'/key_index'`, key type 0' for secp256k1.

Funding keys, whose asset locks pay for an identity, are at `m/9'/5'/5'/1'/index` for registration,
`m/9'/5'/5'/2'/…` for top-ups and `m/9'/5'/5'/3'/index'` for invitations. The Deriver's
[Identity](#dash-identity-dip13) and [Identity funding](#dash-identity-funding-dip13) tabs derive
them, invitations both hardened and not, plus features 4' and 5', which the text does not list.

The Scanner finds identities with an identity empty-gap limit, 20 by default. In both editions.

<a id="standard-dip14"></a>

<a id="standard-dip15"></a>

### DIP14 and DIP15: DashPay and 256-bit child indexes

[DIP14](https://github.com/dashpay/dips/blob/master/dip-0014.md) extends
[BIP32](#bip32-hierarchical-deterministic-wallets) to 256-bit child indexes, so that a 32-byte
identifier can be one step of a path; an index below 2^32 is derived exactly as in BIP32.

[DIP15](https://github.com/dashpay/dips/blob/master/dip-0015.md), DashPay, gives each contact its
own chain for paying you, `m/9'/5'/15'/account'/(your identity ID)/(contact's identity ID)/index`,
so a restored wallet finds those payments only by deriving each contact's chain.

The Deriver's [DashPay](#dashpay-dip15) tab implements DIP14's ordinary private step only, as
hardened 256-bit steps are not needed, and never repeats a refused ID in its
message. In both editions.

<a id="standard-dip17"></a>

<a id="standard-dip18"></a>

### DIP17 and DIP18: Dash Platform payment keys and addresses

[DIP17](https://github.com/dashpay/dips/blob/master/dip-0017.md) derives Dash Platform payment keys
at `m/9'/coin_type'/17'/account'/key_class'/index`, key class 0' for receive keys and 1' reserved
for change-like use; Platform balances live on these keys, not on Dash Core's addresses.

[DIP18](https://github.com/dashpay/dips/blob/master/dip-0018.md) writes the address in
[Bech32m](#bip173-and-bip350-bech32-and-bech32m) under "dash" or, on testnet, "tdash": a type byte,
P2PKH (dash1k…) or P2SH (dash1s…), and a 20-byte HASH160
([Dash Platform address](#dash-platform-address)).

The Deriver's [Platform](#dash-platform-dip17-and-dip18) tab derives both key classes, and its Dash
multisig gives the Core and the Platform P2SH address of one redeem script. The Scanner scans these
paths through the Evo SDK and, with the Activity Viewer, reads Platform
addresses. In both editions.

<a id="standard-dip28"></a>

### DIP28: Evolution masternodes

[DIP28](https://github.com/dashpay/dips/blob/master/dip-0028.md) introduces Evonodes, masternodes
that also run Dash Platform. Each registers a Platform node ID made from an Ed25519 key: the first
20 bytes of the key's SHA-256, not its HASH160.

The Deriver's [Masternode](#dash-masternode-keys-dip9) tab derives the node key by
[SLIP-10](#slip-10-key-derivation-on-other-curves) at `m/9'/5'/3'/4'/index'`, all hardened, as
dashj and the Platform wallet library do (DIP28 fixes no path), and shows the node
ID. In both editions.

<a id="standard-eip55"></a>

<a id="format-eip55"></a>

### EIP-55: Checksummed Ethereum addresses

An Ethereum address is 0x and 40 hex digits, the last 20 bytes of Keccak-256 of the uncompressed
public key without its 0x04 byte. [EIP-55](https://eips.ethereum.org/EIPS/eip-55) hides a checksum
in the case: each letter a–f is upper case when the matching digit of Keccak-256 of the lowercase
address is 8 or more, as in `0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed`.

About 15 letters carry check bits, so a random typo passes about once in 4000. One key has the same
address on Ethereum, Ethereum Classic and every EVM network, so funds sent on the wrong network
still belong to it, though the wallet must add that network to see them.

The Deriver writes the 0x addresses of [Ethereum](#ethereum) and the EVM networks,
[Ethereum Classic](#ethereum-classic), Hedera's ECDSA alias and Injective's 0x form in EIP-55 case.
The connected tools accept a pasted address in one case without a check and refuse a mixed-case one
whose checksum is wrong.

<a id="standard-eip155"></a>

### EIP-155: Chain IDs

[EIP-155](https://eips.ethereum.org/EIPS/eip-155) gives every EVM chain a chain ID and puts it into
each signed transaction, so that a transaction for one chain cannot be replayed on another.

As one 0x address exists on every EVM network, the Scanner and the Activity Viewer read an account
only from an endpoint that reports the expected chain ID, and name the reported ID in the result.
An [EIP-191](#eip-191-signed-data) message signature carries no chain ID and is valid
on every EVM network.

<a id="standard-eip191"></a>

### EIP-191: Signed data

[EIP-191](https://eips.ethereum.org/EIPS/eip-191) starts every signed message with 0x19 and a
version byte, so that it can never be read as a transaction. Version 0x45 is `personal_sign`:
"\x19Ethereum Signed Message:\n", the message's length in bytes in decimal and the message, hashed
with Keccak-256 and signed with a recoverable secp256k1 signature.

The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) writes it
for Ethereum (valid on every EVM network), Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain,
Polygon and, as one of two formats, Injective, and verifies by recovering the signer's address.

Tron ([TIP-191](#tip-191-tron-signed-messages)) and Hedera
([HIP-820](#hip-820-hedera-message-signing)) use the same envelope under another name. Versions
0x00 and 0x01 are not offered.

<a id="standard-hip820"></a>

### HIP-820: Hedera message signing

[HIP-820](https://github.com/hashgraph/hedera-improvement-proposal/blob/main/HIP/hip-820.md)
defines `hedera_signMessage` for WalletConnect: the message under the prefix "\x19Hedera Signed
Message:\n" and its length, signed as Hedera signs transactions, Ed25519 over the bytes and ECDSA
over their Keccak-256.

The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) signs and
verifies it for both kinds of [Hedera](#hedera) key. The reference implementation counts the length
in UTF-16 units and a later proposal in UTF-8 bytes; they agree only for ASCII, so the Deriver
signs ASCII text only.

<a id="standard-nep413"></a>

### NEP-413: NEAR message signing

[NEP-413](https://github.com/near/NEPs/blob/master/neps/nep-0413.md) defines a wallet's
`signMessage`: Ed25519 over the SHA-256 of a four-byte tag 2^31 + 413 and the Borsh encoding of the
message, a 32-byte nonce, the recipient and an optional callback URL.

The nonce and the recipient keep a signature for one app from being replayed to another. The
Deriver's [message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification)
signs and verifies it for [NEAR](#near) rows, with a recipient of up to 256 characters and an
optional callback URL of up to 2,048.

<a id="standard-sep5"></a>

### SEP-5: Stellar key derivation

[SEP-5](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0005.md) derives
Stellar accounts from a BIP39 phrase with [SLIP-10](#slip-10-key-derivation-on-other-curves)
Ed25519 at `m/44'/148'/x'`, one account per index x, so the same phrase shows the same accounts in
every Stellar wallet that follows it.

The Deriver's [Stellar](#stellar) tab derives account i with its G… account ID and S… secret seed
([SEP-23](#sep-23-stellar-strkey)), and the Scanner's seed discovery reads the same accounts.

<a id="standard-sep23"></a>

<a id="format-stellar"></a>

### SEP-23: Stellar StrKey

[SEP-23](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md) specifies
StrKey, Stellar's text form of keys: unpadded Base32 (A–Z, 2–7) of a version byte, the 32-byte key
and a CRC-16 (XModem) checksum, low byte first, 56 characters in all.

The version byte sets the first letter: the account ID, the Ed25519 public key, starts with G
(version 6 shifted left by 3), and the secret seed, the 32-byte Ed25519 seed, with S (version 18
shifted left by 3). The Deriver shows both for Stellar rows; Advanced mode adds the
public key in hex.

A Stellar account exists only after it receives the minimum balance. The public-input guard of
every connected build, in both editions, refuses any text shaped like a secret seed, even with a
wrong checksum. **⚠ An S… secret seed gives full control of the account.**

<a id="standard-sep53"></a>

### SEP-53: Stellar message signing

[SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md) signs a
message with the account's Ed25519 key over the SHA-256 of "Stellar Signed Message:\n" followed by
the message; unlike [EIP-191](#eip-191-signed-data), it has no length field.

Freighter, the Stellar SDKs and stellar-cli write this form, so a signature from the Deriver
verifies in them, and one of theirs verifies in the Deriver. The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) signs and
verifies it for [Stellar](#stellar) rows.

<a id="standard-slip10"></a>

### SLIP-10: Key derivation on other curves

[SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md) extends
[BIP32](#bip32-hierarchical-deterministic-wallets) to other curves. For [Ed25519](#ed25519) the
master key is HMAC-SHA512 of the seed under "ed25519 seed", and every child is hardened.

BIP32's normal derivation adds a tweak to the private scalar so that the parent public key plus the
tweak times G gives the child public key; an Ed25519 private key is a seed hashed before use, so a
tweak would change the public key unpredictably.

Each child seed is therefore HMAC-SHA512 of the parent seed and the index, keyed by the chain code,
and no public key derives child public keys: Ed25519 coins have no xpub and
no watch-only account key.

The Deriver uses SLIP-10 for [Solana](#solana), [Stellar](#stellar), [NEAR](#near), [TON](#ton)'s
Trust Wallet and Ledger paths, [Hedera](#hedera)'s Ed25519 keys and Dash's Evonode node key
([DIP28](#dip28-evolution-masternodes)), the only one in the Dash Community Edition.

Cardano uses BIP32-Ed25519 instead ([CIP-3](#cip-3-cardano-wallet-key-generation)).

<a id="standard-slip39"></a>

### SLIP-39: Shamir's secret sharing for mnemonic codes

[SLIP-39](https://github.com/satoshilabs/slips/blob/master/slip-0039.md) splits a master secret of
16 to 32 bytes, an even number, into shares written in its own 1,024-word list, 10 bits per word,
each closed by a three-word RS1024 checksum.

Shares form up to 16 groups of up to 16 shares, with a group threshold and a threshold in each
group; a threshold of shares rebuilds the secret by Shamir sharing over GF(256)
([Shamir secret sharing](../apps/key-derivation/docs/HELP.md#shamir-secret-sharing)).

Each share carries the set's random 15-bit identifier, the iteration exponent, the extendable flag,
its index and the thresholds.

An optional passphrase of printable ASCII (code points 32 to 126) encrypts the secret with a
four-round Feistel cipher whose rounds use PBKDF2-HMAC-SHA256, 10,000 × 2^e iterations in all for
iteration exponent e. Nothing verifies it: a wrong passphrase gives
a different, valid-looking secret.

With the extendable flag set, the identifier is left out of the salt, so more share sets can be
made later for the same secret and passphrase; with it cleared, the identifier is the salt.

The Deriver's [SLIP-39 panel](../apps/key-derivation/docs/HELP.md#slip-39-shares), in both
editions, splits BIP39 entropy into one group with exponent 1 and reads multi-group sets from other
software. A Trezor uses the master secret directly as its seed, so it opens the same
shares as a different wallet.

<a id="standard-slip44"></a>

### SLIP-44: Registered coin types

[SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) registers the `coin_type'`
numbers of the second [BIP44](#bip44-multi-account-hierarchy) level, so that two coins never share
a branch by accident.

The tools use 0 Bitcoin (1 on every testnet), 2 Litecoin, 3 Dogecoin, 5 Dash, 60 Ethereum and every
EVM network, 61 Ethereum Classic, 118 Cosmos, 133 Zcash, 144 XRP, 145 Bitcoin Cash, 148 Stellar,
195 Tron, 397 NEAR, 501 Solana, 607 TON, 1815 Cardano, 3030 Hedera and 9000
Avalanche's X-Chain and P-Chain.

Injective, Avalanche's C-Chain, BNB Smart Chain and Polygon derive at Ethereum's 60, as their
wallets do; SLIP-44 also lists 9005 for the C-Chain, 9006 for BNB Smart Chain and 966 for Polygon's
former MATIC, which these wallets do not use.

The Deriver offers Bitcoin Cash at 0 as well as 145, and Ethereum Classic wallets that keep 60 show
the Ethereum addresses.

<a id="standard-slip132"></a>

### SLIP-132: Extended key version bytes

[SLIP-132](https://github.com/satoshilabs/slips/blob/master/slip-0132.md) registers version bytes
whose prefix names an extended key's address type: ypub (0x049D7CB2) for nested SegWit and zpub
(0x04B24746) for native SegWit on mainnet, upub and vpub on testnet.

The Scanner's [watch-only discovery](../apps/discovery-scanner/docs/HELP.md#public-key-search)
accepts these Bitcoin forms, takes the address type and network from the prefix, scans on that
network whatever the Network field says, and accepts only an account key (depth 3) or
a branch key (depth 4).

The Deriver writes the plain xpub or tpub of [BIP32](#bip32-hierarchical-deterministic-wallets) and
gives the address type in a descriptor ([BIP380](#bip380-to-bip394-output-script-descriptors)).

<a id="standard-tip191"></a>

### TIP-191: Tron signed messages

[TIP-191](https://github.com/tronprotocol/tips/blob/master/tip-191.md) brings the 0x19 prefix of
[EIP-191](#eip-191-signed-data) to Tron: TronWeb's `signMessageV2`, used by TronLink and the Ledger
Tron app, signs Keccak-256 of "\x19TRON Signed Message:\n", the message's length in
bytes and the message.

The Deriver's
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) signs and
verifies it for [Tron](#tron)'s T… addresses and, like TronWeb's verifier, refuses an s value in
the upper half. TronWeb's older hex-only `signMessage` is not offered.

<a id="standard-ton-mnemonic"></a>

### TON phrase (ton-crypto)

TON's own phrase is specified by its reference implementation,
[ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts): 24 words
of the English BIP39 list without BIP39's checksum or passphrase.

The entropy is HMAC-SHA512 keyed by the words joined with spaces, over an empty password. A phrase
is valid when PBKDF2-SHA512 of the entropy with the salt "TON seed version", 390 rounds, begins
with a zero byte, which about one random phrase in 256 does.

The Ed25519 key is the first 32 bytes of PBKDF2-SHA512 with the salt "TON default seed", 100,000
rounds. The Telegram wallet and TON's own wallets keep this phrase. The Deriver's [TON](#ton)
"Telegram wallet" tab reads it and can draw a BIP39 phrase that also passes TON's check
([Telegram wallet phrase](../apps/key-derivation/docs/HELP.md#generate-a-phrase-the-telegram-wallet-accepts));
Trust Wallet and Ledger use [SLIP-10](#slip-10-key-derivation-on-other-curves) instead.

<a id="standard-zip32"></a>

### ZIP-32: Shielded HD wallets

[ZIP-32](https://github.com/zcash/zips/blob/main/zips/zip-0032.rst) is the BIP32 of Zcash's
shielded keys: a seed of 32 to 252 bytes gives a Sapling and an Orchard master key, hardened
children give an account at `m/32'/coin_type'/account'`, and under it a diversifier index j gives
many addresses of one key.

The Deriver derives Zcash's Orchard and Sapling accounts at coin type 133
([Zcash shielded](#zcash-shielded-orchard-and-sapling-zip-32)) and Dash's Orchard account at coin
type 5 ([Dash shielded](#dash-shielded-orchard-zip-32)), the latter in both editions,
but no change keys.

[Jubjub](#jubjub) and [Pallas and Vesta](#pallas-and-vesta) describe the curves and the code.

<a id="standard-zip173"></a>

### ZIP-173: Bech32 for Zcash

[ZIP-173](https://github.com/zcash/zips/blob/main/zips/zip-0173.rst) adopts
[Bech32](#bip173-and-bip350-bech32-and-bech32m) for Zcash's Sapling addresses and keys, with "zs"
for mainnet payment addresses, and drops BIP173's 90-character limit, which the extended keys would
exceed; a `zs1` address has 78 characters.

Zcash wallets and exchanges that do not read unified addresses still accept it. The Deriver shows
the zs1… address of each index with a Sapling receiver, and the
[Wallet Matcher](../apps/key-derivation/docs/HELP.md#wallet-matcher) reads one in lower or upper
case, not mixed. Mainnet only.

<a id="standard-zip316"></a>

### ZIP-316: Unified addresses and viewing keys

[ZIP-316](https://github.com/zcash/zips/blob/main/zips/zip-0316.rst) bundles receivers into one
unified address (u1…) and viewing keys into a unified full or incoming viewing key (uview…, uivk…),
mixed by F4Jumble and written in Bech32m without a length limit; a reader keeps items it does not
recognise, and the payer's wallet picks the best pool it supports.

Revision 0 is Active, Revision 2 still a Draft. The Deriver shows unified addresses for Zcash rows
([Zcash forms](#zcash-address-and-key-forms)), and the
[Wallet Matcher](../apps/key-derivation/docs/HELP.md#wallet-matcher) decodes Revision 0 and refuses
Revision 2 (zu, tu, uvf, uvi) and testnet encodings.

<a id="curve-overview"></a>

## Elliptic curves

Every key the tools derive lives on an elliptic curve whose base point G generates a group of prime
order n: a [private key](#private-key) is a number k from 1 to n − 1, the [public key](#public-key)
the point k · G. Finding k from the public key takes about √n steps, about 2^128 on a 256-bit
curve.

A large enough quantum computer running Shor's algorithm would break every curve below; none exists
today. Noble (`@noble/curves` 2.5.0) does the arithmetic for secp256k1, Ed25519, Jubjub and
BLS12-381, and the `orchard` Rust crates in WebAssembly do it for Pallas.

Hedera's ECDSA keys are secp256k1 keys, as the object identifier in their DER prefix shows. The
Dash Community Edition has only secp256k1, BLS12-381, Ed25519 for the Platform node key and Pallas.
[Curves, signatures and addresses by coin](#curves-signatures-and-addresses-by-coin) lists every
coin.

<a id="curve-bls12-381"></a>

### BLS12-381

BLS12-381 is a pairing-friendly Weierstrass curve that Sean Bowe designed for Zcash's Sapling
upgrade in 2017 ([Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf)), with a
381-bit base field, a 255-bit prime order and groups G1 (48-byte compressed points)
and G2 (96 bytes).

BLS signatures need no nonce, and signatures on one message aggregate into one. Dash uses the curve
for masternode operator keys and quorum signatures. The Deriver derives the operator key at the
[DIP9](#dip9-feature-derivation-paths) path as dashbls's "BLS HD" does, with HMAC-SHA256 keyed
`BLS HD seed` instead of BIP32's HMAC-SHA512, and shows its
[two public-key forms](#dash-masternode-key-forms).

It signs nothing with BLS, and the secret, a JavaScript BigInt, cannot be wiped.

<a id="concept-curve-table"></a>

### Curves, signatures and addresses by coin

The table lists every coin and the key types of Dash Platform, Dash masternodes and the Zcash
shielded pools. Each coin's section names its [key tree and paths](#derivation-path). Arbitrum One,
OP Mainnet, Base and Gnosis are entries of their own only in the Discovery Scanner, which derives
them at Ethereum's paths, and in the Activity Viewer.

The Deriver shows their addresses under Ethereum, and names the first three as networks of USDC.

| Coin or key type                      | Curve                   | Signatures                        | Address format                                                                                                                            |
| ------------------------------------- | ----------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [Bitcoin](#bitcoin)                   | secp256k1               | ECDSA; BIP340 Schnorr for Taproot | [Base58Check](#base58check) 1…, 3…; [Bech32](#bip173-and-bip350-bech32-and-bech32m) bc1q…; Bech32m bc1p…; [sp1…](#bip352-silent-payments) |
| [Dash](#dash)                         | secp256k1               | ECDSA                             | Base58Check X…, 7…                                                                                                                        |
| Dash Platform payment keys            | secp256k1               | ECDSA                             | [Bech32m dash1…](#dash-platform-address)                                                                                                  |
| Dash identity keys                    | secp256k1               | ECDSA (key type ECDSA_SECP256K1)  | none; registered on Platform                                                                                                              |
| Dash identity funding keys            | secp256k1               | ECDSA                             | Base58Check X…                                                                                                                            |
| DashPay contact keys                  | secp256k1               | ECDSA                             | Base58Check X…                                                                                                                            |
| Dash masternode owner and voting keys | secp256k1               | ECDSA                             | Base58Check X…                                                                                                                            |
| Dash masternode operator key          | BLS12-381               | BLS                               | 48-byte [public key in hex](#dash-masternode-key-forms)                                                                                   |
| Dash Evonode Platform node key        | Ed25519                 | EdDSA                             | 20-byte [node ID in hex](#dash-masternode-key-forms)                                                                                      |
| Dash shielded (Orchard)               | Pallas                  | RedPallas                         | [Bech32m dash1…](#dash-shielded-address)                                                                                                  |
| [Ethereum](#ethereum)                 | secp256k1               | ECDSA, recoverable                | [0x + 40 hex, EIP-55](#eip-55-checksummed-ethereum-addresses)                                                                             |
| [Litecoin](#litecoin)                 | secp256k1               | ECDSA                             | L…, M… (old 3…), ltc1q…                                                                                                                   |
| [Dogecoin](#dogecoin)                 | secp256k1               | ECDSA                             | D…                                                                                                                                        |
| [Bitcoin Cash](#bitcoin-cash)         | secp256k1               | ECDSA                             | [CashAddr](#cashaddr) bitcoincash:q…; legacy 1…                                                                                           |
| [Zcash](#zcash) transparent           | secp256k1               | ECDSA                             | [t1…](#zcash-address-and-key-forms)                                                                                                       |
| Zcash Sapling                         | Jubjub                  | RedJubjub                         | [zs1…](#zcash-address-and-key-forms), inside u1…                                                                                          |
| Zcash Orchard                         | Pallas                  | RedPallas                         | [u1…](#zcash-address-and-key-forms) (ZIP-316)                                                                                             |
| [XRP](#xrp)                           | secp256k1               | ECDSA                             | [r…](#xrp-classic-address)                                                                                                                |
| [Tron](#tron)                         | secp256k1               | ECDSA, recoverable                | [T…](#tron-address)                                                                                                                       |
| [Ethereum Classic](#ethereum-classic) | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| [Avalanche](#avalanche) C-Chain       | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| Avalanche X-Chain and P-Chain         | secp256k1               | ECDSA                             | [X-avax1…, P-avax1…](#avalanche-x-chain-and-p-chain-addresses) · [Chain settings](#avalanche-x-chain-and-p-chain)                         |
| [BNB Smart Chain](#bnb-smart-chain)   | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| [Polygon](#polygon)                   | secp256k1               | ECDSA, recoverable                | 0x, EIP-55                                                                                                                                |
| [Cosmos](#cosmos)                     | secp256k1               | ECDSA (ADR-036 for messages)      | [cosmos1…](#cosmos-and-injective-addresses)                                                                                               |
| [Injective](#injective)               | secp256k1               | ECDSA (eth_secp256k1)             | [inj1…](#cosmos-and-injective-addresses)                                                                                                  |
| [Solana](#solana)                     | Ed25519                 | EdDSA                             | [base58 public key](#solana-address-and-key)                                                                                              |
| [Stellar](#stellar)                   | Ed25519                 | EdDSA                             | [StrKey G…](#sep-23-stellar-strkey)                                                                                                       |
| [NEAR](#near)                         | Ed25519                 | EdDSA                             | [64 hex implicit account](#near-implicit-account-and-keys)                                                                                |
| [Hedera](#hedera)                     | Ed25519 or secp256k1    | EdDSA or ECDSA                    | [alias 0.0.(DER key)](#hedera-keys-and-account-alias); 0x for ECDSA                                                                       |
| [TON](#ton)                           | Ed25519                 | EdDSA                             | [UQ…, EQ…](#ton-address)                                                                                                                  |
| [Cardano](#cardano)                   | Ed25519 (BIP32-Ed25519) | EdDSA                             | [addr1…, stake1…](#cardano-addresses-and-keys)                                                                                            |
| [Arbitrum One](#arbitrum-one)         | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [OP Mainnet](#op-mainnet)             | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [Base](#base)                         | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [Gnosis](#gnosis)                     | secp256k1               | ECDSA                             | 0x, EIP-55                                                                                                                                |
| [USDT (Tether)](#usdt-tether)         | as the network's coin   | as the network's coin             | the address of the network's coin                                                                                                         |
| [USDC](#usdc)                         | as the network's coin   | as the network's coin             | the address of the network's coin                                                                                                         |

The Signatures column names the scheme each chain verifies. The tools sign only messages, with the
schemes of the
[message signing](../apps/key-derivation/docs/HELP.md#message-signing-and-verification) panel; they
sign no transactions and make no RedPallas, RedJubjub or BLS signatures.

<a id="curve-ed25519"></a>

### Ed25519

Ed25519 is EdDSA on the twisted Edwards curve −x² + y² = 1 + d·x²·y² over the field of p = 2^255 −
19, standardised in [RFC 8032](https://www.rfc-editor.org/rfc/rfc8032), with cofactor 8 and about
128 bits of security.

Its private key is a 32-byte seed whose SHA-512 gives the scalar, clamped (lowest three bits and
highest bit cleared, second-highest set), and a secret nonce prefix; public keys are 32 bytes and
signatures 64. The nonce is SHA-512 of the prefix and the message, so signatures are deterministic.

The tools verify one signature at a time under RFC 8032's strict rules, as libsodium does. Because
the seed is hashed before use, Ed25519 children are hardened only under
[SLIP-10](#slip-10-key-derivation-on-other-curves), while Cardano's BIP32-Ed25519 works on the
hashed key ([CIP-3](#cip-3-cardano-wallet-key-generation)).

<a id="curve-jubjub"></a>

### Jubjub

Jubjub is the twisted Edwards curve −u² + v² = 1 + d·u²·v² that the Zcash developers defined for
Sapling (2018) in the [Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf),
over the 255-bit scalar field of [BLS12-381](#bls12-381), with cofactor 8 and
a 252-bit prime subgroup order.

Sapling signs with RedJubjub. An address joins an 11-byte diversifier and a 32-byte point; about
half of the diversifiers give no point, so some Zcash rows show an Orchard receiver only.

The Deriver derives Sapling keys in TypeScript on Noble's Jubjub along the Sapling tree of
[ZIP-32](#zip-32-shielded-hd-wallets), hardened only. It makes no proofs and signs nothing, and the
BigInt scalars Noble creates cannot be wiped.

<a id="curve-pallas-vesta"></a>

### Pallas and Vesta

Pallas and Vesta are short Weierstrass curves sharing the equation y² = x³ + 5
([Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf)). Pallas lies over a
prime p just above 2^254 with prime order q, Vesta over q with order p, a cycle that lets proofs on
one curve check arithmetic of the other.

Zcash's Orchard pool and Dash's shielded pool keep keys and addresses on Pallas and sign with
RedPallas. A raw address is an 11-byte diversifier and a 32-byte point, and every
index j below 2^88 gives one.

The tools never compute on Pallas in JavaScript: Zcash keys come from the `orchard` 0.16.0 crate
built without its proving circuit, Dash keys from Dash's pinned fork `dashified-0.14.1`. They build
no proofs and sign nothing.

<a id="curve-secp256k1"></a>

### secp256k1

secp256k1 is the short Weierstrass curve y² = x³ + 7 over the prime field of p = 2^256 − 2^32 − 977
([SEC 2](https://www.secg.org/sec2-v2.pdf), section 2.4.1), with a 256-bit prime
order n and cofactor 1.

A public key takes 33 bytes compressed or 65 uncompressed, and Taproot keeps only the 32-byte x
([BIP340](#bip340-schnorr-signatures)). [BIP32](#bip32-hierarchical-deterministic-wallets) allows
normal children because a child key is the parent key plus a tweak modulo n.

An ECDSA nonce that repeats or is predictable reveals the private key, so the Noble signer derives
it by [RFC 6979](https://www.rfc-editor.org/rfc/rfc6979) from the key and the
message hash, without extra entropy.

That gives the recoverable 65-byte signatures of Ethereum and Tron and the 64-byte low-S r ‖ s
signatures of Cosmos, Injective and Hedera. Where the format requires it
([ADR-036](#adr-036-cosmos-arbitrary-message-signing), Tron), the tools sign with low S, since some
verifiers accept only the lower of (r, s) and (r, n − s).

<a id="concept-keys-overview"></a>

## Keys and formats

A wallet is a tree of key pairs grown from one secret: the recovery phrase gives a seed, the seed
gives a master key, and a derivation path leads from the master key to each account and address.

Every key is a number or a point on one of the [elliptic curves](#elliptic-curves), and the strings
a wallet shows encode those numbers with a prefix and, usually, a checksum. Five formats are
described with their standard instead: Bech32 and Bech32m
([BIP173](#bip173-and-bip350-bech32-and-bech32m), [BIP350](#bip173-and-bip350-bech32-and-bech32m)),
BIP38 encrypted keys ([BIP38](#bip38-passphrase-protected-private-key)), EIP-55 addresses
([EIP-55](#eip-55-checksummed-ethereum-addresses)), Stellar StrKey
([SEP-23](#sep-23-stellar-strkey)) and Silent Payment addresses
([BIP352](#bip352-silent-payments)).

<a id="format-avalanche"></a>

### Avalanche X-Chain and P-Chain addresses

An X-Chain or P-Chain address is the chain's alias, a hyphen and a
[Bech32](#bip173-and-bip350-bech32-and-bech32m) string (BIP173, not Bech32m) of the 20-byte HASH160
of the compressed secp256k1 public key, as
[avalanchejs](https://github.com/ava-labs/avalanchejs/blob/master/src/utils/address.ts) and
Avalanche's
[cryptographic primitives](https://build.avax.network/docs/rpcs/other/standards/cryptographic-primitives)
define it.

Its prefix is `avax` on mainnet and `fuji` on the Fuji testnet, so one key gives `X-avax1…` and
`P-avax1…` on mainnet and `X-fuji1…` on Fuji. The X-Chain and P-Chain addresses of one key differ
only in the alias, and the Bech32 checksum does not cover the alias.

The C-Chain is an EVM chain and uses 0x addresses instead ([Avalanche](#avalanche)). Private keys
are shown in [hex](#hex).

<a id="format-base58check"></a>

### Base58Check

Base58 writes bytes with 58 characters, leaving out 0, O, I and l, which are easy to confuse.
Base58Check puts a version byte (or bytes) in front, which sets the first character, and appends
the first 4 bytes of SHA-256(SHA-256(payload)) as a checksum; each leading zero byte becomes a
leading 1, so lengths vary slightly.

| Use                         | Version    | Starts with |
| --------------------------- | ---------- | ----------- |
| Bitcoin P2PKH, P2SH         | 0x00, 0x05 | 1, 3        |
| Bitcoin testnet P2PKH, P2SH | 0x6F, 0xC4 | m or n, 2   |
| Dash P2PKH, P2SH            | 76, 16     | X, 7        |
| Dash testnet P2PKH, P2SH    | 140, 19    | y, 8 or 9   |
| Litecoin P2PKH, P2SH        | 48, 50     | L, M        |
| Dogecoin P2PKH, P2SH        | 30, 22     | D, 9 or A   |

The same encoding carries [WIF](#wif-wallet-import-format) keys, [extended keys](#extended-keys),
BIP38 keys, and the addresses of [Zcash's transparent pool](#zcash-address-and-key-forms) and
[Tron](#tron-address).

[XRP](#xrp-classic-address) uses it with its own alphabet, while Solana and NEAR use plain base58
without a checksum. The string is case-sensitive, and its checksum catches almost every typo but
not a coin mix-up: Bitcoin Cash's legacy addresses keep Bitcoin's version bytes, so both start with 1.

<a id="format-cardano"></a>

### Cardano addresses and keys

Cardano addresses ([CIP-19](#cip-19-cardano-addresses)) are Bech32 without a length limit over a
header byte and 28-byte BLAKE2b-224 hashes of Ed25519 public keys: the base address `addr1q…` (103
characters) of a payment and a stake key, which wallets show first; the enterprise address
`addr1v…` (58) of a payment key alone, outside staking; and the reward address `stake1u…` (59) of
the stake key, where staking rewards accrue.

Keys carry [CIP-5](#cip-5-bech32-prefixes-for-cardano) prefixes: `addr_vk`, `addr_xvk` and
`addr_xsk` for payment keys, `stake_vk`, `stake_xvk` and `stake_xsk` for the stake key, `acct_xvk`
and `acct_xsk` for the account, `root_xsk` for the root.

A vk is the 32-byte public key, an xvk adds the 32-byte chain code, an xsk is the 64-byte kL ‖ kR
with the chain code; the Deriver also shows the 128-byte hex of cardano-cli's .skey files (kL ‖ kR
‖ public key ‖ chain code).

An acct_xvk derives every address of the account, like an xpub, and reveals its whole history. A
restore must use the [CIP-3](#cip-3-cardano-wallet-key-generation) root (Icarus, Icarus-Trezor or
Ledger) that its device or app used. **⚠ root_xsk and acct_xsk control every address below them.**

<a id="format-cashaddr"></a>

### CashAddr

CashAddr, Bitcoin Cash's address format
([specification](https://github.com/bitcoincashorg/bitcoincash.org/blob/master/spec/cashaddr.md)),
is the prefix `bitcoincash`, a colon and 42 characters in Bech32's alphabet: a version byte, the
20-byte HASH160 and an 8-character (40-bit) BCH checksum that also covers the prefix.

Version 0x00 (P2KH) starts the body with q and 0x08 (P2SH) with p, 54 characters in all; the tools
also read the form without the prefix that wallets often show. The
[CashTokens](https://github.com/cashtokens/cashtokens) upgrade (May 2023) adds token-aware forms of
the same key and script hashes, 0x10 (z…) and 0x18 (r…), which a wallet shows to say
it can receive tokens.

Bitcoin Cash's P2SH32 output (May 2023), OP_HASH256 of the redeem script, has a 256-bit CashAddr:
the version byte's size bits are 3 (0x0b), and the body is 61 characters, such as
`bitcoincash:pwnk8vx6fj3e962djysqr0n0mv8xcam2txtmj80kx84n6ckpgw4v6wzd6m5ly`; the Inspector shows it
and reads it in `addr()`.

The Deriver shows the q… form, and the
[Wallet Matcher](../apps/key-derivation/docs/HELP.md#wallet-matcher) reads a z… address as the q…
address of the same hash.

Advanced mode adds the legacy Base58Check form (1…), which Bitcoin Cash wallets still accept and
which looks exactly like a Bitcoin address.
**⚠ Sending Bitcoin to a Bitcoin Cash legacy address, or the reverse, sends it on the wrong chain.**
CashAddr exists to prevent that mix-up; wallets that predate it (2018) may not accept it.

<a id="concept-checksums"></a>

### Checksums

A checksum adds a few bits computed from the data so that most typing and copying errors are caught
before a key or address is used. It detects mistakes; it neither proves who made a string nor
protects it from deliberate change. How much it catches depends on its size:

| Where                                                                 | Checksum                         | What it catches                                                      |
| --------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------- |
| BIP39 phrase                                                          | 4 to 8 bits of SHA-256           | a random wrong word passes 1 time in 16 (12 words) or 256 (24 words) |
| [Base58Check](#base58check)                                           | 4 bytes of double SHA-256        | a random error passes about 1 time in 2^32                           |
| [CashAddr](#cashaddr)                                                 | 40-bit BCH code, prefix included | errors in the address and a wrong network prefix                     |
| [Stellar StrKey](#sep-23-stellar-strkey), [TON address](#ton-address) | CRC-16 (XModem)                  | a random error passes about 1 time in 65,536                         |

Bech32 and Bech32m (a 30-bit BCH code) and EIP-55 (letter case) are described with
[BIP173](#bip173-and-bip350-bech32-and-bech32m) and
[EIP-55](#eip-55-checksummed-ethereum-addresses). The
[output descriptor](#output-descriptor-and-account-export) checksum (8 characters) and Hedera's
optional 5-letter account checksum (HIP-15) catch mistyped descriptors and account numbers.

[Hex](#hex), [Solana](#solana-address-and-key) and [NEAR](#near-implicit-account-and-keys) keys and
addresses have none, so compare them in full. The TON phrase's check, which one random phrase in
256 passes, tells a TON phrase from a BIP39 phrase and is not an error check.

<a id="format-cosmos"></a>

### Cosmos and Injective addresses

Cosmos SDK chains write addresses in Bech32 with a chain-specific HRP that the checksum covers, so
the same key hash looks different on each chain and wallets refuse another chain's HRP.

The Cosmos Hub's `cosmos1…`, 45 characters, encodes HASH160 of the compressed secp256k1 public key,
as Keplr and the Cosmos SDK derive it ([Cosmos](#cosmos)). Injective's `inj1…`, 42 characters,
encodes the 20 Keccak-256 account bytes of an Ethereum address instead (eth_secp256k1), so the same
key controls the 0x address shown in Advanced mode, and a Cosmos-style wallet that hashes with
HASH160 shows a different inj1 address ([Injective](#injective)).

Private keys are shown in [hex](#hex).

<a id="format-dash-masternode-keys"></a>

### Dash masternode key forms

The Deriver's [masternode rows](#dash-masternode-keys-dip9) show each key in the form
`protx register` takes:

- owner and voting keys: secp256k1, as a Dash P2PKH address (X…), its HASH160 key ID in hex, the
  compressed public key and a Dash [WIF](#wif-wallet-import-format);
- operator key: [BLS12-381](#bls12-381), as a 32-byte secret in hex (dash.conf's
  `masternodeblsprivkey`) and the 48-byte public key in hex, in the basic encoding for ProRegTx
  version 2 and later and in dashbls's legacy encoding for version 1 and `protx register_legacy`;
- Platform node key: Ed25519 ([DIP28](#dip28-evolution-masternodes)), as 32-byte private and public
  keys in hex and the node ID, the first 20 bytes of SHA-256 of the public key (not HASH160), as
  `protx register_evo` takes it.

The two BLS encodings differ only in the flag bits of the first byte; the wrong one for the
ProRegTx version registers a different key.
**⚠ The operator secret signs for the masternode's quorum duties; keep it only on the masternode server.**

<a id="format-dash-platform-address"></a>

### Dash Platform address

Dash Platform payment addresses
([DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses), keys by
[DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)) are Bech32m with HRP dash
(mainnet) or tdash (testnet) over a type byte and the 20-byte HASH160 of a compressed secp256k1
key: 0xB0 for P2PKH, starting `dash1k` and 45 characters long on mainnet, or
0x80 for P2SH (`dash1s`).

The [Platform rows](#dash-platform-dip17-and-dip18) show the address, the compressed public key and
the private key in raw hex, since DIP17 defines no Platform WIF; Advanced mode adds a
Dash-compatible WIF of the same secret, the DIP18 display payload, the different DPP storage
payload and the HRP.

Platform addresses hold Platform credits.
**⚠ They are not Dash Core addresses: Dash Core wallets do not accept them as payment addresses.**

<a id="format-dash-shielded-address"></a>

### Dash shielded address

Dash's shielded pool on Platform uses Orchard keys on [Pallas](#pallas-and-vesta), derived by
[ZIP-32](#zip-32-shielded-hd-wallets) in Dash's pinned `orchard` fork compiled to WebAssembly
([Shielded](#dash-shielded-orchard-zip-32)).

Each diversifier index gives a 43-byte Orchard receiver (11-byte diversifier, 32-byte pk_d),
written as Bech32m with HRP dash or tdash over the type byte 0x10 and the receiver: 82 characters
on mainnet, beginning `dash1z`.

The Deriver also shows the full, incoming and outgoing viewing keys. A viewing key reveals the
account's shielded payments without allowing spending; the spending key allows both.
**⚠ Treat every viewing key as private: anyone holding it sees the amounts and memos of the account's shielded transactions.**

<a id="concept-derivation-path"></a>

### Derivation path

A derivation path names one key in the tree: m is the master key, each "/" step derives a child by
its index, and an apostrophe marks a [hardened](#hardened-and-normal-derivation) step (descriptors
write h).

[BIP43](#bip43-purpose-field) makes the first level a purpose number that names the scheme, and
[BIP44](#bip44-multi-account-hierarchy) defines m / purpose' / coin_type' / account'
/ change / address_index:

- purpose' 44 is legacy P2PKH, 49 nested SegWit, 84 native SegWit, 86 Taproot, 352 Silent Payments,
  48 multisig, 9 Dash's feature paths ([DIP9](#dip9-feature-derivation-paths)), 32 ZIP-32 and 1852
  Cardano;
- coin_type' is the [SLIP-44](#slip-44-registered-coin-types) number, such as 0 for Bitcoin, 5
  Dash, 60 Ethereum, 133 Zcash and 1815 Cardano, and 1 on every testnet;
- account' numbers independent accounts of one phrase from 0;
- change is 0 for receive and 1 for [change](#receive-and-change-addresses), and Cardano's role
  adds 2 for the stake key;
- address_index numbers the addresses from 0.

Each level takes indexes from 0 to 2^31 − 1 (2147483647), and a path has at most 255 steps. The
Ed25519 coins harden every level, and Dash's identity, DashPay and Platform paths and Zcash's
shielded accounts have shapes of their own; the
[table by coin](#curves-signatures-and-addresses-by-coin) lists every coin's paths.

**⚠ The same phrase gives different addresses under each path, purpose, coin type or account.** A
wallet that seems empty after a restore was often made under another path; the Scanner's
[seed phrase search](../apps/discovery-scanner/docs/HELP.md#seed-phrase-search)
checks the common ones.

<a id="concept-extended-keys"></a>

### Extended keys

An extended key packs a key with its chain code, depth, parent [fingerprint](#key-fingerprint) and
child number, so that the holder can continue derivation.
[BIP32](#bip32-hierarchical-deterministic-wallets) serialises it as 78 bytes in
[Base58Check](#base58check), 111 characters, and its 4-byte version sets the prefix:

| Prefix     | Version (public, private) | Meaning                                                                                                     |
| ---------- | ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| xpub, xprv | 0x0488B21E, 0x0488ADE4    | BIP32 mainnet; Bitcoin, Dash, Litecoin, Bitcoin Cash, Zcash transparent, Ethereum and other secp256k1 coins |
| tpub, tprv | 0x043587CF, 0x04358394    | BIP32 testnet; Bitcoin and Dash testnet                                                                     |
| ypub, yprv | 0x049D7CB2, 0x049D7878    | [SLIP-132](#slip-132-extended-key-version-bytes) Bitcoin nested SegWit (BIP49)                              |
| zpub, zprv | 0x04B24746, 0x04B2430C    | SLIP-132 Bitcoin native SegWit (BIP84)                                                                      |
| upub, vpub | 0x044A5262, 0x045F1CF6    | SLIP-132 testnet nested and native SegWit                                                                   |
| dgub, dgpv | 0x02FACAFD, 0x02FAC398    | Dogecoin                                                                                                    |

The Deriver writes xpub and tpub for every BIP32 coin except Dogecoin and states the script type in
an [output descriptor](#output-descriptor-and-account-export); the Discovery Scanner also reads
ypub, zpub, upub and vpub.

Dash Core uses Bitcoin's xpub and xprv on mainnet; the drkp and drkv prefixes of older Dash
software are neither written nor read. A prefix is only a label: the same key under xpub or zpub
derives the same public keys.

The Ed25519 coins have no xpub, since SLIP-10 has no extended public key; Cardano and Zcash Sapling
have extended forms of their own ([Cardano](#cardano-addresses-and-keys),
[Zcash](#zcash-address-and-key-forms)).

**⚠ Any xprv, yprv, zprv, tprv, dgpv or \*\_xsk string is a private key for a whole subtree.** The
connected tools refuse xprv, yprv, zprv, tprv, uprv and vprv keys (and the multisig Yprv, Zprv,
Uprv, Vprv) pasted into their public inputs.

<a id="concept-hardened-derivation"></a>

### Hardened and normal derivation

In [BIP32](#bip32-hierarchical-deterministic-wallets), indexes from 0 to 2^31 − 1 give normal
children and indexes from 2^31 (2147483648) hardened ones, written with an apostrophe: 0' is index
2^31. Both compute HMAC-SHA512 keyed by the parent's chain code.

A normal child hashes the parent's public key and the index, so anyone with the parent's xpub can
derive the child public keys and addresses, which is what watch-only wallets rely on. A hardened
child hashes the parent's private key, so only its holder can derive it.

Standard paths harden purpose, coin type and account and leave change and address index normal: the
account xpub derives all of the account's addresses, while the hardened account level keeps a
leaked address key and the xpub from reaching other accounts or the master key
([account keys](#seed-master-key-and-account-keys)).

[SLIP-10](#slip-10-key-derivation-on-other-curves) Ed25519 and ZIP-32 Orchard are hardened only.
Cardano's BIP32-Ed25519 has both kinds, with the first three levels hardened. ZIP-32 Sapling also
defines normal children, but the Deriver derives only its hardened account path, and Dash's
masternode keys use a hardened index only for the Platform node key.

<a id="format-hedera"></a>

### Hedera keys and account alias

Hedera numbers an account 0.0.N when the network creates it, optionally with a 5-letter checksum
(HIP-15). Before that, a key is named by its alias 0.0.(DER public key)
([HIP-32](https://hips.hedera.com/hip/hip-32)); sending HBAR to the alias creates the account, and
the Discovery Scanner looks up the account number of an alias. The Deriver derives two kinds of key
([Hedera](#hedera)):

- Ed25519, the keys of HashPack and Hedera's SDK: the public key in DER, `302a300506032b6570032100`
  and the 32-byte key, the private key in PKCS#8 DER, `302e020100300506032b657004220420` and the
  32-byte seed, as the Hiero SDK writes them, and as 32-byte hex;
- ECDSA (secp256k1): the public key in DER, `302d300706052b8104000a032200` (the secp256k1 object
  identifier) and the compressed key, the EVM address in EIP-55 form, and the private key as
  32-byte hex.

A wallet that imports a key must be told whether it is Ed25519 or ECDSA: the DER prefixes say so,
the raw hex does not.

<a id="format-hex"></a>

### Hex

Hexadecimal writes each byte as two digits from 0 to 9 and a to f. The tools show raw keys, hashes
and payloads in lowercase hex: a 32-byte private key as 64 digits, a compressed secp256k1 public
key as 66 digits starting 02 or 03, an uncompressed one as 130 starting 04, an Ed25519 public key
as 64, a BLS public key as 96. Public inputs also accept a 0x prefix and either case.

Hex is the native private-key form of Ethereum and the EVM networks, Tron, XRP, Cosmos, Injective,
Hedera ECDSA and Dash Platform, and of the Dash masternode operator and Platform node keys; for the
UTXO coins Advanced mode shows it as "BIP32 child private key (hex)" beside the WIF.

Hex has no checksum and no network or address type, so a mistyped digit gives another valid key
with an empty wallet.
**⚠ A 64-digit hex string from a private-key field is the whole secret; treat it exactly like a recovery phrase.**

<a id="concept-fingerprint"></a>

### Key fingerprint

A [BIP32](#bip32-hierarchical-deterministic-wallets) key fingerprint is the first 4 bytes (8 hex
digits) of HASH160 (RIPEMD-160 of SHA-256) of the key's compressed public key. The master key's
fingerprint names the wallet: it appears in descriptor and PSBT key origins such as
`[3442193e/84h/0h/0h]` (the master fingerprint of BIP32's test vector 1) and as the parent
fingerprint of every depth-1 extended key.

Wallets and signing devices compare it to decide whether a key is theirs, for example when a
hardware wallet checks a PSBT's inputs. Thirty-two bits can identify a wallet but prove nothing:
two wallets can share a fingerprint, so a match is a reason to check further,
not evidence of ownership.

Fingerprints may be shown openly. They do not reveal the phrase. The master fingerprint does
identify the wallet across descriptors and PSBTs, so share it only where needed. A different
passphrase gives a different fingerprint, which makes it a quick check that a
passphrase was typed as before.

<a id="format-near"></a>

### NEAR implicit account and keys

A NEAR implicit account ID is the 32-byte Ed25519 public key as 64 lowercase hex digits
([NEAR protocol specification](https://nomicon.io/DataStructures/Account)); it exists
on chain once it receives NEAR.

Keys are written as `ed25519:` and base58, a 32-byte public key or a 64-byte secret key (the
Ed25519 seed and the public key), as the near-seed-phrase library writes them;
Advanced mode adds the seed in hex.

A named account such as name.near may hold the same key as an access key, but only the network
knows which do, so the Deriver shows the implicit account only ([NEAR](#near)). Neither form has a
checksum. **⚠ The `ed25519:` secret key is the full private key.**

<a id="format-descriptor"></a>

### Output descriptor and account export

An output descriptor ([BIP380](#bip380-to-bip394-output-script-descriptors)) names the scripts a
wallet watches. The Deriver's [account export](../apps/key-derivation/docs/HELP.md#account-export)
gives one per branch of a Bitcoin or Dash account, such as
`wpkh([fingerprint/84h/0h/0h]xpub…/0/*)#checksum`: the script pkh (BIP44), sh(wpkh) (BIP49), wpkh
(BIP84) or tr (BIP86); in brackets the master [fingerprint](#key-fingerprint) and the account path,
h marking hardened steps; /0/* for every receive address or /1/* for every change address; the
8-character checksum after #.

The "Core wallet console command" format wraps both descriptors in an `importdescriptors` command
with timestamp 0 (rescan from the start), active, and the change branch marked internal.

The Discovery Scanner reads the two lines for Bitcoin and Dash alike; for Dash it also takes a
labelled account xpub, such as `dash-core-xpub:xpub…`.

The public descriptor is watch-only data that reveals every address of the account; the private
export holds the account xprv and is marked PRIVATE in its file name.
**⚠ A private descriptor spends the whole account.** The Inspector's
[descriptor decoder](../apps/psbt-inspector/docs/HELP.md#decode-script-or-descriptor) reads
descriptors and checks their checksum.

<a id="concept-private-key"></a>

### Private key

A private key is a secret number: whoever knows it can sign for the coins and accounts it controls,
so holding the key means holding the funds. Its form depends on the [curve](#elliptic-curves): a
32-byte number on secp256k1 and BLS12-381; a 32-byte seed on Ed25519, which Solana, NEAR and TON
also write as 64 bytes with the public key appended; a 64-byte kL ‖ kR and a chain code in
Cardano's xsk forms.

Of Zcash's shielded spending keys the Deriver shows Sapling's extended spending key and keeps
Orchard's inside its WebAssembly module. One key can be written as [hex](#hex),
[WIF](#wif-wallet-import-format), a Stellar secret seed or other forms and stays the same key.

**⚠ A private key that leaves the device it was derived on can be copied without a trace. Anyone holding a copy can move the funds at any time, and nothing can reverse that.**
The Deriver computes keys locally and marks every private field as secret.

A copy in the clipboard, a screenshot, a cloud note or a chat is exposed to whatever reads those
places, and the browser cannot guarantee that its memory is erased after use. Derive private keys
on an offline machine and enter them only into the wallet that needs them.

<a id="concept-public-key"></a>

### Public key

A public key is the private key times the curve's base point, a fast calculation that cannot
practically be reversed. It can be given to anyone who needs to verify
signatures or derive addresses.

An address is usually a hash of it, which keeps the address short and hides the key until it first
signs; Taproot (its tweaked output key), Solana, Stellar and NEAR put the key itself in the
address, and TON and Cardano hash it.

A [secp256k1](#secp256k1) public key has three encodings: compressed (33 bytes), which Bitcoin,
Dash and the other UTXO coins hash; uncompressed (65 bytes), whose coordinates Ethereum hashes with
Keccak-256, so the Deriver shows it for Ethereum, Ethereum Classic, Avalanche's C-Chain, BNB Smart
Chain and Polygon; and x-only (32 bytes, [BIP340](#bip340-schnorr-signatures)), which Taproot uses
for the internal and output keys.

The compressed and uncompressed forms of one key give different addresses, which is why a
[WIF](#wif-wallet-import-format) records which one the wallet used. Orchard and Sapling addresses
carry a diversified transmission key pk_d rather than the spending public key.

<a id="concept-receive-and-change"></a>

### Receive and change addresses

Bitcoin and the coins built like it keep funds as unspent transaction outputs (UTXOs): each payment
received is a separate output locked to one address, and a wallet pays by spending whole outputs.
Paying 0.2 BTC from an output of 0.5 BTC spends all of it; after the payee and the fee, the rest
comes back to an address of your own as change.

[BIP44](#bip44-multi-account-hierarchy) gives each account two chains, branch 0 (external) for the
receive addresses you give out and branch 1 (internal) for change. Both come from the account key,
so a change key is as sensitive as a receive key, and an account xpub reveals both branches.

Wallets move to a fresh address after each use, because an address links every payment made to it,
and change sent back to the paying address would show which output was the payment. Fresh addresses
make links harder to draw but do not prevent them: spending several of your
outputs together still links them.

A restored wallet stops looking after the
[gap limit](../apps/discovery-scanner/docs/HELP.md#gap-limit-and-large-scans) of unused addresses,
20 in BIP44. It can therefore miss funds paid more than 20 places past the last used address, funds
on the change chain if it checks only receive addresses, funds in a later account (BIP44 discovery
stops at the first account with no transactions), and funds under another
derivation type or passphrase.

In the Deriver, raise
[Number of results](../apps/key-derivation/docs/HELP.md#start-index-and-number-of-results) or the
[Start index](../apps/key-derivation/docs/HELP.md#start-index-and-number-of-results), tick
[Also generate change addresses](../apps/key-derivation/docs/HELP.md#also-generate-change-addresses),
and try other accounts and tabs; the Discovery Scanner runs this search
against public blockchain data.

The change option belongs to the UTXO coins and adds a
[Change addresses tab](../apps/key-derivation/docs/HELP.md#receive-change-and-coinjoin-result-tabs);
on the Dash multisig cosigner tabs its rows are cosigner keys for shared change scripts, and
Bitcoin's account export always includes both branches.

Account-based coins such as Ethereum, Tron, XRP, Cosmos, Solana, Stellar, NEAR, Hedera and TON have
no change: a payment lowers the balance and nothing comes back, so an account usually keeps one
address, and their
[Address branch](../apps/key-derivation/docs/HELP.md#branch-address-branch-and-role)
is not a change chain.

Cardano's [role](#cardano-roles-cip-1852) takes the place of the branch, and Zcash's shielded tab
has no change tab: one key spends all of an account's diversified addresses.

<a id="concept-seed-and-master-key"></a>

<a id="concept-master-keys"></a>

### Seed, master key and account keys

BIP39 turns the phrase and the optional passphrase into a 64-byte seed
([From words to the seed](#from-words-to-the-seed)), and most key trees derive their master key
from it with a fixed key or personalisation string.

[BIP32](#bip32-hierarchical-deterministic-wallets) takes HMAC-SHA512 of the seed under the key
`Bitcoin seed`: the left 32 bytes are the master private key, the right 32 bytes the chain code.

[SLIP-10](#slip-10-key-derivation-on-other-curves) does the same under `ed25519 seed` for the
Ed25519 coins and Dash's Platform node key. [ZIP-32](#zip-32-shielded-hd-wallets) uses BLAKE2b-512
with `ZcashIP32Sapling` or `ZcashIP32Orchard`, for Zcash Sapling and for Zcash and Dash Orchard.

Dash's masternode operator key follows dashbls's BLS HD scheme, HMAC-SHA256 under `BLS HD seed`.
Cardano's Icarus and Icarus-Trezor roots start from the phrase's entropy, not the seed, and its
Ledger root from the seed under `ed25519 seed` ([CIP-3](#cip-3-cardano-wallet-key-generation)); the
Telegram wallet hashes the words itself ([TON phrase](#ton-phrase-ton-crypto)).

The chain code is 32 bytes of extra secret entropy that each derivation step carries along; without
it no child can be computed.

For BIP32 trees the Deriver's
[account and root details](../apps/key-derivation/docs/HELP.md#account-and-root-details) show the
master key (m) and the account key (such as m/84'/0'/0') as [extended keys](#extended-keys).

The master xprv is equivalent to the seed for every BIP32 coin, purpose and coin type, though not
for other trees or passphrases. The master xpub derives only normal children, so it reveals no
address of a BIP44, BIP49, BIP84 or BIP86 account, whose first three levels are hardened.

The account xprv controls every address of one account and nothing else. The account xpub derives
those addresses without a private key, for watch-only wallets, the Scanner's
[public key search](../apps/discovery-scanner/docs/HELP.md#public-key-search) and accounting
software; it cannot spend, but it reveals the account's whole history, and any service given it can
link the addresses together.

**⚠ An account xpub together with any one non-hardened child private key of that account gives the account xprv, and with it every key of the account.**
The child key is the parent key plus a tweak that the xpub's chain code lets anyone compute
([BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki), security section).

Never hand out one address's private key, such as a WIF from one row, to someone who has or may
later get the account xpub. The hardened account level keeps the damage inside the account.

<a id="format-solana"></a>

### Solana address and key

A Solana address is the 32-byte Ed25519 public key in plain base58 (Bitcoin's alphabet, no
checksum), 32 to 44 characters. The private key is shown as base58 of the 64-byte keypair, the
Ed25519 seed followed by the public key, 87 or 88 characters; Advanced mode adds the seed in hex,
and `solana-keygen` stores the same 64 bytes as a JSON array of numbers ([Solana](#solana)).

A mistyped address that still decodes to 32 bytes is a valid, different account, so compare
addresses in full or use a QR code.
**⚠ The base58 keypair string is the private key; some sites ask users to paste it, which hands over the account.**

<a id="concept-tokens-vs-coins"></a>

### Tokens and coins

A coin is the native asset of its network, such as ETH, TRX or SOL: the network's own rules keep
its balances, and it pays the network's fees. A token is a balance that a program or ledger feature
keeps on a network: an ERC-20 contract on Ethereum and the other EVM networks, a TRC-20 contract on
Tron, an SPL mint on Solana, a jetton master on TON, a NEP-141 contract on NEAR, a Hedera Token
Service token, or an asset that an issuer account issues on Stellar and the XRP Ledger.

A token has no keys or addresses of its own: the holder's address holds it, and the keys of the
network's coin move it. That is why the Deriver's [USDT](#usdt-tether) and [USDC](#usdc) entries
show the addresses of each network's coin, and why one phrase holds USDT on Tron and on Ethereum at
two different addresses.

A token transfer is a transaction of its network, so its fee is paid in the network's coin, never
in the token, and an address that holds only tokens cannot send them until it also holds a little
of that coin
([fees of a token transfer](../apps/key-derivation/docs/HELP.md#fees-of-a-token-transfer)).

The same token on two networks is two separate assets: a transfer never crosses to another network,
even where the address is the same, as on the EVM networks. Bridged copies such as USDT0 or
Binance-Peg USDT are further tokens backed by originals locked elsewhere, and
only their bridge redeems them.

The Deriver offers the networks where the issuer mints the token itself, and one copy, Binance-Peg
USDT and USDC on BNB Smart Chain, labelled as Binance's in the picker, the results and the
connected tools. Recognise a token by its contract, mint, token ID or issuer, never by its symbol,
which anyone can copy.

<a id="format-ton"></a>

### TON address

A TON wallet address is the hash of the wallet contract's initial state, so one key has a different
address for each contract version; the Deriver computes the W5, v4R2 and v3R2 addresses on the
basechain ([wallet contracts](#ton-wallet-contracts-w5-v4r2-v3r2)).

The user-friendly form ([TON documentation](https://docs.ton.org/foundations/addresses/formats)) is
36 bytes in URL-safe base64, 48 characters: a flag byte (0x51 non-bounceable, shown first, UQ…;
0x11 bounceable, EQ…; 0x80 added for testnet), the workchain byte, the 32-byte account
ID and a CRC-16 checksum.

The raw form, `0:` and the account ID in hex, has no checksum. Both flags name the same account and
only tell a sender's wallet whether a transfer to a contract not yet deployed should bounce back.
The secret key is shown as 64-byte hex, the Ed25519 seed followed by the public key.

**⚠ An address from another contract version, or from the TON phrase instead of the BIP39 path ([TON](#ton)), belongs to a different wallet; check the version before sending.**

<a id="format-tron"></a>

### Tron address

A Tron address is Base58Check over the byte 0x41 and the 20 Keccak-256 account bytes that an
Ethereum address uses: 34 characters starting with T. Advanced mode shows the 21-byte hex form,
starting 41, which Tron's APIs also accept but which has no checksum.

One secp256k1 key thus controls a Tron address and an Ethereum address with the same 20 bytes, but
only at the path used: the Deriver uses Tron's coin type 195 ([Tron](#tron)), so its keys differ
from the Ethereum rows of the same phrase. The private key is shown in [hex](#hex).

Tron message signatures are recoverable secp256k1 signatures with low S.

<a id="format-wif"></a>

### WIF (Wallet Import Format)

WIF writes a secp256k1 private key for the UTXO coins: a version byte, the 32-byte key and a 0x01
byte if the wallet uses the compressed public key, in [Base58Check](#base58check). The Deriver
always writes the compressed form (52 characters); the Inspector's
[BIP38 decryption](../apps/psbt-inspector/docs/HELP.md#bip38-keys) also writes the uncompressed
form (51 characters) when the encrypted key says so.

| Coin and network                     | Version byte | Compressed WIF starts with | Uncompressed starts with |
| ------------------------------------ | ------------ | -------------------------- | ------------------------ |
| Bitcoin, Bitcoin Cash, Zcash mainnet | 0x80         | K or L                     | 5                        |
| Bitcoin and Dash testnet             | 0xEF         | c                          | 9                        |
| Dash mainnet                         | 0xCC         | X                          | 7                        |
| Litecoin                             | 0xB0 (176)   | T                          | 6                        |
| Dogecoin                             | 0x9E (158)   | Q                          | 6                        |

The version byte only labels the network, so the same 32 bytes have one WIF per coin. A WIF records
neither the address type nor the path, so a wallet that imports one must be told the script, or it
may show a legacy address of the key; Bitcoin Core takes it from a descriptor such as `wpkh(<WIF>)`
([descriptor documentation](https://github.com/bitcoin/bitcoin/blob/master/doc/descriptors.md)).

A Taproot row's WIF is the internal key before the BIP341 tweak, so another wallet may derive a
different address from it; Advanced mode shows the tweaked output key separately.
**⚠ A WIF is a complete private key. Importing it into a hot wallet exposes that key to that wallet's device.**

<a id="format-xrp"></a>

### XRP classic address

An XRP Ledger classic address is Base58Check in the XRP Ledger's own alphabet
(`rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz`) over the type prefix 0x00 and the
20-byte account ID, HASH160 of the 33-byte secp256k1 public key, with
Bitcoin's 4-byte double SHA-256 checksum.

Every address starts with r and has 25 to 35 characters
([XRPL documentation](https://xrpl.org/docs/concepts/accounts/addresses)). The Deriver shows the
private key in [hex](#hex) ([XRP](#xrp)).

An XRP family seed (s…) is a different secret, derived another way: the Deriver does not produce
one, and the public inputs refuse a pasted family seed. An account exists on the ledger only after
it has received the base reserve.

Exchanges often add a destination tag to one shared address; a personal address
from the Deriver needs none.

<a id="format-zcash"></a>

### Zcash address and key forms

Zcash has a transparent pool, like Bitcoin's, and shielded pools whose addresses hide amounts and
counterparties. Transparent addresses (t1…) are Base58Check with the two-byte version 0x1C 0xB8
over HASH160 of a compressed secp256k1 key, 35 characters, with WIF private keys (0x80).

Sapling addresses (zs1…) are Bech32 with HRP zs over the 43-byte raw address (11-byte diversifier,
32-byte pk_d on [Jubjub](#jubjub)), 78 characters; the account's extended full viewing key is
zxviews… and its extended spending key secret-extended-key-main….

Unified addresses (u1…) of [ZIP-316](#zip-316-unified-addresses-and-viewing-keys) Revision 0 bundle
transparent, Sapling and Orchard receivers, mixed so that none can be swapped without changing the
whole string; unified full and incoming viewing keys (uview…, uivk…) use the same encoding.

The [shielded rows](#zcash-shielded-orchard-and-sapling-zip-32) show these forms for each
diversifier index; about half of the indexes have no Sapling receiver, and those rows show the
Orchard-only address.

Revision 2 (zu…, uvf…) and testnet encodings are refused, and a wallet without Orchard support
cannot pay an Orchard-only u1 address.
**⚠ Viewing keys are shown as secrets: a full viewing key reveals all incoming and outgoing shielded payments of the account.**

<a id="concept-recovery-phrase"></a>

## The recovery phrase

Every key the Deriver shows, and every address the Scanner's seed phrase search checks, comes from
a BIP39 recovery phrase. BIP39 turns random bits into words with a checksum, then the words into
the 64-byte seed that [Seed, master key and account keys](#seed-master-key-and-account-keys) starts
from.

[Generate & Derive](../apps/key-derivation/docs/HELP.md#generate--derive) reads and generates
phrases, and its [Seed Diagnostic](../apps/key-derivation/docs/HELP.md#seed-diagnostic) shows most
of the values below for a phrase you type.

The rules are those of [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki); the
[BIP39 entry](#bip39-recovery-phrases) lists where the tools use it.

<a id="concept-recovery-phrase-what"></a>

### What a recovery phrase is

A recovery phrase is the wallet written as words. It holds a random number, the entropy, from which
every private key of every coin and account is computed by fixed public rules. Whoever has the
phrase can rebuild all of those keys in any compatible wallet, without the device, app or account
where it was made, and spend everything they control.

It is not a password to a wallet stored elsewhere: no server keeps a copy and nothing can reset or
replace it, so a lost phrase stays lost and a copied phrase gives the copier your wallet.

A PIN or app password protects one device only, and an optional
[BIP39 passphrase](../apps/key-derivation/docs/HELP.md#bip39-passphrase) is a second secret that
selects another wallet from the same words.

Phrases generated for the
[Telegram wallet](../apps/key-derivation/docs/HELP.md#generate-a-phrase-the-telegram-wallet-accepts)
or with a [chosen word](../apps/key-derivation/docs/HELP.md#generate-with-a-chosen-word) are still
ordinary BIP39 phrases; the Dash Community Edition has no Telegram option.

**⚠ Anyone who has the phrase controls the wallet. Never send it to anyone, and never enter it in an online form or chat that asks for it.**

<a id="concept-entropy-to-words"></a>

### From random bits to words

A phrase starts as ENT bits of entropy, which the Deriver draws with the browser's
`crypto.getRandomValues()`. BIP39 adds a checksum of CS = ENT / 32 bits, the first CS bits of
SHA-256 of the entropy.

The ENT + CS bits are cut into groups of 11, and each group is a number from 0 to 2047 that picks
one word of the 2,048-word list (2^11 = 2048), so the phrase has (ENT + CS) / 11 words, in an order
that matters. The last two columns belong to the next section.

| Words | Entropy ENT (bits) | Checksum CS (bits) | ENT + CS (bits) | Entropy bits in the last word | Valid last words |
| ----- | ------------------ | ------------------ | --------------- | ----------------------------- | ---------------- |
| 12    | 128                | 4                  | 132             | 7                             | 128              |
| 15    | 160                | 5                  | 165             | 6                             | 64               |
| 18    | 192                | 6                  | 198             | 5                             | 32               |
| 21    | 224                | 7                  | 231             | 4                             | 16               |
| 24    | 256                | 8                  | 264             | 3                             | 8                |

BIP39's first test vector, public and empty and never to be used for funds, is 16 zero bytes:
eleven groups of zeros give `abandon`, and the last group, seven zeros and the checksum `0011`
(SHA-256 begins `0x37`), gives index 3, `about`.

The 24-word vector of 32 zero bytes ends in index 102, `art` (checksum byte `0x66`). The Seed
Diagnostic's [Mnemonic construction details](../apps/key-derivation/docs/HELP.md#seed-diagnostic)
show these steps for your own phrase.

<a id="concept-last-word"></a>

### Why the last word is constrained

Every word but the last carries 11 bits of entropy and nothing else. The last word carries the
final 11 − CS bits of entropy and all CS checksum bits, which the entropy before them fixes, so
once the other words are chosen only 2^(11 − CS) of the 2,048 words can end the phrase (the last
column of the table above).

A phrase made by picking every word yourself is therefore usually refused: the last word fits the
checksum only about once in 16 tries for 12 words and once in 256 for 24. Hand-picked words also
lack the randomness the phrase depends on.

The Deriver's [chosen word](../apps/key-derivation/docs/HELP.md#generate-with-a-chosen-word) option
fixes one word you want, draws the rest at random and computes the checksum; its costs
are set out there.

The same arithmetic tells how many phrases remain when a word is lost, which MnemoCode's
[Forgotten words](../apps/key-derivation/docs/HELP.md#forgotten-words) search uses.

<a id="concept-wordlist"></a>

### The word list

BIP39's English list has 2,048 words of 3 to 8 letters, sorted from `abandon` (index 0) to `zoo`
(index 2047). No two words share their first four letters, so `aban` can only be `abandon`, and of
easily confused pairs such as `build` and `built` or `woman` and `women` only one is on the list. A
short word can begin a longer one (`act` and `action`), so `act` is typed in full.

The Deriver's phrase field needs whole words: it ignores letter case, extra spaces and full-width
letters but does not complete `aban`. The
[MHFE](../apps/key-derivation/docs/HELP.md#mhfe-encrypted-backup) panel accepts the unique
four-letter beginnings, as MHFE's own tool does, and shows the full words it read so you can check
them against your backup.

The tools read and generate English phrases only and report a word from BIP39's other lists (Czech,
French, Italian, Japanese, Korean, Portuguese, Spanish and two Chinese) as "not
an English BIP39 word".

BIP39 itself strongly discourages those lists for new phrases, since most wallets support only
English, and translating the words changes the seed, because the seed is computed from their text.

The Scanner and the Activity Viewer know all the lists for one purpose: to refuse a phrase from any
of them typed into a field meant for public data.

<a id="concept-words-to-seed"></a>

### From words to the seed

The words are not used as a key. BIP39 stretches them into a 512-bit (64-byte) seed with PBKDF2
([RFC 8018](https://www.rfc-editor.org/rfc/rfc8018)), HMAC-SHA512 and 2,048 iterations. The
password is the phrase, its words joined by single spaces; the salt is `mnemonic` followed by the
BIP39 passphrase, or `mnemonic` alone, so each passphrase gives an unrelated seed
and another valid wallet.

Both are normalised to Unicode NFKD
([Unicode Standard Annex #15](https://www.unicode.org/reports/tr15/)) and encoded as UTF-8; the
tools use their own NFKD tables from Unicode 18.0.0 rather than the browser's `normalize()`, so the
seed does not depend on the browser, and the
[BIP39 passphrase](../apps/key-derivation/docs/HELP.md#bip39-passphrase) field explains which
characters this affects.

With the public phrase above and the passphrase `TREZOR`, BIP39's test vector gives a seed
beginning `c55257c360c07c72`, which the page's startup self-test checks in full
before it allows derivation.

The checksum plays no part here. PBKDF2 accepts any text, so a wrong, misspelled or missing word
would still give a seed, and a wallet that skipped the check would derive a valid but empty wallet.

The tools therefore check the word count, every word and the checksum first and refuse to derive
from a phrase that fails. Cardano's Icarus keys start from the entropy instead
([CIP-3](#cip-3-cardano-wallet-key-generation)), and the Telegram wallet hashes the words alone
([TON phrase](#ton-phrase-ton-crypto)).

<a id="concept-phrase-length"></a>

### 12 or 24 words

The length sets how much entropy the phrase holds, 128 bits for 12 words and 256 for 24, and
nothing else: the word list, checksum rule, PBKDF2 step, 64-byte seed and every derivation path are
the same, so both lengths work with the same wallets and coins.

Guessing a 12-word phrase means trying about 2^128 phrases; the 2,048-iteration PBKDF2 adds only
about 11 bits of work (2,048 = 2^11). Breaking a [secp256k1](#secp256k1) key from its public key
also takes about 2^128 steps, so 12 words are as hard to attack as the keys they
produce and are enough today.

A 24-word phrase adds margin against an attack on the phrase itself, such as far more computing
power than exists now, but cannot make the keys stronger than the curve. The
[MHFE wallet check](../apps/key-derivation/docs/HELP.md#generate-with-the-mhfe-wallet-check) and
the Telegram phrase need 24 words.

<a id="concept-phrase-mistakes"></a>

### Mistakes in the words and what they do

The phrase field lowercases the words and ignores extra spaces, so case and double spaces change
nothing. Three mistakes matter: a misspelled word that is not on the list, a word replaced by
another list word (`build` misread for `bulk`, or one word copied twice and another left out), and
two words swapped.

For a misspelled word the Deriver names its position and, while the phrase is shown, suggests up to
five list words within two added, removed or changed letters.

Only the checksum catches the other two, and not always: a random wrong phrase still passes 1 time
in 2^CS, from 1 in 16 for 12 words through 1 in 32, 64 and 128 to 1 in 256 for 24. When the
checksum fails, the Deriver derives nothing and says "The BIP39 checksum of this phrase is invalid:
check its words and their order."

When it passes, the phrase gives a real wallet, just not yours: no error, only addresses with no
history. A mistyped passphrase, which has no checksum, does the same. Keep the
[master fingerprint](#key-fingerprint) from the Seed Diagnostic, or the first receive address, with
your backup and compare it at every restore. Fingerprints may be shown openly. They
do not reveal the phrase.

**⚠ A phrase that passes the checksum is not proof that it is your phrase. Compare a known address or the master fingerprint before you trust it.**

<a id="coins-and-networks"></a>

## Coins and networks

One section per coin and network follows, in alphabetical order, the stablecoins USDC and USDT
among them. Each names the tools that offer the coin, its networks, coin type and paths, its
address form with a link to the format, and, for the Discovery Scanner and the Activity Viewer, the
provider that answers a lookup and its limits.

The Deriver's tabs for the coin
([Derivation type](../apps/key-derivation/docs/HELP.md#derivation-type)) follow as subsections and
name the wallets they match. Every coin here is in the Multi-Chain Edition; the Dash Community
Edition offers Dash only, in every tool.

The connected tools' menus group the EVM networks under "EVM networks" and the account networks
under "Other networks".

A provider sees the addresses, stake addresses or account IDs it is asked about, the IP address the
request comes from and the time of each request. A recovery phrase, a private key or an extended
key never leaves the page; the Scanner sends only public values it derived locally: addresses,
stake addresses or, for Dash identities, public-key hashes.

Unless a section says otherwise, no API key is needed, and the Scanner checks each layout the
section names until 20 unused addresses follow the last used one
([gap limit](../apps/discovery-scanner/docs/HELP.md#gap-limit-and-large-scans)).

<a id="coin-arbitrum"></a>

### Arbitrum One

The Discovery Scanner (seed, watch-only and custom paths) and the Activity Viewer read Arbitrum One
mainnet, chain ID 42161. Its accounts are [Ethereum](#ethereum)'s, so the Deriver's Ethereum rows
are your Arbitrum addresses too, and the Scanner checks Ethereum's three layouts.

Balances and nonces come from PublicNode's JSON-RPC endpoint `arbitrum-one-rpc.publicnode.com`,
read as the Ethereum section describes. Transaction history is not read: this
network has no history provider.

<a id="coin-avalanche"></a>

### Avalanche

The Deriver offers all three Avalanche chains on mainnet. The Deriver's tabs are C-Chain · coin
type 60, selected first, and X-Chain and P-Chain at coin type 9000
([SLIP-44](#slip-44-registered-coin-types) AVAX), all with [secp256k1](#secp256k1) keys.

Core, the Avalanche Wallet and the Ledger Avalanche app use these two roots and no others. Fuji,
the testnet, uses the same paths and keys, so the Deriver shows its forms beside the mainnet ones
instead of a Network choice.

The connected tools read Avalanche C-Chain mainnet, chain ID 43114, native asset AVAX. Its accounts
are [Ethereum](#ethereum)'s, so the Scanner checks Ethereum's three layouts. The provider is
PublicNode, `avalanche-c-chain-rpc.publicnode.com`, read as the Ethereum section describes; no
transaction history is read.

In builds with X-Chain and P-Chain support, the tools query the Avalanche Data API for AVAX. The
P-Chain balance includes staked and locked funds. Neither balance includes AVAX
in transit between chains.

<a id="coin-avalanche-c-chain"></a>

#### Avalanche C-Chain

The C-Chain is an EVM chain, and Core and MetaMask derive it at Ethereum's path
`m/44'/60'/account'/branch/index`, with an Address branch field. Its
[EIP-55](#eip-55-checksummed-ethereum-addresses) `0x…` address is therefore your Ethereum address,
on mainnet and on the Fuji C-Chain (chain ID 43113) alike.

USDT and USDC on Avalanche arrive at this address, and message signing offers `personal_sign`
([EIP-191](#eip-191-signed-data)).

<a id="coin-avalanche-x-chain"></a>

<a id="coin-avalanche-p-chain"></a>

#### Avalanche X-Chain and P-Chain

The X-Chain, for assets, and the P-Chain, for staking, share their keys at
`m/44'/9000'/account'/branch/index`, with Receive and Change tabs. Each tab shows its own form of
one address, `X-avax1…` or `P-avax1…`
([Avalanche X-Chain and P-Chain addresses](#avalanche-x-chain-and-p-chain-addresses)), and Advanced
mode adds the Fuji testnet form (`X-fuji1…`) and the address bytes.

Current Core gives account a the path `m/44'/9000'/a'/0/i`. Earlier Core versions and the old
Avalanche Wallet used account 0 only: Core's account i is index i there, and the Avalanche Wallet
kept change addresses on branch 1.

The address search and the [Wallet Matcher](../apps/key-derivation/docs/HELP.md#wallet-matcher)
take an address with or without its `X-` or `P-` prefix. Avalanche's own message format for these
chains is not offered.

<a id="coin-base"></a>

### Base

The Scanner (seed, watch-only and custom paths) and the Viewer read Base mainnet, chain ID 8453,
native asset ETH. An Ethereum wallet's address is also its Base address ([Ethereum](#ethereum)),
and the Scanner's seed scan checks Ethereum's three layouts.

Balances and nonces come from PublicNode's JSON-RPC at `base-rpc.publicnode.com`, read as the
Ethereum section describes. Transaction history is not available for Base in these tools.

<a id="coin-bitcoin"></a>

### Bitcoin

Bitcoin is in all four tools, each with mainnet and testnet: the Deriver, the Discovery Scanner
(seed, watch-only and custom paths), the Activity Viewer and the PSBT & Multisig Inspector.

Keys are [secp256k1](#secp256k1) keys in a [BIP32](#bip32-hierarchical-deterministic-wallets) tree
at `m/purpose'/coin_type'/account'/branch/index`, coin type 0 on mainnet and 1 on testnet; extended
keys are `xpub`/`xprv` on mainnet and `tpub`/`tprv` on testnet, private keys
[WIF](#wif-wallet-import-format).

The Deriver has one tab per address type and selects Taproot first;
[Silent Payments](../apps/key-derivation/docs/HELP.md#silent-payments) and the
[multisig wallet](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) also
work with Bitcoin.

Balances are read in batches of at most 100 addresses: on mainnet from Blockchain.com's balance
endpoint (`blockchain.info`), then BlockCypher (`api.blockcypher.com`), then Blockchain.com's
multi-address endpoint; on testnet from BlockCypher alone.

If every batch source fails, each address is read from the Esplora APIs of Blockstream.info, then
mempool.space, three at a time, with a 15-second timeout and up to three attempts. History comes
from those Esplora APIs, at most 20 pages of 25 transactions per address.

The Scanner checks receive and change addresses of all four types, 100 per branch by default; its
watch-only scan takes an account or branch xpub or a checksummed `pkh()`, `sh(wpkh())`, `wpkh()` or
`tr()` descriptor.

<a id="coin-bitcoin-legacy"></a>

#### Bitcoin Legacy (BIP44)

Path `m/44'/coin_type'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)). Each key
pays to a P2PKH output (descriptor `pkh()`) whose [Base58Check](#base58check) address, version 0x00
over the key's HASH160, begins with `1` on mainnet and `m` or `n` on testnet.

The first HD wallets used this type. It costs the most in fees of the four, so pick it to recover
or watch an old wallet whose addresses start with 1, not for new funds.

<a id="coin-bitcoin-native-segwit"></a>

#### Bitcoin Native SegWit (BIP84)

Path `m/84'/coin_type'/account'/branch/index` ([BIP84](#bip84-native-segwit-accounts)). Each key
pays to a P2WPKH output (descriptor `wpkh()`) written in
[Bech32](#bip173-and-bip350-bech32-and-bech32m) with the prefix `bc` (testnet `tb`), so addresses
begin with `bc1q` or `tb1q`.

Fees are lower than with Legacy and Nested SegWit. Use it when your addresses begin with bc1q; a
bc1q address longer than usual is a P2WSH script, such as a multisig wallet, which
this tab does not derive.

<a id="coin-bitcoin-nested-segwit"></a>

#### Bitcoin Nested SegWit (BIP49)

Path `m/49'/coin_type'/account'/branch/index` ([BIP49](#bip49-nested-segwit-accounts)). The key's
P2WPKH script is wrapped in P2SH (P2SH-P2WPKH, descriptor `sh(wpkh())`), so the address is
Base58Check with version 0x05, beginning with `3` (testnet `2`).

Wallets used this type when SegWit was new and many senders could not yet pay to Bech32. Pick it
when your receive addresses begin with 3 and were made from a recovery phrase; a 3… address can
also be a multisig script, which this tab does not derive.

<a id="coin-bitcoin-taproot"></a>

#### Bitcoin Taproot (BIP86)

Path `m/86'/coin_type'/account'/branch/index` ([BIP86](#bip86-single-key-taproot-accounts)), the
tab the Deriver selects first. The child key is the internal key of a P2TR output
([BIP341](#bip341-taproot)) with no script path, tweaked by its own hash; the address is the x-only
output key in Bech32m ([BIP350](#bip173-and-bip350-bech32-and-bech32m)), beginning `bc1p` (testnet
`tb1p`), and the descriptor form is `tr()`.

Use it when your addresses begin with bc1p; a Taproot wallet that spends through scripts or MuSig
keys has different outputs.

<a id="coin-bitcoin-cash"></a>

### Bitcoin Cash

The Deriver offers Bitcoin Cash on mainnet, and the
[PSBT & Multisig Inspector](../apps/psbt-inspector/docs/HELP.md#psbt--multisig-inspector) handles
its PSBTs, scripts, multisig policies, messages and BIP38 keys on mainnet, testnet (Chipnet shares
its prefixes) and regtest.

Its keys are Bitcoin's: [secp256k1](#secp256k1) BIP32 keys at
`m/44'/coin_type'/account'/branch/index`, `xpub`/`xprv` versions and WIF version 0x80. Addresses
are P2PKH in [CashAddr](#cashaddr) form (`bitcoincash:q…`); Advanced mode adds the legacy
Base58Check form of the same key hash (`1…`), which Bitcoin Cash wallets still accept.

Message signing follows Electron Cash and Trezor. The coin split from Bitcoin in 2017 and wallets
differ in the coin type they kept, so the Deriver has two tabs.

<a id="coin-bitcoin-cash-coin-type-0"></a>

#### Bitcoin Cash coin type 0 (BIP44)

Path `m/44'/0'/account'/branch/index`, Bitcoin's own [BIP44](#bip44-multi-account-hierarchy) path.
Wallets made before or right after the 2017 fork kept this coin type, so one phrase holds coins on
both chains at the same paths, and the Bitcoin Legacy tab shows the same key
hashes as Bitcoin addresses.

Use this tab when a phrase that held Bitcoin before August 2017 should also hold Bitcoin Cash, or
when coin type 145 shows nothing.

<a id="coin-bitcoin-cash-coin-type-145"></a>

#### Bitcoin Cash coin type 145 (BIP44)

Path `m/44'/145'/account'/branch/index`, the tab the Deriver selects first. 145 is Bitcoin Cash's
own [SLIP-44](#slip-44-registered-coin-types) coin type under
[BIP44](#bip44-multi-account-hierarchy)'s layout, and Bitcoin Cash wallets created
after the fork use this path.

Addresses are CashAddr (`bitcoincash:q…`), with the legacy `1…` form in Advanced mode. Choose it
for a wallet made as a Bitcoin Cash wallet; if its addresses do not appear here, try coin type 0.

<a id="coin-bnb-chain"></a>

<a id="coin-bnb-smart-chain"></a>

### BNB Smart Chain

The Deriver offers BNB Smart Chain mainnet, chain ID 56, native coin BNB, as one tab, BIP44 · coin
type 60. It is an EVM chain, and its wallets (MetaMask, Trust Wallet and others) derive it at
Ethereum's path `m/44'/60'/account'/branch/index` with an Address branch field, so its `0x…`
address is your Ethereum address; message signing offers `personal_sign`
([EIP-191](#eip-191-signed-data)).

The older BNB Beacon Chain's `bnb1…` addresses are not derived. BNB Smart Chain is also where
Binance's copies of USDT and USDC live ([USDT](#usdt-tether), [USDC](#usdc)).

The Scanner (seed, watch-only and custom paths) and the Viewer read it under the name BNB Chain.
The Scanner checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at
`bsc-rpc.publicnode.com`, read as the Ethereum section describes. No transaction
history is read for this network.

<a id="coin-cardano"></a>

### Cardano

The Deriver, the Discovery Scanner (seed scan) and the Activity Viewer offer Cardano mainnet. Keys
are [Ed25519](#ed25519) keys derived by BIP32-Ed25519 below a
[CIP-3](#cip-3-cardano-wallet-key-generation) master key, on
[CIP-1852](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)'s path
`m/1852'/1815'/account'/role/index` (1815 is Cardano's SLIP-44 coin type).

Every tab gives a base address (`addr1q…`), an enterprise address (`addr1v…`) and a stake address
(`stake1u…`), and shows keys with CIP-5 prefixes such as `stake_xvk`
([Cardano addresses and keys](#cardano-addresses-and-keys)).

The Deriver has one tab per master key and a
[Role](../apps/key-derivation/docs/HELP.md#branch-address-branch-and-role) field. A BIP39
passphrase changes all Cardano keys; Yoroi, Lace and Trust Wallet use none.

Both connected tools read Demeter's Blockfrost-compatible API at
`cardano-mainnet.blockfrost-m1.dmtr.host`, only with your own key
([Your Demeter API key](../apps/discovery-scanner/docs/HELP.md#demeter-api-key-scanner)).

Requests go one at a time, at least 210 ms apart (the Free tier allows 5 a second); after an HTTP
429 the page waits as asked, at most 60 seconds, then retries once. Lists are read 100 entries per
page, at most 20 pages (2,000 entries), and a stake lookup takes 1 to 10 stake addresses.

The Viewer reads the newest 20 transactions of an address by default, at most 200. The Scanner
reads the stake accounts of each master key through a 20-account post-use gap and, under each used
account, the further stake keys `/2/1`, `/2/2`… with a look-ahead of 5.

<a id="coin-cardano-icarus"></a>

#### Cardano Icarus

The master key is [CIP-3](#cip-3-cardano-wallet-key-generation)'s Icarus key, made from the
phrase's BIP39 entropy rather than the BIP39 seed; the path and the address forms below it are
those described under Cardano.

Yoroi, Lace, Daedalus (Shelley wallets), Trust Wallet and Trezor use this key, and the Deriver
selects this tab first. It is the right tab unless the wallet is a Ledger or BitBox02 device, or a
24-word Trezor wallet made with older firmware.

<a id="coin-cardano-icarus-trezor"></a>

#### Cardano Icarus-Trezor

CIP-3's Icarus-Trezor variant, which older Trezor firmware used for 24-word phrases, salts PBKDF2
with the entropy followed by the phrase's checksum byte. For a phrase of 12 to 21 words the key is
exactly Icarus's, so both tabs show the same addresses; only 24-word phrases differ.

Pick it for a 24-word Trezor Cardano wallet whose addresses do not appear under Icarus. Trezor uses
a BIP39 passphrase where one was set; enter it in the passphrase field.

<a id="coin-cardano-ledger"></a>

#### Cardano Ledger

CIP-3's Ledger master key is made from the BIP39 seed (the 64 bytes that BIP39's PBKDF2 gives from
phrase and passphrase), not from the phrase's entropy as Icarus does; the path
and address forms are unchanged.

Ledger devices and BitBox02 derive this key, so their addresses always differ from those of the
Icarus tab for the same words. Use it when the wallet was created on, or restored into,
a Ledger or a BitBox02.

<a id="coin-cardano-roles"></a>

#### Cardano roles (CIP-1852)

The Role field sets the fourth level of `m/1852'/1815'/account'/role/index`: 0 for receive
addresses, 1 for change and 2 for the stake key
([CIP-11](#cip-11-and-cip-1852-cardano-hd-wallets-and-the-stake-key)).

Roles 0 and 1 give payment keys, each with its base address (payment key plus the account's stake
key at `/2/0`) and enterprise address; role 2 gives the stake key and its `stake1u…` reward
address, where staking rewards accrue.

CIP-11 recommends index 0 for the stake key, so wallets show one stake address per account. Roles 3
to 5 (CIP-105's DRep and committee keys) are not derived.

<a id="coin-cosmos"></a>

### Cosmos

The Deriver, the Scanner (seed scan) and the Viewer offer Cosmos Hub mainnet. Keys are
[secp256k1](#secp256k1) keys at `m/44'/118'/account'/branch/index` (coin type 118), as Keplr and
the Cosmos SDK derive them; the Address branch field offers 0 (the common path) and 1.

Addresses are `cosmos1…` ([Cosmos and Injective addresses](#cosmos-and-injective-addresses)), and
message signing follows [ADR-036](#adr-036-cosmos-arbitrary-message-signing) as Keplr's
signArbitrary writes it.

PublicNode's REST gateway `cosmos-rest.publicnode.com` gives, one address per request and 20 per
batch, the auth module's account and the bank balance in uatom (1 ATOM = 1,000,000 uatom); staked
ATOM and history are not read. The Scanner checks the BIP44 address index and Ledger Live's account
index `m/44'/118'/i'/0/0`.

<a id="coin-dash"></a>

### Dash

Dash is in both editions and all four tools, each with mainnet and testnet: the Deriver, the
Discovery Scanner (seed, watch-only and custom paths), the Activity Viewer and the PSBT & Multisig
Inspector. The coin type is 5 on mainnet and 1 on testnet.

Core, Platform payment, identity, DashPay and masternode owner and voting keys are
[secp256k1](#secp256k1) BIP32 keys; the masternode operator key is on [BLS12-381](#bls12-381), an
Evonode's Platform node key on [Ed25519](#ed25519) and Orchard keys on [Pallas](#pallas-and-vesta).

Core addresses are [Base58Check](#base58check) P2PKH (`X…`, testnet `y…`) and P2SH (`7…`, testnet
`8…`); [Platform addresses](#dash-platform-address) begin `dash1k…` or `dash1s…` and
[Orchard addresses](#dash-shielded-address) `dash1z…`, with `tdash` on testnet.

DashScan (`dashscan.pshenmic.dev`, testnet `testnet.dashscan.pshenmic.dev`) answers for Core
addresses, up to 100 per request, after its status reports `ok`. Platform address state, identities
and Orchard notes come with proofs from Dash Platform's DAPI through the Evo SDK, which asks
`quorums.mainnet.networks.dash.org` (testnet `quorums.testnet.networks.dash.org`) for the evonode
list and then talks to evonodes it finds at run time, on ports 443 and 1443, up to 100 Platform
addresses per request.

Platform address history comes from Platform Explorer (`platform-explorer.pshenmic.dev`, testnet
`testnet.platform-explorer.pshenmic.dev`); where it disagrees with the DAPI proof, DAPI wins.

An Orchard viewing key stays in the page: DAPI receives only public pool position ranges, read in
chunks of 2,048 actions, at most 4,096 pages per scan. In the Scanner, Core receive and change,
Platform receive and change, legacy mobile, CoinJoin and masternode holdings each start from a
minimum (100 by default, 20 for CoinJoin internal) and extend until 20 unused addresses follow the
last used one; identities stop after 20 empty identity indexes by default.

<a id="coin-dash-coinjoin"></a>

#### Dash CoinJoin (DIP9)

Path `m/9'/coin_type'/4'/account'/branch/index`, feature 4' of
[DIP9](#dip9-feature-derivation-paths), hardened down to the account. Branch 0 is the external
chain that the Dash mobile wallets and DashSync use for mixed funds; branch 1 is an internal chain
kept for compatibility and rarely used.

Addresses are ordinary Core P2PKH (`X…`), no Bech32, and Dash Core v24's descriptor wallets add an
inactive descriptor for this chain. It is part of the Core tab
([CoinJoin](../apps/key-derivation/docs/HELP.md#show-dash-mobile-coinjoin--dip9-addresses)); you
need it when a mobile wallet mixed coins with CoinJoin.

<a id="coin-dash-core"></a>

#### Dash Core (BIP44)

Path `m/44'/coin_type'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)), coin type
5 on mainnet and 1 on testnet, the tab the Deriver selects first. Each key gives a P2PKH address
(`X…`, testnet `y…`) and a WIF private key (version 204, testnet 239).

Dash Core's descriptor wallets and the current Dash mobile wallets keep their ordinary addresses
here, so use it for any ordinary Dash wallet. The CoinJoin chain and, when shown, the legacy mobile
path are part of this tab as well.

<a id="coin-dash-identity"></a>

#### Dash identity (DIP13)

Path `m/9'/coin_type'/5'/0'/0'/identity_index'/key_id'`, all seven levels hardened
([DIP13](#dip13-identities-in-hd-wallets)): feature 5' (identities), sub-feature 0'
(authentication), key type 0' (ECDSA secp256k1; DIP13 reserves 1' for BLS).

A row is one identity candidate with the four keys of the official Platform Wallet v5.1.1
registration profile: key 0 AUTHENTICATION / MASTER, key 1 AUTHENTICATION / CRITICAL, key 2
AUTHENTICATION / HIGH and key 3 TRANSFER / CRITICAL, all of key type ECDSA_SECP256K1 (0).

Purpose and security level are assigned at registration, not by the key ID. Each key shows its
HASH160 (a discovery fingerprint, not an address), public key and WIF. An identity ID depends on
the funding transaction and cannot be derived. Use this tab to recover an identity's keys.

<a id="coin-dash-identity-funding"></a>

#### Dash identity funding (DIP13)

Path `m/9'/coin_type'/5'/feature'/index`, with one Core P2PKH address per kind: 1' identity
registration; 2' top-up of any identity, or of one identity at
`m/9'/coin_type'/5'/2'/identity_index'/index`; 3' invitation, with a normal index (Dash mobile
wallets, Dash Evo Tool, the Platform wallet library) and with a hardened index (the DIP13 text,
Dash Core v24); 4' Platform address top-up; 5' shielded pool top-up.

Features 1' to 3' are [DIP13](#dip13-identities-in-hd-wallets)'s; 4' and 5' are listed in the
[DIP9 assignments](https://github.com/dashpay/dips/blob/master/dip-0009/assignments.md). These
addresses receive the credit output of an asset lock; their keys matter only for a lock that
Platform never consumed, for example after a failed registration.

<a id="coin-dash-legacy-mobile"></a>

#### Dash legacy mobile Core

Path `m/account'/branch/index`, account 0 by default: the historical path of the Dash Wallet app
and DashSync before they moved to BIP44, defined by no standard. Addresses are Core P2PKH (`X…`,
testnet `y…`), and the tab's [Account export](../apps/key-derivation/docs/HELP.md#account-export)
gives the account's descriptors, which the Discovery Scanner reads.

The tab is hidden by default
([Show legacy mobile Core addresses](../apps/key-derivation/docs/HELP.md#show-legacy-mobile-core-addresses)).
Pick it only to recover coins from an old mobile wallet whose addresses do not
appear under Core BIP44.

<a id="coin-dash-masternode"></a>

#### Dash masternode keys (DIP9)

The tab derives four keys under [DIP9](#dip9-feature-derivation-paths)'s feature 3', on the paths
of dashj (Dash mobile wallets) and the Platform wallet library; Dash Core does not derive them.

The owner key `m/9'/coin_type'/3'/2'/index` and the voting key `…/3'/1'/index` are secp256k1, each
with a P2PKH address and key ID (the ProRegTx `keyIDOwner` or `keyIDVoting`). The operator key
`…/3'/3'/index` is on BLS12-381, derived as dashbls's "BLS HD" does and shown in the basic (IETF)
and legacy encodings.

An Evonode's Platform node key `…/3'/4'/index'` is Ed25519 by
[SLIP-10](#slip-10-key-derivation-on-other-curves), every level hardened
([DIP28](#dip28-evolution-masternodes)), with its node ID.
[Dash masternode key forms](#dash-masternode-key-forms) describes each form.

<a id="coin-dash-multisig-core-pkh"></a>

#### Dash multisig Core pkh signer

Path `m/44'/coin_type'/account'/branch/index`: the ordinary Dash Core account as one cosigner of a
shared P2SH wallet. Dash Core's descriptor multisig takes each signer's account xpub from its
public `pkh(…/0/*)` and `pkh(…/1/*)` descriptors; this tab shows those checksummed descriptors, the
origin-tagged account xpub and the compressed child keys, with private keys hidden.

The signer's own `X…` addresses are not the shared wallet and are not shown. Account 0 matches a
default Dash Core signer wallet; another account needs matching keys on the signer side. Pick it
when the cosigners use Dash Core's descriptor
workflow, with [BIP67](#bip67-sorted-multisig-keys) key order.

<a id="coin-dash-multisig-purpose48"></a>

#### Dash multisig Purpose48

Path `m/48'/coin_type'/account'/0'/branch/index`: purpose 48 with script type 0', the legacy P2SH
convention that Trezor uses. The tab gives one cosigner's material: the origin-tagged account xpub
(`[fingerprint/48h/5h/0h/0h]xpub…` for account 0), the compressed child public keys for each branch
and index, and private keys hidden until revealed.

It shows no addresses, because one cosigner's key is not the shared wallet; the
[Multisig wallet](../apps/key-derivation/docs/HELP.md#multisig-wallet-from-recovery-phrases) tool
combines 2 to 15 cosigners into `7…` and `dash1s…` addresses.

[BIP48](#bip48-multi-script-multisig-hierarchy) defines only script types 1' and 2', so confirm
every signer supports 0', and use this path only if the cosigners agreed on it.

<a id="coin-dash-platform"></a>

#### Dash Platform (DIP17 and DIP18)

Path `m/9'/coin_type'/17'/account'/key_class'/index`
([DIP17](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)), hardened down to the key
class; the index is a normal child up to 2^31 − 1, and there is no BIP44 change level.

Key class 0' is the receive class; 1' is reserved for internal or change-like use and has its own
result tab. Addresses are [DIP18](#dip17-and-dip18-dash-platform-payment-keys-and-addresses)
Platform addresses beginning `dash1k…` or `tdash1k…`. Private keys are raw 32-byte hex; Advanced
mode adds a Dash WIF.

Pick this tab for Dash Platform payment addresses holding credits.

<a id="coin-dash-shielded"></a>

#### Dash shielded Orchard (ZIP-32)

Account path `m/32'/coin_type'/account'` by [ZIP-32](#zip-32-shielded-hd-wallets), computed by the
pinned official Dash Orchard implementation (`dashpay/orchard`) compiled to WebAssembly.

Each row is an external diversifier index, from 0 up to the tool's limit of 2^32 − 1 (Orchard
itself allows any index below 2^88): another receive address of the same account with the same
keys. The `dash1z…` address ([Dash shielded address](#dash-shielded-address)) is
not a Zcash unified address.

The summary holds the spending key and the full, incoming and outgoing viewing keys, all hidden
until revealed. Use it for funds in Dash's shielded pool.

<a id="coin-dash-dashpay"></a>

#### DashPay (DIP15)

Path `m/9'/coin_type'/15'/account'/(your identity ID)/(contact's identity ID)/index`
([DIP15](#dip14-and-dip15-dashpay-and-256-bit-child-indexes)), hardened down to the account; the
two identity IDs are 256-bit normal children by
[DIP14](#dip14-and-dip15-dashpay-and-256-bit-child-indexes), and the index is normal.

Enter both IDs in Base58 or as 64 hex digits; they must differ. Each row is a Core P2PKH address on
which that contact pays you. The summary shows the 69-byte contact payload (parent fingerprint,
chain code and public key) that your wallet encrypts into its contact request; anyone with it can
see these payments.

What you paid the contact lies on the contact's chain and cannot be derived from your phrase.

<a id="coin-dogecoin"></a>

### Dogecoin

The Deriver offers Dogecoin on mainnet, and the
[PSBT & Multisig Inspector](../apps/psbt-inspector/docs/HELP.md#psbt--multisig-inspector) handles
its PSBTs, scripts, multisig policies, messages and BIP38 keys on mainnet and testnet.

The Deriver's single tab, BIP44, derives [secp256k1](#secp256k1) keys at
`m/44'/3'/account'/branch/index` (coin type 3) and gives the `D…` P2PKH addresses
([Base58Check](#base58check) version 30, as in Dogecoin Core's chain parameters) of wallets that
derive Dogecoin from a BIP39 phrase.

Extended keys use Dogecoin's own versions, `dgpv` (0x02fac398) and `dgub` (0x02facafd), not `xpub`;
private keys are [WIF](#wif-wallet-import-format) with version 158. Message signing follows
Dogecoin Core's `signmessage`.

<a id="coin-ethereum"></a>

### Ethereum

The Deriver derives Ethereum keys without a network; the Discovery Scanner (seed, watch-only and
custom paths) and the Activity Viewer read mainnet (chain ID 1) and the Sepolia
testnet (chain ID 11155111).

Keys are [secp256k1](#secp256k1) keys at `m/44'/60'/account'/branch/index`; the Deriver's single
tab, EOA · BIP44, has an Address branch field with 0 (the common path) and 1. The
[EIP-55](#eip-55-checksummed-ethereum-addresses) `0x…` address is yours on every EVM network:
Arbitrum One, Avalanche C-Chain, Base, BNB Smart Chain, Gnosis, OP Mainnet and Polygon share these
keys, layouts and lookups, and their sections give only what differs.

The Deriver also lists [Avalanche](#avalanche), [BNB Smart Chain](#bnb-smart-chain) and
[Polygon](#polygon) as coins of their own, with the same addresses.

The Scanner checks three layouts: standard BIP44 `m/44'/60'/a'/0/i` (MetaMask, Trezor), Ledger Live
accounts `m/44'/60'/i'/0/0` and legacy Ledger/MEW `m/44'/60'/0'/i`. Its watch-only scan takes a
public key or an account, branch or leaf xpub.

Balances and nonces come from PublicNode's JSON-RPC (`ethereum-rpc.publicnode.com`, Sepolia
`ethereum-sepolia-rpc.publicnode.com`). On every EVM network a lookup first asks `eth_chainId` and
refuses an endpoint of another chain, then reads the balance and nonce of up to 100 addresses at
one block height in one JSON-RPC batch.

History comes from Blockscout (`eth.blockscout.com`, Sepolia `eth-sepolia.blockscout.com`), at most
20 pages of 50 entries per stream. An internal transfer counts only when its transaction is in the
address's own list and succeeded; one inside a transaction the address did not send or receive
itself has no status there, so the history is partial.

<a id="coin-ethereum-classic"></a>

### Ethereum Classic

The Deriver, the Scanner (seed, watch-only and custom paths) and the Viewer offer Ethereum Classic
mainnet, chain ID 61, asset ETC, which the connected tools list under "EVM networks". The Deriver's
tab BIP44 · coin type 61 derives [secp256k1](#secp256k1) keys at `m/44'/61'/account'/branch/index`
with an Address branch field; addresses have Ethereum's
[EIP-55](#eip-55-checksummed-ethereum-addresses) form.

Wallets that keep Ethereum Classic at Ethereum's coin type 60 show the Ethereum
addresses of the same phrase.

The Scanner checks, in order, coin type 61's address index and Ledger Live account index, Ledger's
legacy path `m/44'/60'/160720'/0'/i` (Ledger Live's `etcM` mode and MyEtherWallet's Ledger path,
which the Deriver does not show), then Ethereum's three layouts at coin type 60.

Balances and nonces come from HebeBlock's JSON-RPC `etc.etcdesktop.com` (100 addresses per batch,
chain ID checked first), history from Blockscout `etc.blockscout.com` (at most 20 pages of 50
entries). Internal transfers count as on Ethereum.

<a id="coin-gnosis"></a>

### Gnosis

The Scanner (seed, watch-only and custom paths) and the Viewer read Gnosis Chain mainnet, chain ID
100, native asset xDAI. Its accounts are [Ethereum](#ethereum)'s, so the Deriver's Ethereum rows
are the Gnosis addresses of the same phrase, and the Scanner's seed scan
checks Ethereum's three layouts.

Balances and nonces come from PublicNode's JSON-RPC at `gnosis-rpc.publicnode.com`, read as the
Ethereum section describes. Transaction history is not read for Gnosis.

<a id="coin-hedera"></a>

### Hedera

The Deriver, the Scanner (seed scan) and the Viewer offer Hedera mainnet, with one Deriver tab for
each kind of key the Hiero (Hedera) SDK derives. The network numbers an account `0.0.N` when it
creates it, so no account number can be derived from a phrase; the Deriver shows the key's alias
instead ([HIP-32](https://hips.hedera.com/hip/hip-32),
[Hedera keys and account alias](#hedera-keys-and-account-alias)).

Sending HBAR to an alias creates the account, and wallets then show its number.

The public mirror node `mainnet.mirrornode.hedera.com` is asked one request at a time, 20 per
batch. An account number or EVM address reads that account; a key's alias reads every account that
key alone controls (one page of at most 100), and an ECDSA key's alias also the account
of its EVM address alias.

Balances count tinybars (10^8 per HBAR); tokens and unpaid staking rewards are not read, apart from
USDC under [its own entry](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer). The
Viewer also takes `0.0.N` numbers with or without their checksum.

An account behind a key list or threshold key is not found from the seed.

<a id="coin-hedera-ecdsa"></a>

#### Hedera ECDSA

Path `m/44'/3030'/account'/branch/index`, BIP32 on [secp256k1](#secp256k1) in the
[BIP44](#bip44-multi-account-hierarchy) layout; the Hiero SDK's
`toStandardECDSAsecp256k1PrivateKey` derives `m/44'/3030'/0'/0/i`, the default
account 0 and Address branch 0.

Each row shows the key's EVM address alias in EIP-55 form (`0x…`), the compressed DER public key in
Advanced mode, and the private key as 32-byte hex, which Hedera wallets import. A transfer to that
EVM address creates the account, which holds the funds before the key has signed anything.

Use this tab when your wallet says the account key is ECDSA (secp256k1) or shows a
0x… address for it.

<a id="coin-hedera-ed25519"></a>

#### Hedera Ed25519

Path `m/44'/3030'/0'/0'/i'`, every level hardened, by
[SLIP-10](#slip-10-key-derivation-on-other-curves) for [Ed25519](#ed25519), as the Hiero SDK's
`toStandardEd25519PrivateKey` derives it; 3030 is Hedera's
[SLIP-44](#slip-44-registered-coin-types) coin type, and the row index i is the key index.

Each row shows the account alias (`0.0.` followed by the DER public key), the public key in DER and
the private key in the SDK's PKCS#8 DER form (raw 32-byte hex in Advanced mode). HashPack and
Hedera's own wallets use these keys, and the Deriver selects this tab first.

Pick it unless your wallet says its account key is ECDSA.

<a id="coin-injective"></a>

### Injective

The Deriver, the Scanner (seed scan) and the Viewer offer Injective mainnet. Keys are
[secp256k1](#secp256k1) keys at Ethereum's coin type 60, `m/44'/60'/account'/branch/index`, as
Injective's wallets derive its eth_secp256k1 keys; the `inj1…` address and the `0x…` address of
Advanced mode name one account, controlled by the same key
([Cosmos and Injective addresses](#cosmos-and-injective-addresses)).

Find a known address finds the account by either form, and Copy addresses copies both wherever the
rows show both. Message signing offers [ADR-036](#adr-036-cosmos-arbitrary-message-signing) as
Keplr writes it (with Keccak-256) and [EIP-191](#eip-191-signed-data) for EVM
wallets such as MetaMask.

PublicNode's REST gateway `injective-rest.publicnode.com` gives, one address per request and 20 per
batch, the auth account and the bank balance in inj (10^-18 INJ); staked INJ and history are not
read. The Scanner checks the BIP44 address index and Ledger Live's account index; the Viewer takes
an `inj1…` or `0x…` address.

<a id="coin-litecoin"></a>

### Litecoin

The Deriver offers Litecoin on mainnet, and the
[PSBT & Multisig Inspector](../apps/psbt-inspector/docs/HELP.md#psbt--multisig-inspector) handles
its PSBTs, scripts, multisig policies, messages and BIP38 keys on mainnet, testnet and regtest.

Keys are [secp256k1](#secp256k1) BIP32 keys at `m/purpose'/2'/account'/branch/index` under coin
type 2, extended keys with Bitcoin's `xpub`/`xprv` versions and [WIF](#wif-wallet-import-format)
private keys with version 176. The address versions are those of
Litecoin Core's mainnet parameters.

Message verification also reads Electrum-LTC's signatures on SegWit addresses. Three tabs match
three address types; Native SegWit is selected first.

<a id="coin-litecoin-legacy"></a>

#### Litecoin Legacy (BIP44)

Path `m/44'/2'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)). Each key pays to
P2PKH; the address is [Base58Check](#base58check) of version 48 and the key's HASH160 and begins
with `L`. Older Litecoin HD wallets used this type, as does any wallet
whose receive addresses begin with L.

Its fees are the highest of the three. Use it to recover or watch such a wallet; for new funds the
SegWit types are cheaper.

<a id="coin-litecoin-native-segwit"></a>

#### Litecoin Native SegWit (BIP84)

Path `m/84'/2'/account'/branch/index` ([BIP84](#bip84-native-segwit-accounts)), the tab the Deriver
selects first. Each key pays to P2WPKH, written in [Bech32](#bip173-and-bip350-bech32-and-bech32m)
with Litecoin's prefix `ltc`, so addresses begin with `ltc1q`.

Native SegWit outputs have the lowest fees of the three types. Use it when your addresses begin
with ltc1q; if your wallet shows L… or M… addresses, use the matching tab instead.

<a id="coin-litecoin-nested-segwit"></a>

#### Litecoin Nested SegWit (BIP49)

Path `m/49'/2'/account'/branch/index` ([BIP49](#bip49-nested-segwit-accounts)). The key's P2WPKH
script is wrapped in P2SH (P2SH-P2WPKH); the address is Base58Check with version 50
and begins with `M`.

Early Litecoin wallets wrote the same script with Bitcoin's version 5, beginning with `3`, so each
row shows that old form as well. Pick this tab when your Litecoin addresses begin with M or with 3;
both forms pay the same script.

<a id="coin-near"></a>

### NEAR

The Deriver, the Scanner (seed scan) and the Viewer offer NEAR mainnet. Keys are
[Ed25519](#ed25519) keys by [SLIP-10](#slip-10-key-derivation-on-other-curves), every level
hardened, on two tabs: `m/44'/397'/i'`, where i = 0 is the path of
the `near-seed-phrase` library, and Ledger.

The address is the key's implicit account, the 64 lowercase hex digits of its public key
([NEAR implicit account and keys](#near-implicit-account-and-keys)); the tools do not find named
accounts such as `name.near`. Message signing follows [NEP-413](#nep-413-near-message-signing).

FastNEAR's free JSON-RPC `free.rpc.fastnear.com` answers `view_account` of each implicit account at
final finality, one request at a time, 20 per batch. The balance is the liquid amount in yoctoNEAR
(10^24 per NEAR); staked or locked NEAR is not read.

The Viewer takes the account's public key (`ed25519:…`) and refuses the 64-hex account ID, which
cannot be told from a private key; the Scanner checks both layouts.

<a id="coin-near-ledger"></a>

#### NEAR Ledger

Path `m/44'/397'/0'/0'/i'`, five hardened levels by SLIP-10, where the NEAR Ledger app and the
wallets that use it derive their keys. Its default key is i = 1 (`44'/397'/0'/0'/1'` in
near-ledger-js), so row 1 is the account a Ledger shows first, and a wallet that lets you change
the path changes the last level.

[NEP-649](https://github.com/near/NEPs/blob/master/neps/nep-0649.md) (Final), mainly about deriving
ML-DSA keys, names `m/44'/397'/0'` and `m/44'/397'/0'/0'/1'` as the two default paths a recovering
wallet must check, so for an unknown phrase compare both tabs.

<a id="coin-optimism"></a>

### OP Mainnet

The Scanner (seed, watch-only and custom paths) and the Viewer read OP Mainnet, chain ID 10, native
asset ETH, under the coin id `optimism`. Its accounts are [Ethereum](#ethereum)'s, so the Deriver's
Ethereum rows show your OP Mainnet addresses, and the Scanner checks Ethereum's three layouts.

Balances and nonces come from PublicNode's JSON-RPC at `optimism-rpc.publicnode.com`, whose chain
ID a lookup checks against 10 first. OP Mainnet has no history provider in these tools.

<a id="coin-polygon"></a>

### Polygon

The Deriver offers Polygon PoS mainnet, chain ID 137, as one tab, BIP44 · coin type 60. Polygon's
own coin is POL, which replaced MATIC as its fee coin in September 2024. It is an EVM chain whose
wallets derive it at Ethereum's path `m/44'/60'/account'/branch/index` with an Address branch
field, so its `0x…` address is your Ethereum address; message signing offers `personal_sign`
([EIP-191](#eip-191-signed-data)).

USDC on Polygon arrives at this address.

The Scanner (seed, watch-only and custom paths) and the Viewer read Polygon PoS mainnet, and the
Scanner checks Ethereum's three layouts. Balances and nonces come from PublicNode's JSON-RPC at
`polygon-bor.publicnode.com`, read as the Ethereum section describes. Transaction
history is not read for Polygon.

<a id="coin-solana"></a>

### Solana

The Deriver, the Scanner (seed scan) and the Viewer offer Solana mainnet. Keys are
[Ed25519](#ed25519) keys by [SLIP-10](#slip-10-key-derivation-on-other-curves), every level
hardened, under Solana's coin type 501, on two tabs for the two common layouts.

The address is the base58 public key without a checksum, and the private key is shown as the base58
64-byte keypair, the form Solana wallets import
([Solana address and key](#solana-address-and-key)).

PublicNode's JSON-RPC `solana-rpc.publicnode.com` gets one batch per lookup, of up to 10 addresses:
`getMultipleAccounts` for the balances and `getSignaturesForAddress` with limit 1 for each address,
which tells an emptied, used address from an unused one as far as the node keeps signatures.

Balances count lamports (10^9 per SOL); tokens, stake and history are not read, apart from USDT and
USDC under [their own entries](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer). The
Scanner checks both layouts.

<a id="coin-solana-ledger"></a>

#### Solana Ledger

Path `m/44'/501'/i'`, three hardened levels by SLIP-10, one level shorter than Phantom's. Ledger
Live derives its Solana account i at this path, so the same words give other addresses here than on
the Phantom, Solflare tab; the address and keypair forms are the same.

Pick this tab for a Solana account created with Ledger Live on a Ledger device. When you do not
know which wallet made an account, compare the addresses of both tabs with the one you expect.

<a id="coin-solana-phantom"></a>

#### Solana Phantom and Solflare

Path `m/44'/501'/i'/0'`, every level hardened, the tab the Deriver selects first. The row index i
is the account: Phantom, Solflare and Backpack show account i at this path, and `solana-keygen`
reaches the same key with `?key=i/0`. The address is the base58 public key. Use this tab for a
phrase created in or restored into one of these wallets; if the expected address
is missing, try the Ledger tab.

<a id="coin-stellar"></a>

### Stellar

The Deriver, the Scanner (seed scan) and the Viewer offer Stellar mainnet. The single tab,
SEP-0005, derives [Ed25519](#ed25519) keys by SLIP-10 at `m/44'/148'/i'`, every level hardened, as
[SEP-5](#sep-5-stellar-key-derivation) defines for every Stellar wallet that derives from a BIP39
phrase; 148 is Stellar's coin type and i the row index.

The account ID begins with `G` and the secret seed with `S`
([Stellar StrKey](#sep-23-stellar-strkey)). Message signing follows
[SEP-53](#sep-53-stellar-message-signing), as Freighter and the Stellar SDKs write it.

Horizon at `horizon.stellar.org` answers `GET /accounts/{G…}` for each address, one request at a
time, 20 per batch. Balances are read exactly in stroops (10^7 per XLM), including any reserve the
network keeps locked; tokens and history are not read, apart from USDC under
[its own entry](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer).
The Scanner checks `m/44'/148'/i'`.

<a id="coin-ton"></a>

### TON

The Deriver, the Scanner (seed scan) and the Viewer offer TON on the mainnet basechain. Keys are
[Ed25519](#ed25519), and the three tabs differ in how the key is made from the words. A key has one
address per wallet contract (W5, v4R2, v3R2), each shown non-bounceable (`UQ…`) with the bounceable
form (`EQ…`) in Advanced mode ([TON address](#ton-address)); the secret key is shown as 64-byte hex
(seed and public key).

Message signing follows TON Connect's signData, as Tonkeeper writes it.

TON Center's API v3 at `toncenter.com` answers `walletInformation` for each address with
`use_v2=true` (the chain's own state, not the indexer), one request at a time and at least 1,100 ms
apart, because TON Center answers 429 to a client without a key that sends more than about one
request a second; a 429 is retried once.

A batch holds up to 10 addresses. Balances count nanotons (10^9 per TON); jettons and staked TON
are not read. The Scanner reads only the v4R2 wallet of each Trust Wallet and Ledger key; the
Viewer takes any `UQ…`, `EQ…` or raw `0:…` address.

<a id="coin-ton-ledger"></a>

#### TON Ledger

Path `m/44'/607'/0'/0'/i'/0'`, every level hardened, by
[SLIP-10](#slip-10-key-derivation-on-other-curves) from the BIP39 seed. In Ledger's TON app library
(`ton-ledger-ts`, `pathForAccount`) the levels mean mainnet (0'), the basechain (0'), the account
i, and a last level reserved at 0'.

Rows show the v4R2 address first, Ledger's default, then W5 and v3R2. The same words give other
keys here than under Trust Wallet. Use this tab for a TON account created on a Ledger device, and
check the v4R2 and W5 addresses against the one your wallet shows.

<a id="coin-ton-telegram"></a>

#### TON Telegram wallet (TON phrase)

This tab reads a TON phrase, which is not a BIP39 phrase; [TON phrase](#ton-phrase-ton-crypto)
describes how its words become the key. There is no path and one key per phrase, and a BIP39
passphrase plays no part. TON's own wallets keep this key and show its W5 address, older ones v4R2.

Telegram's own wallet uses its own contract, WalletTg
([TON documentation](https://docs.ton.org/standard/wallets/history)), which this tab does not
derive, so its address differs from all three. The Scanner cannot reach this key, since it starts
from a BIP39 seed.

See also
[Generate a phrase the Telegram wallet accepts](../apps/key-derivation/docs/HELP.md#generate-a-phrase-the-telegram-wallet-accepts).

<a id="coin-ton-trust-wallet"></a>

#### TON Trust Wallet

Path `m/44'/607'/i'`, every level hardened, by [SLIP-10](#slip-10-key-derivation-on-other-curves)
from the BIP39 seed; 607 is TON's [SLIP-44](#slip-44-registered-coin-types) coin type, and the path
is Trust Wallet's entry in
[wallet-core's registry](https://github.com/trustwallet/wallet-core/blob/master/registry.json).

Any BIP39 phrase has these keys, so the Deriver selects this tab first. Rows show the v4R2 address
first, Trust Wallet's default, then W5 and v3R2. Pick it for a TON wallet kept in Trust Wallet, or
for any BIP39 phrase whose TON funds do not appear under the Ledger tab.

<a id="coin-ton-contracts"></a>

#### TON wallet contracts W5, v4R2, v3R2

A TON address is the hash of the wallet contract's initial state, its code and its data, which hold
the public key, so one key has a different address for each contract version
([TON address](#ton-address)).

The Deriver builds three: v3R2 and v4R2 with the subwallet ID 698983191 on the basechain, and W5
(wallet v5) with the mainnet wallet ID 2147483409. The code hashes come from ton-org/ton, Ledger's
TON app and the [wallet-contract-v5](https://github.com/ton-blockchain/wallet-contract-v5) build.

A wallet shows the contract it deployed or holds funds in.

<a id="coin-tron"></a>

### Tron

The Deriver, the Scanner (seed scan) and the Viewer offer Tron mainnet. The single tab, BIP44,
derives [secp256k1](#secp256k1) keys at `m/44'/195'/account'/branch/index` (coin type 195) with an
Address branch field, 0 being the common path, and gives the `T…` accounts of Tron wallets
([Tron address](#tron-address)).

Message signing follows TronLink and the Ledger Tron app
([TIP-191](#tip-191-tron-signed-messages)).

TronGrid at `api.trongrid.io` answers `GET /v1/accounts/{T…}` for each address, one request at a
time, 20 per batch; an account exists once it was activated. The balance counts sun (10^6 per TRX);
frozen (staked) TRX, tokens and history are not read, apart from USDT under
[its own entry](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer).

The Scanner checks the BIP44 address index and Ledger Live's account index `m/44'/195'/i'/0/0`.

<a id="coin-usdc"></a>

### USDC

Circle issues USDC and lists its networks and contracts at
[developers.circle.com](https://developers.circle.com/stablecoins/usdc-contract-addresses). The
Deriver offers it on Ethereum, Arbitrum One, OP Mainnet, Base, Polygon, Avalanche C-Chain, Solana,
Stellar, NEAR, Hedera, the XRP Ledger and Injective, where Circle mints it, and then Binance's copy
on BNB Smart Chain; the Activity Viewer reads its
[balances and history](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer), and the
Discovery Scanner its balances
[in scans](../apps/discovery-scanner/docs/HELP.md#usdt-and-usdc-in-a-scan).

USDC has no keys or addresses of its own ([Tokens and coins](#tokens-and-coins)), so once its
[Network](../apps/key-derivation/docs/HELP.md#network-of-a-stablecoin) is chosen the Deriver shows
the tabs and rows of that network's coin.

Each result names the token, its network and identifier, the
[fee](../apps/key-derivation/docs/HELP.md#fees-of-a-token-transfer) and anything the network needs
before the address can hold the token.

Message signing, the address search, exports and copies work as for that coin; the payment QR code
shows the plain address, because a coin's payment URI would ask for the coin.

| Network                                            | Standard                          | Identifier                                                                                              | Decimals                   | Address that receives it               | Fee coin |
| -------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------- | -------- |
| Ethereum                                           | ERC-20, chain ID 1                | contract `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48`                                                   | 6                          | [Ethereum](#ethereum) 0x               | ETH      |
| Arbitrum One                                       | ERC-20, chain ID 42161            | contract `0xaf88d065e77c8cC2239327C5EDb3A432268e5831`                                                   | 6                          | Ethereum 0x                            | ETH      |
| OP Mainnet                                         | ERC-20, chain ID 10               | contract `0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85`                                                   | 6                          | Ethereum 0x                            | ETH      |
| Base                                               | ERC-20, chain ID 8453             | contract `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`                                                   | 6                          | Ethereum 0x                            | ETH      |
| Polygon                                            | ERC-20, chain ID 137              | contract `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359`                                                   | 6                          | [Polygon](#polygon) 0x                 | POL      |
| Avalanche C-Chain                                  | ERC-20, chain ID 43114            | contract `0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E`                                                   | 6                          | [Avalanche](#avalanche) C-Chain 0x     | AVAX     |
| Solana                                             | SPL token                         | mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`                                                     | 6                          | [Solana](#solana)                      | SOL      |
| Stellar                                            | Stellar asset                     | code `USDC`, issuer `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`                          | 7, as every Stellar amount | [Stellar](#stellar) G…                 | XLM      |
| NEAR                                               | NEP-141                           | contract account `17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1`                     | 6                          | [NEAR](#near)                          | NEAR     |
| Hedera                                             | Hedera Token Service              | token ID `0.0.456858`                                                                                   | 6                          | [Hedera](#hedera)                      | HBAR     |
| XRP Ledger                                         | issued currency                   | currency `5553444300000000000000000000000000000000` (USDC), issuer `rGm7WCVp9gb4jZHWTEtGUr4dd74z2XuWhE` | none: decimal amounts      | [XRP](#xrp) r…                         | XRP      |
| Injective                                          | MultiVM ERC-20, EVM chain ID 1776 | contract `0xa00C59fF5a080D2b954d0c75e46E22a0c371235a`, bank denom `erc20:0xa00C…235a`                   | 6                          | [Injective](#injective) inj1…          | INJ      |
| BNB Smart Chain · Binance-Peg (bridged by Binance) | BEP-20, chain ID 56               | contract `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d`                                                   | 18                         | [BNB Smart Chain](#bnb-smart-chain) 0x | BNB      |

On the EVM networks the receiving address is the same 0x address. On Injective it is the inj1…
account, but USDC there is an EVM contract, so the result also shows the account's 0x form (the
same 20 bytes) in Simple mode: a sender on Injective's EVM side, such as MetaMask or an exchange
that withdraws on Injective EVM, needs it.

Some networks need a step before an address can hold USDC. On Solana the token sits in an
associated token account of the address, which a sending wallet usually creates. Stellar needs a
trustline to the issuer and the XRP Ledger a trust line, each of which
raises the account's reserve.

On Hedera the account must be associated with the token or have a free automatic association slot,
and on NEAR it must be registered with the token contract.

The last row is not Circle's. Circle does not list BNB Smart Chain; Binance mints Binance-Peg USDC
there against USDC it holds, and only Binance redeems it
([Binance Academy, B-Tokens](https://www.binance.com/en/academy/glossary/b-tokens)). It has 18
decimals, not 6, so one USDC is 10^18 units.

The picker, the results and the connected tools show this, and the Deriver's note warns: "Not
issued by Circle: Binance mints it against tokens it holds, and only Binance redeems it." The
Viewer and the Scanner read its balance only; no provider without an API key
serves its transfer history.

Some networks are left out. Circle stopped minting USDC on Tron in February 2024 and ended its
Circle Mint support there in February 2025
([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)),
so the old Tron contract `TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8` is not offered.

Circle has no USDC on Gnosis, Ethereum Classic, TON or Cardano (on Cardano only USDCx, a different
token), and the USDC on Cosmos Hub is Noble's, carried over IBC. Linea, ZKsync Era, Celo and other
EVM networks that Circle lists are not among the tools' EVM networks yet, though an Ethereum 0x
address is valid on them.

Networks Circle lists whose coin the Deriver does not derive, such as Algorand, Aptos, Noble, Sui
or Starknet, are not offered either.

<a id="coin-usdt"></a>

### USDT (Tether)

Tether issues USDT and lists its networks and contracts at
[tether.to](https://tether.to/en/supported-protocols). The Deriver offers it on Ethereum, Avalanche
C-Chain, Tron, Solana, NEAR and TON, where Tether mints it, and then Binance's copy on BNB Smart
Chain; the Activity Viewer reads its
[balances and history](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer), and the
Discovery Scanner its balances
[in scans](../apps/discovery-scanner/docs/HELP.md#usdt-and-usdc-in-a-scan).

Like USDC it has no keys or addresses of its own ([Tokens and coins](#tokens-and-coins)), and the
Deriver handles it as the [USDC](#usdc) section describes: after the
[Network](../apps/key-derivation/docs/HELP.md#network-of-a-stablecoin) choice the tabs are the
network coin's, such as Phantom and Ledger on Solana, or the Telegram wallet,
Trust Wallet and Ledger on TON.

| Network                                            | Standard               | Identifier                                                       | Decimals | Address that receives it               | Fee coin |
| -------------------------------------------------- | ---------------------- | ---------------------------------------------------------------- | -------- | -------------------------------------- | -------- |
| Ethereum                                           | ERC-20, chain ID 1     | contract `0xdAC17F958D2ee523a2206206994597C13D831ec7`            | 6        | [Ethereum](#ethereum) 0x               | ETH      |
| Avalanche C-Chain                                  | ERC-20, chain ID 43114 | contract `0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7`            | 6        | [Avalanche](#avalanche) C-Chain 0x     | AVAX     |
| Tron                                               | TRC-20                 | contract `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`                    | 6        | [Tron](#tron) T…                       | TRX      |
| Solana                                             | SPL token              | mint `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`              | 6        | [Solana](#solana)                      | SOL      |
| NEAR                                               | NEP-141                | contract account `usdt.tether-token.near`                        | 6        | [NEAR](#near)                          | NEAR     |
| TON                                                | Jetton (TEP-74)        | jetton master `EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs` | 6        | [TON](#ton) UQ…                        | TON      |
| BNB Smart Chain · Binance-Peg (bridged by Binance) | BEP-20, chain ID 56    | contract `0x55d398326f99059fF775485246999027B3197955`            | 18       | [BNB Smart Chain](#bnb-smart-chain) 0x | BNB      |

Tether's symbol is `USDt` on Avalanche C-Chain and NEAR and `USDT` elsewhere; the identifier, not
the symbol, tells the real token from a copy. On Solana the token sits in an associated token
account of the address, which a sending wallet usually creates; on NEAR the account must be
registered with the token contract; on TON the first transfer creates the jetton
wallet of the address.

The last row is not Tether's: Tether lists BNB Smart Chain for its gold token XAU₮ only. Binance
mints Binance-Peg USDT there against USDT it holds, and only Binance redeems it
([Binance Academy, B-Tokens](https://www.binance.com/en/academy/glossary/b-tokens)); the contract
calls itself "Tether USD", so the name proves nothing.

It has 18 decimals, not 6. The Deriver's note warns: "Not issued by Tether: Binance mints it
against tokens it holds, and only Binance redeems it." The Viewer and the Scanner
read its balance only.

Some networks are left out. USDT0 on Arbitrum One, OP Mainnet and Polygon is a bridged token,
minted against USDT locked on Ethereum; Tether does not list it, so the Deriver does not offer it.
Tether no longer issues or redeems USDT on Kusama, Bitcoin Cash SLP, Omni, EOS and Algorand.

Kava, Celo and Kaia are EVM networks that Tether lists but the tools do not support yet, though an
Ethereum 0x address is valid on them. Networks Tether lists whose coin the Deriver does not derive,
such as Liquid, Polkadot Asset Hub, Tezos and Aptos, are not offered either.

<a id="coin-xrp"></a>

### XRP

The Deriver, the Scanner (seed scan) and the Viewer offer XRP Ledger mainnet. Keys are
[secp256k1](#secp256k1) keys at `m/44'/144'/account'/branch/index` (coin type 144) with an Address
branch field; Ledger Live counts its XRP accounts with the Account field.

The address is the classic `r…` address, and the private key is shown as hex
([XRP classic address](#xrp-classic-address)). A family seed (`s…`), which some XRP wallets use
instead of a BIP39 phrase, is a different secret and is not derived.

The public rippled cluster `xrplcluster.com` answers JSON-RPC `account_info` of each address in the
latest validated ledger, one request at a time, 20 per batch, since rippled has no batch call.

Balances count drops (10^6 per XRP), including the locked reserve; tokens and history are not read,
apart from USDC under
[its own entry](../apps/activity-viewer/docs/HELP.md#stablecoin-address-viewer). The Scanner checks
the BIP44 address index and Ledger Live's account index.

<a id="coin-zcash"></a>

### Zcash

Only the Deriver offers Zcash, on mainnet, with two kinds of keys under coin type 133
([Zcash address and key forms](#zcash-address-and-key-forms)). Transparent keys are
[secp256k1](#secp256k1) BIP32 keys with `t1…` P2PKH addresses.

Shielded keys follow [ZIP-32](#zip-32-shielded-hd-wallets): Orchard on the
[Pallas](#pallas-and-vesta) curve, computed by the Orchard WebAssembly module, and Sapling on
[Jubjub](#jubjub).

They give `zs1…` Sapling addresses, [ZIP-316](#zip-316-unified-addresses-and-viewing-keys) unified
addresses (`u1…`) and the viewing keys `uview…`, `uivk…` and `zxviews…`. Viewing keys show every
payment of the account, so the Deriver hides them like the spending key.

The [Wallet Matcher](../apps/key-derivation/docs/HELP.md#wallet-matcher) can
check Zcash addresses of both kinds.

<a id="coin-zcash-shielded"></a>

#### Zcash shielded Orchard and Sapling (ZIP-32)

Account paths `m_Orchard/32'/133'/account'` and `m_Sapling/32'/133'/account'`. Each row is a
diversifier index j below 2^31, the tool's limit, so that it can pair with a transparent receiver
at the same index (Orchard itself allows any index below 2^88).

Every j has an Orchard receiver and about half also a Sapling receiver. A row shows the
Orchard-only unified address; where j has a Sapling receiver, the Orchard and Sapling unified
address and the `zs1…` address; and in Advanced mode the unified address that adds the transparent
receiver `m/44'/133'/account'/0/j`.

Zodl and Zkool show the Orchard and Sapling form, zcashd and Zallet the form with the transparent
receiver, and Zingo the Orchard-only form. No Orchard spending key is shown; the phrase restores
it. ZIP-32 asks for at least 256 bits of entropy, as a 24-word phrase has.

<a id="coin-zcash-transparent"></a>

#### Zcash transparent (BIP44)

Path `m/44'/133'/account'/branch/index` ([BIP44](#bip44-multi-account-hierarchy)), the tab the
Deriver selects first. Each key gives a P2PKH address in [Base58Check](#base58check) with the
version bytes 0x1C 0xB8, so addresses begin with `t1`; private keys are WIF with version 0x80, and
extended keys use Bitcoin's `xpub`/`xprv` versions.

Transparent payments are public on the chain, like Bitcoin's. The external branch also supplies the
transparent receiver that a shielded row's unified address can include at the same index. Use this
tab for exchange deposits, transparent wallets, or a wallet whose addresses begin with t1.
