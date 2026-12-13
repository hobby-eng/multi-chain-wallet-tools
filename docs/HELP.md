# Help and technical details

This document explains the fields, options, results and methods of the four HTML tools of this repository: the Key Derivation tool (the Deriver), the Discovery Scanner, the Activity Viewer and the PSBT & Multisig Inspector, in the Multi-Chain Edition and the Dash Community Edition. The short help beside a field in a tool ends with a "More" link to its section here. For what the tools are and how to get them, read the [README](../README.md); for the security model, [SECURITY.md](../SECURITY.md).

Each section starts with a fixed anchor, so a link to it keeps working when its heading changes. Where the Dash Community Edition differs, the section says so: that edition offers Dash only, has no TON or Silent Payments, and its Inspector reads Dash P2SH scripts only.

**⚠ These tools keep no copy of what you type. A lost recovery phrase, BIP39 passphrase, private key or MHFE password cannot be restored from them, and no wallet maker holds a copy either. Back up each secret as its section describes before you move funds to it.**

## Contents

- [Key Derivation tool](#deriver-overview)
  - [Generate & Derive](#feature-derive)
  - [Silent Payments · BIP352](#feature-silent-payments)
  - [Child seeds · BIP85](#feature-bip85)
  - [Child seed fields (BIP85)](#deriver-bip85-fields)
  - [Recover & Back Up](#deriver-recover-and-back-up)
  - [Wallet Matcher / Derivation Discovery](#feature-wallet-matcher)
  - [Multisig wallet](#feature-multisig)
  - [SeedQR](#feature-seedqr)
  - [MHFE encrypted BIP39 backup](#feature-mhfe)
  - [MHFE: Encode](#deriver-mhfe-encode)
  - [MHFE: Decode](#deriver-mhfe-decode)
  - [MHFE: Check](#deriver-mhfe-check)
  - [MHFE: Change password](#deriver-mhfe-rekey)
  - [MHFE: Hidden wallets](#deriver-mhfe-wallets)
  - [MHFE: Repair](#deriver-mhfe-repair)
  - [MHFE: Password](#deriver-mhfe-password)
  - [MHFE: Self-test](#deriver-mhfe-selftest)
  - [SLIP-39 shares](#feature-slip39)
  - [Shamir shares (SSKR)](#feature-sskr)
  - [Gordian Seed Envelope](#feature-gordian-envelope)
  - [Codex32 (BIP93)](#feature-codex32)
  - [MnemoCode](#feature-mnemocode)
  - [MnemoCode: Encode](#deriver-mnemocode-encode)
  - [MnemoCode: Re-encode](#deriver-mnemocode-reencode)
  - [MnemoCode: Decode](#deriver-mnemocode-decode)
  - [MnemoCode: Restore](#deriver-mnemocode-restore)
  - [MnemoCode: Forgotten](#deriver-mnemocode-forgotten)
  - [MnemoCode: Word table](#deriver-mnemocode-table)
  - [MnemoCode: Self-test](#deriver-mnemocode-self-test)
  - [BIP38 encryption of private keys](#feature-bip38-encrypt)
  - [Message signing and verification](#feature-message-signing)
  - [Release passport](#deriver-release-passport)
  - [Colour theme switch](#deriver-theme-switch)
- [Discovery Scanner](#scanner-overview)
  - [What stays local and what is sent](#scanner-privacy-boundary)
  - [Seed phrase search](#feature-seed-discovery)
  - [Public key search](#feature-watch-only-discovery)
  - [Scan coverage](#scanner-scan-coverage)
  - [Custom derivation path](#feature-custom-paths)
  - [Discovery map](#scanner-results)
  - [Release passport](#scanner-release-passport)
- [Activity Viewer](#viewer-overview)
  - [What stays local and what is sent](#viewer-privacy)
  - [Lookup field](#viewer-lookup-input)
  - [Query and scan diagnostics](#viewer-diagnostics)
  - [Results](#viewer-results)
  - [Dash: proof-verified Platform reads and local Orchard recovery](#viewer-dash-specifics)
  - [Release passport](#viewer-release-passport)
- [PSBT & Multisig Inspector](#inspector-overview)
  - [Inspect PSBT](#feature-psbt-decoder)
  - [Decode script](#feature-script-decoder)
  - [Decode descriptor](#feature-descriptor-decoder)
  - [Build multisig policy](#feature-policy-builder)
  - [Multisig wallet](#feature-multisig-wallet)
  - [Verify message](#feature-message-verification)
  - [Decrypt BIP38](#feature-bip38-decrypt)
  - [Release passport](#inspector-release-passport)
- [Backup and recovery methods](#method-overview)
  - [Shamir secret sharing](#method-shamir)
  - [SeedQR](#method-seedqr)
  - [SLIP-39 shares](#method-slip39)
  - [SSKR shares](#method-sskr)
  - [Codex32 (BIP93)](#method-codex32)
  - [Gordian Seed Envelope](#method-gordian-envelope)
  - [MHFE encrypted phrase](#method-mhfe)
  - [MnemoCode](#method-mnemocode)
  - [MnemoCode cards, SeedStitch and the heirs' sheet](#method-mnemocode-cards)
  - [BIP85 child seeds](#method-bip85)
  - [BIP38 encrypted private keys](#method-bip38-encrypt)
  - [Multisig wallets](#method-multisig)
  - [Wallet Matcher](#method-wallet-matcher)
  - [Message signing](#method-message-signing)
  - [Silent Payments](#method-silent-payments)
- [Coins and networks](#coins-and-networks)
  - [Bitcoin](#coin-bitcoin)
  - [Bitcoin Cash](#coin-bitcoin-cash)
  - [Cardano](#coin-cardano)
  - [Dash](#coin-dash)
  - [Dogecoin](#coin-dogecoin)
  - [Arbitrum One](#coin-arbitrum)
  - [Avalanche C-Chain](#coin-avalanche)
  - [Base](#coin-base)
  - [BNB Chain](#coin-bnb-chain)
  - [Ethereum](#coin-ethereum)
  - [Ethereum Classic](#coin-ethereum-classic)
  - [Gnosis](#coin-gnosis)
  - [OP Mainnet](#coin-optimism)
  - [Polygon](#coin-polygon)
  - [Litecoin](#coin-litecoin)
  - [Cosmos](#coin-cosmos)
  - [Hedera](#coin-hedera)
  - [Injective](#coin-injective)
  - [NEAR](#coin-near)
  - [Solana](#coin-solana)
  - [Stellar](#coin-stellar)
  - [TON](#coin-ton)
  - [Tron](#coin-tron)
  - [USDC](#coin-usdc)
  - [USDT (Tether)](#coin-usdt)
  - [XRP](#coin-xrp)
  - [Zcash](#coin-zcash)
- [Standards: BIPs and their relatives](#standard-overview)
  - [BIP16 · Pay to script hash](#standard-bip16)
  - [BIP21 · Payment URIs](#standard-bip21)
  - [BIP32 · Hierarchical deterministic wallets](#standard-bip32)
  - [BIP38 · Passphrase-protected private key](#standard-bip38)
  - [BIP39 · Recovery phrases](#standard-bip39)
  - [BIP43 · Purpose field](#standard-bip43)
  - [BIP44 · Multi-account hierarchy](#standard-bip44)
  - [BIP45 · P2SH multisig hierarchy](#standard-bip45)
  - [BIP48 · Multi-script multisig hierarchy](#standard-bip48)
  - [BIP49 · Nested SegWit accounts](#standard-bip49)
  - [BIP65, BIP68, BIP112 · Timelocks](#standard-bip65)
  - [BIP67 · Sorted multisig keys](#standard-bip67)
  - [BIP84 · Native SegWit accounts](#standard-bip84)
  - [BIP85 · Deterministic entropy](#standard-bip85)
  - [BIP86 · Single-key Taproot accounts](#standard-bip86)
  - [BIP87 · Generic multisig hierarchy](#standard-bip87)
  - [BIP93 · codex32](#standard-bip93)
  - [BIP137 · Compact message signatures](#standard-bip137)
  - [BIP141 · Segregated Witness](#standard-bip141)
  - [BIP173 · Bech32](#standard-bip173)
  - [BIP174 · Partially signed transactions](#standard-bip174)
  - [BIP322 · Generic signed messages](#standard-bip322)
  - [BIP327 · MuSig2](#standard-bip327)
  - [BIP340 · Schnorr signatures](#standard-bip340)
  - [BIP341 · Taproot](#standard-bip341)
  - [BIP350 · Bech32m](#standard-bip350)
  - [BIP352 · Silent Payments](#standard-bip352)
  - [BIP370 · PSBT version 2](#standard-bip370)
  - [BIP380–BIP394 · Output script descriptors](#standard-bip380)
  - [SLIP-10 · Key derivation on other curves](#standard-slip10)
  - [SLIP-39 · Shamir's secret sharing for mnemonic codes](#standard-slip39)
  - [SLIP-44 · Registered coin types](#standard-slip44)
  - [SLIP-132 · Extended key version bytes](#standard-slip132)
  - [EIP-55 · Checksummed Ethereum addresses](#standard-eip55)
  - [EIP-155 · Chain IDs](#standard-eip155)
  - [EIP-191 · Signed data](#standard-eip191)
  - [ZIP-32 · Shielded HD wallets](#standard-zip32)
  - [ZIP-173 · Bech32 for Zcash](#standard-zip173)
  - [ZIP-316 · Unified addresses and viewing keys](#standard-zip316)
  - [CIP-3 · Cardano wallet key generation](#standard-cip3)
  - [CIP-5 · Bech32 prefixes for Cardano](#standard-cip5)
  - [CIP-8 and CIP-30 · Cardano message signing](#standard-cip8)
  - [CIP-11 · Staking key chain](#standard-cip11)
  - [CIP-19 · Cardano addresses](#standard-cip19)
  - [CIP-1852 · Cardano HD wallets](#standard-cip1852)
  - [DIP2 · Special transactions](#standard-dip2)
  - [DIP9 · Feature derivation paths](#standard-dip9)
  - [DIP13 · Identities in HD wallets](#standard-dip13)
  - [DIP14 · 256-bit child indexes](#standard-dip14)
  - [DIP15 · DashPay](#standard-dip15)
  - [DIP17 · Platform payment derivation](#standard-dip17)
  - [DIP18 · Platform payment addresses](#standard-dip18)
  - [DIP28 · Evolution masternodes](#standard-dip28)
  - [SEP-5 · Stellar key derivation](#standard-sep5)
  - [SEP-23 · StrKey](#standard-sep23)
  - [SEP-53 · Stellar message signing](#standard-sep53)
  - [NEP-413 · NEAR message signing](#standard-nep413)
  - [ADR-036 · Cosmos arbitrary message signing](#standard-adr36)
  - [TIP-191 · Tron signed messages](#standard-tip191)
  - [HIP-820 · Hedera message signing](#standard-hip820)
  - [TON phrase · ton-crypto](#standard-ton-mnemonic)
- [Elliptic curves](#curve-overview)
  - [secp256k1](#curve-secp256k1)
  - [Ed25519](#curve-ed25519)
  - [Pallas and Vesta](#curve-pallas-vesta)
  - [Jubjub](#curve-jubjub)
  - [BLS12-381](#curve-bls12-381)
  - [Curves, signatures and addresses by coin](#concept-curve-table)
- [The recovery phrase and how words become a seed](#concept-recovery-phrase)
  - [What a recovery phrase is](#concept-recovery-phrase-what)
  - [From random bits to words](#concept-entropy-to-words)
  - [Why the last word is constrained](#concept-last-word)
  - [The word list](#concept-wordlist)
  - [From words to the seed](#concept-words-to-seed)
  - [12 or 24 words](#concept-phrase-length)
  - [Mistakes in the words and what they do](#concept-phrase-mistakes)
- [Keys and formats](#concept-keys-overview)
  - [Private key](#concept-private-key)
  - [Public key](#concept-public-key)
  - [Seed and master key](#concept-seed-and-master-key)
  - [Master and account keys](#concept-master-keys)
  - [Extended keys](#concept-extended-keys)
  - [Derivation path](#concept-derivation-path)
  - [Hardened and normal derivation](#concept-hardened-derivation)
  - [Checksums](#concept-checksums)
  - [Key fingerprint](#concept-fingerprint)
  - [Hex](#format-hex)
  - [WIF (Wallet Import Format)](#format-wif)
  - [Base58Check](#format-base58check)
  - [BIP38 encrypted private key](#format-bip38)
  - [Bech32 and Bech32m](#format-bech32)
  - [CashAddr](#format-cashaddr)
  - [EIP-55 mixed-case address](#format-eip55)
  - [Output descriptor and account export](#format-descriptor)
  - [Silent Payment address](#format-silent-payment)
  - [Dash Platform address](#format-dash-platform-address)
  - [Dash shielded address](#format-dash-shielded-address)
  - [Dash masternode key forms](#format-dash-masternode-keys)
  - [Zcash address and key forms](#format-zcash)
  - [Cardano addresses and keys](#format-cardano)
  - [XRP classic address](#format-xrp)
  - [Tron address](#format-tron)
  - [Cosmos and Injective addresses](#format-cosmos)
  - [Solana address and key](#format-solana)
  - [Stellar StrKey](#format-stellar)
  - [NEAR implicit account and keys](#format-near)
  - [Hedera keys and account alias](#format-hedera)
  - [TON address](#format-ton)
  - [Receive and change addresses](#concept-receive-and-change)
  - [Tokens and coins](#concept-tokens-vs-coins)

<a id="deriver-overview"></a>

## Key Derivation tool

The Deriver turns an English BIP39 recovery phrase, with its optional passphrase, into the keys and addresses that wallets of the supported coins derive from it. It runs offline in one HTML file: no phrase, key or passphrase leaves the page. Its first panel, Generate & Derive, draws new phrases and derives addresses; the Recover & Back Up panels split, encrypt, encode and restore phrases. A build can leave panels out, so a page may show fewer than this chapter lists.

<a id="feature-derive"></a>

### Generate & Derive

Generate & Derive is the Deriver's main panel. It takes an English BIP39 recovery phrase, typed or generated on the page, and an optional BIP39 passphrase, and derives keys and addresses for the coin, derivation type, account and index range you choose. The page numbers its three steps: 01 is the recovery phrase and its passphrase, 02 the protocol and derivation settings, 03 the derived results with their export controls.

All computation runs in the page and its own Web Workers. The page sends and stores nothing, but browser memory cannot be guaranteed to be erased, and a compromised browser or operating system can read what you type. Use an offline, trusted computer and test with an empty wallet first. Generation and derivation stay disabled until the page's startup self-test has passed.

Both editions have this panel. The Dash Community Edition offers Dash only: it has no TON option, no Silent Payments tab and no coin menu beyond Dash.

<a id="deriver-recovery-phrase"></a>

#### BIP39 recovery phrase

Type the wallet's recovery phrase here: 12, 15, 18, 21 or 24 English BIP39 words separated by spaces. The page checks every word against the 2,048-word English list and the phrase's checksum, and suggests nearby words for a word it does not know. The text is hidden by default and hidden again when the window loses focus or the tab is hidden, which protects only against someone looking at the screen. A complete, valid phrase is derived at once with the settings below; see [BIP39](#standard-bip39) and [Seed and master key](#concept-seed-and-master-key).

<a id="deriver-show-phrase"></a>

#### Show phrase

The Show phrase button reveals the recovery phrase and everything drawn from it: the phrase field, the chosen word fields, the words, indexes and entropy of the Seed Diagnostic, and the BIP32 master fingerprint. Press it again to hide them; the page also hides them on its own when the window loses focus or the tab becomes hidden. Copy stays disabled while the phrase is hidden, so you always see a phrase before you copy it.

<a id="deriver-word-count"></a>

#### Word count

The line under the phrase field counts the words typed (for example "12 words") and reminds you that the page reads the English wordlist and validates the checksum. A count other than 12, 15, 18, 21 or 24 is not a BIP39 phrase. The count is shown even while the phrase is hidden; the words themselves are not.

<a id="deriver-generate-buttons"></a>

#### Generate buttons

Each of Generate 12, 15, 18, 21 and 24 words draws a new random phrase of that length with the browser's `crypto.getRandomValues()` and puts it in the phrase field in place of what was there. A new phrase is a new wallet, so an ordinary draw empties the BIP39 passphrase field; the page says so when it does. Only the MHFE wallet check keeps the passphrase, because it draws the phrase for that passphrase.

While an option that draws one length only is ticked (the [MHFE wallet check](#deriver-wallet-check) or the [Telegram phrase](#deriver-ton-phrase)), only Generate 24 words stays enabled. All buttons stay disabled until the startup self-test passes. Write a new phrase down and check your copy against the screen before you fund the wallet.

<a id="deriver-copy-phrase"></a>

#### Copy recovery phrase

Copy puts the recovery phrase on the clipboard. It is enabled only while the phrase is shown and the field holds text. Once the phrase is on the clipboard the page cannot take it back: clipboard history, clipboard managers and synchronised clipboards may keep it. Writing the phrase down by hand is safer.

<a id="deriver-recovery-source-menu"></a>

#### Use in Recover & Back Up

This menu passes the current phrase and its passphrase to a Recover & Back Up panel (Wallet Matcher, SeedQR, MHFE, SLIP-39, SSKR, Seed Envelope, Codex32, MnemoCode), as the build includes them. The page passes an in-memory reference that expires when the phrase changes; nothing goes through the clipboard or storage. The menu offers a phrase only when its checksum is valid. A build without any Recover & Back Up panel has no menu.

<a id="deriver-generation-progress"></a>

#### Generation progress and Stop

The line under the Generate buttons follows a draw. It first says what the draw looks for and how many tries that takes on average, then counts the tries and the time elapsed; once the speed is known it adds the average time at that speed, which is an estimate and not a countdown. At the end it says how many tries were needed. Stop ends a draw at once without taking a phrase, and so does Clear or a change to the generation options, the chosen words, the phrase or the passphrase. A draw that failed is reported in red on the line below.

<a id="deriver-wallet-check"></a>

#### Generate with the MHFE wallet check

**What MHFE is.** [MHFE](https://github.com/hobby-eng/mhfe) (Memory-Hard Feistel Encryption) encrypts a BIP39 recovery phrase into a password-protected container phrase that is itself a valid BIP39 phrase; its protocol is defined in the [MHFE specification](https://github.com/hobby-eng/mhfe-spec). This option is the specification's optional profile `MHFE-WALLET-CHECK-SEED-1`, ["a recovery check for new 24-word phrases"](https://github.com/hobby-eng/mhfe-spec/blob/main/README.md#optional-source-profile-a-recovery-check-for-new-24-word-phrases). It leaves the MHFE container unchanged and only decides which phrase is drawn. The [Getting started](https://github.com/hobby-eng/mhfe#getting-started) section of MHFE's README explains the difference between the MHFE password and the BIP39 passphrase, and [`mhfe decrypt`](https://github.com/hobby-eng/mhfe#mhfe-decrypt) shows how a recovery reports the check. In the Deriver, MHFE's own panel is described under [MHFE](#feature-mhfe).

**What is checked.** BIP39 turns the phrase and the BIP39 passphrase into a 64-byte seed (PBKDF2-HMAC-SHA512, 2,048 iterations). The check hashes that seed with a fixed domain tag:

`T = SHA-256("MHFE-WALLET-CHECK-SEED-1" || BE32(256) || seed)`

The tag is the 24 ASCII characters `MHFE-WALLET-CHECK-SEED-1`, without a terminating zero; `BE32(256)` is the fixed 32-bit big-endian number 256, bytes `00 00 01 00`. A phrase passes when the first two bytes of `T`, its first 16 bits, are zero. Nothing is set to zero in the words, their entropy or the seed; the test looks only at the derived digest.

**How the page draws.** With the box ticked, Generate 24 words draws fresh, uniformly random 24-word phrases until one passes with the passphrase in the field. One phrase in 2^16 = 65,536 passes, so a draw takes about 65,536 trials on average, each a full BIP39 seed computation. Before drawing, the page checks its digest against the profile's published test vector and refuses a random source that returns the same bytes twice. The page takes the first phrase that passes, and MHFE's own wallet module checks it once more before it is shown. The passphrase field is left as it was.

**Why it needs a BIP39 passphrase.** The page refuses an empty passphrase and one longer than MHFE's limit of 8,192 bytes of UTF-8. With no passphrase, anyone who sees the phrase, or the phrase an MHFE password guess recovers, could test it against the check. With a secret passphrase, the check tests phrase and passphrase together, so someone who has the MHFE container must search the MHFE password and the passphrase as pairs. Theorem 5 of the specification proves this under four conditions: every word comes from the draw, the secrets are chosen independently, all funds stay under that passphrase, and the wallet without the passphrase stays unused. While the box is ticked, MHFE's password module rates the passphrase and the page warns under the field when it is weak, since the check is only as strong as the passphrase.

**Bits.** The check takes 16 bits of choice from the phrase's 256 random bits, leaving about 240. A chosen word or a word never to use takes more and moves the phrase outside the proof; the outlook line states the remaining bits before you draw (see [Chosen word](#deriver-chosen-word)).

**Time and cancellation.** A draw has no fixed length: the number of trials follows a geometric distribution, and 1 search in 20 takes more than about three times the average. The Deriver's README gives about 1 minute in Chromium and 1.5 minutes in Firefox on two threads; the page measures this computer's speed before you start and shows its own estimate (see [Threads](#deriver-draw-threads)). Stop cancels at any time. Each worker gives up after 2^22 draws (64 times the average), or 2^30 with the Telegram condition; a working generator reaches that limit with odds of about e^-64, and if it happens the page says "No phrase passed the wallet check in time. Generate again."

**False passes.** The check neither encrypts anything nor proves which wallet you have. A wrong MHFE password, or a wrong passphrase, passes about once in 65,536, so compare a known address or the master fingerprint as well.

**Deniability.** A phrase that passes is also evidence that it was drawn this way. MHFE's deniability results are proved for uniformly random phrases and do not cover this conditioned distribution, and a decoy wallet opened by another MHFE password fails the check about 65,535 times in 65,536 when tested with the real passphrase.

**When to use it.** Use it for a new 24-word wallet that you will protect with MHFE and a strong, independently chosen BIP39 passphrase, with all funds under that passphrase. Do not use it for a wallet you would protect with a decoy, without a passphrase, or together with the [Telegram option](#deriver-ton-wallet-check). The option is marked experimental. A build without MHFE has neither this option nor its code. Details: [The wallet check and its proof](../apps/key-derivation/SECURITY.md#the-wallet-check-and-its-proof).

<a id="deriver-draw-threads"></a>

#### Threads

Threads sets how many workers draw phrases for the MHFE wallet check at once, from 1 up to what the browser reports. The default is 2. Those two threads use the browser's own WebCrypto and were the fastest on the test laptop; further threads compute in JavaScript, add speed only where the computer has power to spare, and always add heat. The choice is locked while a draw runs. With 1 thread the draw follows the specification's sequential procedure exactly. With several, the first worker to find a phrase wins; the Deriver's SECURITY.md explains why the specification covers that only approximately.

<a id="deriver-ton-phrase"></a>

#### Generate a phrase the Telegram wallet accepts

**Two kinds of phrase.** The Telegram wallet and TON's own wallets keep a TON phrase: 24 words from the same English list, but without BIP39's checksum. A TON phrase passes TON's own check instead. This option draws a BIP39 phrase that also passes TON's check, so it is valid for both.

**TON's check, as the code implements it.** It follows ton-crypto's [`src/mnemonic/mnemonic.ts`](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts), the reference that TON's wallets use:

- The words, lower case and joined by single spaces, are the key of HMAC-SHA512 over an empty message; the 64-byte result is TON's "entropy".
- The check is PBKDF2-HMAC-SHA512 of that entropy with the salt `TON seed version` and 390 iterations (100,000 ÷ 256, rounded down). The phrase is a TON phrase when the first byte of the output is zero.
- The key is PBKDF2-HMAC-SHA512 of the entropy with the salt `TON default seed` and 100,000 iterations; the first 32 bytes are the Ed25519 private key seed.

A first byte of zero has odds of 1 in 2^8: about one random phrase in 256 passes, and the draw takes about 256 tries on average. Each check costs a 256th of the key's work, so the draw is quick.

**No BIP39 passphrase.** The key comes from the words alone, not from BIP39's seed, so a BIP39 passphrase is not part of it. The TON · Telegram wallet tab refuses a passphrase rather than ignore it; empty the passphrase field to see that wallet's address.

**What you get.** For every coin the drawn phrase is an ordinary BIP39 phrase. Under TON · Telegram wallet it gives the Telegram wallet's one key, with an address for each wallet contract: W5, which current TON wallet apps use, then v4R2 and v3R2. Telegram's own wallet uses its own contract, WalletTg, which the Deriver does not derive, so its address is none of these three. Trust Wallet (`m/44'/607'/i'`) and Ledger (`m/44'/607'/0'/0'/i'/0'`) derive TON keys from the BIP39 seed of any phrase, by SLIP-10 with every level hardened, so their addresses differ from the Telegram wallet's and do depend on the BIP39 passphrase. See [TON](#coin-ton).

**Combinations.** The option draws 24 words only. It combines with a chosen word, and with the MHFE wallet check, where TON's cheaper check is tried first and a phrase takes about 2^24 = 16,777,216 draws on average; that combination is [not recommended](#deriver-ton-wallet-check). An ordinary draw with this option empties the passphrase field; after a draw the page opens TON · Telegram wallet if TON is the coin shown.

**Risks.** TON's check is a condition on the phrase alone. For a phrase protected with MHFE it lets someone set aside about 255 of 256 wrong MHFE passwords, and tell a decoy from the real phrase about 255 times in 256, without the passphrase; once the Telegram wallet has a history, its address does so outright. See [A phrase the Telegram wallet accepts, protected with MHFE](../apps/key-derivation/SECURITY.md#a-phrase-the-telegram-wallet-accepts-protected-with-mhfe). It suits someone who wants one phrase for the Telegram wallet and for BIP39 wallets, and who does not protect it with MHFE decoys. The option and its code are only in builds with TON; the Dash Community Edition has neither.

<a id="deriver-ton-wallet-check"></a>

#### Why not the Telegram phrase with the wallet check

With both options ticked, the page marks the Telegram option "Not recommended". The [MHFE wallet check](#deriver-wallet-check) is made for a wallet whose funds all sit under a BIP39 passphrase: MHFE's proof (Theorem 5 of its specification) shows that someone holding the MHFE container must then search the MHFE password and the passphrase together, as pairs, and every password tried needs its own passphrase search.

A phrase the Telegram wallet accepts loses that protection in two ways:

- The Telegram wallet derives its key from the words alone, so its funds sit outside the passphrase, and once that wallet has been used its address lets every MHFE password guess be tested without the passphrase.
- TON's check needs no passphrase either. The right password always recovers a phrase that passes it, a wrong one about once in 256, so about 255 of 256 wrong MHFE passwords are set aside before any passphrase is tried, and a decoy is told from the real phrase the same way.

The specification places such a check on the phrase alone outside its proof. If you need the Telegram wallet, keep a separate phrase for it without the wallet check. Alternatively, untick the Telegram option, draw with the wallet check alone, and hold TON at its Ledger (`m/44'/607'/0'/0'/i'/0'`) or Trust Wallet (`m/44'/607'/i'`) path, which the page derives from any BIP39 phrase and its passphrase, in a wallet that offers that path and accepts the passphrase. The combination is also slower: about 2^24 draws instead of 2^16.

<a id="deriver-ton-phrase-note"></a>

#### TON phrase note

In builds with TON, a note under the Telegram option tells you how TON treats a typed or generated phrase. "This BIP39 phrase is also a TON phrase" means the Telegram wallet accepts it. A phrase that passes TON's check but fails BIP39's checksum is a TON-only phrase: only TON · Telegram wallet derives from it. An ordinary BIP39 phrase gets no note.

<a id="deriver-chosen-word"></a>

#### Generate with a chosen word

**What it does.** With the box ticked and a word entered, the Generate buttons draw a random phrase that contains one word you choose, at a position you pick or anywhere, and never contains the word you rule out. You can choose one word and rule out one word, no more. The rest is drawn with `crypto.getRandomValues()`, evenly among all phrases that meet the wishes: the page draws fresh entropy, sets the chosen word's bits where its position allows, and rejects draws until a phrase fits. The checksum is always calculated, never chosen. The option is marked "Not recommended", because an ordinary Generate button gives a stronger phrase.

**The arithmetic.** A BIP39 phrase of N words carries ENT = 32·N/3 bits of entropy and CS = ENT/32 = N/3 checksum bits; each word is an 11-bit index into the 2,048-word list (log2(2048) = 11). The figures below are the code's (`chosenWordsRemainingBits` in `packages/crypto-core/src/bip39-chosen-words.ts`), for someone who knows the word, its position and the word ruled out:

- **A word at a fixed position, not the last.** All 11 bits of that word are fixed: ENT − 11 bits remain.
- **A chosen last word.** The last word holds 11 − CS entropy bits and CS checksum bits. The page fixes its entropy bits and accepts only a draw whose checksum bits also match, so about 2^CS draws are needed (16 for 12 words, 256 for 24). The phrases that end with the word are still about 2^(ENT − 11) of the 2^ENT, so a last word also costs about 11 bits.
- **A word anywhere.** A random N-word phrase holds a given word with probability 1 − (2047/2048)^N, about N/2048. The cost is −log2 of that, close to 11 − log2(N): about 7.4 bits for 12 words and 6.4 bits for 24.
- **A word never to use.** Each of the N words avoids it with probability 2047/2048, so the cost is N·log2(2048/2047): 0.008 bits for 12 words, 0.017 bits for 24.

| Words | Entropy ENT | Checksum CS | Fixed word (any position) | Draws for a fixed last word | Word anywhere |
| ----- | ----------- | ----------- | ------------------------- | --------------------------- | ------------- |
| 12    | 128         | 4           | 117                       | about 16                    | about 120.6   |
| 15    | 160         | 5           | 149                       | about 32                    | about 152.9   |
| 18    | 192         | 6           | 181                       | about 64                    | about 185.2   |
| 21    | 224         | 7           | 213                       | about 128                   | about 217.4   |
| 24    | 256         | 8           | 245                       | about 256                   | about 249.6   |

The panel shows these remaining bits for every length, rounded down to tenths. When a generation option also checks the phrase, one line replaces those figures and counts both: with the MHFE wallet check (16 bits) a 24-word phrase keeps about 240 bits, 229 with a fixed word, 228 with a fixed word and a word never to use, and about 233 with a word anywhere; adding TON's check (8 bits) takes 8 more. Any wish on top of a check is reported as "Not recommended".

**Risks.**

- A word that means something to you can be guessed. The bits above assume the worst case, someone who knows or guesses the word; if nobody can, the phrase is as strong as a random one.
- Never write the word down next to the phrase, and never tell anyone your chosen word.
- With MHFE the word works as a password test: a wrong MHFE password recovers a phrase that holds the word at its place only about once in 2,048 (anywhere: about once in 85 for 24 words, once in 170 for 12), so someone who knows it can rule out about 99.95% of wrong passwords offline (about 99% for a word anywhere) and tell your wallet from a decoy. A BIP39 passphrase does not help, since the word sits in the phrase itself. Choose no word for a wallet you would protect with a decoy.
- With the MHFE wallet check, a chosen word or a word never to use takes the phrase outside MHFE's proof whether or not anyone knows it.
- With the Telegram condition, the phrase already gives up 8 bits to TON's check, and every further condition helps a guesser more.

**When it can be acceptable.** It can do for a phrase that will not be protected with MHFE or decoys, with a word nobody could link to you, stored apart from the phrase. Even then an ordinary phrase is stronger. See [A chosen word](../apps/key-derivation/SECURITY.md#a-chosen-word).

<a id="deriver-chosen-word-fields"></a>

#### Chosen word and word never to use

These fields appear while "Generate with a chosen word" is ticked. The position menu offers Anywhere, First word, Word 2 to Word 23 and Last word; a position past the phrase's length is refused for that length. The word field takes one English BIP39 word and suggests words by their first letters; Clear empties the row. "A word never to use" takes one word. The fields are hidden like the phrase until Show phrase, and a warning appears as soon as a word is chosen.

<a id="deriver-chosen-word-strength"></a>

#### Random bits left

The bar and the five cells under the chosen word fields show the random bits that remain at every phrase length, for example "≈ 120.5 / 128 bits", rounded down to tenths, for someone who knows the word. A dash marks a length the wishes cannot meet, and the reason appears below, such as a position beyond that length or a word that is not on the list. While the MHFE wallet check or the Telegram option is ticked, the outlook line above takes the place of this part.

<a id="deriver-generation-outlook"></a>

#### Generation outlook

While an option that checks the phrase is ticked, one line under the options says what to expect before you draw. Its first part gives the random bits the phrase keeps and what took the rest, for example "About 240 of 256 random bits kept (16 for the MHFE wallet check)". It turns into a warning box when chosen words take more than the checks alone ("Not recommended: …"). After the middle dot comes the time measured on this computer with the chosen threads: the average and the time that 1 search in 20 exceeds, for example "about 1 min 4 s with 4 threads, 1 in 20 over 3 min 11 s". A draw has no fixed end, because each try succeeds by chance, and Stop works at any time. The "?" at the end of the line repeats this in short.

<a id="deriver-seed-diagnostic"></a>

#### Seed Diagnostic

The Seed Diagnostic checks the phrase's structure locally and updates as you type. It reports the word count (expected 12, 15, 18, 21 or 24), whether every word is in the English BIP39 list, whether the checksum is valid, and that the phrase was normalized with NFKD. For a complete phrase it shows the entropy and checksum sizes and, while the phrase is shown, the BIP32 master fingerprint of the phrase with the current passphrase. The fingerprint changes with the passphrase, so you can use it to confirm you typed the right one. Fingerprints may be shown openly. They do not reveal the phrase. An unknown word is reported by position with suggested words while the phrase is shown. See [Fingerprint](#concept-fingerprint).

<a id="deriver-mnemonic-construction"></a>

#### Mnemonic construction details

This folded part of the Seed Diagnostic shows how the words encode the entropy, for a checksum-valid phrase while it is shown: the entropy in hexadecimal and binary, the checksum supplied and the checksum expected, entropy plus checksum as one bit string, the word indexes from 0 to 2047, and a table with each word's position, BIP39 index in decimal and hexadecimal, its 11-bit group and its role (11 entropy bits, or for the last word 11 − CS entropy bits plus CS checksum bits). These values are as secret as the phrase.

<a id="deriver-bip39-passphrase"></a>

#### BIP39 passphrase

**⚠ A forgotten passphrase means permanent loss of access. Nobody can recover it, not this tool, not a wallet maker.**

**What it is.** The BIP39 passphrase, sometimes called the 25th word, is an optional extra secret that selects a wallet together with the recovery phrase. It is not an application password, a PIN or an extra recovery word. Every different passphrase gives a different, valid wallet, and a wrong one produces no error: you see a wallet with no funds. The field is optional, case-sensitive and hidden by default; it becomes required while the MHFE wallet check is ticked.

**How it is used.** BIP39 computes the 64-byte seed as PBKDF2-HMAC-SHA512 with 2,048 iterations, the phrase as the password and the text `mnemonic` followed by the passphrase as the salt, both as UTF-8 after Unicode NFKD normalization (see [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) and [Seed and master key](#concept-seed-and-master-key)). The page uses its own NFKD tables, generated from the Unicode Character Database of Unicode 18.0.0, instead of the browser's `normalize()`, whose Unicode version varies between browsers. NFKD is defined in [Unicode Standard Annex #15](https://www.unicode.org/reports/tr15/).

**Every character counts.** The page uses the passphrase exactly as typed. It does not trim spaces, change case or replace characters; NFKD is the only change. The field is a single line, so it cannot hold a line break. These details change the wallet:

- Letter case, including a passphrase typed with Caps Lock on.
- Spaces at the start or end, and double spaces between words.
- The keyboard layout: the same keys on another layout type other characters.
- Look-alike characters that NFKD does not merge: Latin `a` and Cyrillic `а`, Latin `o` and Greek `ο`, the hyphen `-` and the dashes `–` and `—`, the straight quote `'` and the curly quote `’`. Smartphones and word processors often swap straight quotes and hyphens for their own.
- NFKD does merge some spellings: an accented letter typed as one character or as a letter plus a combining accent, a no-break space and an ordinary space, full-width and ordinary letters, the ligature `ﬁ` and the letters `fi`. Those give the same wallet.

**Why the normalization and its version matter.** Wallets that follow BIP39 apply NFKD, but a wallet that skips it, or uses an older Unicode table, can derive a different seed for some characters. The known case is a character assigned in a later Unicode version: MHFE's specification gives U+209D, which Unicode 18.0.0 normalizes to ASCII `w` while earlier software kept it unchanged. A passphrase of printable ASCII characters only (English letters, digits and the usual symbols) is normalized the same way everywhere and avoids the question.

**Checking it.** Use Show to read the passphrase before you rely on it. The page warns that a typing mistake, a different letter case or Caps Lock gives a different wallet. The Seed Diagnostic's master fingerprint, and the result notice "Addresses derived with a BIP39 passphrase", tell you which wallet you are looking at. Write the fingerprint or a first address down with your backup and compare it when you restore. Keep the passphrase separately from the phrase, in a form you will still be able to read and type exactly years from now.

<a id="deriver-passphrase-notes"></a>

#### Passphrase Show button and warnings

Show reveals the passphrase as typed and Hide conceals it again. A permanent warning under the field reminds you that a typing mistake, another letter case or Caps Lock gives a different wallet with different addresses, and that a forgotten passphrase cannot be restored from the phrase. While the MHFE wallet check is ticked, a second warning appears when MHFE's password module rates the passphrase weak, because the check is only as strong as the passphrase.

<a id="deriver-show-private-keys"></a>

#### Show private keys

The button in the Protocol & derivation heading reveals or hides the private and privacy-sensitive values of the results: private keys in WIF or hex, extended private keys, and the account and master secrets of the summary card. Copy buttons and exports of such values stay disabled while they are hidden. A revealed root or account secret exposes every address of that account, not just one row. The page hides the values again when the window loses focus.

<a id="deriver-coin"></a>

#### Coin

The Coin menu sets the coin whose keys and addresses the page derives. The Multi-Chain Edition lists every coin its build includes, Bitcoin, Dash, Ethereum and the single-key coins among them; the EVM networks share Ethereum's entry, since the same 0x address serves all of them. USDT (Tether) and USDC are entries of their own: they add a [Network](#deriver-token-network) picker and show the addresses of the chosen network's coin. The Dash Community Edition offers Dash only. A new coin triggers a fresh derivation with the derivation type last chosen for that coin in this session, or its default; each coin's types are described under [Coins and networks](#coin-bitcoin) and in the table of [Derivation type](#deriver-derivation-type).

<a id="deriver-network"></a>

#### Network

Mainnet or Testnet. Only Bitcoin and Dash offer the choice; for every other coin the field is disabled and the page derives mainnet. Testnet uses coin type 1' in the path, and testnet address prefixes and WIF version 0xEF instead of 0x80 (Bitcoin) or 0xCC (Dash). Testnet coins have no value; never send mainnet funds to a testnet address.

<a id="deriver-token-network"></a>

#### Network of a stablecoin

The Network picker appears in place of Mainnet and Testnet when the Coin menu shows USDT (Tether) or USDC. It lists the networks where the token's issuer mints it and whose coin the build derives. The derivation type tabs below it then become that network coin's tabs, and the rows are that coin's addresses: on Base or Arbitrum One your Ethereum address, on Tron your T… account, on Solana your Phantom or Ledger address. Changing the network keeps the same wallet type where the new network has it, for example Ethereum's single tab from Base to Polygon. See [USDT (Tether)](#coin-usdt), [USDC](#coin-usdc) and [Tokens and coins](#concept-tokens-vs-coins).

<a id="deriver-stablecoin-fees"></a>

#### Fees of a token transfer

A token transfer is a transaction of its network, and the network takes the fee in its own coin, never in the token: ETH on Ethereum, Arbitrum One, OP Mainnet and Base, POL on Polygon, AVAX on Avalanche C-Chain, TRX on Tron, SOL on Solana, TON on TON, NEAR on NEAR, HBAR on Hedera, XLM on Stellar, XRP on the XRP Ledger and INJ on Injective. The note under the Network picker names the coin of the chosen network. An address that holds only USDT or USDC cannot send them until it also holds a little of that coin. Stellar and the XRP Ledger also lock a reserve in their own coin for each trustline or trust line, and NEAR a storage deposit for each token an account registers with.

Some wallets offer gasless sending: a service pays the network fee and takes its cost from the tokens.

- **Tron:** GasFree, the gasless TRC-20 service that TronLink and other wallets use. The holder signs an authorization (TIP-712), and a GasFree provider pays the energy and charges an activation fee and a fee per transfer in the token ([GasFree](https://gasfree.io), [specification](https://gasfree.io/docs/GasFree_specification.html), [Tether's WDK module](https://docs.wallet.tether.io/sdk/wallet-modules/wallet-tron-gasfree)). The fee amounts change; check the figure the wallet shows before you confirm.
- **TON:** gasless transfers of W5 wallets, which Tonkeeper offers. The holder signs one message that carries the transfer and a small payment in the token to a relayer, which sends it and pays the TON fee ([TON documentation](https://docs.ton.org/standard/wallets/gasless), [wallet v5](https://docs.ton.org/standard/wallets/v5), [Tonkeeper](https://tonkeeper.com/en/article/how-tonkeeper-brings-gasless)). It needs the W5 contract, whose address the Deriver shows among the TON rows.
- **EVM networks:** [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702) lets an ordinary address (an EOA) take smart-account code, so that its transfers can go out as [ERC-4337](https://eips.ethereum.org/EIPS/eip-4337) user operations whose fee a paymaster pays. [Circle Paymaster](https://developers.circle.com/paymaster) takes the fee in USDC, with a surcharge on the gas, on Arbitrum, Avalanche, Base, Ethereum, OP Mainnet, Polygon and Unichain, and supports EIP-7702 accounts ([Circle](https://www.circle.com/paymaster)). Pimlico's bundler and paymasters accept EIP-7702 authorizations, and its [ERC-20 paymaster](https://docs.pimlico.io/references/paymaster/erc20-paymaster) takes the fee in a token ([Pimlico on EIP-7702](https://docs.pimlico.io/guides/eip7702)).
- **Other networks:** a relayer or another account can pay the fee: on Solana any account can be a transaction's fee payer ([Solana fees](https://solana.com/docs/core/fees)), Stellar has [fee-bump transactions](https://developers.stellar.org/docs/learn/encyclopedia/transactions-specialized/fee-bump-transactions), NEAR has [meta-transactions](https://docs.near.org/protocol/transactions/meta-tx) (NEP-366), and a Hedera transaction names its own [payer account](https://docs.hedera.com/hedera/networks/mainnet/fees).

The Deriver neither signs nor sends transactions. These services belong to the wallet you send from; this tool only shows the addresses that receive the tokens.

<a id="deriver-derivation-type"></a>

#### Derivation type

**What a derivation type is.** One recovery phrase can open many wallets. A wallet turns the phrase into a seed and then walks a [derivation path](#concept-derivation-path) of numbered steps from the master key down to each address key. The path, the signature curve, the key tree and the way a public key becomes an address differ between coins, and often between wallets of the same coin. Each Derivation type tab is one such convention. The same phrase gives different, unrelated addresses under each tab, so choose the tab of the wallet that holds your funds; the read-only path preview below shows the exact path. A path written as `m/44'/0'/a'/c/i` uses `'` for a [hardened step](#concept-hardened-derivation), `a` for the account, `c` for the branch (0 receive, 1 change; see [Receive and change addresses](#concept-receive-and-change)) and `i` for the index.

The table lists every tab of the Multi-Chain Edition, in the order of the Coin menu. The Dash Community Edition shows the Dash rows only. Each coin's own section gives the details of every tab.

| Coin                                       | Tab                                                                | Path template                                            | Address format                                         | Standard                                                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Bitcoin](#coin-bitcoin)                   | Legacy · BIP44                                                     | `m/44'/0'/a'/c/i`                                        | P2PKH, `1…`                                            | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Bitcoin](#coin-bitcoin)                   | Nested SegWit · BIP49                                              | `m/49'/0'/a'/c/i`                                        | P2SH-P2WPKH, `3…`                                      | [BIP49](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki)                                                                           |
| [Bitcoin](#coin-bitcoin)                   | Native SegWit · BIP84                                              | `m/84'/0'/a'/c/i`                                        | P2WPKH, `bc1q…`                                        | [BIP84](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki)                                                                           |
| [Bitcoin](#coin-bitcoin)                   | Taproot · BIP86 (default)                                          | `m/86'/0'/a'/c/i`                                        | P2TR, `bc1p…`                                          | [BIP86](https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki)                                                                           |
| [Bitcoin](#coin-bitcoin)                   | Silent Payments · BIP352 (optional)                                | scan `m/352'/0'/a'/1'/0`, spend `m/352'/0'/a'/0'/0`      | reusable `sp1…`                                        | [BIP352](https://github.com/bitcoin/bips/blob/master/bip-0352.mediawiki)                                                                          |
| [Bitcoin Cash](#coin-bitcoin-cash)         | BIP44 · coin type 145                                              | `m/44'/145'/a'/c/i`                                      | CashAddr, `bitcoincash:q…`                             | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) |
| [Bitcoin Cash](#coin-bitcoin-cash)         | BIP44 · coin type 0                                                | `m/44'/0'/a'/c/i`                                        | CashAddr, `bitcoincash:q…`                             | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Cardano](#coin-cardano)                   | Icarus · Yoroi, Lace, Daedalus (Shelley wallets), Trezor (default) | `m/1852'/1815'/a'/role/i`                                | base address `addr1…`                                  | [CIP-1852](https://cips.cardano.org/cip/CIP-1852), [CIP-3](https://cips.cardano.org/cip/CIP-0003)                                                 |
| [Cardano](#coin-cardano)                   | Ledger · Ledger, BitBox02                                          | `m/1852'/1815'/a'/role/i`                                | base address `addr1…`                                  | [CIP-1852](https://cips.cardano.org/cip/CIP-1852), [CIP-3](https://cips.cardano.org/cip/CIP-0003)                                                 |
| [Cardano](#coin-cardano)                   | Icarus-Trezor · Trezor 24-word (legacy)                            | `m/1852'/1815'/a'/role/i`                                | base address `addr1…`                                  | [CIP-1852](https://cips.cardano.org/cip/CIP-1852), [CIP-3](https://cips.cardano.org/cip/CIP-0003)                                                 |
| [Cosmos](#coin-cosmos)                     | BIP44                                                              | `m/44'/118'/a'/b/i`                                      | `cosmos1…`                                             | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) |
| [Dash](#coin-dash)                         | Core · BIP44 · P2PKH (default)                                     | `m/44'/5'/a'/c/i`                                        | P2PKH, `X…`                                            | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Dash](#coin-dash)                         | Multisig · Purpose48 · P2SH                                        | `m/48'/5'/a'/0'/c/i`                                     | cosigner keys, no address                              | Purpose48 convention                                                                                                                              |
| [Dash](#coin-dash)                         | Multisig · Core pkh signer                                         | `m/44'/5'/a'/c/i`                                        | cosigner keys, no address                              | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Dash](#coin-dash)                         | Legacy mobile · Core (optional)                                    | `m/a'/c/i`                                               | P2PKH, `X…`                                            | none (DashSync wallets)                                                                                                                           |
| [Dash](#coin-dash)                         | Dash Mobile · CoinJoin · DIP9 (optional)                           | `m/9'/5'/4'/a'/c/i`                                      | P2PKH, `X…`                                            | [DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md)                                                                                   |
| [Dash](#coin-dash)                         | Platform · DIP17 / DIP18                                           | `m/9'/5'/17'/a'/c'/i`                                    | Bech32m Platform address                               | [DIP17](https://github.com/dashpay/dips/blob/master/dip-0017.md), [DIP18](https://github.com/dashpay/dips/blob/master/dip-0018.md)                |
| [Dash](#coin-dash)                         | Identity · DIP13                                                   | `m/9'/5'/5'/0'/0'/identity'/key'`                        | identity keys                                          | [DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md)                                                                                  |
| [Dash](#coin-dash)                         | Identity funding · DIP13                                           | `m/9'/5'/5'/{1'…5'}/i`                                   | P2PKH, `X…`                                            | [DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md)                                                                                  |
| [Dash](#coin-dash)                         | DashPay · DIP15                                                    | `m/9'/5'/15'/a'/(your ID)/(contact ID)/i`                | P2PKH, `X…`                                            | [DIP15](https://github.com/dashpay/dips/blob/master/dip-0015.md)                                                                                  |
| [Dash](#coin-dash)                         | Masternode · DIP9                                                  | `m/9'/5'/3'/{1'…3'}/i`, platform node `m/9'/5'/3'/4'/i'` | owner, voting, BLS operator and node keys              | [DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md)                                                                                   |
| [Dash](#coin-dash)                         | Shielded · Orchard / ZIP-32                                        | `m/32'/5'/a'`, diversifier `j`                           | Orchard address                                        | [ZIP-32](https://zips.z.cash/zip-0032)                                                                                                            |
| [Dogecoin](#coin-dogecoin)                 | BIP44                                                              | `m/44'/3'/a'/c/i`                                        | P2PKH, `D…`                                            | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) |
| [Ethereum](#coin-ethereum)                 | EOA · BIP44                                                        | `m/44'/60'/a'/b/i`                                       | `0x…`, EIP-55                                          | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [EIP-55](https://eips.ethereum.org/EIPS/eip-55)                          |
| [Ethereum Classic](#coin-ethereum-classic) | BIP44 · coin type 61                                               | `m/44'/61'/a'/b/i`                                       | `0x…`, EIP-55                                          | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) |
| [Hedera](#coin-hedera)                     | Ed25519 (default)                                                  | `m/44'/3030'/0'/0'/i'`                                   | key and HIP-32 alias; account `0.0.N` from the network | [SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)                                                                          |
| [Hedera](#coin-hedera)                     | ECDSA · BIP44                                                      | `m/44'/3030'/a'/b/i`                                     | key and EVM address                                    | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Injective](#coin-injective)               | BIP44 · coin type 60                                               | `m/44'/60'/a'/b/i`                                       | `inj1…`                                                | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Litecoin](#coin-litecoin)                 | Legacy · BIP44                                                     | `m/44'/2'/a'/c/i`                                        | P2PKH, `L…`                                            | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Litecoin](#coin-litecoin)                 | Nested SegWit · BIP49                                              | `m/49'/2'/a'/c/i`                                        | P2SH-P2WPKH, `M…`                                      | [BIP49](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki)                                                                           |
| [Litecoin](#coin-litecoin)                 | Native SegWit · BIP84                                              | `m/84'/2'/a'/c/i`                                        | P2WPKH, `ltc1q…`                                       | [BIP84](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki)                                                                           |
| [NEAR](#coin-near)                         | `m/44'/397'/i'`                                                    | `m/44'/397'/i'`                                          | implicit account (64 hex digits)                       | [SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)                                                                          |
| [NEAR](#coin-near)                         | Ledger                                                             | `m/44'/397'/0'/0'/i'`                                    | implicit account (64 hex digits)                       | [NEP-649](https://github.com/near/NEPs/blob/master/neps/nep-0649.md), on ML-DSA keys, names this path                                             |
| [Solana](#coin-solana)                     | Phantom, Solflare (default)                                        | `m/44'/501'/i'/0'`                                       | Base58 public key                                      | [SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)                                                                          |
| [Solana](#coin-solana)                     | Ledger                                                             | `m/44'/501'/i'`                                          | Base58 public key                                      | [SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)                                                                          |
| [Stellar](#coin-stellar)                   | SEP-0005                                                           | `m/44'/148'/i'`                                          | `G…` account ID, `S…` secret seed                      | [SEP-0005](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0005.md)                                                         |
| [TON](#coin-ton)                           | Telegram wallet · TON phrase                                       | TON phrase (PBKDF2-SHA512 "TON default seed")            | W5, v4R2 and v3R2 contracts                            | [ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts)                                                          |
| [TON](#coin-ton)                           | Trust Wallet (default)                                             | `m/44'/607'/i'`                                          | v4R2 first, `UQ…`                                      | [SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)                                                                          |
| [TON](#coin-ton)                           | Ledger                                                             | `m/44'/607'/0'/0'/i'/0'`                                 | v4R2 first, `UQ…`                                      | [SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)                                                                          |
| [Tron](#coin-tron)                         | BIP44                                                              | `m/44'/195'/a'/b/i`                                      | `T…`                                                   | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) |
| [XRP](#coin-xrp)                           | BIP44                                                              | `m/44'/144'/a'/b/i`                                      | `r…`                                                   | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki), [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) |
| [Zcash](#coin-zcash)                       | Transparent · BIP44 (default)                                      | `m/44'/133'/a'/c/i`                                      | P2PKH, `t1…`                                           | [BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)                                                                           |
| [Zcash](#coin-zcash)                       | Shielded Orchard and Sapling · ZIP-32                              | `m/32'/133'/a'`, diversifier `j`                         | unified `u1…`, Sapling `zs1…`                          | [ZIP-32](https://zips.z.cash/zip-0032), [ZIP-316](https://zips.z.cash/zip-0316)                                                                   |

USDT (Tether) and USDC have no rows: once their [Network](#deriver-token-network) is chosen, they show the tabs of that network's coin from this table. On Bitcoin and Dash the testnet replaces the coin type by `1'`. In the paths, `c` is the receive/change branch that "Also generate change addresses" adds, `b` the "Address branch" choice of the account-based coins, and `role` Cardano's role (0 receive, 1 change, 2 stake key). The Ed25519 coins (Hedera's Ed25519 keys, NEAR, Solana, Stellar and TON's BIP39 tabs) use SLIP-10, where every level is hardened. A matching coin type does not guarantee that another wallet uses the same account layout, so compare a first address before you move funds.

<a id="deriver-legacy-mobile"></a>

#### Show legacy mobile Core

Dash only. The box adds the Legacy mobile · Core tab to the derivation types. It derives the path `m/a'/c/i`: account (hardened), branch and index directly under the master key, without the `44'/5'` purpose and coin type levels of Dash Core's BIP44 path `m/44'/5'/a'/c/i`. Old Dash mobile wallets (Dash Wallet and others built on DashSync) used this layout. No BIP or DIP defines it; it is a wallet convention.

Otherwise it is an ordinary P2PKH tab: it has receive and change branches, the network choice, account export and a watch-only descriptor. The addresses look like Dash Core's (`X…` on mainnet) but are different addresses, because the path differs.

Turn it on only if funds from such an old wallet are missing from the standard Core tab. Current Dash wallets do not use it, so it is hidden by default; searching it without reason only turns up addresses that look empty. Both editions have the option wherever Dash is in the build. See [Dash](#coin-dash).

<a id="deriver-coinjoin"></a>

#### Show Dash Mobile CoinJoin · DIP9 addresses

Dash only, under the Core · BIP44 tab. Dash mobile wallets keep coins mixed with CoinJoin on a separate path from Dash Core's BIP44 addresses: `m/9'/5'/4'/a'/c/i` on mainnet and `m/9'/1'/4'/a'/c/i` on testnet. The `9'` level is the purpose that [DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md) reserves for Dash's feature paths, and `4'` is its CoinJoin feature. The label beside the box previews both paths for the current account and range.

The box adds the Dash Mobile CoinJoin · DIP9 tab, and the results gain a tab of the same name with two inner tabs: External (branch 0), which the mobile wallets use, and Internal (branch 1), kept for compatibility. These rows are separate from the receive and change rows of Dash Core, with their own selection and exports.

Turn it on if coins you mixed in a Dash mobile wallet are missing from the standard results. The CoinJoin rows also have their own account export. See [Dash](#coin-dash).

<a id="deriver-protocol-text-controls"></a>

#### Identity ID fields

A few derivation types need text rather than numbers. Dash's DashPay · DIP15 tab shows two fields here: your identity ID and the contact's identity ID, each a Base58 or 64-digit hexadecimal ID that decodes to 32 bytes. The two must differ. Together they select the chain on which that contact pays you. Other tabs show no fields here.

<a id="deriver-account"></a>

#### Account

The account number is the third level of a BIP44-style path (`m/purpose'/coin'/account'/…`) and is always hardened. It runs from 0 to 2,147,483,647; most wallets start at 0 and open the next account only when the previous one has been used. Some tabs rename or hide it: NEAR, Solana, Stellar, TON and Hedera's Ed25519 keys put the index at the account level, and Dash Identity has none.

<a id="deriver-branch"></a>

#### Branch, Address branch and Role

The branch is the level after the account. Bitcoin-like coins have no field: they derive branch 0 (receive), and [Also generate change addresses](#deriver-change-addresses) adds branch 1. Ethereum, Ethereum Classic, Tron, XRP, Cosmos, Injective and Hedera's ECDSA keys offer "Address branch": 0, the common path, or 1, an alternate path. Cardano offers "Role (CIP-1852)": 0 receive addresses, 1 change addresses, 2 the stake key. See [Receive and change addresses](#concept-receive-and-change).

<a id="deriver-start-index"></a>

#### Start index

The first index to derive, at the last level of the path. Start at 0 to see a wallet's first addresses; a higher start shows a later range and skips the earlier ones. The index and the start plus the number of results must stay within 2,147,483,647, the highest non-hardened index. Some tabs rename it, for example "Start Identity index" or "First diversifier index".

<a id="deriver-result-count"></a>

#### Number of results

How many consecutive indexes to derive from the start index (20 by default). Requests run in visible batches and can be cancelled. A request of 10,000 or more results, counting receive and change together, asks for confirmation first, with an estimate of the memory the results take; an automatic derivation of that size is skipped. The limit protects the browser; the protocol sets none.

<a id="deriver-path-preview"></a>

#### Standard derivation path

A read-only preview of the exact path the settings give, for example `m/84'/0'/0'/0/0…19`; with change addresses it shows both the receive and the change path. The fixed levels (purpose, coin type and similar) come from the same code that derives the keys; the tool has no free-path mode. Compare this path with the one your wallet shows. See [Derivation path](#concept-derivation-path).

<a id="deriver-change-addresses"></a>

#### Also generate change addresses

This option appears for coins with a receive and a change branch: Bitcoin, Litecoin, Dogecoin, Bitcoin Cash, Zcash transparent, and Dash's Core, legacy mobile, Platform and multisig tabs. Ticking it derives the internal branch `/1` (hardened `1'` on Dash Platform) as well and shows it in its own result tab, Change addresses. Change keys spend funds like receive keys. See [Receive and change addresses](#concept-receive-and-change).

<a id="deriver-derive-actions"></a>

#### Derive, Cancel and Clear

Derive selected results runs the derivation with the current settings and also confirms a large request. Pasting or generating a complete phrase, or changing the passphrase, coin or tab, derives automatically. Cancel stops a derivation in progress. Clear empties the phrase, the passphrase, the options and every result, stops running work and resets the settings. Strings cannot be guaranteed to be erased from browser memory.

<a id="deriver-messages"></a>

#### Status and error messages

Two lines under the buttons follow the derivation. The status line shows progress, the batches done, a skipped automatic request or the large-request confirmation with its memory estimate. The error line shows why a derivation was refused: an invalid phrase, a value out of range, a passphrase that the TON phrase does not use, or a failed self-test. Error texts never repeat a word of the phrase.

<a id="deriver-results"></a>

#### Derived results

Step 03, the results section, appears after a derivation. Its title names the derivation type and, with change or CoinJoin tabs, the branch shown. It holds the result tabs, the export controls, the account summary, notices and the result table or cards. Only the visible page of results is kept in the page: 200 rows in Basic mode and 24 cards in Advanced mode, with Previous and Next for the others.

<a id="deriver-display-mode"></a>

#### Basic and Advanced

Basic shows one table, with a row per index holding a selection box, the path and the main fields of the tab, usually the address, the public key and the private key. Advanced shows one card per index with every field: child private keys in hex, child xprv and xpub, script and Taproot details where the type has them, and the Account / root details card above them. Exports follow the mode shown.

The page has one mode. The same switch stands above every result whose look depends on it: these results, the child wallet's, the Wallet Matcher's and the Multisig wallet's. Choosing Basic or Advanced in any of them sets all of them, and the page's background takes a darker shade in Advanced.

<a id="deriver-result-tabs"></a>

#### Receive, Change and CoinJoin result tabs

With change addresses ticked, tabs switch between Receive addresses (branch 0) and Change addresses (branch 1). With Dash Mobile CoinJoin ticked, a third tab shows those rows, with inner tabs External and Internal. Each tab has its own selection, paging and exports, so equal indexes on different branches never mix. See [Receive and change addresses](#concept-receive-and-change).

<a id="deriver-export"></a>

#### Selection and clipboard export

Tick rows, or use Select all, Select none and Invert selection; a counter shows how many are selected. Clipboard format chooses structured text, plain values or TSV for spreadsheets. Copy addresses, Copy public keys, Copy private keys, Copy selected and Copy all displayed fields copy the selected rows; Save selected saves them as a file. Basic mode exports basic fields only. Buttons that would copy a private value stay disabled until private keys are shown. A copied value may stay in clipboard history.

<a id="deriver-account-export"></a>

#### Account export

For Bitcoin's four address types and Dash's Core, legacy mobile and CoinJoin P2PKH accounts, Account export opens a dialog with the account's output descriptors for both branches, receive and change, whatever rows are selected. Export format chooses a Core wallet console command or raw descriptors for the Discovery Scanner and other wallets. Public descriptors set up a watch-only wallet that cannot spend; private descriptors contain unencrypted keys that can. A descriptor is not a full seed backup. See [Extended keys](#concept-extended-keys) and [account descriptors](ACCOUNT_DESCRIPTORS.md).

<a id="deriver-watch-only-export"></a>

#### Watch-only export

Where the derivation type has one (Bitcoin's types, Dash legacy mobile and the Dash multisig tabs), this card offers a checksummed, ranged output descriptor for the branch shown, with Copy and Save. It contains the account xpub, which cannot spend but reveals every address of the branch and with them the wallet's history. Treat it as privacy-sensitive and share it only with software you trust.

<a id="deriver-account-summary"></a>

#### Account / root details

In Advanced mode, a card above the rows shows the material every row is derived from: the master xprv and xpub, the master private key in hex and the master compressed public key, the account derivation path, the account xprv and xpub, and the master key fingerprint (the first 4 bytes of HASH160 of the master public key). The private values are hidden until revealed; revealing them exposes every address of the account. The fingerprint may be shown openly. It does not reveal the phrase. See [Master keys](#concept-master-keys), [Extended keys](#concept-extended-keys) and [Fingerprint](#concept-fingerprint).

<a id="deriver-result-notices"></a>

#### Result notices

Notes above the table describe the derivation type: what the tab does not derive, how a wallet labels its keys, or a coin's address rules. When a BIP39 passphrase is in use, a callout says that the addresses belong to the wallet of the phrase together with that passphrase, not to the phrase alone, so that a passphrase you did not mean to apply does not go unnoticed.

<a id="deriver-column-path"></a>

#### Path column

The Path column shows each row's full derivation path, for example `m/84'/0'/0'/0/5`, where the last number is the index. In Advanced mode the path heads each card. It is the path your wallet must use to reach the same key; compare it with the wallet's account details. See [Derivation path](#concept-derivation-path).

<a id="deriver-column-address"></a>

#### Address column

This column holds the address that receives funds for the row's key, in the coin's own format (see the [derivation type table](#deriver-derivation-type)). Beside it are a copy button and a payment QR button, which shows the address as a QR code (with the coin's URI scheme where it has one) that can be saved as PNG. Where the build has message signing, a third button opens [sign or verify a message](#feature-message-signing). Cosigner tabs of Dash multisig show keys instead of addresses.

<a id="deriver-column-public-key"></a>

#### Public key column

The row's public key in hexadecimal: the 33-byte compressed secp256k1 key for Bitcoin-like coins, the 32-byte key for Ed25519 coins, or the coin's own form. It cannot spend, but it identifies the address and links it to its owner, so treat it as wallet-linking metadata. See [Public key](#concept-public-key) and [Hex](#format-hex).

<a id="deriver-column-private-key"></a>

#### Private key column

The row's private key: for Bitcoin, Dash and similar coins in [WIF](#format-wif), the format wallets import, and in Advanced mode also as hex; other coins show their own form, such as Solana's Base58 keypair or Stellar's `S…` secret seed. Anyone with it can spend that address's funds. It is hidden until Show private keys. For Taproot the WIF is the untweaked BIP32 child key, which another wallet may turn into a different address. See [Private key](#concept-private-key).

<a id="deriver-column-extended-keys"></a>

#### Child xprv and xpub

In Advanced mode, each card of a BIP32 coin shows the row's own extended keys: the child xprv, which holds the private key and chain code and can derive everything below that key, and the child xpub, its public counterpart. The child xprv is hidden until private keys are shown; the xpub reveals the key's public descendants. See [Extended keys](#concept-extended-keys).

<a id="deriver-address-search"></a>

#### Find a known address

Checks whether an address you know belongs to the phrase with the selected coin, derivation type, account and BIP39 passphrase. The page derives the addresses of the branches the results show (receive, and change when "Also generate change addresses" is ticked, or the two CoinJoin branches on the CoinJoin tab) over the index range, in its derivation worker, and compares each with the address by the coin's own rule, so the letter case of a 0x address does not matter. Neither the address nor the phrase leaves the page. The answer names the branch, the index and the full path, or says that the range does not hold the address.

A type whose rows hold keys but no address says so under the heading, and its Search stays off: Dash's two multisig cosigner tabs and Identity DIP13. So does TON's Telegram wallet, whose one key the results show in full. Child seeds and Silent Payments open panels of their own, without this search. To look over several phrases, accounts or every coin of the build, use the [Wallet Matcher](#feature-wallet-matcher).

<a id="deriver-expected-address"></a>

#### Expected address

The address to look for, as your wallet or a block explorer shows it, without a payment URI prefix such as `bitcoin:`. An address of another coin, network or derivation type is simply not found, so check those settings first when a search finds nothing.

<a id="deriver-search-start"></a>

#### Start index (search)

The first address index searched in each branch, from 0 up to the type's highest index. Leave it at 0 unless the wallet is known to have given out many addresses, or an earlier search already covered the lower indexes.

<a id="deriver-search-count"></a>

#### Indexes to search

How many consecutive indexes are searched in each branch, from 1 to 5,000 (default 100). The time grows with this number and with the number of branches; a progress line counts the addresses checked while the search runs.

<a id="deriver-search-address"></a>

#### Search (known address)

Starts the search with the fields as they are. A change of the phrase, the passphrase, the coin, the type or the search fields stops a running search, so an answer always belongs to the fields shown. The button is off until the startup self-test passes.

<a id="deriver-search-result"></a>

#### Search result

The progress while the search runs, then the answer: "Found at index n of the receive addresses" with the full derivation path, or "Not found" with the range and branches searched. An error, such as an empty address or a range beyond the type's highest index, appears in the page's error line instead.

<a id="feature-silent-payments"></a>

### Silent Payments · BIP352

**What it is.** [BIP352](https://github.com/bitcoin/bips/blob/master/bip-0352.mediawiki) Silent Payments give a Bitcoin wallet one reusable address, beginning with `sp1` on mainnet (`tsp1` on testnet and signet). You publish it once. Each payer's wallet combines it with the private keys of the inputs it spends and creates a new Taproot output that only you can find and spend. Outsiders cannot link these outputs to the published address or to each other, and the payer needs no interaction with you.

**How the page derives it.** Ticking "Show Silent Payments · BIP352" adds a tab of that name with its own panel. There the page derives two keys from the BIP39 seed, as BIP352 specifies:

- the scan key at `m/352'/0'/a'/1'/0`;
- the spend key at `m/352'/0'/a'/0'/0`;

with coin type `1'` on testnet and signet, and `a` the account. The address is Bech32m with version 0 of the scan public key and the spend public key. Optional labels `m` from 1 upward each give another reusable address, so you can tell payers apart; label 0 is reserved for the wallet's own change, and the page shows it separately with a warning not to publish it. The page returns public data only; private keys stay in its worker.

**Risks and limits.** The page does not scan the blockchain and cannot: finding the payments takes a wallet that reads every eligible transaction with the scan private key. There is no list of receive addresses to pre-generate, and the scan and spend public keys are not addresses, so a block explorer will not find the balance from them. Whoever has the scan private key can see every payment but cannot spend it.

**When to use it.** Turn it on only if your Bitcoin wallet supports BIP352: to check the address that wallet shows for this phrase, or to publish a reusable address. The option appears only while Bitcoin is the coin. The Dash Community Edition does not include Silent Payments; in the Multi-Chain Edition the BIP85 child wallet offers the same tab.

<a id="deriver-sp-network"></a>

#### Silent Payments network

Mainnet or Testnet / Signet. Mainnet uses coin type `0'` in the scan and spend paths and the address prefix `sp`; Testnet / Signet uses `1'` and `tsp`. Testnet and signet coins have no value. The choice is separate from the main Network field, since Silent Payments are a tab of their own.

<a id="deriver-sp-account"></a>

#### Silent Payments account

The account number `a` of the paths `m/352'/0'/a'/1'/0` (scan) and `m/352'/0'/a'/0'/0` (spend), from 0. Each account gives an independent reusable address. Wallets that support BIP352 normally use account 0; use another only if your wallet does.

<a id="deriver-sp-labels"></a>

#### Receive labels

Optional label numbers from 1 upward, separated by commas, at most 200, for example "1, 2, 3". Each label gives another reusable address of the same wallet, which a BIP352 scanner recognises as yours while telling payers apart (label 1 for one payer, label 2 for a shop). Leave the field blank to get the base address alone. Label 0 is reserved for change.

<a id="deriver-sp-results"></a>

#### Silent Payments results

After Derive Silent Payment info, the panel shows the base reusable address and one address per label, the reserved change address (label 0, not for publishing), and the scan and spend key paths with their public keys. The spend public key is treated as privacy-sensitive and hidden until revealed. Share only the `sp1…` addresses to be paid.

<a id="feature-bip85"></a>

### Child seeds · BIP85

**What it is.** [BIP85](https://github.com/bitcoin/bips/blob/master/bip-0085.mediawiki) derives new, independent secrets from one wallet: a recovery phrase for another wallet, a WIF private key, a root xprv or raw hex entropy. One backup of the parent then restores every child. Ticking "Show Child seeds · BIP85" adds a tab of that name with this panel. Both editions include it.

**How it works.** The parent is the phrase and BIP39 passphrase above. From the parent's BIP32 master key, the page derives a hardened key at the application's path under purpose `83696968'`, then takes HMAC-SHA512 with the key `bip-entropy-from-k` over that key's private key. The resulting 64 bytes are the child's entropy, which each application cuts or uses as it needs:

| Application     | Path                                    | Result                                                                          |
| --------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| BIP39 mnemonic  | `m/83696968'/39'/0'/{words}'/{index}'`  | 16, 20, 24, 28 or 32 bytes as a 12- to 24-word English phrase (`0'` is English) |
| WIF private key | `m/83696968'/2'/{index}'`               | first 32 bytes as a compressed WIF, Bitcoin or Dash, mainnet or testnet         |
| Root XPRV       | `m/83696968'/32'/{index}'`              | first 32 bytes the chain code, last 32 the private key                          |
| Hex entropy     | `m/83696968'/128169'/{bytes}'/{index}'` | 16 to 64 bytes, 32 by default                                                   |

The same parent, passphrase, application, length and index always give the same child; a 12-word and a 24-word child at the same index are unrelated, because the length is part of the path.

**Risks.** A child does not reveal its parent, but anyone with the parent phrase and passphrase can make every child. A child alone does not restore the parent, so back up the parent. Changing the parent's passphrase gives different children. The result is a new wallet secret; reveal it only when you need it.

**When to use it.** Use it to keep several wallets under one backup, for example a hot wallet and a separate one for a device. It does not replace a backup of the parent. See [BIP85](#standard-bip85).

<a id="deriver-bip85-result"></a>

#### Derived secret

After Derive child secret, the panel shows the application path and the derived secret, hidden until Show secret. For a BIP39 child, a menu passes it to a Recover & Back Up panel through the same in-memory reference as the main phrase, and Show derived wallet opens a workspace for it below. Changing the parent phrase, passphrase or index changes the result.

<a id="deriver-bip85-child-passphrase"></a>

#### Child-wallet BIP39 passphrase

The derived wallet workspace uses the child phrase and leaves the main phrase above in place. This optional field holds the child wallet's own BIP39 passphrase, a second one after the parent's: it does not change the child's words, only the child seed and everything derived from it. It is case-sensitive and hidden until Show. The rules of the [BIP39 passphrase](#deriver-bip39-passphrase) apply.

<a id="deriver-bip85-wallet-controls"></a>

#### Derived wallet settings

The workspace offers the edition's coins with the same Coin, Network, Derivation type, Account, Branch, Start index and Number of results fields as the main panel, at most 200 results per branch, with the change and CoinJoin options where the coin has them. It derives from the child phrase's BIP39 seed, so it omits TON's Telegram wallet tab and offers Cardano's Ledger tab only; a note says so. Silent Payments are offered for Bitcoin; Child seeds are not.

<a id="deriver-bip85-wallet-results"></a>

#### Derived wallet results

Derive child wallet addresses fills this section with the child wallet's results: Basic and Advanced modes, Show private keys, receive, change and CoinJoin tabs, row selection, clipboard export, Save selected, and an account export of receive and change descriptors where the coin has one. It works like the main [results](#deriver-results), and sensitive exports stay disabled until the private keys are shown.

<a id="deriver-bip85-fields"></a>

### Child seed fields (BIP85)

The fields of the "Child seeds · BIP85" panel choose one child secret and show it. The panel, its tab and its switch are covered in [Child seeds · BIP85](#feature-bip85), which also describes the derived child wallet below the result. The parent is the recovery phrase and BIP39 passphrase of Generate & Derive. While the panel is open and the phrase looks complete, an edit of either of them, or of any field below, derives the result again after 300 ms.

<a id="deriver-bip85-application"></a>

#### Application

Chooses what BIP85 derives from the parent seed. "BIP39 mnemonic" gives a new English recovery phrase, "WIF private key" one secp256k1 private key in Wallet Import Format, "Root XPRV" a BIP32 master extended private key, and "Hex entropy" raw random bytes. Each application has its own fixed path under `m/83696968'`, so the same index gives unrelated secrets in different applications. The fields below change with the choice: Mnemonic words for BIP39, WIF encoding for WIF, Entropy bytes for hex.

<a id="deriver-bip85-index"></a>

#### Index (BIP85)

The child number, a whole number from 0 to 2,147,483,647 (2^31 − 1). It is the last, hardened step of the application path, so index 0 and index 1 give unrelated child secrets. Write it down with the parent: the parent phrase, its passphrase, the application, its parameters and this index together reproduce the child. In the rare case that an index derives an invalid secp256k1 key, the panel refuses it and asks for the next index.

<a id="deriver-bip85-words"></a>

#### Mnemonic words

The length of a BIP39 child phrase: 12, 15, 18, 21 or 24 words, which is 16, 20, 24, 28 or 32 bytes of entropy. The word count is part of the path (`m/83696968'/39'/0'/words'/index'`, where `0'` is English), so a 12-word and a 24-word child at the same index are different wallets, not a shorter and a longer copy of one.

<a id="deriver-bip85-wif-encoding"></a>

#### WIF encoding

The network version byte of the WIF string: Bitcoin mainnet 0x80, Bitcoin testnet 0xEF, Dash mainnet 0xCC or Dash testnet 0xEF. The path `m/83696968'/2'/index'` and the 32-byte private key are the same for every choice; only the prefix of the [WIF](#format-wif) text changes, so one child key can be imported into either coin. The Dash Community Edition offers the Dash versions only.

<a id="deriver-bip85-bytes"></a>

#### Entropy bytes

How many bytes the "Hex entropy" application returns, from 16 to 64 (default 32). The length is part of the path (`m/83696968'/128169'/bytes'/index'`), so 32 bytes at an index are not the first half of 64 bytes at the same index. Use it for a secret that some other program takes as hexadecimal, such as a key or a password seed.

<a id="deriver-bip85-derive"></a>

#### Derive child secret

Derives the child secret from the current fields at once, without waiting for the automatic refresh. The derivation worker makes the parent seed from the phrase and passphrase above and derives the child there. Nothing is derived until the startup self-test has passed. A derivation still in progress is cancelled by a newer request, by an edit of a parent field or by Clear.

<a id="deriver-bip85-error"></a>

#### BIP85 error line

Shows why a child secret could not be made: an index outside 0 to 2^31 − 1, an unsupported word count or byte length, a WIF version that is not one byte, a derived key that secp256k1 refuses, or a parent phrase that is incomplete. A failed request also closes the derived wallet workspace, so nothing from an older child stays on screen.

<a id="deriver-bip85-path"></a>

#### Application path

The full BIP85 derivation path of the result, such as `m/83696968'/39'/0'/12'/0'` for the first 12-word English child phrase. It is not secret on its own, but together with the parent phrase it locates the child. Record it with the backup so that another BIP85 implementation can reproduce the same child.

<a id="deriver-bip85-output"></a>

#### Derived secret

The child secret: a phrase, a WIF key, an xprv or hex bytes, depending on the application. It is concealed until shown, and anyone who reads it controls the child wallet. A BIP39 child phrase is written in English words; the other applications are shown as BIP85 encodes them (Base58Check for WIF and xprv, lower-case hex for entropy).

**⚠ A child secret is a full wallet secret. Anyone who also has the parent phrase and passphrase can derive it again, so the parent backup protects every child too.**

<a id="deriver-bip85-show-secret"></a>

#### Show secret (BIP85)

Shows the derived secret or hides it again; the button reads "Show secret" or "Hide secret". The derivation panel's "Show private keys" reveals it too. Clear, a new source or anything else that resets the page's shared reveal state conceals it again.

<a id="deriver-bip85-recovery-source-menu"></a>

#### Use in Recover & Back Up (child phrase)

Appears only for a BIP39 child phrase. It sends that phrase to one panel of Recover & Back Up (Wallet Matcher, SeedQR, MHFE, SLIP-39 shares, SSKR, Seed Envelope, Codex32 or MnemoCode) as a [linked phrase](#deriver-linked-phrase), so a child wallet can be backed up without typing its words again. Panels missing from a build are not listed.

<a id="deriver-bip85-open-wallet"></a>

#### Show derived wallet

Appears only for a BIP39 child phrase. It opens, or closes again, a separate workspace below that derives addresses and keys from the child phrase with its own optional passphrase, without replacing the parent phrase in Generate & Derive. The workspace's own fields are described with [Child seeds · BIP85](#feature-bip85).

<a id="deriver-recover-and-back-up"></a>

### Recover & Back Up

"RECOVER & BACK UP" is the second mode of the Deriver, beside Generate & Derive. Its row of tabs opens one panel at a time: Wallet Matcher, Multisig wallet, SeedQR, MHFE, SLIP-39 shares, Shamir shares (SSKR), Seed Envelope, Codex32 and MnemoCode. A build shows only the panels it was built with and leaves the mode out if it has none. The panels work inside this page and send nothing over the network.

The backup panels take a BIP39 phrase typed into their own field, or the phrase of Generate & Derive as a [linked phrase](#deriver-linked-phrase). Most of them write a backup on an Encode tab and read it back on a Decode tab. MHFE and MnemoCode have sections of their own: [MHFE](#feature-mhfe) and [MnemoCode](#feature-mnemocode).

**⚠ Every panel here handles complete wallet secrets. Use an offline, trusted computer, and keep phrases, shares and records concealed while others can see the screen.**

<a id="deriver-recovery-busy"></a>

#### Long operation line

A status line above the panels that names a long operation while it runs, such as a SLIP-39 restore or an MHFE job: "… is running. Other long operations wait until it ends or you press Cancel there." Only one long operation runs at a time; the buttons of the others stay disabled until it ends or is cancelled.

<a id="deriver-recovery-operation-tabs"></a>

#### Encode and Decode tabs

Each backup panel (SeedQR, SLIP-39, SSKR, Seed Envelope, Codex32) has two tabs. Encode turns a BIP39 phrase into the panel's backup form; Decode reads that form and restores the phrase. The tabs keep their own fields and results: a result belongs to the inputs it was made from, and an edit, Clear or leaving the page removes it.

<a id="deriver-recovery-secret-toggles"></a>

#### Show and Hide buttons

Phrase fields, share fields and created records start concealed. Each has its own Show button, which reveals that one field or result and hides it again on the next press. While a result is concealed its Copy and QR actions are disabled, so a secret cannot be copied or drawn as a QR code before it has been shown. Resetting the page's shared reveal state conceals everything again.

<a id="deriver-recovery-seed-diagnostic"></a>

#### Seed Diagnostic of a source phrase

In SeedQR, SLIP-39, SSKR, Seed Envelope and Codex32, a Seed Diagnostic appears under the phrase field while the phrase is shown. It checks the words and the checksum locally and shows the wallet's [fingerprint](#concept-fingerprint), so the backup can be matched to the wallet it was made from. Fingerprints can be shown openly. They do not reveal the phrase. The diagnostic stays hidden while the phrase is concealed and until the self-test has passed.

<a id="deriver-recovery-share-cards"></a>

#### Created shares and records

Encode shows each share or record as a card: its label, the concealed text, a Copy button and a QR button that draws it as a QR code. With several cards a "Copy all" button copies them together, one per line, and works only while every card is shown. The cards are emptied when the inputs change, so an old set never stays beside new fields.

**⚠ Clipboard contents and on-screen QR codes can be read by other programs or cameras. Prefer writing shares by hand on an offline computer.**

<a id="deriver-recovery-qr-import"></a>

#### Import QR images

The Decode fields of SeedQR, SLIP-39, SSKR, Seed Envelope and Codex32 have an "Import QR images" (SeedQR: "Import QR image") button. It reads QR codes from image files chosen on this computer, decodes them locally and puts their text into the field, one share or record per line. A refusal, such as a file that holds no QR code, is shown in the panel's result area.

<a id="deriver-recovery-restored-phrase"></a>

#### Restored phrase

Decode shows the restored BIP39 phrase concealed, with "Show phrase", Copy and "Use in Generate & Derive"; the last puts the phrase into Generate & Derive, where its addresses can be checked. While the phrase is shown, a Seed Diagnostic under it gives its fingerprint for comparison with the original wallet. Fingerprints can be shown openly. They do not reveal the phrase. If a Seed Envelope stored a BIP39 passphrase, it appears below with its own Show and Copy.

<a id="feature-wallet-matcher"></a>

### Wallet Matcher / Derivation Discovery

**What it does.** The Wallet Matcher finds which of several candidate BIP39 phrases, with their passphrases, produced an address you know, and on which path. It reports the phrase's line number, the coin's wallet structure (the name of the derivation profile, as the derivation tabs name it), the account, the branch, the index and the complete [derivation path](#concept-derivation-path). Typical cases: a box of old paper backups and one known receiving address, or a wallet that shows no funds because it uses a different path.

**How it works.** For each phrase line the page makes the seed of that phrase and its passphrase (and, for Cardano's Icarus variants, their own CIP-3 root), then derives the receive addresses of every compatible path of the selected coin over the account and index ranges, and, when asked, the change addresses too. Each derived address is compared with every known address. The search runs in workers in this page; no address or phrase leaves it. Limits from the code: at most 100 phrases (65,536 characters), 1,000 known addresses of up to 512 characters each, 21 accounts per run and 5,000 indices per branch.

**Risks.** All candidate phrases are typed into one page, so a compromised computer would see them all. A phrase whose wallet used an account or index outside the ranges is reported as "no match", not as wrong. Use it offline and widen the ranges step by step. The Matcher does not guess unknown passphrases: each one must be typed on its phrase's line.

**When not to use it.** To find a wallet from public keys or with balance lookups, use the Discovery Scanner; to find an identity from its Identity ID or DPNS name, use the Scanner's proof-verified search.

<a id="deriver-matcher-show-lists"></a>

#### Show lists

Shows or hides both secret lists, the recovery phrases and the passphrases, with one button labelled "Show lists" or "Hide lists". They start concealed because together they hold every candidate wallet secret. The known-address list is never concealed: it holds public addresses only.

<a id="deriver-matcher-phrases"></a>

#### BIP39 recovery phrases (Matcher)

The candidate phrases, one complete English BIP39 phrase per numbered line, at most 100 phrases. Each phrase is checked when its seed is made, so a wrong word or checksum is reported for its line during the search. When a phrase of Generate & Derive is linked here, it replaces the list and its passphrase is used with it.

<a id="deriver-matcher-passphrases"></a>

#### Matching BIP39 passphrases

The optional BIP39 passphrase of each phrase, on the same numbered line as its phrase: line 3 here belongs to phrase 3. Leave a line empty for a phrase without a passphrase. A passphrase on a line with no phrase is refused. To try two passphrases for one phrase, enter the phrase twice and give each line one of them.

<a id="deriver-matcher-addresses"></a>

#### Known payment address

The addresses to look for, one per numbered line, at most 1,000. Each is recognised by its form for the selected coin and network. In builds with Dash this field also takes the 40-character HASH160 of a Dash Identity's MASTER authentication public key. A Zcash unified address is split into its receivers, each searched on its own; Cardano base, enterprise and stake addresses are matched with the keys of their role.

<a id="deriver-matcher-coin"></a>

#### Coin (Matcher)

The coin whose wallet structures are searched. The search covers every compatible path of that coin, such as Bitcoin's Legacy, Nested SegWit, Native SegWit and Taproot accounts, or Dash Core, CoinJoin, Identity funding and Platform. The Dash Community Edition searches Dash only. "Search every supported coin and derivation profile" replaces this choice.

<a id="deriver-matcher-network"></a>

#### Network (Matcher)

Mainnet or Testnet. The network decides the address prefixes and, for most coins, the coin type in the path (usually `1'` on testnet), so a testnet address is never found on mainnet paths and the other way round. Choose the network of the known addresses.

<a id="deriver-matcher-account-start"></a>

#### Account start

The first account number searched, from 0 to 2,147,483,647. Most wallets use account 0 only; a wallet with several accounts numbers them 0, 1, 2 and so on. Together with Account finish it gives an inclusive range of at most 21 accounts per run.

<a id="deriver-matcher-account-end"></a>

#### Account finish

The last account number searched, inclusive; it must not be smaller than Account start, and at most 20 above it (21 accounts). Every account in the range multiplies the work by the number of paths and indices, so start with account 0 and widen only when nothing matches.

<a id="deriver-matcher-index-start"></a>

#### Index start

The first address index searched in each branch, from 0 to 2,147,483,647. Leave it at 0 unless the wallet is known to have used many addresses, or a previous search already covered the lower indices.

<a id="deriver-matcher-index-count"></a>

#### Indices per branch

How many consecutive address indices are derived in each branch of each account, from 1 to 5,000 (default 120). A wallet that gave out many addresses may need a higher number. The search time grows with phrases × accounts × paths × branches × this number.

<a id="deriver-matcher-search-change"></a>

#### Search change addresses

Also searches the internal (change) branch of every account, where the coin has one; for Dash this includes Dash Core, CoinJoin and Platform. Turn it on when the known address could be a change address that a wallet made when it sent funds. See [receive and change addresses](#concept-receive-and-change).

<a id="deriver-matcher-force-all"></a>

#### Search every supported coin and derivation profile

Searches every coin of this build and every derivation profile it supports, receive and change branches included, over the ranges above, instead of the selected coin's paths only. Use it when you do not know which coin or wallet made the address. It is much slower than a search of one coin.

<a id="deriver-matcher-run"></a>

#### Find wallet matches

Starts the search with the current fields. Progress is shown as "Checking n/N addresses", "Preparing n/N seed phrases" and "Scanning n/N wallet structures". An edit of any field during the search stops it, so a result always belongs to the fields shown.

<a id="deriver-matcher-cancel"></a>

#### Cancel (Matcher)

Stops a running search and says "Search cancelled." A stopped search shows no result at all, so it cannot be mistaken for a completed search without matches. Start again with Find wallet matches.

<a id="deriver-matcher-status"></a>

#### Matcher status line

Says what the search is doing or how it ended: the progress counts, "n matches found.", or an error such as a phrase line with a wrong checksum or a passphrase line without a phrase. A completed search without a match says that no supplied address was found in the selected account and index ranges.

<a id="deriver-matcher-results"></a>

#### Matcher results

A table with one row per match and the columns Seed (the phrase's line number), Known target (the address, or the receiver of a unified address, that was found), Wallet structure and Path. "Copy public matches" and "Save public matches" export that table as TSV without any secret. "Show private keys" derives the private key fields of each matched path again and adds a "Matched private keys" column, which shows each match's main private key in Basic mode and every private field in Advanced (the page's one switch, above the table); "Copy private matches" and "Save private matches" then export them. For a Zcash shielded match the private fields are the account's viewing keys and Sapling spending key; no Orchard spending key is shown.

<a id="feature-multisig"></a>

### Multisig wallet

**What it does.** Builds the addresses of a shared m-of-n wallet from its cosigners and shows, for each address, the multisig script, every cosigner's child public key (and, for a cosigner given as a phrase, its child private key), and the wallet's watch-only descriptor. Its purpose is to find and check a lost multisig wallet, such as one whose coordinator software is gone.

**How it works.** Each cosigner is a BIP39 phrase with its passphrase, from which the account key is derived on the chosen cosigner path, or an account extended public key, optionally with its key origin `[fingerprint/path]`. At each index, every cosigner's account key derives its child at `branch/index`; the keys are ordered (BIP67 byte order, x-only order for Taproot `multi_a`, or as entered) and put into the script: `OP_m <keys> OP_n OP_CHECKMULTISIG`, or a Tapscript `multi_a` leaf under BIP341's unspendable internal key. For Taproot MuSig2 the sorted account keys are aggregated into one key (BIP327) whose BIP328 node derives each address. Limits: 2 to 20 cosigners, at most 15 for P2SH (520-byte redeem script), 1,000 addresses per run.

**Risks.** Having every cosigner's phrase on one page undoes what multisig protects against. Enter extended public keys for the cosigners whose phrases need not be there, keep private keys hidden and use the panel offline.

**When to use it, and when not.** Use it to recover or verify addresses and to rebuild a descriptor for a watch-only wallet. Signing a transaction needs a wallet or the PSBT tools; this panel does not sign. The Dash Community Edition offers Dash P2SH only. Standards: [BIP67](https://github.com/bitcoin/bips/blob/master/bip-0067.mediawiki), [BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki), [BIP87](https://github.com/bitcoin/bips/blob/master/bip-0087.mediawiki), [BIP386/387](https://github.com/bitcoin/bips/blob/master/bip-0387.mediawiki), [BIP327](https://github.com/bitcoin/bips/blob/master/bip-0327.mediawiki), [BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki), [BIP390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki), [DIP18](https://github.com/dashpay/dips/blob/master/dip-0018.md).

<a id="deriver-multisig-show-lists"></a>

#### Show lists (Multisig)

One button, "Show lists" or "Hide lists", shows or hides the cosigner list and the passphrase list together. Both start concealed because a cosigner line may be a complete recovery phrase. Extended public keys in the list are not secret, but they do reveal the wallet's addresses.

<a id="deriver-multisig-cosigners"></a>

#### Cosigners

One cosigner per numbered line, 2 to 20 lines: a BIP39 recovery phrase, or an account xpub or tpub, optionally written `[fingerprint/path]xpub…` as descriptors write it. A line that is neither is refused with its number. Two cosigners with the same account key are refused, because a repeated key silently lowers the real threshold.

<a id="deriver-multisig-passphrases"></a>

#### BIP39 passphrases (Multisig)

The optional BIP39 passphrase of each cosigner phrase, on the same numbered line as its cosigner. Leave the line empty for a phrase without a passphrase and for an extended public key; a passphrase beside an xpub, or on a line without a cosigner, is refused.

<a id="deriver-multisig-scheme"></a>

#### Address type (Multisig)

The coin and script form: Dash P2SH (a Core `7…` address and, from the same script hash, a Platform `dash1s…` address), Bitcoin P2WSH (`bc1q…`), P2SH-P2WSH (`3…`), legacy P2SH (`3…`), Taproot `multi_a` (`bc1p…`, script path) or Taproot MuSig2 (`bc1p…`, key path, n-of-n). The same keys give different addresses in each form, so choose the one the wallet used. MuSig2's descriptor standard, BIP390, is still a draft.

<a id="deriver-multisig-network"></a>

#### Network (Multisig)

Mainnet or Testnet. It selects the address prefixes, the extended-key versions accepted for cosigner keys (xpub or tpub) and the coin type of the cosigner paths: `1'` on testnet instead of `0'` for Bitcoin or `5'` for Dash.

<a id="deriver-multisig-required"></a>

#### Signatures required

The m of m-of-n: how many cosigners must sign to spend, from 1 to the number of cosigners. It is part of the script, so a wrong value gives different addresses. For Taproot MuSig2 it is fixed to the number of cosigners, because every participant signs the one aggregate key.

<a id="deriver-multisig-path"></a>

#### Cosigner path of the phrases

The account path on which each cosigner phrase derives its account key: Dash Core signer `m/44'/5'/account'` or Purpose48 `m/48'/5'/account'/0'`; for Bitcoin BIP48 `m/48'/0'/account'/2'` (P2WSH), `…/1'` (P2SH-P2WSH), Trezor legacy `…/0'` and Electrum legacy `m/45'/0` (P2SH), and for Taproot the proposed BIP48 `…/3'` or BIP87 `m/87'/0'/account'`. Only the paths of the chosen address type are offered. Cosigners given as extended public keys ignore it.

<a id="deriver-multisig-account"></a>

#### Account (Multisig)

The account number in the cosigner path of the phrases, from 0 to 2,147,483,647, usually 0. It applies to every cosigner given as a phrase; an extended public key already is an account key and keeps its own account.

<a id="deriver-multisig-order"></a>

#### Key order

"Sorted (BIP67, sortedmulti)" orders the child keys by their bytes, as descriptor wallets do; "As entered (createmultisig)" keeps the order of the cosigner lines, as Dash Core's and Bitcoin Core's createmultisig and addmultisigaddress do. The order changes every address. For Taproot `multi_a` sorting uses the x-only keys; MuSig2 always sorts before aggregation.

<a id="deriver-multisig-branch"></a>

#### Addresses (receive or change)

Which branch of every cosigner's account is derived: Receive (branch 0) or Change (branch 1). Each address uses the child keys at `branch/index` of all cosigners. See [receive and change addresses](#concept-receive-and-change).

<a id="deriver-multisig-start"></a>

#### Start index (Multisig)

The first address index, from 0 to 2,147,483,647. Together with the number of addresses it must end at or before index 2^31 − 1, the last non-hardened index of BIP32.

<a id="deriver-multisig-count"></a>

#### Number of addresses

How many consecutive addresses are built from the start index, from 1 to 1,000 (default 20). Each address derives one child key per cosigner, so a large count with many cosigners takes longer.

<a id="deriver-multisig-run"></a>

#### Build multisig wallet

Builds the wallet from the current fields in the derivation worker. Cosigner phrases become seeds only for this request and are wiped afterwards. An edit of any field revokes the shown result, so the addresses on screen always belong to the fields above.

<a id="deriver-multisig-status"></a>

#### Multisig status line

Shows "Building the multisig wallet…" while it works, then the wallet's title and the number of addresses, such as "Bitcoin P2WSH multisig · 2 of 3: 20 addresses.", or the reason for a refusal, such as a repeated cosigner or too many keys for P2SH. A copy that fails says so here; a copy that works is confirmed on its button.

<a id="deriver-multisig-advanced"></a>

#### Basic and Advanced (Multisig)

The page's one Basic/Advanced switch, shown above the built wallet as above every other result. Advanced adds the technical fields to each address: the multisig script in hex and the public keys in script order (or, for MuSig2, the aggregate key of the address), each cosigner's child path and, for a phrase cosigner, its raw 32-byte private key in hex once private keys are shown.

<a id="deriver-multisig-show-private-keys"></a>

#### Show private keys (Multisig)

Reveals or conceals the child private keys of cosigners given as recovery phrases, in WIF and, in advanced mode, raw hex. Cosigners given as extended public keys have no private key here. MuSig2 shows no child private key, since each participant signs with its account key in a MuSig2 session.

<a id="deriver-multisig-summary"></a>

#### Multisig summary

The wallet's facts: signatures required ("2 of 3"), the key order used, the watch-only descriptor with its checksum (such as `wsh(sortedmulti(2,…/0/*,…))#…`) and each cosigner's account key with its key origin where known. The descriptor can be imported into a watch-only wallet or the Discovery Scanner; it cannot spend.

<a id="deriver-multisig-results"></a>

#### Multisig addresses

One entry per index, titled "Address #n": the address (or addresses, for Dash both the Core and the Platform form) and, per cosigner, its child public key and the description of what it can show. Compare the first addresses with the wallet that made the multisig before trusting the rest.

<a id="deriver-multisig-notices"></a>

#### Multisig notices

Two reminders under the result: that holding every cosigner's phrase in one place undoes the protection of multisig, and either that the key order changes the address (script schemes) or that MuSig2 is n-of-n, looks like a single-key Taproot address and has a draft descriptor standard that few wallets sign with.

<a id="feature-seedqr"></a>

### SeedQR

**What it does.** Converts a BIP39 recovery phrase into the QR payload of SeedSigner's SeedQR, and back. A SeedQR lets an air-gapped signing device read a phrase from paper with its camera instead of typing it.

**How it works.** Standard SeedQR writes each word as its index in the English BIP39 list, zero-padded to four digits (`abandon` is `0000`), and joins them into one number: 48 digits for 12 words, 96 for 24, encoded in the QR's numeric mode. CompactSeedQR stores the phrase's entropy bytes without the checksum (16 bytes for 12 words, 32 for 24) in byte mode. This tool accepts every BIP39 length, 12 to 24 words; SeedSigner's [specification](https://github.com/SeedSigner/seedsigner/blob/dev/docs/seed_qr/README.md) documents only 12 and 24 words, so 15-, 18- and 21-word payloads may be refused by other readers. QR codes are drawn with error-correction level L.

**Risks.** A SeedQR is the phrase in another form: whoever scans it owns the wallet. Do not photograph it, upload it, print it on a networked printer or show it near cameras.

**When to use it, and when not.** Use it for a SeedSigner-style device or a paper backup meant to be scanned. It adds no protection, no passphrase and no splitting; for those, see SLIP-39, SSKR, Seed Envelope, Codex32 or MHFE. Only English phrases are supported.

<a id="deriver-seedqr-source"></a>

#### BIP39 recovery phrase to encode

The English BIP39 phrase to turn into a SeedQR, 12, 15, 18, 21 or 24 words, concealed until shown. Its checksum is checked before encoding. A [linked phrase](#deriver-linked-phrase) from Generate & Derive can take its place; the BIP39 passphrase is never part of a SeedQR.

<a id="deriver-seedqr-qr-form"></a>

#### QR form

"Ordinary SeedQR" makes a normal SeedQR. "Hidden in a decoy QR" keeps a Standard SeedQR as the hidden record of a MnemoCode hidden QR whose visible text is a decoy, such as a contact card. Ordinary scanners show the decoy; SeedSigner and other wallets cannot read the SeedQR from it, only this Deriver or MnemoCode's `qr-open` followed by SeedQR decoding. It is camouflage, not encryption. This choice exists only in builds with MnemoCode.

<a id="deriver-seedqr-format"></a>

#### SeedQR format

"Standard SeedQR · numeric" (four digits per word) or "CompactSeedQR · binary" (the entropy bytes). Both restore the same phrase. Standard is easier to check by eye and needs a larger QR; Compact fits a smaller QR but some readers handle raw bytes badly. Only Standard can be hidden in a decoy QR, so Compact is disabled while that form is chosen.

<a id="deriver-seedqr-decoy"></a>

#### Decoy

The visible text of a hidden SeedQR: a contact card, website, plain text, Wi-Fi network, email, phone number or location, each with its own fields. The decoy and the SeedQR must fit one QR code together (at most 2,324 bytes at version 40-M). Never put private information in the decoy; anyone who knows the public format can read the hidden record. Print the saved PNG at actual size: a QR made again from its visible text loses the hidden record.

<a id="deriver-seedqr-create"></a>

#### Create SeedQR

Makes the SeedQR of the current phrase in the chosen form and format. The new result starts concealed. For a hidden SeedQR the result also offers "Save the decoy QR as PNG", because only that exact image carries the record.

<a id="deriver-seedqr-show-payload"></a>

#### Show payload

Shows or hides the created payload (the digits, or the bytes in hexadecimal); the button reads "Show payload" or "Hide payload". The QR action works, and the code is drawn, only while the payload is visible.

<a id="deriver-seedqr-create-result"></a>

#### SeedQR result

A card titled "Standard SeedQR" or "CompactSeedQR" with the payload and a QR action that draws the code, or, for a hidden SeedQR, the decoy QR with its decoy, the hidden record and the save button. An error, such as an invalid checksum, appears here instead.

<a id="deriver-seedqr-restore-format"></a>

#### Decoded SeedQR format

How the pasted payload is read: "Standard SeedQR · numeric digits" or "CompactSeedQR · hexadecimal bytes". Importing a QR image sets it automatically: a QR holding 16 to 32 raw entropy bytes is read as Compact, digits as Standard.

<a id="deriver-seedqr-payload"></a>

#### Decoded QR payload

The SeedQR content to restore: 48, 60, 72, 84 or 96 digits for Standard, or the entropy as hexadecimal (16, 20, 24, 28 or 32 bytes) for Compact. Paste the text a QR reader gave, or use "Import QR image" to read a PNG or other image locally; a hidden SeedQR's PNG is read by its hidden record, not by the decoy.

<a id="deriver-seedqr-restore"></a>

#### Restore phrase (SeedQR)

Decodes the payload in the chosen format and checks the BIP39 checksum of the resulting words. An index above 2047, a wrong length or a bad checksum is refused. The phrase appears concealed as a [restored phrase](#deriver-recovery-restored-phrase).

<a id="deriver-seedqr-restore-result"></a>

#### SeedQR restore result

The restored phrase with Show, Copy, "Use in Generate & Derive" and its Seed Diagnostic, or the reason the payload was refused. The result is removed when the payload or format changes.

<a id="feature-mhfe"></a>

### MHFE encrypted BIP39 backup

MHFE (Memory-Hard Feistel Encryption) turns an English BIP39 seed phrase of 12, 15, 18, 21 or 24
words into a password-protected **container phrase**. The container is itself a checksum-valid
BIP39 phrase, so it can be written on the same paper or steel plate as an ordinary backup. Recovery
with the right password gives back the exact original phrase; the wallet, its addresses and any
BIP39 passphrase stay the same. MHFE is an experimental construction by this project's author and has
not been reviewed by independent cryptographers.

**How it works.** The phrase is packed into a 256-bit state, which a balanced Feistel network with
two 128-bit halves transforms in 12 rounds. Each round derives its key with Argon2id (version 1.3, 4
lanes, 256-bit output, [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106)) over 2 GiB of memory at
the default settings, with 12 passes, and a salt made from the half the round leaves unchanged, the
round number and the settings. No salt, nonce or tag is stored: the container holds only the
transformed words. Because each round depends on the one before, a recovery makes 12 memory-hard
calls one after another, and every password an attacker tries costs the same. An encryption
recovers its own result once more to check it (24 rounds), and Change password recovers, encrypts
and checks (36 rounds). The numbers are those of the
[specification's suite parameters](https://github.com/hobby-eng/mhfe-spec#suite-parameters).

**Two formats.** A 24-word container is suite `MHFE-BIP39-256-EXPERIMENTAL-3`, the default. A
container as long as a 12- to 21-word phrase is suite `MHFE-BIP39-LP-EXPERIMENTAL-4`. In a 24-word
container a shorter phrase leaves free bits, which carry a built-in check (the first `256 − ENT` bits
of SHA-256 of the entropy: 128 bits for 12 words down to 32 bits for 21 words) that confirms the
password and finds the length. A 24-word phrase fills the whole state and has no such check, and
neither has a same-length container: there a wrong password gives another valid phrase, shown as
not verified. See [24 words or the same length](#deriver-mhfe-container-length).

**Speed in this page.** The page opened as a file cannot be cross-origin isolated, so the browser
runs the four Argon2 lanes one after another on one thread ("slow mode"): a recovery takes about 4
to 7 minutes. The executable version of the tool (`Wallet_Key_Derivation_Tool_Desktop-<platform>`,
or `Dash_Community_Key_Derivation_Tool_Desktop-<platform>` in the Dash Community Edition) serves the
same page with the headers that four threads need ("fast mode", as `mhfe serve` does): about 1 to 2
minutes. A browser gives WebAssembly at most 4 GiB and the reference Argon2 code allows at most 2 GiB
in such 32-bit builds, so the page runs memory level 0 only; higher levels need the
[mhfe command-line program](https://github.com/hobby-eng/mhfe#getting-started), whose command each
tab shows (see [The mhfe command](#deriver-mhfe-command)).

**What the page does not do.** The command-line program checks free memory, uses a private terminal
screen, warns about swap and applies process protections (no core dumps, locked memory, no network,
no file writes). A web page cannot. It conceals secrets on screen instead, empties password fields as
soon as an operation starts, stores nothing and ends each worker with its memory when its operation
ends. MHFE's WebAssembly wipes each block of its memory before freeing it and its worker wipes the
secrets it was given before it replies, but the browser frees an ended worker's memory without
overwriting it, and typed or shown text lives in JavaScript strings that browser memory cannot be
guaranteed to erase. Close the tab when done.

**Operations.** Encode and Decode encrypt a phrase and recover it; Check rehearses a recovery without
showing the phrase; Change password moves a phrase into a new container; Hidden wallets shows the
wallet another password opens; Repair mends a damaged container phrase with its repair words;
Password makes a strong password; Self-test compares this page with the published vectors. MHFE
makes no seed phrases: a new one, with or without the MHFE wallet check, is drawn in Generate &
Derive (see [the MHFE wallet check](#deriver-wallet-check)).

The page embeds MHFE's 0.8.0 browser package unchanged (release
[v0.8.0](https://github.com/hobby-eng/mhfe/releases/tag/v0.8.0), checked against its signed
`SHA256SUMS`; see [the vendored package](../packages/recovery-mhfe-wasm/README.md)). Both editions
include the panel. Read the [MHFE specification](https://github.com/hobby-eng/mhfe-spec) and the
[reference implementation](https://github.com/hobby-eng/mhfe).

**⚠ Keep the original backup until a rehearsal (Check) from the container you wrote down matches
your wallet.**

<a id="deriver-mhfe-self-check-status"></a>

#### Startup check of MHFE

The first time the MHFE panel opens, the page runs the quick self-check of every class of MHFE's
browser package before any field can be used, and shows "Checking MHFE before its fields open…".
The panel stays inert while it runs. If a part gives a wrong answer, the panel stays closed for the
rest of the session and the line names the failed part. If a worker could not start, the next
opening of the panel tries again. The check uses only public test data.

<a id="deriver-mhfe-mode-notice"></a>

#### Experimental and speed notice

The notice at the top of the panel warns that MHFE is experimental and not independently reviewed,
and that a recovery needs the password, plus the PIM and memory level if they were changed. It also
names the mode the page runs in: "Slow mode" when the browser runs the four Argon2
lanes one after another (a recovery takes about 4 to 7 minutes), or "Fast mode" when all four lanes
run in parallel in the executable version of the tool (about 1 to 2 minutes). The build passport
repeats the mode.

<a id="deriver-mhfe-encode"></a>

### MHFE: Encode

Encode encrypts a BIP39 phrase into a container under a password. It asks for the container length,
the repair words, the password and its settings, then runs the encryption (12 rounds) and recovers the
new container once more (another 12 rounds) to make sure that no memory error or other fault changed
it. Write the container down while that check runs, then rehearse a recovery with the container typed
from the written copy, in [Check](#deriver-mhfe-check). The command-line equivalent is
[`mhfe encrypt`](https://github.com/hobby-eng/mhfe#mhfe-encrypt). The tab encrypts only the
mnemonic: a BIP39 passphrase of the wallet is not part of the container and stays a separate secret.

<a id="deriver-mhfe-source"></a>

#### BIP39 phrase to encrypt

The seed phrase to protect: 12, 15, 18, 21 or 24 English BIP39 words with a valid checksum. Show
reveals the words while you check them; hints below the field help with spelling. A phrase
entered in Generate & Derive can be linked here instead of typed (see
[linked phrase](#deriver-linked-phrase)). Only the mnemonic is encrypted; a BIP39 passphrase is
not included.

<a id="deriver-linked-phrase"></a>

#### Linked phrase from Generate & Derive

When a phrase is entered in Generate & Derive, the phrase fields of the recovery panels (Wallet
Matcher, SeedQR, MHFE, SLIP-39, SSKR, Seed Envelope, Codex32 and MnemoCode, as far as the build has
them) offer **Import from Generate & Derive**. The same link starts from Generate & Derive as "Use in
Recover & Back Up", beside the phrase and beside a BIP85 child phrase. The phrase is not copied into
the field: a card titled "Using …" takes the field's place and refers to the phrase held in the page.

The card's "?" explains how the link is kept. The phrase and its passphrase stay inside this offline
page; nothing is written to the operating system's clipboard and nothing is sent over the network.
The words are hidden until you press **Show phrase**, which places them in a read-only field inside
the card. The card hides them again when the source changes, when the card is replaced, or when the
window loses focus. **Enter another phrase** removes the link and brings the ordinary field back; a
change or clear of the source in Generate & Derive also ends the link and asks you to choose the
source again.

Each card also says what the panel takes from the phrase. For MHFE and MnemoCode only the mnemonic
entropy is backed up; the separate BIP39 passphrase is not included. Being linked does not make
the phrase safer than typed text: both live in the page's memory, which the browser cannot be
guaranteed to erase.

<a id="deriver-mhfe-container-length"></a>

#### Container length: 24 words or the same length

For a 12- to 21-word phrase, Encode offers two container formats. A 24-word phrase always gives a
24-word container.

| Container                    | Suite                           | Wrong password                             | Phrase length          | Miscopied word passes the BIP39 checksum |
| ---------------------------- | ------------------------------- | ------------------------------------------ | ---------------------- | ---------------------------------------- |
| 24 words (recommended)       | `MHFE-BIP39-256-EXPERIMENTAL-3` | Reported by the built-in check             | Hidden                 | About once in 256                        |
| Same length (12 to 21 words) | `MHFE-BIP39-LP-EXPERIMENTAL-4`  | Gives another valid phrase, "not verified" | Shown by the container | About once in 16 (12 words) to 128 (21)  |

**24 words.** The 12- to 21-word phrase sits in the 256-bit state together with a built-in check: the
first `256 − ENT` bits of SHA-256 of its entropy, 128 bits for 12 words, 96 for 15, 64 for 18 and
32 for 21. Recovery tries the check of each shorter length; a passing check confirms the password
and the PIM and finds the length, and the container does not reveal how long the phrase is. The check
confirms the password, not the wallet.

**Same length.** The container is exactly as long as the phrase. Its entropy is the whole Feistel
state, with no room for a check, so any password gives another valid phrase. Every recovered phrase is
shown as not verified; confirm it with a known address or with the master key fingerprint shown under
it, which is computed without a BIP39 passphrase. A word copied wrongly is also caught less often by
the BIP39 checksum, whose length grows with the phrase (4 bits for 12 words, 7 bits for 21, 8 bits
for 24, as [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) defines). The
specification's attack-cost estimates for 24-word containers do not cover same-length containers.

**When to choose which.** The 24-word container is the default and the safer choice. A same-length
container suits a plate with room for only 12 to 21 words, accepting that recovery cannot tell a
wrong password and that the length shows. More: [“24 words or the same
length”](https://github.com/hobby-eng/mhfe#24-words-or-the-same-length) in the mhfe README and
[suite 4](https://github.com/hobby-eng/mhfe-spec#suite-4-same-length-containers) in the
specification.

<a id="deriver-mhfe-repair-words"></a>

#### Repair words for the container phrase

Repair words (profile [MHFE-REPAIR-1](https://github.com/hobby-eng/mhfe-spec#optional-repair-words-mhfe-repair-1))
are extra English BIP39 words computed from a finished container and kept on a separate card. They
let the page repair words of the container phrase that cannot be read or were copied wrongly, without
the password and without any Argon2 work. The container and the card together form a shortened
Reed-Solomon codeword over GF(2^11), one symbol per BIP39 word, so each repair word repairs one
unreadable word at a known place, and two repair one wrong word at an unknown place.

| Repair words | Unreadable words repaired | Or wrong words repaired |
| ------------ | ------------------------- | ----------------------- |
| 2            | 2                         | 1                       |
| 4            | 4                         | 2                       |
| 6            | 6                         | 3                       |
| 8            | 8                         | 4                       |

Four repair words are recommended and chosen by default; Encode and Change password also offer "No
repair words". The card appears only after the container's creation check has passed, headed
`MHFE-REPAIR-1` and with numbered cells such as `1/4` to `4/4`, so that a missing card word becomes an
unreadable word at a known position.

**Risks.** Guard the card like the container phrase and keep it apart from it: together with a
damaged copy of the container it repairs that copy, and alone it still narrows the possible
containers. A repair that passes the checksum does not prove it is your container: damage beyond the
card's bound, or a card from another backup, can give a wrong checksum-valid result, so rehearse the
recovery afterwards. A new password or new settings give a new container, which needs a new card; the
old card does not fit it. More: [“mhfe repair”](https://github.com/hobby-eng/mhfe#mhfe-repair) in the
mhfe README.

<a id="deriver-mhfe-encrypt-password-kind"></a>

#### The container password: type your own, or let MHFE make one

The container password can come four ways. **Type my own** asks for it twice. **Five dice words**
makes five words from the EFF list of 7,776 words, about 64.6 bits. **Words and a check word** adds a
sixth word computed from the five, so that one mistyped or forgotten word can be repaired later.
**Sixteen random characters** gives about 93.3 bits. A made password comes from the browser's
cryptographic generator inside the MHFE worker. See [Kinds of password](#deriver-mhfe-password-kinds).

<a id="deriver-mhfe-encrypt-password"></a>

#### MHFE password and Confirm password

The password that opens the container, typed twice when you choose your own. It is ordinary text on
one line in any language; tabs, line breaks and other invisible control characters are refused,
and MHFE takes 1 to 1,024 bytes after Unicode NFKD normalisation. Letter case and spaces count, so
lowercase words with single spaces are easiest to retype years later. A strength note appears below;
MHFE rates a password below about 50 bits as weak. Four, or better five, dice words make a strong
password. The MHFE password is not the wallet's BIP39 passphrase; never use one text for both.

<a id="deriver-mhfe-made-password"></a>

#### Password made by MHFE

A password made for you is shown once, with its strength, and not stored. Write it down apart from
the container, then press **I have written it down** and type it back from the paper in "Password as
you wrote it down"; Enter alone, or **Show it once more**, shows it again. The encryption uses it only
after the typed copy matches. For a password with a check word, the last word is the check word: it
adds no strength and is just as secret. Change password uses the same steps for its new password.

<a id="deriver-mhfe-password-review"></a>

#### Repair the password with its check word?

Shown when a password typed in any MHFE tab looks like a six-word password with a check word
([MHFE-PASSWORD-CHECK-1](https://github.com/hobby-eng/mhfe-spec#optional-password-check-word-mhfe-password-check-1))
whose words do not fit together, or that has `?` in place of one forgotten word. MHFE offers the
possible repairs, and lowercase words with single spaces where that form fits, beside the password
as typed. Nothing changes until you choose an answer, because the container does not record whether
its password had a check word. A fitting check word shows that the words belong together, not that
they open this container. **Show words** reveals the choices.

<a id="deriver-mhfe-pim"></a>

#### PIM (custom pass multiplier)

The PIM multiplies the time of every encryption and every recovery, yours included, by PIM + 1. It
sets the number of Argon2id passes per round to 12 × (PIM + 1)
([Work factor](https://github.com/hobby-eng/mhfe-spec#work-factor) in the specification). "Use a
custom PIM" unticked means PIM 0, the default, which needs no note. Ticked, the field takes a whole
number from 1 to 1023.

| PIM  | Time factor | A recovery in this page, slow mode | In fast mode         |
| ---- | ----------- | ---------------------------------- | -------------------- |
| 0    | 1           | about 4 to 7 minutes               | about 1 to 2 minutes |
| 1    | 2           | about 8 to 14 minutes              | about 2 to 4 minutes |
| 1023 | 1024        | about 2 to 4 days                  | about 17 to 34 hours |

Both columns multiply the engine's own estimate of one recovery at PIM 0 (4 to 7 minutes in slow
mode, 60 to 120 seconds in fast mode) by the time factor and round down to whole units, as mhfe
does; at PIM 1023 the fast mode gives the 17 to 34 hours MHFE's README states for the native
program. The Encode tab shows the figure for the highest PIM in the mode the page runs in. An
encryption takes about twice as long as a recovery.

**Risks.** A container made with a PIM opens only with that same PIM, and nothing in the container
records it: write it down with the password. A forgotten PIM can only be found by trying the values
one by one, each a full recovery. A higher PIM multiplies an attacker's work by a fixed factor; a
stronger password usually protects more, since each extra random EFF word multiplies the number of
passwords by 7,776. Above PIM 0 the tab also shows the equivalent mhfe command, for those who would
rather spend the hours in the native program. More: [“Settings: PIM and memory
level”](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level) in the mhfe README.

<a id="deriver-mhfe-memory-level"></a>

#### Memory level

The memory of every Argon2id call. Level 0, the default, uses 2 GiB and needs no note. The memory
doubles every two levels, alternating factors of 1.5 and 4/3, up to level 21: `(2 + level mod 2) ×
2^⌊level/2⌋` GiB ([Work factor](https://github.com/hobby-eng/mhfe-spec#work-factor)). The time of
the encryption and of every recovery grows with it.

| Level | Memory | Level | Memory  | Level | Memory   |
| ----- | ------ | ----- | ------- | ----- | -------- |
| 0     | 2 GiB  | 8     | 32 GiB  | 16    | 512 GiB  |
| 1     | 3 GiB  | 9     | 48 GiB  | 17    | 768 GiB  |
| 2     | 4 GiB  | 10    | 64 GiB  | 18    | 1 TiB    |
| 3     | 6 GiB  | 11    | 96 GiB  | 19    | 1536 GiB |
| 4     | 8 GiB  | 12    | 128 GiB | 20    | 2 TiB    |
| 5     | 12 GiB | 13    | 192 GiB | 21    | 3 TiB    |
| 6     | 16 GiB | 14    | 256 GiB |       |          |
| 7     | 24 GiB | 15    | 384 GiB |       |          |

This page runs level 0 only: its buttons are off at a higher level, and the tab shows the mhfe
command that runs the chosen level natively. A container made at another level opens only at that
same level, on a computer with that much free memory, and nothing in the container records the
level: write it down with the password, and choose a level that the computer you will recover on can
provide. More: [“Settings: PIM and memory
level”](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level) in the mhfe README.

<a id="deriver-mhfe-memory-note"></a>

#### Why the page runs memory level 0 only

The note under the settings of each MHFE tab: a browser gives WebAssembly at most 4 GiB, and the
reference Argon2 code allows at most 2 GiB in such 32-bit builds, so the page runs memory level 0
only. At a higher level the tab's heavy button is off and its work refuses the level before reading
any secret, because a page that passed no level would work at level 0 and give another phrase.
The mhfe command below the settings runs the higher level.

<a id="deriver-mhfe-command"></a>

#### The mhfe command with these settings

Shown in Encode, Decode, Check, Change password and Hidden wallets once a PIM other than 0 or a
memory level above 0 is chosen. It is the command line of the native
[mhfe program](https://github.com/hobby-eng/mhfe) for the tab's settings, such as
`mhfe encrypt --pim 1 --mem 0 --new-password words --repair-words 4`, with a **Copy** button.

The command carries settings only. mhfe takes no argument for a phrase, a container, a password, a
BIP39 passphrase, an address or a fingerprint: it asks for each at its own prompts, so none of them
reaches the shell history. The command itself, with its PIM and memory level, does stay in the shell
history. The notes beside it say what mhfe asks itself, for example the container length for a short
phrase, or what to compare with when the phrase + passphrase check is chosen. Hidden wallets has no
command of its own in mhfe 0.8.0: they are part of `mhfe decrypt`. Run the command as mhfe
recommends: on a trusted, non-persistent live system started from a USB stick, with the network
disconnected.

<a id="deriver-mhfe-encrypt"></a>

#### Encrypt and Cancel

**Encrypt** starts the encryption only when pressed; the password fields are emptied as it starts.
The status line counts the rounds: 12 to encrypt, then 12 to check. **Cancel** stops the worker at
once; a container whose check did not finish is marked not verified and must not be used. The
button is off while another long operation runs and at a memory level above 0.

<a id="deriver-mhfe-encrypt-result"></a>

#### Encode result: container, check, what to keep

The container appears concealed after the first 12 rounds, marked "Not verified yet", so that writing
it down can overlap the check. Copy, its QR code and a copy from its field stay unavailable until the
check passes. Then the card shows the format (suite), what to keep (the container, its password, any
BIP39 passphrase of the wallet, the repair words, and changed settings or the word count where needed)
and the next step, followed by the repair card. Its master key fingerprint is that of the container
itself, not your wallet; Decode shows the fingerprint of the words you type, so a miscopied word is
caught before the long recovery. They do not reveal the phrase. A check that fails marks the
container WRONG; cross it out.

<a id="deriver-mhfe-decode"></a>

### MHFE: Decode

Decode turns a container back into its seed phrase with the password and the settings it was made
with, as [`mhfe decrypt`](https://github.com/hobby-eng/mhfe#mhfe-decrypt) does. The container's word
count selects the suite: 24 words for the default format, 12 to 21 words for a same-length one. For a
24-word container, the tab tries the built-in check of each shorter length; a passing check selects
the length and marks the reading verified. With no passing check, the 24-word reading is shown as not
verified, and so is every reading of a same-length container: compare them with your wallet. Every
question comes before the work, and the seed phrase is shown, so recover only on a trusted offline
computer.

<a id="deriver-mhfe-container"></a>

#### Encrypted MHFE container

The container phrase as written: 12 to 24 English BIP39 words, pasted, typed or scanned from its QR
code. Four letters of a word are enough. Type `?` for a word that cannot be read. Before any long
work, the tab shows the words in full when they differ from what was typed, the suite, and the
container's own master key fingerprint, so a miscopied word shows at once. The same field appears in
Check, Change password ("Old MHFE container") and Hidden wallets ("MHFE container, 24 words").

<a id="deriver-mhfe-marked-container"></a>

#### Words marked ? in a container

When the container field holds `?` for unreadable words, the tab offers three ways forward: **Type it
again**; **Repair it with its repair words**, which asks for the card as written (`MHFE-REPAIR-1 1/4 …`
or the words alone, `?` where needed) and repairs the phrase without the password; or **No repair
words**, which opens the search below. Repaired words are used only after you accept them.

<a id="deriver-mhfe-missing-words"></a>

#### No repair words: searching for the missing words

Without the card, MHFE tries every word that the BIP39 checksum allows in each place marked `?`, and
what you know of the wallet picks out the right candidate:

| What you know                                                 | How the candidates are tested                              | Missing words |
| ------------------------------------------------------------- | ---------------------------------------------------------- | ------------- |
| The container's own wallet: an address or fingerprint         | Compared directly, without the password or Argon2; fast    | One or two    |
| Your wallet (original seed phrase): an address or fingerprint | Each candidate recovered with your password; slow          | One           |
| The original seed phrase's BIP39 passphrase                   | The original phrase's own checks after each recovery; slow | One           |
| Nothing                                                       | The built-in check of a 12- to 21-word phrase; slow        | One           |

Eight hex digits are taken as a master key fingerprint, anything else as an address, with its coin
and optionally one derivation path. For two missing words, an address search of the container's own
wallet covers the first account's first 20 receiving and change addresses, then offers 100, 500 or
your own number. Before a slow search, the tab states the candidates and the time, each candidate a
full recovery: for one missing word, about 8 candidates in a 24-word container and about 128 in a
12-word one. **Not now** goes back to the first question; the container is typed once.

<a id="deriver-mhfe-decrypt-password"></a>

#### MHFE password (Decode)

The password the container was made with. For a password made with a check word, a forgotten word can
be typed as `?` in its place, and the check word review offers the restoration. A wrong password on
a 24-word container with a short phrase is reported by the built-in check; elsewhere it gives another
valid phrase, shown as not verified. The field is emptied as the recovery starts.

<a id="deriver-mhfe-decrypt-more-passwords"></a>

#### Add another password

Decodes the same container with several passwords in one run, as mhfe's private prompt does. Each
added password has its own field, its own check word review and its own PIM, the first password's
until changed; the memory level is 0 in the browser. All their seed phrases are shown on one screen,
each under its password as soon as it is recovered. Every other password opens a wallet of its own,
such as a hidden wallet. A stated length of 12 to 21 words takes the container's own password only.

<a id="deriver-mhfe-decrypt-source-words"></a>

#### How many words does your original seed phrase have?

"Detect automatically", the default, tries the built-in checks of 12, 15, 18 and 21 words in a
24-word container and otherwise returns the 24-word reading. Choose the length yourself for a
24-word original phrase, or when Encode told you to note it. A same-length container keeps its own
length, which is then the only answer. If several lengths pass by chance (about one container in four
billion), every candidate is shown.

<a id="deriver-mhfe-decrypt-check-passphrase"></a>

#### BIP39 passphrase of the original seed phrase, for the 16-bit check

A 24-word phrase can be drawn in Generate & Derive with the
[MHFE wallet check](#deriver-wallet-check), a 16-bit check tied to its BIP39 passphrase. The container
does not show whether a phrase was made that way, so the tab tests every 24-word reading with the
passphrase typed here, or with none. A pass makes a right password very likely, but does not show
which wallet it is; a wrong one passes about once in 65,536. A failure matters only for a phrase made
with the check. The passphrase is used for this test alone and is not kept.

<a id="deriver-mhfe-decrypt"></a>

#### Restore phrase and Cancel

**Restore phrase** starts the recovery: 12 rounds per password, each round a 2 GiB Argon2id call. The
status line shows the round, the elapsed time and, with several passwords, a line per password.
**Cancel** stops the worker at once. The button is off while another long operation runs or at a
memory level above 0.

<a id="deriver-mhfe-decrypt-result"></a>

#### Decode result

Each recovered phrase is shown concealed, with its status (verified by the built-in check, or not
verified), its master key fingerprint computed without a BIP39 passphrase, and for a 24-word reading
the outcome of the 16-bit check. They do not reveal the phrase. A button tests the 16-bit check with
another passphrase. **Done: remove the phrase from the screen** clears the phrases, as the command
line does at the end; close the page when you are done.

<a id="deriver-mhfe-check"></a>

### MHFE: Check

Check rehearses a recovery and compares the result with your wallet, without showing the phrase, as
[`mhfe check`](https://github.com/hobby-eng/mhfe#mhfe-check) does. Type the container from the copy
you wrote down, not from the screen. It takes as long as a recovery and starts only when you press
the button. The answer is **matches**, **does not match** or **not verified**. A mismatch cannot tell
which input was wrong: the container, the password, the settings, the passphrase or the reference.
Keep the address or fingerprint you compare with apart from the container.

<a id="deriver-mhfe-check-passphrase"></a>

#### BIP39 passphrase of the wallet (Check)

The wallet's own BIP39 passphrase, or empty if it has none. It is part of the wallet, not the
container password. With a passphrase, the tab compares the wallet with it first, then the wallet
without it; a match of the latter confirms the phrase only and says that the passphrase is not
confirmed. Change password takes only a reference of the wallet with its passphrase.

<a id="deriver-mhfe-check-reference"></a>

#### What should the recovered seed phrase be compared with?

Four references. **A receiving address** (recommended) checks the wallet and its passphrase. **The
master key fingerprint**, eight hex digits, is quick but only a 32-bit comparison. **The container's
built-in check** confirms the password, not the wallet, for a 12- to 21-word phrase in a 24-word
container. **The phrase + passphrase check** applies to a phrase drawn with the MHFE wallet check;
it is evidence, not proof, and the result stays not verified. The last two are for 24-word
containers only.

<a id="deriver-mhfe-check-words"></a>

#### How many words does the original seed phrase have? (built-in check)

Shown for the built-in check: the length whose check is tested, or detection of every length. A
matching length takes precedence over a different length you state. When detection finds no length,
the tab asks, during the work, for an address or the fingerprint of a 24-word original and offers
**Compare**; **It has fewer words** ends the check as not matching, since no shorter length passed.
Change password asks the length for the old container.

<a id="deriver-mhfe-address-reference"></a>

#### Which coin, receiving address, and Only one derivation path

The address reference used by Check, Change password and the missing-word search. MHFE reads the
coin from the address; forms shared by coins are searched as each (`1…` as Bitcoin and Bitcoin Cash,
`3…` as Bitcoin and Litecoin, `0x…` as Ethereum and Ethereum Classic, Ethereum covering every EVM
network). Choosing a coin narrows the search. Before the work, the tab describes the coins and the
range searched; **Only one derivation path** searches one path instead. The Dash Community Edition
offers Dash only.

<a id="deriver-mhfe-fingerprint-reference"></a>

#### Master key fingerprint, eight hex digits

The BIP32 master key fingerprint of the wallet, as eight hexadecimal digits, used in Check and Change
password. It is a quick 32-bit comparison: a wrong phrase matches about once in four billion, so an
address is the stronger reference. The fingerprint depends on the BIP39 passphrase typed with it.
Fingerprints may be noted openly; they do not reveal the phrase.

<a id="deriver-mhfe-check-run"></a>

#### Rehearse the recovery

Starts the rehearsal: 12 rounds of recovery, then the comparison. The status line shows the round and
time; **Cancel** stops the worker. The result lists the verdict, where an address was found (its
path), and the original phrase's own checks that passed, without the phrase. The password field is
emptied as the work starts. The button is off at a memory level above 0.

<a id="deriver-mhfe-rekey"></a>

### MHFE: Change password

Change password makes a new container for the same seed phrase, with a new password, new settings or
both, as [`mhfe rekey`](https://github.com/hobby-eng/mhfe#mhfe-rekey) does. It recovers the old
container, confirms the recovered phrase, encrypts it again and checks the new container: 36 rounds
in all. The new container keeps the old one's format.

**⚠ The old container still opens the wallet with the old password until every copy of it is
destroyed. Other passwords of the old container open different wallets on the new one: if you still
have funds at their addresses, keep the old container and passwords until you have moved them.**

<a id="deriver-mhfe-rekey-old"></a>

#### Old container, its words and its password

The old container (with `?` marks, repair words or the missing-word search as in Decode), the length
of the original phrase or detection, the old container password, and "The old container uses a custom
PIM" with its memory level. A built-in check at a stated 12- to 21-word length confirms the password
and settings, not the wallet.

<a id="deriver-mhfe-rekey-reference"></a>

#### How should the recovered seed phrase be confirmed?

Before encrypting again, the recovered phrase is confirmed by **a receiving address** (recommended),
**the master key fingerprint**, or **Show me the phrase**, which compares it with a written record,
not memory. The tab asks whether the wallet has a BIP39 passphrase only to make the list of what to
keep complete; MHFE stores none. The passphrase is typed before an address or fingerprint.

<a id="deriver-mhfe-rekey-new"></a>

#### New container password, PIM, memory level and repair words

The new password comes the same four ways as in Encode (your own typed twice, five dice words, words
with a check word, sixteen characters); it must differ from the old one. The new PIM and memory level
are chosen apart from the old ones, and the new container gets new repair words: the old card does
not fit it.

<a id="deriver-mhfe-rekey-run"></a>

#### Change the password, and the result

**Change the password** runs the 36 rounds; **Cancel** stops them. With "Show me the phrase", the tab
stops after the recovery and shows the phrase for comparison. The result is a new container card like
Encode's, with what to keep, the old backup's note, a fingerprint to rehearse the new container, and
its repair card.

<a id="deriver-mhfe-wallets"></a>

### MHFE: Hidden wallets

On a 24-word container, every password other than the container's own opens another valid 24-word
wallet. This tab shows the wallet each password you type opens, so that one can serve as a hidden
wallet behind the wallet you could disclose. Nothing is created or stored: the same container,
password and settings give the same wallet every time. A same-length container opens no hidden
wallets. The native equivalent is part of `mhfe decrypt`; see [“Several passwords and hidden
wallets”](https://github.com/hobby-eng/mhfe#several-passwords-and-hidden-wallets) and MHFE's
[hidden wallets and decoys](https://github.com/hobby-eng/mhfe/blob/main/docs/HOW-IT-WORKS.md#hidden-wallets-and-decoys).

**⚠ Fund a hidden wallet only from sources linked neither to you nor to the main wallet. Change
password or new settings change every hidden wallet. Run the Self-test with the published vectors on
this computer before funding one.**

<a id="deriver-mhfe-wallets-main-passphrase"></a>

#### BIP39 passphrase of the main wallet

The main wallet's BIP39 passphrase, or empty if it has none. It is not the container password. It is
asked every time a session starts and used only to refuse a hidden wallet whose phrase would pass the
main wallet's checks: the built-in check of a shorter phrase, or by chance (once in 65,536) the
16-bit wallet check with that passphrase. Such a password is refused; choose another.

<a id="deriver-mhfe-wallets-session"></a>

#### Start session and Close session

**Start session** reads the container and its settings and reserves MHFE's 2 GiB of Argon2 memory in
a worker. The memory and the passwords used stay inside the session until you close it; **Close
session** discards them, and the session closes itself after 10 minutes without use. Nothing in the
session is listed or counted, on screen or in a status line.

<a id="deriver-mhfe-wallets-password"></a>

#### Hidden wallet password and Open wallet

A password for a hidden wallet, typed twice, with its strength note and check word review. **Open
wallet** recovers the wallet it opens (12 rounds) and shows its phrase and its fingerprint computed
without a BIP39 passphrase. There is no need to write the phrase down: the container and this password
give it again. Use a separate strong password for each wallet.

<a id="deriver-mhfe-repair"></a>

### MHFE: Repair

The Repair tab has two quick parts, with no Argon2 and no password, as
[`mhfe repair`](https://github.com/hobby-eng/mhfe#mhfe-repair) and `mhfe repair-words` do. The first
repairs the words of a container phrase from its repair words; the second makes repair words for a
container you already have. Without repair words, words marked `?` are searched for in Decode, which
asks what you know of the wallet.

<a id="deriver-mhfe-repair-container"></a>

#### Repair a container phrase

Type the container phrase with `?` for each unreadable word, and the repair words as written on the
card (`MHFE-REPAIR-1 1/4 …` or the words alone, `?` where needed). **Repair the container phrase** shows
the repaired container, every change, and its own fingerprint, with **Use in Decode**. With the card
field empty and words marked, it offers **Search in Decode** instead. A repair does not confirm the
wallet: correct the written copy, then rehearse in Decode or Check.

<a id="deriver-mhfe-repair-make"></a>

#### Make repair words

Makes 2, 4, 6 or 8 repair words for a container you have, to keep on a card apart from the container
phrase; four is recommended. Type the container and press **Make repair words**. The words fit only
this container: a new password or new settings give a new container, which needs a new card. See
[repair words](#deriver-mhfe-repair-words).

<a id="deriver-mhfe-password"></a>

### MHFE: Password

The Password tab makes a strong password from the EFF list of 7,776 words or from random characters,
as [`mhfe password`](https://github.com/hobby-eng/mhfe#mhfe-password) does. The randomness comes from
the browser's cryptographic generator inside the MHFE worker, or from real dice. Nothing is stored:
write the password down and keep it apart from the container.

<a id="deriver-mhfe-password-kinds"></a>

#### Kinds of password

Three kinds of password. **Dice words** are words from the [EFF large wordlist](https://www.eff.org/dice):
each word chosen uniformly adds about 12.9 bits (log2 7,776), so five words give about 64.6 bits.
**Words and a check word** are five such words and a sixth computed from them
([MHFE-PASSWORD-CHECK-1](https://github.com/hobby-eng/mhfe-spec#optional-password-check-word-mhfe-password-check-1)):
when the six words do not fit, MHFE offers to repair one mistyped word, and `?` in place of one
forgotten word restores it. **Random characters** add about 5.8 bits each, sixteen giving about 93.3
bits; the character set leaves out letters that look alike.

Words are easier to type correctly years later. The check word adds no strength and is as secret as
the rest: knowing it leaves about 51.7 bits of the five words to guess. If you might disclose another
password of the same container, make that one with a check word too, so that their forms do not tell
them apart. MHFE rates a password below about 50 bits as weak, slightly less than four dice words.
More: [“a check word”](https://github.com/hobby-eng/mhfe#a-check-word) in the mhfe README.

<a id="deriver-mhfe-password-count"></a>

#### Number of words or characters

How long the password is: 1 to 32 words (5 by default) or 1 to 64 characters (16 by default), as
MHFE's password module allows. A password with a check word always has five words and its check word,
so the field is hidden for it. A count that MHFE rates as weak gives a warning with the bits.

<a id="deriver-mhfe-password-dice"></a>

#### Roll real dice

Ticked, the page uses dice instead of the computer's randomness: for each word, roll five six-sided
dice and type the five numbers from 1 to 6 (such as `41356`), the groups separated by spaces. Five
rolls give one of the 7,776 lines of the EFF list. The computer's generator is then not used at all.
Dice make words only, not random characters.

<a id="deriver-mhfe-password-make"></a>

#### Make a password

Makes the password of the kind and count chosen and shows it with its estimated strength, concealed
until shown. For a password with a check word, the last word is the check word. Each press replaces
the previous password; nothing is stored or sent. Write it down apart from the container before you
use it.

<a id="deriver-mhfe-selftest"></a>

### MHFE: Self-test

The Self-test compares every part of MHFE in this browser with its known answers, as
[`mhfe self-test`](https://github.com/hobby-eng/mhfe#mhfe-self-test) does: the hashes, Argon2id at 1,
64 and 256 MiB with both Argon2 builds, the formats, passwords, word lists, repair words, check words,
wallet keys and addresses, hidden wallets, rekey, the rehearsal check and the random generator. It
takes a few seconds and up to 256 MiB, uses no secret, and runs only when you press the button. Parts
a web page cannot check, such as locked memory and core dumps, are listed as not available. Passing
tests do not establish cryptographic security.

<a id="deriver-mhfe-selftest-vectors"></a>

#### Also run the published vectors

Adds the published vectors at full cost: the suite 3 vector `zero-12` is encrypted and the suite 4
vector `same-length-zero-12` recovered with real 2 GiB Argon2id, about three minutes in fast mode and
about eight in slow mode. They can find a fault that appears only at the real memory size, and the
report names the first round where the computation differed. Run them before funding a hidden wallet.

<a id="deriver-mhfe-selftest-run"></a>

#### Run MHFE self-test

Starts the self-test and shows a table of every part with its outcome: passed, a warning, not
available in a browser, or FAILED. **Cancel** stops it. If any part fails, do not use this browser or
computer for a real phrase: verify the download, try another computer and report the failure. The
page's full self-test runs the same full check, without the published vectors.

<a id="feature-slip39"></a>

### SLIP-39 shares

**What it does.** Splits the entropy of a BIP39 phrase into SLIP-39 mnemonic shares with a threshold: in a 2-of-3 set any two shares restore the phrase and one share alone gives nothing. Each share is a list of words from SLIP-39's own 1,024-word list, with metadata and a checksum.

**How it works.** The phrase's entropy (16 to 32 bytes) is the SLIP-39 master secret. It is encrypted with the optional SLIP-39 passphrase by a four-round Feistel network whose round function is PBKDF2-HMAC-SHA256; the page uses iteration exponent 1, so 20,000 iterations in all (5,000 per round). The result is split with Shamir's secret sharing over GF(256) into one group with your threshold and count, at most 16 shares. Each share carries a random 15-bit identifier, the iteration exponent, the extendable flag, its index and the thresholds, protected by a 3-word RS1024 checksum. Restore runs in a worker; shares that ask for more work than the default (a higher iteration exponent) need a second confirmation. The code is a port of [Trezor's python-shamir-mnemonic](https://github.com/trezor/python-shamir-mnemonic) checked against its official vectors; the standard is [SLIP-0039](https://github.com/satoshilabs/slips/blob/master/slip-0039.md).

**Risks.** This panel splits BIP39 entropy and restores a BIP39 phrase, while a Trezor uses the SLIP-39 master secret directly as its seed, so the same shares open different wallets: shares made here open a different wallet on a Trezor, and shares made on a Trezor restore here to a valid phrase that does not open the Trezor wallet. Restore this panel's shares with this tool and use the phrase; [SLIP-39 shares](#method-slip39) explains the difference. A wrong or missing SLIP-39 passphrase restores a different, valid-looking phrase without an error.

**When to use it, and when not.** Use it for a threshold backup of a BIP39 phrase on paper. The BIP39 passphrase is not included. For several groups, use SSKR or MnemoCode; to back up a wallet created natively in SLIP-39 (Trezor), use that wallet's own tools.

<a id="deriver-slip39-source"></a>

#### BIP39 recovery phrase to back up

The English BIP39 phrase whose entropy is split, 12 to 24 words, concealed until shown. A [linked phrase](#deriver-linked-phrase) can take its place. Only the entropy is stored; the BIP39 passphrase of the wallet is not part of the shares and must be kept separately.

<a id="deriver-slip39-threshold"></a>

#### Shares required (SLIP-39)

The threshold: how many shares restore the phrase, from 1 to 16 (default 2). A threshold of 1 is allowed only with exactly one share, as SLIP-39 requires; for copies of a single share, make one share and copy it.

<a id="deriver-slip39-count"></a>

#### Shares created (SLIP-39)

How many shares are made, from the threshold up to 16 (default 3). Any set of threshold-many shares restores the phrase; fewer reveal nothing about it beyond the metadata. Keep the shares in different places.

<a id="deriver-slip39-create-passphrase"></a>

#### SLIP-39 passphrase (Encode)

An optional passphrase that encrypts the master secret before it is split; printable ASCII only (code points 32 to 126). It is unrelated to the BIP39 passphrase. Without it, restoring gives a different phrase without any warning, so record it as carefully as the shares.

<a id="deriver-slip39-format"></a>

#### SLIP-39 format

"Current SLIP-39 · extendable" (recommended) sets the extendable flag: the share identifier is not mixed into the encryption, so new share sets of the same secret and passphrase can be made later. "Legacy SLIP-39 · non-extendable" is the original form for older software that cannot read the flag. Both restore here.

<a id="deriver-slip39-create"></a>

#### Create shares (SLIP-39)

Splits the phrase with the current fields and shows the shares concealed, with the line "t-of-n SLIP-39 shares created. Store the shares separately." Each run draws new random values, so two runs give different, incompatible share sets: never mix shares from two runs.

<a id="deriver-slip39-show-shares"></a>

#### Show shares (SLIP-39)

Shows the created shares or hides them again ("Show shares" or "Hide shares"). Copy and QR work only while the shares are visible. Reveal them only when nobody else can see the screen.

<a id="deriver-slip39-create-result"></a>

#### SLIP-39 shares result

One [card](#deriver-recovery-share-cards) per share, "Share 1", "Share 2" and so on, each a line of SLIP-39 words (20 words for 16 bytes of entropy, 33 for 32 bytes), with Copy and QR, and "Copy all" below. An error, such as a threshold above the count, appears here instead.

<a id="deriver-slip39-shares"></a>

#### SLIP-39 shares (Decode)

The shares to restore, one complete share per line, in any order. Shares of several groups are accepted. "Import QR images" reads shares from QR images. Shares from different sets (another identifier) are refused.

The tab turns the restored secret into a BIP39 phrase. A Trezor and other SLIP-39 wallets use the same secret directly as the wallet seed, so the two open different wallets from one set of shares: shares made on a Trezor give a valid phrase here that does not open the Trezor wallet, and the page warns of this above the passphrase.

<a id="deriver-slip39-restore-passphrase"></a>

#### SLIP-39 passphrase (Decode)

The SLIP-39 passphrase used when the shares were made, printable ASCII only; leave it empty if none was used. SLIP-39 cannot detect a wrong passphrase; it simply restores another valid phrase. Compare the result's fingerprint with your wallet.

<a id="deriver-slip39-restore"></a>

#### Restore phrase (SLIP-39)

Checks the shares and, if they request more PBKDF2 work than a default backup, shows the number of hash iterations and turns into "Restore anyway". The restore then runs in a cancellable worker. A share digest of 4 bytes catches a wrong combination of shares; a wrong passphrase is not caught.

<a id="deriver-slip39-restore-cancel"></a>

#### Cancel (SLIP-39)

Appears while a restore runs and stops it, terminating its worker. Nothing is restored. It also frees the long-operation slot so that other long operations can start.

<a id="deriver-slip39-restore-result"></a>

#### SLIP-39 restore result

The [restored phrase](#deriver-recovery-restored-phrase) with Show, Copy, "Use in Generate & Derive" and its Seed Diagnostic, or the progress line "Restoring SLIP-39 shares…", the cost warning, or the reason the shares were refused.

<a id="feature-sskr"></a>

### Shamir shares (SSKR)

**What it does.** Splits the entropy of a BIP39 phrase into Blockchain Commons SSKR shares (Sharded Secret Key Reconstruction), in one or more groups: a threshold of shares inside each group and a threshold of groups across them. Example: groups required 2, with group 1 "2 of 3" for family and group 2 "3 of 5" for friends.

**How it works.** MnemoCode's WebAssembly makes and reads the shares with Blockchain Commons [bc-sskr-rust](https://github.com/BlockchainCommons/bc-sskr-rust); the randomness comes from the browser's `crypto.getRandomValues`. Limits from the code: 1 to 16 groups, 1 to 16 shares per group, a member threshold of 1 only for a group of one share. Each share holds a 16-bit identifier shared by the whole set, the group and member thresholds and indexes, and its part of the secret. Encode writes it as Compact UR (`ur:sskr/…`) or full Bytewords; Decode reads both and any other form MnemoCode writes, mixed. The format is specified in [BCR-2020-011](https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md).

**Risks.** SSKR splits a secret; it does not encrypt it. Any quorum of shares gives the phrase, and each share shows the set's thresholds. The BIP39 passphrase is not included: to protect it together with the entropy, use Seed Envelope with an SSKR permit.

**When to use it, and when not.** Use it for a multi-group backup or for interoperability with Blockchain Commons tools. It is not compatible with SLIP-39 shares.

<a id="deriver-sskr-source"></a>

#### BIP39 recovery phrase (SSKR)

The English BIP39 phrase whose entropy is split, concealed until shown. A [linked phrase](#deriver-linked-phrase) can take its place. Only the entropy goes into the shares; the wallet's BIP39 passphrase must be kept separately.

<a id="deriver-sskr-encoding"></a>

#### Share encoding

"Compact UR · best for QR" writes each share as a `ur:sskr/…` string, short and suited to a QR code. "Bytewords · full words" writes the same share data as four-letter Bytewords, easier to copy by hand. Both carry the same standard SSKR share, and Decode reads either.

<a id="deriver-sskr-group-threshold"></a>

#### Groups required

How many completed groups restore the secret, from 1 to the number of groups (at most 16). With 1, any one completed group is enough; with the number of groups, every group must be completed. A group is completed when its own "Shares required" are met.

<a id="deriver-sskr-groups"></a>

#### Share groups

A table with one row per group: "Shares required" (the member threshold) and "Shares created" (the member count), each from 1 to 16, and a Remove button. "Add group" adds a 2-of-3 group, up to 16 groups. A group with a threshold of 1 must have exactly one share. The default is one 2-of-3 group.

<a id="deriver-threshold-groups"></a>

#### How SSKR groups work

SSKR has two levels of thresholds. Each group is a separate set of shares with its own "Shares required" out of "Shares created". A group counts as completed when that many of its own shares are present. Then the secret is restored when the number of completed groups reaches "Groups required" (in Seed Envelope: "SSKR groups required"). Shares from different groups cannot be combined to fill one group's threshold. With Groups required set to 1, any one completed group can restore the secret. A group needs at least 2 of its shares unless it has only one. In Seed Envelope the groups protect the envelope's content key, so the records restore the envelope rather than the phrase directly. The editor is shared by the SSKR panel and Seed Envelope (`installThresholdGroupEditor` in `apps/key-derivation/src/ui/recovery-workspace-shared.ts`).

<a id="deriver-sskr-create"></a>

#### Create shares (SSKR)

Checks the groups and splits the phrase into shares, group by group, in the chosen encoding. Each run uses new random values, so shares of two runs do not combine. The shares appear concealed as [cards](#deriver-recovery-share-cards).

<a id="deriver-sskr-show-shares"></a>

#### Show shares (SSKR)

The same control as in SLIP-39: "Show shares" reveals the created shares and enables Copy and QR, "Hide shares" conceals them. A Compact UR share fits a QR code well. Reveal shares only where nobody can watch.

<a id="deriver-sskr-create-result"></a>

#### SSKR shares result

One card per share, numbered across all groups, with Copy, QR and "Copy all". An error appears here instead, for example a group threshold above the number of groups or a group threshold of 1 with more than one share.

<a id="deriver-sskr-shares"></a>

#### SSKR shares (Decode)

The shares to restore, one per line, in Compact UR, Bytewords or any other form MnemoCode writes, mixed. "Import QR images" reads `ur:sskr` QR codes. The input is limited to MnemoCode's input size; the largest possible set, 16 groups of 16 shares in Bytewords, is 58,879 characters.

<a id="deriver-sskr-restore"></a>

#### Restore phrase (SSKR)

Combines the shares in MnemoCode's WebAssembly and shows the restored phrase. If not every share confirms the phrase, or no digest does, MnemoCode's warning appears under it. Too few shares, shares of different sets or damaged shares are refused with MnemoCode's reason.

<a id="deriver-sskr-restore-result"></a>

#### SSKR restore result

The [restored phrase](#deriver-recovery-restored-phrase) with Show, Copy, "Use in Generate & Derive" and its Seed Diagnostic, possibly followed by MnemoCode's warning, or the reason the shares were refused.

<a id="feature-gordian-envelope"></a>

### Gordian Seed Envelope

**What it does.** Stores the entropy of a BIP39 phrase in a typed Gordian Envelope (the Blockchain Commons Seed Envelope profile), optionally with a name and a note, and encrypts it so that any of several permits can open it: a password, one or more recipient private keys, or a quorum of SSKR shares. It can also store the BIP39 passphrase inside the encrypted content.

**How it works.** The envelope is deterministic CBOR in UR transport (`ur:envelope/…`). With any protection, a random content key encrypts the seed; each permit then wraps that key. A password permit derives its key with Argon2id using the Blockchain Commons default parameters: 19 MiB memory, 2 iterations, 1 lane, a random salt per permit and a 32-byte key. A recipient permit uses X25519 key agreement with the recipient's public key. An SSKR permit splits the content key into SSKR groups and writes one envelope record per share. The code is Blockchain Commons [bc-envelope-rust](https://github.com/BlockchainCommons/bc-envelope-rust) and [bc-components-rust](https://github.com/BlockchainCommons/bc-components-rust), compiled to WebAssembly. The format is the [Gordian Envelope Internet-Draft](https://datatracker.ietf.org/doc/draft-mcnally-envelope/).

**Risks.** Argon2id at 19 MiB and 2 iterations is a modest cost, kept for compatibility with other envelope readers: the container password must itself be long and random. Anyone who satisfies any one permit obtains the content, the stored BIP39 passphrase included. An envelope without any permit is not encrypted.

**When to use it, and when not.** Use it to keep entropy and BIP39 passphrase together under strong access control, or to exchange seeds with Blockchain Commons tools. The BIP39 passphrase assertion (`ckd-bip39-passphrase`) is this tool's own and is not read by ordinary wallet software.

<a id="deriver-envelope-source"></a>

#### BIP39 recovery phrase (Seed Envelope)

The English BIP39 phrase whose entropy goes into the envelope: 16, 20, 24, 28 or 32 bytes, so 12 to 24 words. It is concealed until shown, and a [linked phrase](#deriver-linked-phrase) with its passphrase can take its place.

<a id="deriver-envelope-name"></a>

#### Name (Seed Envelope)

An optional name stored as the envelope's `name` assertion, such as "Savings 2026". It is inside the encrypted content when a permit is used, and in the clear otherwise. Leading and trailing spaces are dropped, and an empty name adds nothing.

<a id="deriver-envelope-note"></a>

#### Note (Seed Envelope)

An optional note stored as the envelope's `note` assertion, for example where the other parts are kept. Like the name it is encrypted together with the seed when the envelope has a permit, and readable by anyone otherwise. Never write the passphrase here.

<a id="deriver-envelope-password"></a>

#### Container password

An optional password that adds a password permit. Its key is derived with Argon2id (19 MiB, 2 iterations, 1 lane, random salt). Because those parameters are fixed for compatibility, a short or guessable password can be found by trying many passwords offline; use a long random one.

<a id="deriver-envelope-public-keys"></a>

#### Recipient public keys

Optional X25519 recipient public keys, one `ur:` key per line; each adds a recipient permit that the matching private key opens. Keys that would not give a contributory X25519 agreement, such as low-order points, are refused. "Derive recipient key pair" below can fill in a key.

<a id="deriver-envelope-group-threshold"></a>

#### SSKR groups required

How many completed SSKR permit groups open the envelope, from 1 to 16. It is used only when at least one permit group is defined below; see [How SSKR groups work](#deriver-threshold-groups).

<a id="deriver-envelope-sskr-groups"></a>

#### SSKR permit groups

Optional groups for an SSKR permit, each with "Shares required" and "Shares created" (1 to 16) and Remove; "Add group" adds a 2-of-3 group, up to 16. With groups the result is one envelope record per share; any quorum of records, without password or key, opens the envelope.

<a id="deriver-envelope-recipient-section"></a>

#### Derive recipient key pair (section)

A folded section that derives an X25519 recipient key pair from a BIP39 wallet, using the complete 64-byte BIP39 seed and the Blockchain Commons `PrivateKeyBase` derivation. A key derived from the wallet being protected is convenient access control, not an independent backup: losing that wallet loses the key too.

<a id="deriver-envelope-recipient-source"></a>

#### Key source

"Current or linked wallet" derives the key pair from the phrase above (or the linked phrase) with the BIP39 passphrase field below it. "Manually entered BIP39 phrase" derives it from another wallet whose phrase and passphrase are typed in this section, for example the wallet of the person who will open the envelope.

<a id="deriver-envelope-bip39-passphrase"></a>

#### BIP39 passphrase (recipient key)

The BIP39 passphrase of the current wallet, used only to derive the recipient key pair; a linked phrase brings its own. The key depends on the 64-byte seed, so a different passphrase gives a different key pair. It is not stored in the envelope.

<a id="deriver-envelope-recipient-mnemonic"></a>

#### BIP39 recovery phrase (manual recipient)

The phrase of another wallet from which the recipient key pair is derived, concealed until shown with its Show button. It is used only for this derivation and is not stored in the envelope.

<a id="deriver-envelope-recipient-manual-passphrase"></a>

#### BIP39 passphrase (manual recipient)

The BIP39 passphrase that goes with the manually entered recipient phrase; leave it empty if that wallet has none. Together with the phrase it forms the 64-byte seed from which the X25519 key pair is derived.

<a id="deriver-envelope-derive-recipient"></a>

#### Derive recipient key pair

Derives the X25519 private and public key from the chosen source and adds the public key to "Recipient public keys" if it is not already there. The pair is shown concealed. Only a change of key source, phrase or passphrase derives it again; edits of the name, note or groups leave it on screen.

<a id="deriver-envelope-show-recipient-keys"></a>

#### Show keys (recipient)

Shows or hides the derived recipient key pair ("Show keys" or "Hide keys"); Copy and QR work only while it is visible. The private key opens every envelope made for this recipient.

<a id="deriver-envelope-recipient-result"></a>

#### Recipient key pair

Two cards, "Recipient private key" and "Recipient public key", each a UR string with Copy and QR. Keep the private key as secret as a recovery phrase; the public key can be given to whoever makes envelopes for you.

<a id="deriver-envelope-include-passphrase"></a>

#### Include the BIP39 passphrase in encrypted content

Stores the wallet's BIP39 passphrase as an extra assertion inside the encrypted content, so the envelope restores both recovery factors. It requires at least one permit (password, recipient or SSKR). Anyone who satisfies any permit obtains both the phrase and the passphrase.

<a id="deriver-envelope-included-passphrase"></a>

#### BIP39 passphrase to protect

The BIP39 passphrase stored inside the envelope when the option above is ticked. A linked phrase brings its own passphrase instead, and this field is not used. Check it with care: the envelope stores exactly what is typed.

<a id="deriver-envelope-create"></a>

#### Create envelope

Builds the envelope from the current fields. Without any permit it is a plain, unencrypted Seed Envelope. With permits the seed is encrypted once and each permit wraps the content key; with SSKR groups the result is split into share records.

<a id="deriver-envelope-show-records"></a>

#### Show records (Seed Envelope)

Shows or hides the created envelope records ("Show records" or "Hide records"), and with them the Copy and QR actions. An encrypted record is only as safe to show as its permits are strong.

<a id="deriver-envelope-create-result"></a>

#### Seed Envelope records

One card "Seed Envelope record", or one "SSKR Envelope record n" per share when SSKR groups are used, each a `ur:envelope/…` string with Copy and QR. Keep SSKR records apart as you would keep shares. An error appears here instead.

<a id="deriver-envelope-records"></a>

#### Envelope or SSKR Envelope records

The record to open, or several SSKR Envelope records, one per line. "Import QR images" reads them from QR images. The records and the private key field below are concealed together and shown with one Show button.

<a id="deriver-envelope-unlock-password"></a>

#### Password (Decode)

The container password, if the envelope is to be opened by its password permit. Leave it empty when a recipient key or SSKR records open it. A wrong password is reported as "This password does not unlock the envelope."

<a id="deriver-envelope-private-key"></a>

#### Recipient private key

The recipient's X25519 private key as a `ur:` string, if the envelope is to be opened by a recipient permit. A key that is not one of the envelope's recipients is reported as not unlocking it.

<a id="deriver-envelope-restore"></a>

#### Restore phrase (Seed Envelope)

Opens the envelope with the given records and permit and checks that its content is a seed of 16 to 32 bytes. The phrase, and a stored BIP39 passphrase if there is one, are shown concealed.

<a id="deriver-envelope-restore-result"></a>

#### Seed Envelope restore result

The [restored phrase](#deriver-recovery-restored-phrase) with its actions and Seed Diagnostic, and, when the envelope held one, the BIP39 passphrase with "Show passphrase" and Copy and the note "This passphrase was stored inside the encrypted Seed Envelope content." "Use in Generate & Derive" then brings both.

<a id="feature-codex32"></a>

### Codex32 (BIP93)

**What it does.** Writes a secret as a Codex32 string, a Bech32-style text with a strong error-correcting checksum, and can split it into Codex32 shares with a threshold from 2 to 9. Codex32 is designed so that shares can even be made and checked by hand with paper computers.

**How it works.** A Codex32 string is `ms1`, a threshold character (`0`, or `2` to `9`), a four-character identifier, a share index, the data and a checksum: 13 characters for secrets of 16 to 32 bytes, 15 for 64 bytes. [BIP93](https://github.com/bitcoin/bips/blob/master/bip-0093.mediawiki) states that the checksum detects any error of up to 8 characters and can correct up to 4 substituted characters. The secret itself is index `s`; shares use the 31 other Bech32 characters (`a c d e f g h j k l m n p q r t u v w x y z 0 2 3 4 5 6 7 8 9`). The page makes threshold − 1 random shares, then computes the shares `a`, `c`, `d` … by interpolation, so any threshold-many of them give back `s`. The code is [rust-codex32](https://github.com/apoelstra/rust-codex32) compiled to WebAssembly and checked with the BIP93 vectors.

The page can store either of two contents: BIP39 entropy (16, 20, 24, 28 or 32 bytes), which restores the words, and the 64-byte BIP32 master seed made from the phrase and its passphrase, which restores the wallet but not the words.

**Risks.** A Codex32 string does not say which content it holds; choose the same one when restoring. Other BIP93 software treats the secret as the BIP32 master seed, so it opens a "BIP39 entropy" string as a different wallet from the one the phrase opens; see [Codex32 (BIP93)](#method-codex32). One unsplit string or any threshold of shares is the whole wallet.

**When to use it, and when not.** Use it for durable hand-written backups whose errors should be correctable, or for shares to be verified by hand. It is not compatible with SLIP-39 or SSKR shares.

<a id="deriver-codex32-source"></a>

#### BIP39 recovery phrase (Codex32)

The English BIP39 phrase to back up, 12 to 24 words, concealed until shown. A [linked phrase](#deriver-linked-phrase) can take its place, with its own passphrase. Its entropy, or its seed, is what Codex32 encodes.

<a id="deriver-codex32-secret-type"></a>

#### Backup content

"BIP39 entropy · restores the recovery phrase" stores the phrase's entropy; the BIP39 passphrase is not included. "BIP32 master seed · includes the BIP39 passphrase" applies the passphrase exactly and stores the 64-byte BIP32 seed; that is a one-way conversion, since PBKDF2 cannot be reversed, so the original words and passphrase cannot be recovered from it.

<a id="deriver-codex32-passphrase"></a>

#### BIP39 passphrase (Codex32)

The BIP39 passphrase used to make the 64-byte master seed; it is case-sensitive and taken exactly as typed. The field is disabled for "BIP39 entropy", which does not include a passphrase. See [BIP39 passphrase](#deriver-bip39-passphrase).

<a id="deriver-codex32-identifier"></a>

#### Four-character identifier

A public label of four Bech32 characters (letters and digits except `b`, `i`, `o` and `1`) written into every string of the set, default `safe`. It keeps records of one set together and tells sets apart; BIP93 asks for a distinct identifier for each secret and share set you may need to tell apart. It is not secret.

<a id="deriver-codex32-threshold"></a>

#### Shares required (Codex32)

How many shares restore the secret, from 2 to 9; it is written into each share as its threshold character. Disabled when "Create one unsplit Codex32 secret" is ticked.

<a id="deriver-codex32-count"></a>

#### Shares created (Codex32)

How many shares are made, from the threshold up to 31, the number of share indices BIP93 has besides `s`. The shares are given the indices `a`, `c`, `d` and so on in that order. Disabled for an unsplit secret.

<a id="deriver-codex32-unsplit"></a>

#### One unsplit secret

"Create one unsplit Codex32 secret" writes the whole secret as one Codex32 string with threshold `0` and share index `s`, instead of shares. The string keeps the Codex32 checksum, which reveals and can correct miscopied characters, so it is a sturdier transcription of the phrase than the words alone. But nothing is split: anyone who reads the string has the wallet, exactly as with the phrase. Ticking it disables the "Shares required" and "Shares created" fields. Use it when you want Codex32's error correction for a single backup; use shares when no single place should hold the whole secret.

<a id="deriver-codex32-content-warning"></a>

#### Codex32 content warning

A box that follows the chosen content. For BIP39 entropy: "Recovery-phrase backup", restoring gives the original English words, and any BIP39 passphrase must be kept separately. For the BIP32 master seed: "One-way source conversion", the same wallet seed is restored but not the words or the passphrase.

<a id="deriver-codex32-create"></a>

#### Create records

Checks the identifier and makes either one unsplit record or the shares, and announces "One unsplit Codex32 … record created." or "t-of-n Codex32 … shares created. Store the complete shares separately." Random shares come from the browser's secure random generator, so each run gives a new, incompatible set.

<a id="deriver-codex32-show-records"></a>

#### Show records (Codex32)

Shows or hides the created records ("Show records" or "Hide records"), together with their Copy and QR actions. Write each share by hand in full: the checksum corrects a missing character only within its limits.

<a id="deriver-codex32-create-result"></a>

#### Codex32 records result

The heading line and one card per record ("Share 1" …), each an `ms1…` string with Copy and QR, and "Copy all" for several shares. For 16 to 32 bytes the strings are 48 to 74 characters long; a 64-byte seed gives 127 characters.

<a id="deriver-codex32-shares"></a>

#### Codex32 secret or shares

The records to restore, one complete `ms1…` string per line: one unsplit secret (index `s`), or at least threshold-many shares of one set. "Import QR images" reads them from QR images. Records must share identifier, threshold and length, and use different indices.

<a id="deriver-codex32-restore-type"></a>

#### Interpret decoded content as

How to show the restored bytes: as BIP39 entropy, restored into the English phrase, or as a BIP32 master seed, shown as hexadecimal. Codex32 records do not say which they hold, so choose the content type that was used when the backup was made. BIP93 software always reads the bytes as a BIP32 master seed: records made here as BIP39 entropy open another wallet there, and its records read here as BIP39 entropy give a phrase of another wallet, as the warning under this choice says.

<a id="deriver-codex32-restore"></a>

#### Restore phrase (Codex32)

Checks every record's checksum, interpolates the shares back to the secret `s` (or reads one unsplit record) and decodes the bytes. Mismatched identifiers, repeated indices, too few shares or a bad checksum are refused with a message that quotes no character of the records.

<a id="deriver-codex32-restore-result"></a>

#### Codex32 restore result

For BIP39 entropy, the [restored phrase](#deriver-recovery-restored-phrase) with its actions; for a master seed, the seed in hexadecimal with "Show seed" and Copy and the note that it is not the original BIP39 phrase. An error appears here instead.

<a id="feature-mnemocode"></a>

### MnemoCode

MnemoCode writes a BIP39 seed phrase in another form and, optionally, masks it with dates first.
This project's author wrote it, starting from ideas of Seedshift and BIP39Colors and adding
checksum-valid transformations, five reversible representations, versioned text
records, QR transfer, recovery helpers and printable recovery material. The panel runs MnemoCode's
own WebAssembly, release [0.3.0](https://github.com/hobby-eng/mnemocode), vendored byte for byte and
checked against its signed release (see [MnemoCode source](MNEMOCODE_SOURCE.md)); the page adds no
network behaviour.

**How it works.** Two choices make a backup. The [transformation mode](#deriver-mnemocode-mode)
decides whether the phrase changes: Direct writes it as it is, while MnemoCode Seedshift and the
Original Seedshift shift every word by amounts taken from dates you choose. The
[representation](#deriver-mnemocode-representation) decides how the result is written: English
words, word numbers, Unicode codes, colours as Unicode codes, or `#RRGGBB` colours. A record such as
`MNC1:<mode>:<format>:<data>`, or `MNC2:<mode>:<format>:<words>+<repair words>:<data>` with repair
words, names its mode and representation, but never the dates.

**Risks.** Representations and date shifts are obfuscation, not encryption, and the output is not
authenticated: MnemoCode output can reveal or reconstruct the wallet. A wrong date in either
Seedshift can give a different valid phrase without any error, so keep every date separately and in
exact `DD-MM-YYYY` form, and keep a fingerprint or address of the original wallet to check a
recovery.

**Tabs.** Encode makes a backup, with a check of the written copy, a QR code with the record hidden,
Shamir shares, printable cards, a cross-stitch pattern and instructions for heirs. Re-encode makes a
new backup from an old one. Decode reads a backup back. Restore combines Shamir shares. Forgotten
searches for forgotten words, codes, date digits or share elements. Word table looks up and exports
the public word mapping. Self-test checks this copy of MnemoCode.

The Shamir shares (Split, Restore, share repair) need the `sskr` feature as well; printable cards and
the sheet for heirs are the `mnemocode-cards` feature (see [printable cards](#feature-mnemocode-cards)).
Both editions include the panel; the Dash Community Edition compares wallets by fingerprint or Dash
address only. More: the [MnemoCode README](https://github.com/hobby-eng/mnemocode).

<a id="deriver-mnemocode-encode"></a>

### MnemoCode: Encode

Encode makes a backup of a seed phrase in the mode, representation and repair words chosen, and
shows the codes, the text record, the original and encoded fingerprints and, for the Original
Seedshift, the word to remember. Below the result it offers to check the written copy, to hide the
record in a QR code, to split the phrase into Shamir shares, to print cards, to make a cross-stitch
pattern and a sheet for heirs, all with the same mode and dates. See MnemoCode's
[Encode](https://github.com/hobby-eng/mnemocode#1-encode).

<a id="deriver-mnemocode-source"></a>

#### BIP39 recovery phrase to encode

The seed phrase to back up: 12, 15, 18, 21 or 24 English BIP39 words with a valid checksum, typed,
imported from a text file or a QR image, or linked from Generate & Derive (see
[linked phrase](#deriver-linked-phrase)). Show reveals it. Only the mnemonic is backed up; a separate
BIP39 passphrase is not included and must be kept on its own.

<a id="deriver-mnemocode-mode"></a>

#### Transformation mode

The mode decides whether the phrase itself changes before it is written. Its "How it works" help
changes with the mode chosen, and Encode, Re-encode and Decode each have it (Decode describes how the
mode is reversed). The texts come from MnemoCode.

| Mode                | What happens                                                   | Dates    | Result's checksum                   |
| ------------------- | -------------------------------------------------------------- | -------- | ----------------------------------- |
| Direct              | The phrase is written as it is in another representation       | None     | The phrase's own                    |
| MnemoCode Seedshift | Every word shifts by the dates; the checksum is recalculated   | Required | Valid                               |
| Original Seedshift  | Every whole word shifts, as the original Seedshift program did | Required | Valid, with a last word to remember |

**MnemoCode Seedshift.** The dates are sorted from the oldest to the newest. Their year, month and
day numbers form a repeating list of shifts, one per word. Every word moves forward in the BIP39 list
of 2,048 words by its shift; in the last word only the part that carries phrase data moves. The
checksum part of the last word is calculated again, so the result is a valid BIP39 phrase that opens a
different wallet. Decoding with the same dates moves every word back. One date is allowed for every
three words, so 4 to 8 dates for 12 to 24 words. MnemoCode's
[construction](https://github.com/hobby-eng/mnemocode/blob/main/docs/SEEDSHIFT_CONSTRUCTION.md)
gives the details.

**Original Seedshift.** The method of the original Seedshift program: every whole word, the last one
too, moves by its shift. Its result usually fails the checksum, so MnemoCode writes it with a last
word that passes the checksum and shows the original last word to remember. Decode and Restore ask for
that word: with it the phrase comes back exactly; without it, one or two phrases come back, each with
its fingerprint. Codes of the original program, whose last word fails the checksum, decode exactly
without the word.

**Direct.** Nothing is shifted and no dates are needed. Anyone who knows the representation reads the
phrase back, so Direct hides it only from a casual look; English words and word numbers are offered
only masked, since unmasked they show the seed phrase itself.

**Risks.** Wrong dates give no error: with MnemoCode Seedshift they give another valid phrase, so a
valid checksum confirms neither the dates nor the wallet. Compare a recovery with a known address or
the original fingerprint. More: [Transformation
modes](https://github.com/hobby-eng/mnemocode#transformation-modes) in the MnemoCode README.

<a id="deriver-mnemocode-representation"></a>

#### Representation

How the result is written. Its "How it works" help changes with the representation; Decode adds
**Auto-detect**, which reads a record's own header, tries any other input as every representation in
turn, and accepts it only when exactly one gives a complete phrase of 12 to 24 words (MnemoCode never
guesses).

| Number | Representation             | What is written                                                                                                       |
| ------ | -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1      | English BIP39 words        | Words of the phrase (masked in a Seedshift mode); Encode offers it only with Seedshift                                |
| 2      | BIP39 word numbers         | Each word's place in the list, 1 to 2,048 (abandon is 1, about is 4); Encode offers it only with Seedshift            |
| 3      | Mapped Unicode code points | The character at the same place in the Traditional Chinese BIP39 list, as four hex digits (abandon is `7684`), joined |
| 4      | Color Unicode code points  | The colours of representation 5, each as two four-digit codes from the Unicode Private Use Area (8 colours, 16 codes) |
| 5      | `#RRGGBB` colors           | The word numbers packed into 8, 10, 12, 14 or 16 colours for 12, 15, 18, 21 or 24 words                               |

The colour codes are the recovery data, and every one is needed: a shade that only looks similar is
not enough. For 12 and 24 words the colour packing is compatible with BIP39Colors. Representations
3, 4 and 5 can be printed as cards. The characters of representation 3 are never shown, only their
codes. These forms disguise the phrase; without Seedshift, anyone with MnemoCode reads it. More:
[Backup formats](https://github.com/hobby-eng/mnemocode#backup-formats) in the MnemoCode README.

<a id="deriver-mnemocode-repair-select"></a>

#### Add repair words? / Do the codes end with repair words?

A backup in English words, word numbers or Unicode codes, made with Direct or MnemoCode Seedshift, can
carry 3 or 6 repair words after its codes. With 3, Decode puts right one wrong code and one
unreadable, or three unreadable; with 6, up to three wrong codes, or six unreadable, without a search.
Encode asks "Add repair words?"; Decode, Re-encode and Forgotten's date search ask "Do the codes end
with repair words?" for raw codes, since the codes do not say it. An MNC2 record names them itself. The
Original Seedshift, colour forms, shares, cards and patterns take none. Repair words are as secret as
the codes. More: [Repair words](https://github.com/hobby-eng/mnemocode#repair-words).

<a id="deriver-mnemocode-show-masked-words"></a>

#### Also show the masked/decoy phrase as English words

Off by default; shown for a Seedshift mode. Ticked, Encode and Split also show the phrase after
Seedshift as English words: a valid phrase that opens a different, decoy wallet. These words still
need the same dates to give the original wallet. The choice only adds a screen display; it never adds
words to a record or a share file.

<a id="deriver-mnemocode-dates"></a>

#### Seedshift dates

The dates that shift the phrase in a Seedshift mode, in `DD-MM-YYYY` form (such as `23-09-2026`),
separated by spaces or new lines; their order does not matter, since they are sorted. Up to one date
per three words. In Encode the split, cards, pattern and sheet for heirs use the same dates. In Restore
and Forgotten, `?` marks what is forgotten: `?3-09-2026`, `15-?-2025`, `05|15-09-2026`, or `?` for a
whole date. Dates are never stored in a record or share.

<a id="deriver-mnemocode-encode-run"></a>

#### Create record and its result

**Create record** encodes the phrase. The result names the MnemoCode version, mode and
representation, and shows the codes concealed (**Show records**), each code apart, the repair words
last, with Copy and **Save record** for the text record. It shows the original fingerprint (the
wallet's, with an empty BIP39 passphrase) and the encoded fingerprint of the codes read as a phrase;
note the encoded one with the record, since Decode shows the fingerprint of typed codes. They do not
reveal the phrase. Colours come with a palette, and the Original Seedshift with its word to remember.

<a id="deriver-mnemocode-backup-check"></a>

#### Check the written backup

Appears after a record or a split. Type the codes, the record or the shares again from your paper,
not from the screen, with the dates as written, and press **Check backup**. The check says whether
they restore this seed phrase and shows nothing of it; with repair words, each code they put right is
named, a miswritten repair word too. This checks your transcription, not the wallet.

<a id="deriver-mnemocode-hidden-qr"></a>

#### QR code with the record hidden

Keeps the record just made, MNC1 or MNC2, as the hidden record of a QR code whose visible text you
choose: a contact card, a website, a plain text, a Wi-Fi network, an email, a phone number or a place.
Ordinary scanners show the visible text; the QR imports of this page and of MnemoCode read the record.
This is camouflage, not encryption: raw-byte tools can detect it. See MnemoCode's
[hidden QR records](https://github.com/hobby-eng/mnemocode/blob/main/docs/HIDDEN_QR.md).

<a id="deriver-mnemocode-split"></a>

#### Split into Shamir shares

Splits the phrase into standard [SSKR](https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md)
shares, with the mode and dates chosen above. The usual sets are 2 of 3, 2 of 4, 3 of 4, 3 of 5,
4 of 6 and 5 of 7; **Other** takes any threshold from 2 to 16 shares. Any threshold of shares
restores the phrase, here or, without Seedshift, in another SSKR tool. This part needs the `sskr`
feature as well as MnemoCode.

<a id="deriver-mnemocode-shamir-shares"></a>

#### How should each share be written? (Shamir shares)

Each share can be written as Bytewords or Compact UR (`ur:sskr/…`), the standard forms that other
SSKR tools read, or as BIP39 word numbers, Unicode codes, `#RRGGBB` colours or colours as Unicode
codes, as Encode writes a phrase; this page and MnemoCode read those back.

Fewer shares than the threshold cannot restore the phrase, but each share still shows the set
identifier, the thresholds and the length of the phrase. Any threshold of them restores it. Keep
every share private, and the shares in different places: a file or folder that holds every share
defeats the split. With Seedshift the shares hold the masked phrase, and the dates are needed too;
they are not stored in the shares, and neither is the mode. A BIP39 passphrase is never part of a
share. SSKR splits a secret; it does not encrypt it. More: [Split into
shares](https://github.com/hobby-eng/mnemocode#4-split-into-shares) in the MnemoCode README and
[the SSKR panel](#feature-sskr).

<a id="deriver-mnemocode-split-extras"></a>

#### Show the original phrase, or the complete backup, beside the shares

Two display choices, both off by default. "Also show the original wallet seed phrase before
Seedshift" shows a complete copy that needs no shares and no dates (only a separate BIP39
passphrase, if any). "Also show the complete backup in the selected representation" shows the backup
that was split, masked with Seedshift. Keep either copy apart from the shares; neither is added to a
share file.

<a id="deriver-mnemocode-split-run"></a>

#### Split, Show shares and Save as a text file

**Split** makes the shares and checks that together they restore the phrase. Each share is shown
concealed (**Show shares**), headed with its number and what it holds. **Save as a text file** saves
every share in one file, one per line: convenient for checking, but it holds the whole set, so
separate the shares before storage. The check of the written backup then takes the shares as typed.

<a id="feature-mnemocode-cards"></a>

#### Printable cards (PDF, PNG or JPEG)

The `mnemocode-cards` feature prints the codes as cards that look like design samples, drawn by
MnemoCode's own renderers. The cards show the encoded phrase in representation 3, 4 or 5 with the
mode and dates chosen above, or the shares last split or repaired, in the form they are written in.
The printed code values are the recovery data; names, companies, pictures and, on Unicode cards, the
colours are decoration. Printed sets also hold extra random codes as decoys: when typing codes from
cards, choose the word count of the phrase so that the decoys are left out.

Each file of the cards keeps the codes in its design metadata (XMP) as named colour swatches, which
Decode, Re-encode and Restore read from the file or folder without typing; a photograph or scan of a
printed sheet is not read. A QR code, ordinary or with hidden data, holds the real codes without the
mode, a header or the dates. The feature also brings [instructions for heirs](#deriver-mnemocode-heirs).

**⚠ The cards are recovery material, not Shamir shares: every real card is needed and each shows
part of the encoded phrase. Without Seedshift, anyone who knows MnemoCode reads the phrase from them.**
Print at actual size to keep the QR dimensions. More: [Cards and QR
codes](https://github.com/hobby-eng/mnemocode#cards-and-qr-codes) in the MnemoCode README. A build
without this feature has no card or heirs controls; MnemoCode's own file still holds its card module.

<a id="deriver-mnemocode-card-source"></a>

#### What should the cards show?

**The encoded phrase** prints the codes of the record above. **The shares last split or repaired**
prints one sheet per share, saved together in one PDF; split the phrase, or repair shares in
Forgotten, first. With shares, **One QR card for each share** prints each share whole as a QR code
instead of the design. This choice exists only with the `sskr` feature.

<a id="deriver-mnemocode-card-layout"></a>

#### File format, page size, orientation, template and title

The file format is a PDF document, PNG images or JPEG images. The page size is an A6, A5 or A4
collection sheet, or separate business cards of 90 × 50 mm. Orientation is landscape, portrait or
whichever fills the sheet best. The template is one of MnemoCode's 13 card designs. A collection
sheet can carry a title; left empty, it prints the invented studio name.

<a id="deriver-mnemocode-card-qr"></a>

#### QR code on the cards

Where the QR code goes, as one choice: none; an ordinary QR code only in the cards, in the cards and
as a PNG file, or only as a PNG file; or the same three with hidden data, where ordinary scanners read
the printed contact and MnemoCode reads the hidden record. The PNG file is the same QR code exactly as
a sheet prints it. The QR code holds the codes without the mode, the format or the dates.

<a id="deriver-mnemocode-card-details"></a>

#### Print my own details, and the texts around the cards

Without your own details, the cards show an invented person and company, the same for every size and
template until the phrase changes or the page reloads. Ticked, you can fill in a name, company, role,
email, phone, website and location, and the texts the design prints (studio name, slogan, subtitle,
footer, label before each code). An empty field keeps its invented value; `-` leaves the text off.

<a id="deriver-mnemocode-card-save"></a>

#### Save cards and sample cards

**Save cards** asks MnemoCode to draw the cards in the chosen file format and saves them; the status
line names the files, and a QR PNG is offered where chosen. **Save sample cards** shows the designs
with a sample phrase drawn at random for each file and masked with fixed public dates, of the chosen
length, optionally every design on sheets. Samples need no phrase of yours and are not backups.

<a id="deriver-mnemocode-stitch"></a>

#### Cross-stitch pattern (PDF)

Hides the phrase in the legend of a cross-stitch pattern made from a picture of your own (PNG, JPEG or
WebP, up to 40 MiB and 60 megapixels): an ordinary chart in DMC threads on which nothing names
MnemoCode. The legend holds the phrase masked with the Seedshift and dates above, or with Direct the
phrase itself, and does not say which. Choose the fabric (Aida 11, 14, 16 or 18, or linen 28) and the
size (a sheet from A6 to A2, or a width); a pattern is at most 800 stitches high. A flat picture of a
few colours cannot hold a phrase. **Split into Shamir shares** makes one pattern per share, 2 to 16.
**Make pattern** runs in a worker; Decode reads the legend back from the PDF or typed key. See
[SeedStitch](https://github.com/hobby-eng/mnemocode/blob/main/docs/SEEDSTITCH.md).

<a id="deriver-mnemocode-heirs"></a>

#### Instructions for heirs (PDF)

A sheet that tells heirs how to restore the backup with this page: what they need, the steps and the
basics of a wallet. It holds no secret: no codes, no dates and no fingerprint. Choose what the backup
consists of (one encoded copy, Shamir shares, a cross-stitch pattern, or patterns of shares), the
number of words, and the size: A5 (148 × 210 mm) or A6 (105 × 148 mm). Keep it apart from the backup.
Part of the `mnemocode-cards` feature; see [A guide for
heirs](https://github.com/hobby-eng/mnemocode/blob/main/docs/HEIRS.md).

<a id="deriver-mnemocode-reencode"></a>

### MnemoCode: Re-encode

Re-encode makes a new backup from an existing one without typing its seed phrase. It reads the old
backup (a record, raw codes, Shamir shares, a cross-stitch legend, or files and folders), restores the
original phrase, asks you to confirm it by recognising it or by comparing it with the wallet, and then
hands it to Encode for a new mode, dates, representation, shares or cards. The old backup remains
usable. See MnemoCode's [Re-encode](https://github.com/hobby-eng/mnemocode#2-re-encode).

<a id="deriver-mnemocode-reencode-input"></a>

#### Old record or raw representation

The old backup as text: a record, which names its own mode and representation (and an MNC2 record its
repair words), or raw codes, for which the old mode, representation, word count, repair words and
dates are chosen below. Shamir shares typed one per line are restored first with the old mode, dates
and last word, as Restore does; where they give several phrases, you choose one by its fingerprint.

<a id="deriver-mnemocode-files"></a>

#### From files or a folder

Decode, Re-encode and Restore read backups from files, as MnemoCode's Autodetect reads a folder:
several files or a whole folder. Only files ending in .pdf, .png, .jpg or .jpeg are read, at most
1,024, no deeper than 6 folders below the one picked, each up to 64 MiB. MnemoCode lists every backup
and set of shares it found, with the files, and the one chosen fills the tab; the list holds nothing
secret. **Cancel** stops between files.

<a id="deriver-mnemocode-word-count"></a>

#### How many words does the seed phrase have?

"Read every code typed", the default, reads all the codes. Choose the word count when codes typed
from printed cards end with decorative decoy codes, which belong to nothing: the count leaves them out.
A record, and the codes of a QR code or of a file other than cards, are read whole. Asked in
Re-encode, Decode and Forgotten's date search.

<a id="deriver-mnemocode-last-word"></a>

#### The last word Encode asked you to remember

Shown for the Original Seedshift in Decode, Re-encode and Restore. Encode named the last word the
shift gave; with it, the codes give the phrase back exactly. Without it, codes whose last word keeps
the checksum give one or two phrases, each with its fingerprint, and the wallet tells which is yours.
The field is concealed like the other secrets of the page.

<a id="deriver-mnemocode-reencode-read"></a>

#### Read old backup

Reads the old backup with the choices above and shows the restored phrase's original fingerprint, so
that it can be compared before anything else. Shares are restored in a worker with progress;
**Cancel** stops it. A valid checksum alone is not a confirmation: the next step asks for one.

<a id="deriver-mnemocode-reencode-confirm"></a>

#### Confirm the old phrase

Before Encode takes the phrase, confirm it: tick **I recognise this seed phrase or its fingerprint**
(the fingerprint shown uses an empty BIP39 passphrase), or open "Or compare the phrase with the
wallet" and **Check the wallet** with a fingerprint, address or key. **Continue to Encode with this
phrase** is enabled only after a confirmation, and fills Encode without showing the phrase there.

<a id="deriver-mnemocode-recognise-wallet"></a>

#### How can MnemoCode recognise the wallet?

Searches and re-encoding can give several candidate phrases; only the wallet tells which is yours.
This question appears in Re-encode, Decode's search of unreadable codes, Restore, the repair of
shares and Forgotten. Each check computes the BIP39 seed of a candidate once (PBKDF2, 2,048
iterations), so a wallet check makes a search slower than a checksum alone.

- **Fingerprint**: the wallet's own BIP32 master key fingerprint, eight hex digits such as
  `73c5da0a`. With Seedshift it is the fingerprint of the phrase before the shift, which Encode shows
  as the original fingerprint, not the encoded one: the check unmasks each candidate with the dates
  first, so the encoded fingerprint never matches. A fingerprint has 32 bits, so it is a filter, not
  proof: a wrong candidate passes about once in four billion.
- **Address**: compares the wallet itself. The address names its coin: it is read as every coin whose
  form it has, and looked for on the paths each coin's wallets use, a path two coins share once, at
  the account, branch and index given (by default the first receiving address of account 0), among as
  many addresses from there as the number says.
- **Another key of the wallet**: a master extended public key (xpub, ypub, zpub, tpub…), an account
  extended public key, a compressed public key in hex, or a WIF private key. A Bitcoin address's type
  names its path. A ypub or upub is looked for at BIP49 and a zpub or vpub at BIP84; another extended
  key, a public key or a WIF at BIP44, BIP49, BIP84 and BIP86. An account xpub is compared at its
  account.
- **It cannot**: every candidate is listed instead (or, in Restore, every phrase that fits; in share
  repair, each set that fits with its fingerprint).

An address, a public key or a WIF identifies the wallet much more firmly than a fingerprint; prefer
them. A WIF can spend the funds: it stays in this offline page and is compared in the search worker
only. The Dash Community Edition offers the fingerprint and a Dash address only. More: [Exact local
recovery checks](https://github.com/hobby-eng/mnemocode#exact-local-recovery-checks) in the MnemoCode
README, and [fingerprints](#concept-fingerprint).

<a id="deriver-mnemocode-wallet-location"></a>

#### Account, branch, index and how many addresses

Where an address, public key or WIF is looked for: the account (0 by default), the branch (0
receiving, 1 change, or another normal BIP32 branch) and the index (0 by default). "Compare with how
many addresses from this place" takes 20 by default, or the addresses left up to the final index, and
at most 1,000, so that a wallet that skipped addresses is found.

<a id="deriver-mnemocode-wallet-network"></a>

#### Network

Mainnet or Testnet, for an extended key, public key or WIF, which do not always say their network the
way an address does. Choose Testnet only for a test wallet; the default is Mainnet. The choice changes
which addresses a key is compared with, not the seed phrase or the candidates searched.

<a id="deriver-mnemocode-wallet-passphrase"></a>

#### BIP39 passphrase, if the wallet has one

The wallet's BIP39 passphrase, part of the wallet: every check of a candidate uses it, so a wallet
with a passphrase is never found without it. It is separate from the Seedshift dates. At most 256
bytes. A candidate list saved for the Discovery Scanner stores it with the candidates.

<a id="deriver-mnemocode-decode"></a>

### MnemoCode: Decode

Decode reads a backup back into its seed phrase: a record, raw codes, a QR image, a cross-stitch
legend or its PDF, or the files of printed cards, with the mode, representation and dates it was made
with. Codes marked `?` are filled by repair words or found by a search, and shares typed here go to
Restore. See MnemoCode's [Decode](https://github.com/hobby-eng/mnemocode#3-decode).

<a id="deriver-mnemocode-decode-input"></a>

#### Record or raw representation

Paste a record or raw codes, or import a local QR image. A record names its own mode and
representation, and an MNC2 record its repair words; dates are never stored in it, so enter them below
for a Seedshift record. Raw codes take the mode, representation, word count and repair words chosen
below. Type `?` for each code that cannot be read.

<a id="deriver-mnemocode-decode-input-kind"></a>

#### Share or encoded seed phrase?

Shown when marked text could be either. **Restore from shares** keeps it as the first share and opens
Restore for the others. **The encoded seed phrase** searches its codes marked `?` here. MnemoCode
cannot tell these apart from the text alone, so the page asks instead of guessing.

<a id="deriver-mnemocode-decode-run"></a>

#### Restore phrase (Decode) and its result

**Restore phrase** decodes the input. The result shows the recovered phrase concealed, its original
fingerprint for an empty BIP39 passphrase (they do not reveal the phrase), the places repair words
replaced or filled, and a warning when the result fails the BIP39 checksum. Where the first codes
already give a valid phrase, the page notes that printed cards end with decoy codes. With the Original
Seedshift and no last word, one or two phrases appear.

<a id="deriver-mnemocode-missing-codes"></a>

#### Codes that cannot be read

When codes are marked `?`, Decode offers a search: "How can MnemoCode tell the right codes?". The
**encoded fingerprint** noted with the record checks the codes before the dates are undone; the
**wallet** checks after, and then a `?` in a date is searched together with the codes; or the codes
are listed. Optional limits set when a long search asks first; **Search** and **Cancel** run it in a
worker. See [Codes that cannot be read](https://github.com/hobby-eng/mnemocode#codes-that-cannot-be-read).

<a id="deriver-mnemocode-restore"></a>

### MnemoCode: Restore

Restore combines Shamir shares made by Split, or by another SSKR tool, back into the seed phrase, and
undoes Seedshift where it was used before the split. Shares can be typed or pasted in any form,
mixed, or read from QR images, share cards, patterns, files and folders. Damaged shares can be marked
and searched together. The tab exists only with the `sskr` feature. See MnemoCode's [Restore from
shares](https://github.com/hobby-eng/mnemocode#5-restore-from-shares).

<a id="deriver-mnemocode-restore-mode"></a>

#### Was Seedshift used before it was split?

**No** for standard shares. **MnemoCode Seedshift** asks for its dates below. **Original Seedshift**
asks for its dates and the word to remember. The mode and dates are not stored in the shares, so a
Seedshift set needs both to give the original wallet; with a wrong answer the shares still combine,
into another valid phrase.

<a id="deriver-mnemocode-restore-shares"></a>

#### Shamir shares (Restore)

Type as many shares as restore the phrase, one per line, in any form: Bytewords, `ur:sskr/…`, word
numbers, Unicode codes or colours. Duplicate copies of one share do not count twice. Mark what cannot
be read with `?`: a lone `?` for a whole element, or one `?` for each digit of a colour or of a word's
Unicode code, such as `#B5?0??` or `4E?0`. Colour Unicode codes, word numbers and Bytewords take a
`?` only for a whole element. The shares together settle the marks.

Complete shares are checked as a set, and a share that does not belong is named. Marked shares are
searched together, using each share's checksum, the set's metadata and the redundancy of extra
shares; the search tries at most 2^40 (about a trillion) combinations. A search that takes up to 12
hours on this computer starts at once and can be stopped; a longer one is made only after you agree.
With many marks several sets of shares may fit: the wallet tells which is yours, and the fingerprint
of each is shown.

The help beside the field shows MnemoCode's measured repair times, for a 2-of-3 set with two shares
given, on a laptop with an Intel Core i7-1260P: for example two whole colours missing on both shares
take about 3 hours, while one missing digit of a colour is found at once. Keep every readable digit:
it reduces the work. More: [Damaged shares](https://github.com/hobby-eng/mnemocode#damaged-shares) in
the MnemoCode README.

<a id="deriver-mnemocode-candidate-list"></a>

#### Save the candidates for the Discovery Scanner

When no wallet reference is known, Restore and Forgotten can save the candidate phrases as an
encrypted list that the [Discovery Scanner](#feature-seed-discovery) checks online. Encrypt it to the
Scanner's one-time key (paste the `age1…` key the Scanner shows) or with a list passphrase of at least
12 characters (scrypt with work factor 2^18, about 256 MiB and a few seconds). Under Advanced, the
list can be saved unencrypted after a second confirmation.

**⚠ The file holds real seed phrases, and when the recovery is right, your wallet's own, with the
BIP39 passphrase if one was given. Save an unencrypted list only on this offline computer and delete
it after use.**

<a id="deriver-mnemocode-search-settings"></a>

#### Search limits

Optional limits of a MnemoCode search, as its command line takes them: the combinations tried without
asking first and, for a date search, how many candidates are shown and how often progress is
reported. Left blank, MnemoCode's own rule applies: a search asks first when it would take more than
12 hours. A smaller allowance asks sooner; the search still covers every combination.

<a id="deriver-mnemocode-restore-run"></a>

#### Restore phrase (Restore) and its result

**Restore phrase** combines the shares in a worker, with progress, elapsed time and **Cancel**. The
result shows the phrase concealed with its original fingerprint, the shares repaired where marks were
filled, and, without a wallet reference, every phrase that fits. Shares and dates that give no phrase
with a valid checksum are refused, naming the fields to check.

<a id="deriver-mnemocode-forgotten"></a>

### MnemoCode: Forgotten

Forgotten recovers what is missing, in the order of MnemoCode's recovery menu: a word of the seed
phrase, a code of the encoded phrase, a digit of a Seedshift date, or a code of a Shamir share. Each
search runs in a worker with progress and Cancel, and only the wallet can tell which candidate is
right. See
MnemoCode's [Recovery](https://github.com/hobby-eng/mnemocode#6-recovery).

<a id="deriver-mnemocode-forgotten-kind"></a>

#### What is forgotten?

**A word of the seed phrase** searches forgotten or missing words. **A code of the encoded seed
phrase** sends you to Decode (**Open Decode**), which reads codes marked `?`. **A digit of a date**
searches the Seedshift dates of codes. **A code of a Shamir share** repairs marked shares; it exists
only with the `sskr` feature.

<a id="deriver-mnemocode-forgotten-words"></a>

#### Forgotten words

Type the seed phrase with `?` for each forgotten word, `ab*` for a word that began with ab, or
`rich|rice` for one of a few words. If you do not know where a word is missing, choose "No" and type
the words you have: every place and every word is tried for the one missing word.

Every combination is tried, and only those with a valid BIP39 checksum are candidates. The checksum
leaves about 1 in 16 for 12 words and 1 in 256 for 24 words, so one forgotten word gives about 128
candidates in a 12-word phrase and about 8 in a 24-word one, and two forgotten words about 262,144.
Without the place, one missing word of 12 gives about 1,500 candidates. At most 16,777,216 (2^24)
combinations are searched; narrow the pattern, with known first letters, for a larger search.

A valid checksum narrows the list; it does not identify the wallet. Recognise the wallet by its
address, a key or its fingerprint (see [recognising the wallet](#deriver-mnemocode-recognise-wallet)),
or save the candidates for the Discovery Scanner. More: [Forgotten word
recovery](https://github.com/hobby-eng/mnemocode#forgotten-word-recovery) in the MnemoCode README.

<a id="deriver-mnemocode-forgotten-date"></a>

#### A digit of a date

Paste the record or the codes, choose the Seedshift mode, representation, word count and repair words
for raw codes, and type the dates with `?` where forgotten (`?3-09-2026`, `15-?-2025`,
`05|15-09-2026`, or `?` for a whole date). Every date search needs a wallet reference, because wrong
dates give valid phrases; no date search exceeds 2,147,483,648 attempts. See [Date recovery
helper](https://github.com/hobby-eng/mnemocode#date-recovery-helper).

<a id="deriver-mnemocode-repair-shares"></a>

#### Repairing shares

Type the shares with `?` for each unreadable code or digit, as in Restore. The shares together settle
the marked elements and come back whole, in their own form or in the form chosen under "Write the
shares as", without the seed phrase being shown. They can then be printed as cards.

With fewer shares than the threshold, each share is repaired from its own checks; a share that fits
several ways is shown in each, and none is chosen. With many marks several sets may fit: each is shown
with the fingerprint of its phrase, and the wallet tells the right one. A share whose marked element
nothing settles is left out, since written down it would be a guess. If the phrase was masked with
Seedshift before the split, choose the mode and type the dates: the wallet is checked after the dates
are undone, but the repaired shares are still the shares as written and hold the masked phrase.

A repair tries at most 2^40 combinations and asks first above 12 hours; the measured times beside the
field show how much each missing digit costs. **Repair the shares** runs it; **Cancel** stops it. More:
[Damaged shares](https://github.com/hobby-eng/mnemocode#damaged-shares) in the MnemoCode README.

<a id="deriver-mnemocode-forgotten-search"></a>

#### Search (Forgotten) and its result

**Search** runs the word or date search with the wallet question and limits above, in a worker with
progress and **Cancel**. The result lists the candidates that fit, with their fingerprints, or the
one that matches the wallet, with the dates found for a date search. Correct the written copy, then
check the wallet that comes back.

<a id="deriver-mnemocode-table"></a>

### MnemoCode: Word table

The Word table looks up the public mapping between every BIP39 word, its number from 1 to 2,048 and
the Unicode code that representation 3 writes for it, and exports dictionaries and MnemoCode's
English manual recovery guide for use offline, without MnemoCode. These files contain only public
reference material; dates and any BIP39 passphrase stay with you. See MnemoCode's [Word
lookup](https://github.com/hobby-eng/mnemocode#8-word-lookup).

<a id="deriver-mnemocode-table-lookup"></a>

#### Look up

Choose what to look up (a word such as abandon, a word number from 1 to 2,048, or a Unicode code of
four hexadecimal digits such as `5BF6`), type it and press **Look up**. The result row shows the word
number, the English word and the Unicode code. The table is public; a lookup reveals nothing of your
phrase.

<a id="deriver-mnemocode-table-export"></a>

#### Public dictionary export

**Save selected dictionary** saves the original tab-separated table (English words and Unicode codes)
or one of MnemoCode's numbered dictionaries as a text file. **Save manual recovery guide** saves the
guide, which explains dictionary numbering, date shifts, the last word and checksum, and the Original
Seedshift. **Save full recovery set (.zip)** saves all of them in one ZIP file.

<a id="deriver-mnemocode-self-test"></a>

### MnemoCode: Self-test

Checks that this copy of MnemoCode works before you trust it with a seed phrase: the word lists, the
published vectors in every form, the round trips, the dates, the candidate lists (MNCL, age and
scrypt) and the backup check, with the shares and the cards where this build has them. It uses only
public test data and runs only when you press **Run the self-test**; the result lists each part. The
page's full self-test runs MnemoCode's checks too.

<a id="feature-bip38-encrypt"></a>

### BIP38 encryption of private keys

**What it does.** Encrypts the private keys shown in the derivation results with a password, as BIP38 strings (`6P…`), so they can be printed or stored where an unencrypted key would be too exposed. It applies to Bitcoin Legacy P2PKH results and to Dash Core, legacy mobile and Dash Mobile CoinJoin results; the option is hidden for other results.

**How it works.** For each displayed row the derivation worker computes the key again and encrypts it with BIP38's non-EC-multiplied method: the password, normalised to Unicode NFC, goes through scrypt with N = 16384, r = 8, p = 8 and the first 4 bytes of the address's double SHA-256 as salt; AES-256 then encrypts the key. The result is `0x01 0x42`, a flag byte (0xE0, compressed public key), the 4-byte address hash and 32 bytes of ciphertext, in Base58Check. Keys are encrypted one by one, with a visible count. The standard is [BIP38](https://github.com/bitcoin/bips/blob/master/bip-0038.mediawiki).

**Risks.** BIP38 protects only as much as the password: scrypt slows each guess but does not stop a weak password from being found. The address hash in the string links it to its address. The tool keeps standard compressed public keys; a tool that switches to uncompressed keys in its BIP38 mode, such as Ian Coleman's BIP39 tool, shows different Legacy P2PKH addresses.

**When to use it, and when not.** Use it for paper keys or keys handed to software that imports BIP38. It does not protect the recovery phrase, which still derives every key. To decrypt, use the PSBT & Multisig Inspector's BIP38 decryption.

<a id="deriver-bip38-enable"></a>

#### Encrypt private keys using BIP38 and this password

Turns BIP38 encryption on for the current result and shows the password field. Turning it off stops a running encryption. It is offered only for result types whose addresses BIP38 describes: Bitcoin Legacy P2PKH and the Dash Core P2PKH families.

<a id="deriver-bip38-passphrase"></a>

#### BIP38 password

The password that encrypts every displayed private key. Encryption starts when you leave the field or press Enter. It is normalised to Unicode NFC before scrypt, so visually equal spellings give the same result. Use a long password: each guess costs an attacker one scrypt run, which does not save a short password.

<a id="deriver-bip38-show-passphrase"></a>

#### Show (BIP38 password)

Shows the typed BIP38 password, or hides it again, so it can be checked before encryption starts. After a typo the intended password decrypts none of the keys, so check it before writing them down.

<a id="deriver-bip38-status"></a>

#### BIP38 status line

Shows "Encrypting n of N…" while the worker encrypts the displayed rows, then "Encrypted N generated private keys. Show sensitive values to view or copy them." A change of the results or the password discards the encrypted keys and starts again.

<a id="deriver-bip38-error"></a>

#### BIP38 error line

Shows why encryption stopped: the self-test has not passed, the result type has no BIP38 encoding, the password is empty, or the worker failed. Keys already encrypted before the failure are discarded with the request.

<a id="feature-message-signing"></a>

### Message signing and verification

**What it does.** Signs a text message with the private key of one derived address, to prove control of that address, and verifies a signature for it. A pen button next to an address in the results opens the dialog "Sign or verify a message". The private key stays in the derivation worker; only the signature comes back. Verification uses public data only.

**How it works.** Each coin offers the formats its wallets use; the first is the default.

| Coin and address type                           | Formats                                                                      |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| Bitcoin Legacy P2PKH                            | BIP-322 full; compact P2PKH (BIP137)                                         |
| Bitcoin Nested SegWit / Native SegWit / Taproot | BIP-322 full · P2SH-P2WPKH / BIP-322 simple · P2WPKH / BIP-322 simple · P2TR |
| Dash Core, legacy mobile, CoinJoin              | Dash Core compact P2PKH                                                      |
| Litecoin legacy, nested, native                 | Litecoin compact (Core, BIP137)                                              |
| Dogecoin, Bitcoin Cash, Zcash t1                | compact P2PKH of each coin                                                   |
| Ethereum (every EVM network), Ethereum Classic  | `personal_sign` (EIP-191)                                                    |
| Tron                                            | `signMessageV2` (TIP-191)                                                    |
| Solana                                          | raw-bytes `signMessage`; off-chain message, solana-sdk/CLI v0                |
| Stellar                                         | SEP-53 signed message                                                        |
| NEAR                                            | NEP-413 `signMessage`                                                        |
| TON                                             | TON Connect `signData`, text or binary                                       |
| Cosmos; Injective                               | ADR-036; Injective ADR-036 or EIP-191                                        |
| Hedera                                          | `hedera_signMessage` (HIP-820), Ed25519 or ECDSA                             |
| Cardano                                         | CIP-30 `signData` (CIP-8 COSE_Sign1)                                         |

BIP-322 signatures are built with btcutil's BIP-322 code, signed in the worker and verified against the address before they are shown; full signatures start with `ful`, simple ones with `smp`. Solana's off-chain message is the version 0 that solana-sdk and the Solana CLI's `sign-offchain-message` write; the version 0 of Anza's off-chain message specification adds an application domain and the signers, and the specification recommends its version 1, so a wallet that follows the specification will not verify this signature. A message is at most 64 KiB of UTF-8 text and is signed exactly as typed. Standards: [BIP322](https://github.com/bitcoin/bips/blob/master/bip-0322.mediawiki), [BIP137](https://github.com/bitcoin/bips/blob/master/bip-0137.mediawiki), [EIP-191](https://eips.ethereum.org/EIPS/eip-191), [SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md), [NEP-413](https://github.com/near/NEPs/blob/master/neps/nep-0413.md), [CIP-30](https://cips.cardano.org/cip/CIP-0030), [CIP-8](https://cips.cardano.org/cip/CIP-0008), [HIP-820](https://hips.hedera.com/hip/hip-820).

**Risks.** A signature binds the exact message; sign only text you have read in full, since a message can be worded to look like something else. A compact Bitcoin signature is also valid for the Bitcoin Cash address of the same key. The Dash Community Edition offers the Dash compact format only.

<a id="deriver-message-signing-open"></a>

#### Sign or verify a message (row button)

The pen button beside an address in the results, labelled "Sign or verify a message with this address". It appears only for address fields whose coin and type have a signing format. It opens the dialog for that row's address and path.

<a id="deriver-message-signer-context"></a>

#### Address, Derivation path and Format

The three lines at the top of the dialog: the address that signs, its derivation path and the selected format with its standard, such as "Bitcoin BIP-322 simple · P2WPKH". Check that the address is the one the verifier expects before signing.

<a id="deriver-message-signer-format-select"></a>

#### Signature format

Shown when the address has more than one format, such as Bitcoin legacy (BIP-322 full or BIP137), Solana (raw or off-chain), TON (text or binary) or Injective (ADR-036 or EIP-191). Choose the format the verifying software expects; a signature in another format does not verify there.

<a id="deriver-message-signer-notes"></a>

#### Format notes

Notes on the selected format: which wallets or tools verify it, and what else the signature is valid for. Examples: BIP-322 is the current Bitcoin standard and BIP137 is for software without it; Litecoin Core verifies only `L…` addresses; Zcash signs transparent addresses only.

<a id="deriver-message-signer-message"></a>

#### Message

The exact text to sign or verify, up to 64 KiB of UTF-8. Spaces and line breaks are signed as entered, so the verifier must use the identical text. For TON's binary format the field takes bytes in hex, as its label then says.

<a id="deriver-message-signer-inputs"></a>

#### Format inputs

Extra fields some standards sign with the message: NEAR's Recipient, Nonce (32 random bytes, filled in) and optional Callback URL; TON's Domain and Timestamp (the current time, filled in). The verifier must use the same values. Formats without such inputs hide this area.

<a id="deriver-message-signer-sign"></a>

#### Sign message

Signs the message with the row's private key in the derivation worker and checks the signature against the address before showing it. The button reads "Signing…" while it works. The key is wiped from the worker after use, as far as JavaScript allows.

<a id="deriver-message-signer-error"></a>

#### Signing error line

Shows why signing was refused: an empty or too long message, text that is not well-formed, an input the standard refuses, a self-test that has not passed, or a signature that did not verify. The message is not repeated in the error.

<a id="deriver-message-signature-output"></a>

#### Signature

The signature in the format's form, labelled accordingly: Base64 for BIP-322 and compact signatures, 0x hex (r, s, v) for EIP-191 and TIP-191, Base58 for Solana, JSON for NEAR, TON and ADR-036, COSE hex for Cardano. Copy it together with the exact message.

<a id="deriver-message-signature-copy"></a>

#### Copy (signature)

Copies the signature to the clipboard. The signature is public data meant for the verifier, but the clipboard can be read by other programs; paste it promptly.

<a id="deriver-message-signature-verification"></a>

#### Local verification line

Under a new signature: "Verified locally against the selected address" and the format, such as "BIP-322 simple". It confirms that this page's verifier accepts the signature; check it with the software that will verify it as well.

<a id="deriver-message-verification-signature"></a>

#### Signature to verify

A signature someone gave you for this address and the message above. Compact signatures are recognised when pasted. Verification needs no private key and no network.

<a id="deriver-message-verification-verify"></a>

#### Verify signature

Checks the pasted signature of the message above for this address in the selected format, from public data alone, and shows whether it is valid. It does not prove who holds the key today, only that the key signed this message.

<a id="deriver-message-verification-result"></a>

#### Verification result

The outcome of Verify signature: "Valid for" the address and the format, or "Not valid for this address" and the format; a malformed signature is reported in the error line above it. Make sure the format is the one the signer used before concluding that a signature is invalid.

<a id="deriver-message-signer-close"></a>

#### Close (message signer)

Closes the dialog. The message, signature and verification fields are cleared when the dialog closes or another row is opened, so nothing of one address is left for the next.

<a id="deriver-release-passport"></a>

### Release passport

The "Release passport" at the end of the page says which build of the tool is running and whether its self-tests passed. Compare its version, edition, profile and fingerprint with the release you meant to download. A failed check is named in red under the grid. The full self-test's results and the licences each fold into a line of their own. The Dash Community Edition shows the same passport for its build, with Dash's coins and features and the credit of the Dash mark.

<a id="deriver-passport-self-test-status"></a>

#### Cryptographic self-test badge

The badge next to the passport title: "Cryptographic self-test running…" while the startup checks run, then passed or failed. Generation, derivation, signing and backup actions stay disabled until known public test vectors pass. If it fails, do not use this copy of the tool.

<a id="deriver-passport-version"></a>

#### Version and Release date

The release version and date of the source this page was built from. A page built from unreleased sources shows the version it would carry. Compare them with the release notes of the download.

<a id="deriver-passport-edition"></a>

#### Edition and Build profile

The edition name (Multi-Chain Wallet Tools or Dash Community Edition) and the build profile id (`multi-chain` or `dash-community`). The profile decides the coins and features a build may contain.

<a id="deriver-passport-runtime"></a>

#### Derivation runtime

Where key derivation runs: a dedicated Web Worker, a separate thread of the page that holds seeds and keys only while it works. The page's other parts receive results, not seeds.

<a id="deriver-passport-mhfe-runtime"></a>

#### MHFE fast mode

Whether MHFE runs its Argon2 lanes in parallel: "Active · n threads" in the executable version, "Inactive · 1 thread · use the executable version" in the HTML file, or "Not active · not in this build" without MHFE. See [MHFE](#feature-mhfe).

<a id="deriver-passport-coins"></a>

#### Included coins and Included features

The coins and features this build contains, or "profile default" for a standard release. A custom build lists exactly its selection, so a feature that is missing from the page is explained here.

<a id="deriver-passport-randomness"></a>

#### Randomness & seed

Where new phrases come from and how a phrase becomes a wallet seed: the randomness source (Web Crypto `getRandomValues`), the seed derivation (PBKDF2-HMAC-SHA512 with 2048 rounds), the Unicode normalization of the phrase and passphrase (the page's own NFKD tables, of the Unicode version shown) and the BIP39 English wordlist of 2048 words. The page reads each value from the code that uses it. At startup a health check draws twice from the source: the draws must differ, neither may be one byte repeated, and neither may contain 8 zero bytes in a row. It catches a missing, constant or partly filled source; it cannot prove that a source is unpredictable. If it fails, the Self-test cell says "Failed: randomness health check".

<a id="deriver-passport-key-trees"></a>

#### Key trees

The key-derivation schemes this build contains, each with its curve: BIP32 · secp256k1, SLIP-10 · Ed25519, ZIP-32 · Sapling (Jubjub), ZIP-32 · Orchard (Pallas) and CIP-1852 · BIP32-Ed25519, as far as the build's coins need them. See [Elliptic curves](#curve-overview).

<a id="deriver-passport-crypto-libraries"></a>

#### Crypto libraries

The main cryptographic libraries of the build with their versions, such as noble-curves and noble-hashes, scure-bip32 and bip39, noble-ciphers and the Orchard WebAssembly modules. The values are read from the passport's dependency list at build time, so the cell and the list agree.

<a id="deriver-passport-fingerprint"></a>

#### Source/build fingerprint

A SHA-256 over the source tree the page was built from (the build configuration, `apps`, `packages`, `test` and `tooling`), the same for both editions of one source. It is not the checksum of the HTML file; that checksum is listed in the release's `SHA256SUMS`.

<a id="deriver-passport-self-test"></a>

#### Self-test

The startup self-test's result, the number of checks and their time, such as "191 passed · 1.7 s", then the full self-test's: "Full: not run" until you run it and "Full: running…" while it runs. The startup self-test covers the randomness check, BIP39 vectors, the backup methods and the derivation worker's vectors. A failure shows the name of the check that failed instead, in red. Every check of each tool and edition is listed in [SELF_TESTS.md](SELF_TESTS.md).

<a id="deriver-passport-self-test-failure"></a>

#### Failed checks

A red line under the passport's grid that appears only when a self-test fails: "Failed:" and the name of each check that failed, such as "Failed: Solana Ledger · m/44'/501'/i'". A failure of the full self-test or of a backup method's own self-test is added here too. The page closes its controls; do not use this copy of the tool.

<a id="deriver-passport-full-self-test"></a>

#### Run the full self-test

Repeats the startup checks with the slower vectors of the features in this build, then the self-tests of its backup methods, using public test data only. The line under the button gives the summary, such as "Every check passed: 290 checks in 9.0 s", or names the check that failed. It waits while another long operation runs.

<a id="deriver-passport-full-results"></a>

#### Full self-test results

The folded line "Full self-test results (n)", which appears after the full self-test has run; after a failure it reads "(n passed, 1 failed)". It holds a table of every check with its mark, its details and its time; the check that failed is the last row, in red, and the table opens by itself on a failure.

<a id="deriver-passport-notes"></a>

#### Passport notes

The folded line "MIT licence · third-party licences". It holds the embedded dependency versions and licences, the upstream attributions, the project licence and the name of the release's checksum file, with a note that the checksum detects transfer corruption only and that build-provenance attestations link release bytes to tagged source.

<a id="deriver-theme-switch"></a>

### Colour theme switch

Three buttons in the top bar, Default, Dark and Light, set the page's colours. Nothing is stored: each time the page opens it follows the system's preference (Light when the system prefers a light appearance, Default otherwise) until a button is pressed, and the choice lasts until the page is closed. The other tools have the same switch.

<a id="scanner-overview"></a>

## Discovery Scanner

The Wallet Discovery Scanner looks for funds and past activity that belong to a wallet. You give it
a BIP39 recovery phrase, a batch of phrases or public keys; it derives the wallet's addresses and
asks public blockchain services which of them hold a balance or were used. It never signs or sends a
transaction. The result is a report of addresses, derivation paths and balances; you check it and
recover the funds with a standard wallet.

The Multi-Chain Edition scans Bitcoin, Dash, Ethereum and the other EVM networks, Cardano and the
account networks listed under [Coins and networks](#coin-bitcoin). The Dash Community Edition scans
Dash only: Dash Core addresses, Dash Platform addresses and identities, and the Orchard shielded
pool. A build can also leave out the phrase search, the public-key search or custom paths, and the
page then shows only the parts it has.

Unlike the Key Derivation tool, this page needs network access. The next section lists what is sent
and what stays in the page.

**⚠ Use a trusted computer. A recovery phrase controls the funds. Verify every address and path the
Scanner finds, then move the funds with a trusted standard wallet.**

<a id="scanner-privacy-boundary"></a>

### What stays local and what is sent

The page runs in two parts that do not share a JavaScript realm. The **Secret Vault** is a sandboxed
frame with an opaque origin, and its Content Security Policy refuses network connections. Phrases,
passphrases, seeds, the keys derived from them and Orchard viewing keys are read, derived and used
only there. The requests come from the **Network Worker**, a separate worker. The vault passes it
each request as a message, and before sending, the worker checks the request against a fixed list of
operations and their fields
([`network-executor.ts`](../apps/discovery-scanner/src/network-executor.ts)). Only public data
crosses: addresses, stake addresses, the HASH160 of identity public keys, position ranges of the
Orchard pool and transaction hashes.

In a build without Dash, the page's policy names every provider origin. A build with Dash also
allows the Dash Platform evonodes, which the Dash SDK finds at run time, on ports 443 and 1443.

What a provider sees:

| Coin                                                                                | Provider (origin)                                                                                                                                      | What is sent                                                                         |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Bitcoin mainnet                                                                     | `blockchain.info`; fallbacks `api.blockcypher.com`, `blockstream.info`, `mempool.space`                                                                | Derived addresses, up to 100 per request; one address per history request            |
| Bitcoin testnet                                                                     | `api.blockcypher.com`; fallbacks `blockstream.info/testnet`, `mempool.space/testnet`                                                                   | As on mainnet                                                                        |
| Dash Core                                                                           | `dashscan.pshenmic.dev` (testnet `testnet.dashscan.pshenmic.dev`)                                                                                      | Derived P2PKH addresses, up to 100 per request; transaction hashes of found activity |
| Dash Platform addresses                                                             | Dash Platform evonodes (DAPI, through the Dash Evo SDK); `platform-explorer.pshenmic.dev` for history                                                  | Platform addresses, up to 100 per proof request; one address per history request     |
| Dash identities                                                                     | DAPI evonodes; Platform Explorer for history                                                                                                           | The 20-byte HASH160 of each derived identity key; found identity IDs                 |
| Dash Orchard pool                                                                   | DAPI evonodes                                                                                                                                          | Only the start position and size of each page of encrypted notes; no key             |
| Dash evonode list                                                                   | `quorums.mainnet.networks.dash.org` (testnet `quorums.testnet…`)                                                                                       | No wallet data                                                                       |
| Ethereum and EVM networks                                                           | The network's JSON-RPC endpoint (PublicNode for most, `etc.etcdesktop.com` for Ethereum Classic); Blockscout for Ethereum and Ethereum Classic history | Derived 0x addresses, up to 100 per batch                                            |
| Account networks (Solana, XRP, Stellar, NEAR, Tron, Cosmos, Injective, Hedera, TON) | The fixed endpoint of each network's row in the account coin table                                                                                     | Derived addresses of that network                                                    |
| Cardano                                                                             | Demeter, `cardano-mainnet.blockfrost-m1.dmtr.host`, with your own key                                                                                  | Stake addresses, up to 10 per lookup, then the addresses of used stake keys          |

Every provider also sees your IP address and the time of each request, and it can link the addresses
of one scan to each other. A scan of several networks sends the same wallet's addresses to several
providers. The exported report holds no phrase, passphrase, seed, private key, spending key or
viewing key.

<a id="feature-seed-discovery"></a>

### Seed phrase search

The **Seed phrase** tab ("Broad wallet search") derives addresses from one BIP39 phrase or from a
batch of phrases and checks them. This is the widest search the Scanner has. A phrase reaches every
hardened account and every standard wallet layout of the chosen coin; a public key cannot.

The vault turns each phrase and its passphrase into a seed ([BIP39](#standard-bip39)), derives the
account and address keys for every path profile of the coin ([BIP32](#standard-bip32),
[BIP44](#standard-bip44) and the coin's own schemes) and sends only the resulting addresses to the
Network Worker. Each receive and change chain continues until 20 unused addresses follow the last
used one ([gap limit](#scanner-gap-limit)).

The phrase is typed into a page that also has network access, although the vault itself cannot
connect. Use a computer you would trust with the wallet.

Use this search when you hold the phrase and want to know where the money is. For a quick look at
one address, the [Activity Viewer](#viewer-overview) does the job without a phrase.

<a id="scanner-coin"></a>

#### Coin

Chooses the coin whose wallets the scan derives (Multi-Chain Edition only). EVM networks and account
networks are grouped separately in the menu. With the **Public keys** tab, the menu offers only the
coins that have a public-key search: Bitcoin, Dash and the EVM networks. The Dash Community Edition
has no Coin field: it scans [Dash](#coin-dash).

<a id="scanner-network"></a>

#### Network

Mainnet or Testnet. Testnet is offered only for coins that have one in this tool: Bitcoin, Dash and
Ethereum (Sepolia). For other coins the option is disabled and the scan runs on mainnet. The network
also sets the coin type in Dash and Bitcoin paths (1 on testnet) and the address format.

<a id="scanner-account"></a>

#### Account

The first account number `a` of the scan, 0 by default. It fills the hardened account level of every
standard path, such as `m/44'/0'/a'/…`. For layouts that count accounts at the address level, such
as Ledger Live's `m/44'/60'/i'/0/0`, the scan starts counting at `a`. See [derivation
paths](#concept-derivation-path).

<a id="scanner-seed-mode"></a>

#### Seed input mode

**Single** scans one phrase with its optional passphrase. **Batch** scans a list: one phrase per
line, with its passphrase on the same line number in the second box. Each phrase becomes its own
result in the [Discovery map](#scanner-results).

<a id="scanner-candidate-coins"></a>

#### Search across selected coins

With **Search this phrase or batch across selected coins** ticked, every phrase is checked on every
coin chosen under **Coins to check**, in parallel. "All supported coins" and each "All …" group box
select the coins that need no provider key. Cardano needs your own key, so only its own box selects
it. Only complete BIP39 phrases are accepted; this mode does not fill in missing words. An invalid
phrase or a failed coin check does not stop the others. Custom paths are off in this mode, and the
network, account and address minimums apply to every coin.

<a id="scanner-seed-phrase"></a>

#### Recovery seed phrase

The 12, 15, 18, 21 or 24 English BIP39 words of the wallet. Before any scan, the words are checked
against the wordlist and the checksum. The field is masked until you press [Show
input](#scanner-reveal-input). The phrase never leaves the [Secret
Vault](#scanner-privacy-boundary).

<a id="scanner-bip39-passphrase"></a>

#### Optional BIP39 passphrase

Some wallets add an extra word or sentence to the phrase, sometimes called the 25th word. Leave this
blank if the wallet used none. A different passphrase gives a different wallet, so an empty result
with the wrong passphrase says nothing about the real one. See [BIP39](#standard-bip39).

<a id="scanner-batch-phrases"></a>

#### One seed phrase per line, matching passphrase per line

The two boxes of **Batch** mode. Line N of the right box is the passphrase of phrase N in the left
box, and the line numbers beside each box show the pairing. An empty passphrase line means "no
passphrase" and is kept, so the pairs stay aligned. Lines without text in the left box are skipped.

<a id="scanner-batch-concurrency"></a>

#### Seed phrases scanned at once

How many phrases of a batch are scanned at the same time, from 1 to 5. The default of 1 scans them
one after another, which is the most predictable. More phrases at once can make Dash Platform
requests slower, and each active phrase keeps its seed and scanner state in memory until it
finishes. Network requests stay limited by [Parallel network
requests](#scanner-request-concurrency).

<a id="scanner-candidate-list"></a>

#### Import a MnemoCode candidate list

MnemoCode and the Key Derivation tool can save the candidates of a forgotten word or date as one
encrypted MNCL file. The Scanner opens that file and scans its candidates instead of typed phrases,
keeping MnemoCode's numbering. The candidates themselves are never shown.

- **Show the Scanner key**: a one-time age X25519 key of this page. Paste it where MnemoCode or the
  Deriver asks for the Scanner's key, so the list is encrypted to this page. The key is gone when
  the page closes.
- File input: the list file. A list saved under a passphrase asks for the **List passphrase**;
  opening it takes a few seconds and about 256 MiB of memory (scrypt).
- **I intentionally chose an unencrypted MNCL file…**: tick only for a plaintext list, which holds
  recovery material in the clear. It is read locally and not sent to providers.
- **Open list** and **Remove list**: removing or replacing a list frees and wipes it.

<a id="feature-watch-only-discovery"></a>

### Public key search

The **Public keys** tab ("Limited watch-only search") scans from public material only: a public key,
an account or branch extended public key, a descriptor, or a Dash Orchard viewing key. You enter no
phrase or private key, and the page refuses input that looks like one.

It finds only the addresses that the given key can derive. An account xpub reaches its receive and
change chains; a branch xpub only its own chain; a single public key only its own addresses in the
formats the coin allows. It cannot reach other hardened accounts, because those need the private
parent key ([hardened derivation](#concept-hardened-derivation)). Trying several formats on one xpub
does not search the separate Legacy, SegWit and Taproot accounts of a Bitcoin wallet: those are
different accounts with different xpubs.

Use it to check a wallet without exposing its phrase, or to watch a cosigner's account. For the
broadest search, use the [seed phrase search](#feature-seed-discovery) with the original passphrase.

It covers Bitcoin, Dash and the EVM networks; account networks and Cardano have no public-key
search. The Dash Community Edition accepts Dash keys only.

<a id="scanner-public-keys"></a>

#### Public key or batch

One key per line; the coin of each line is detected locally. Accepted forms:

- **Bitcoin**: `xpub`, `ypub`, `zpub` and their testnet forms ([SLIP-132](#standard-slip132)), or
  a checksummed descriptor with key origin, such as `wpkh([fingerprint/84'/0'/0']xpub…/0/*)`
  ([BIP380](#standard-bip380)). A bare xpub is tried as candidate account formats.
- **Dash**: an account xpub; a checksummed public `pkh([fingerprint/path]xpub…/0/*)` or `/1/*`
  descriptor from Dash Core (BIP44, legacy mobile and mobile DIP9 CoinJoin origins); a Platform
  xpub; an identity public key; an Orchard full or incoming viewing key, or an outgoing one with its
  prefix.
- **EVM networks**: a public key, or an account, branch or address-level xpub.

Explicit prefixes settle an ambiguous line: `bitcoin-xpub:`, `ethereum-xpub:`, `dash-core-xpub:`,
`dash-descriptor:`, `dash-legacy-xpub:`, `dash-coinjoin-xpub:`, `dash-platform-xpub:`, `identity:`,
`public-key:`, `orchard-fvk:`, `orchard-ivk:` and `orchard-ovk:`. For Dash legacy mobile keys use
`dash-legacy-xpub:` with the account or branch xpub. A root (master) xpub is refused: it sits above
the hardened levels and cannot derive account addresses. Private descriptors are not accepted.

<a id="scanner-watch-only-detection"></a>

#### Detected keys

As you type, the line under the box reports how each line was read (coin and key kind) or why it was
refused. Detection runs in the page, before any request. A line that matches several coins is listed
as a candidate; add an explicit prefix to choose one.

<a id="scanner-reveal-input"></a>

#### Show input

The phrase, passphrase and key fields are masked by default, so a passer-by or a screen recording
does not catch them. **Show input** reveals the text and **Hide input** masks it again; the values
do not change.

<a id="scanner-clear-input-on-start"></a>

#### Clear input fields when scanning starts

When ticked, the phrase, passphrase, candidate list and public-key fields are emptied as soon as a
scan starts. The scan keeps what it needs inside the vault, but a second scan needs the input typed
again. Leave it off if you plan to rescan with other settings.

<a id="scanner-scan-coverage"></a>

### Scan coverage

The second panel sets what is checked and how far. Its description and the estimate on the right
follow the chosen coin: for Dash, the component boxes below; for other coins, the coin's own path
profiles. The estimate counts the minimum address batches, the 20-address gaps that follow used
addresses, the identity proof calls and the requests run at once.

<a id="scanner-dash-core"></a>

#### Dash Core · L1

Checks the BIP44 receive and change chains of Dash Core, `m/44'/5'/a'/0/i` and `…/1/i` (coin type 1
on testnet), as standard Dash wallets use them. The minimums are set with
[Core receive minimum and Core change minimum](#scanner-receive-change-minimum). See
[Dash](#coin-dash) and [BIP44](#standard-bip44).

<a id="scanner-platform-addresses"></a>

#### Platform addresses

Checks Dash Platform payment addresses of [DIP17](#standard-dip17) and [DIP18](#standard-dip18):
the receive chain `m/9'/5'/17'/a'/0'/i` and the internal or change chain `m/9'/5'/17'/a'/1'/i`.
Balances are read with a proof from DAPI evonodes; history comes from Platform Explorer. **Platform
minimum per receive/change chain** (`platform-address-count`, default 100) sets the minimum of each
chain; the 20-address gap extends it.

<a id="scanner-platform-identities"></a>

#### Platform identities

Looks for Dash Platform identities registered with keys of this phrase ([DIP13](#standard-dip13)).
For each identity index it derives the first authentication key at
`m/9'/5'/5'/0'/0'/identity_index'/key_index'`, sends only its HASH160 and asks DAPI, with a proof,
for an identity that holds it.

- **Identity start index** (default 0): the first identity index checked.
- **Identity empty-gap limit** (default 20): the scan stops after this many indexes in a row
  without an identity.
- **Identity maximum attempts** (default 100): the most indexes checked in one scan.

<a id="scanner-orchard-pool"></a>

#### Orchard pool

Scans the whole Dash Orchard shielded pool for notes of this wallet's Orchard account `m/32'/5'/a'`
([ZIP-32](#standard-zip32)). The pool is read in pages of 2,048 encrypted notes; the vault decrypts
them locally with the account's viewing key, which is never sent. The scan ends when two empty
answers in a row confirm the end of the pool, and reads at most 4,096 pages in one scan. A complete
pool scan costs time and traffic however little the wallet holds.

<a id="scanner-legacy-mobile"></a>

#### Legacy mobile Core

Checks the receive and change chains of older Dash Wallet for Android backups (DashSync legacy
layout), `m/a'/0/i` and `m/a'/1/i`. **Legacy mobile per branch**, 100 by default, is the minimum
of each chain. Wallets with non-HD random key pools are not covered: they still
need `wallet.dat` or exported private keys.

<a id="scanner-coinjoin"></a>

#### Dash Mobile CoinJoin · DIP9

Checks the separate CoinJoin chains of Dash mobile wallets ([DIP9](#standard-dip9)):
external `m/9'/5'/4'/a'/0/i` and internal `m/9'/5'/4'/a'/1/i`, as the path preview under the custom
path fields shows. **CoinJoin external minimum** (default 100) and **CoinJoin internal minimum**
(default 20) set the chain minimums; at least one of them must be above 0.

<a id="scanner-masternode-holdings"></a>

#### Masternode holdings

Checks the collateral holding path `m/9'/5'/3'/0'/i` that DashSync-based software (DashSync's
"provider funds", dashj's `MASTERNODE_HOLDINGS`) uses for the 1,000 DASH collateral of a masternode
it registered. Masternodes registered with other software keep their collateral elsewhere. Owner,
voting, operator and platform-node keys are not scanned: they serve as masternode credentials and
are not used to hold funds. **Masternode holdings minimum** (default 100) sets the range.

<a id="scanner-identity-funding"></a>

#### Discovered Identity funding details

For identities found by [Platform identities](#scanner-platform-identities), shows the Core
asset-lock transaction that funded the registration and its funding inputs. **Registration funding
keys to compare** (default 100) is how many keys of `m/9'/5'/5'/1'/i` are compared with the asset
lock's credit output to name the funding key.

<a id="scanner-coin-note"></a>

#### Coin scan note

For a coin other than Dash, a note under the component boxes lists what the scan covers: the path
profiles (for Bitcoin, BIP44, BIP49, BIP84 and BIP86 families; for EVM networks the standard
MetaMask path, Ledger Live accounts and the legacy Ledger/MEW path), the 20-address gap, what is
left out (other tokens, contract wallets, staking, history where not read) and which providers
receive the addresses.

<a id="scanner-stablecoins"></a>

#### USDT and USDC in a scan

When the build includes USDT or USDC, the scan of each of their networks also reads the token
balance of every address it checks: an EVM network's seed and watch-only scans, and the seed scans
of Tron, Solana, NEAR, TON, Hedera, Stellar, the XRP Ledger and Injective. The balances come from
the network's own provider, as listed under [Stablecoin address](#viewer-input-stablecoins), through
the Network Worker's `token.balances` request. Token history is not read.

An address that holds the token, or still has a token account, trust line, association or storage
registration of it, counts as used for the [20-address gap](#scanner-gap-limit), the same as an
address with a balance of the network's coin. A wallet that only received USDT or USDC is therefore
scanned past its first addresses instead of stopping early. On the EVM networks, Tron and Injective
only a current balance is visible: an address that received the token and later sent all of it
counts as used only through its own transactions (its nonce, or its account on Tron), and one
emptied by a gasless transfer that someone else paid for may not count at all.

An address that holds a token is shown even with no balance of the network's coin. Its result lists
the token balance with the token's identifier, and the section shows a **USDT located** or **USDC
located** total. The balances are in the JSON export's fields and in the CSV `metadata` column. The
section note names the coin that pays the network's fees. Each token adds one provider request per
batch of addresses (one per address on networks read one at a time), which the scan's estimate
includes. Only Mainnet has tokens; a testnet scan reads none. A Hedera account that two of the
seed's keys reach counts in the token total of each of them, unlike its HBAR, which counts once.

<a id="scanner-cardano-key"></a>

#### Your Demeter API key (Cardano mainnet)

Cardano is read through Demeter's Blockfrost-compatible API, which answers only requests that
carry your own key. To get one, sign up at demeter.run, create a Cardano mainnet port of the
Blockfrost-compatible API on the Free tier, and enrol the Demeter project in the free-tier program
within 30 days. A key is 16 to 128 letters, digits, `-` or `_`; text that reads as a phrase, seed
or private key is refused before anything is sent.

The key is sent only to `cardano-mainnet.blockfrost-m1.dmtr.host`, in the `project_id` header of
each Cardano request; a redirect is refused so the header cannot follow it elsewhere. It stays in
this field while the page is open and is never saved, exported or shown in results; **Clear** or
reloading the page removes it. **Show** reveals the typed key.

Demeter sees each stake address and address looked up, your IP address, and that the lookups came
from your Demeter account. A scan sends the stake addresses of every checked account of the phrase
and reads the addresses of the used ones, so Demeter can link them to each other and to your
account. Requests run one at a time, at least 210 ms apart, to stay under the free tier's 5 requests
per second. The Dash Community Edition has no Cardano.

<a id="feature-custom-paths"></a>

### Custom derivation path

**Custom derivation path** adds one path of your own to the standard ones. Some wallets derive
addresses at paths no standard covers, and if you know such a path, the Scanner can check it. The
coin's standard profiles stay enabled.

You give an absolute path template with exactly one `{index}` segment, which may be hardened as
`{index}'`, and at most 10 levels, for example `m/44'/0'/0'/0/{index}`. The scan derives addresses
for index 0, 1, 2… in the chosen **Address format** until the **Minimum addresses** and the
20-address gap after the last used address are covered.

**Scan range** repeats the path for several accounts. It needs a BIP44-style path
`m/purpose'/coin'/account'/…/{index}` with purpose 44', 49', 84' or 86'; the start and finish
paths may differ only in the hardened account number.

A mistyped path finds nothing, and an empty result says nothing beyond that one path. A finding at a
custom path cannot be opened in the Key Derivation tool, which takes no custom paths.

Custom paths are offered for Bitcoin, Dash and the EVM networks, but not in the candidate search
across coins.

<a id="scanner-custom-path-template"></a>

#### Custom path template

The path with its one `{index}` segment. It starts from the coin's first standard path, such as
`m/44'/0'/0'/0/{index}` for Bitcoin, `m/44'/5'/0'/0/{index}` for Dash (coin type 1 on testnet) or
`m/44'/60'/0'/0/{index}` for Ethereum. Every other segment is a number up to 2,147,483,647,
optionally hardened with `'`.

<a id="scanner-custom-path-range"></a>

#### Scan range and account fields

With **Scan range** ticked, the path is split into fields: **Purpose** and **Coin type** (shown,
fixed), **Account · hardened** and **Finish account · inclusive** (0 to 2,147,483,647), and
**Receive 0 / Change 1**. **Finish path (inclusive)** shows the last path; both paths stay editable.
Each account in the range gets its own minimum plus a 20-address margin.

<a id="scanner-custom-path-format"></a>

#### Address format

The type of address made from each derived key. Bitcoin offers Legacy P2PKH, Nested SegWit
P2SH-P2WPKH, Native SegWit P2WPKH and Taproot BIP86 P2TR; Dash offers Dash Core P2PKH; an EVM
network offers its EOA address in [EIP-55](#standard-eip55) form. Pick the type the wallet showed.

<a id="scanner-custom-path-count"></a>

#### Minimum addresses

How many indexes of the custom path are checked at least, 100 by default. If a used address turns up
near the end, the scan goes on until 20 unused addresses follow it. The minimum plus the range
margin must fit in the 2,147,483,648 indexes of one BIP32 branch.

<a id="scanner-receive-change-minimum"></a>

#### Receive and change minimums

The smallest number of receive addresses and of change addresses checked on each chain, 100 each by
default. Their labels follow the coin: **Core receive minimum** and **Core change minimum** for
Dash, **Receive addresses per Bitcoin family** for Bitcoin, **… EOA address minimum** for an EVM
network, **… address minimum** for an account network. Cardano reads stake accounts instead and does
not use them. See [receive and change addresses](#concept-receive-and-change).

<a id="scanner-watch-only-minimum"></a>

#### Minimum addresses per public-key branch

For the [public key search](#feature-watch-only-discovery): how many addresses of each branch a
key reaches are checked at least, 100 by default, from 1 to 2,147,483,648. As in a phrase scan, the
scan continues until 20 unused addresses follow the last used one.

<a id="scanner-request-concurrency"></a>

#### Parallel network requests

How many provider requests may run at the same time, 1 to 5, default 5. Lower values are slower but
put less load on public services that limit requests per IP address. Batch phrases and network
requests have separate limits, and in any case no more than five network operations run at once.

<a id="scanner-include-zero-balance"></a>

#### Show spent or previously used resources with zero balance

Off by default: the results list only resources that hold a balance. When ticked, they also list
addresses, identities and notes that were used, spent or only sent from, where the coin and its
provider can tell. The scan may then take longer and the export grow larger.

<a id="scanner-gap-limit"></a>

#### Gap limit and large scans

The counts above are minimums. Every chain continues until 20 addresses after the last used address
(the gap limit, `ADDRESS_DISCOVERY_GAP`), so a minimum of 100 can grow to 120, 140 or more.
Addresses are looked up in batches of 100 for Dash Core, Dash Platform, Bitcoin and the EVM
networks, so 100,000 Core addresses need about 1,000 DashScan requests per chain. Results appear as
they arrive, and cancellation is checked between batches. A used address too close to the end of the
index range is reported when its full gap could not be checked.

<a id="scanner-large-scan-warning"></a>

#### Large scan confirmation

When the estimate passes 1,000 provider lookups, the page shows how many it needs and asks you to
tick **I understand, start anyway**. At this volume, public services may slow or block your IP
address, and results may be incomplete. The time estimate assumes about one second per lookup.

<a id="scanner-start"></a>

#### Scan holdings

Starts the scan with the current settings; its label names the coin, such as **Scan Dash holdings**.
The button stays disabled until the startup self-test has passed. While it runs, progress shows
below the button and findings appear in the result list.

<a id="scanner-cancel"></a>

#### Cancel

Stops a running scan. As its tooltip says, it "Stops after the current batch finishes": a batch
already sent to a provider may still answer, so the stop is not instant. Results found so far stay
visible, marked as incomplete where a section did not finish.

<a id="scanner-clear"></a>

#### Clear

Stops a running scan at once, empties the phrase, passphrase, public-key and API key fields, and
removes any opened candidate list, the results and the prepared exports. Browser memory cannot be
guaranteed to be erased, so close the page when you are done.

<a id="scanner-progress"></a>

#### Status and progress

While a scan runs, the progress bar counts finished scans out of all scans ("Completed 1 of 3
scans"). Below it, one row per phrase or key shows each active section with its own message, such as
how many identity indexes were checked, the empty gap so far and the seconds elapsed. Errors appear
in the red box above, and a status line says what the page is doing.

<a id="scanner-results"></a>

### Discovery map

The results panel lists one result per scanned phrase or key, with tabs by source and coin. Each
result opens with **Wallet-wide located balances**, the sum of what was found. Dash results are
split into tabs for **Dash Core · L1**, **Platform addresses**, **Platform identities** and
**Orchard pool**, each tab summarising "N funded" and any warning. Read every incomplete check
before concluding anything: an empty result covers only the paths and ranges that were scanned.

<a id="scanner-result-sections"></a>

#### Result sections and their states

Each section names what it scanned, a state, its metrics (such as funded addresses or addresses
checked) and a line with its proof and source. The states are:

- **complete**: every lookup of the section answered.
- **partial**: some lookups failed or a gap was cut short; the findings shown are real, but more may
  exist.
- **failed**: the section could not give an authoritative answer.
- **skipped**: the section was not selected.

<a id="scanner-finding-fields"></a>

#### Finding cards

Each finding shows its address or identity, a subtitle, the balance and a **Copy** button. Its
fields give the derivation path, branch and address index, transaction counts, lifetime received
and sent, first and last seen, the public-key hash, and for Orchard notes the pool position,
direction, note value and spend state. While scanning, findings appear in a live list that the
final summary replaces.

<a id="scanner-export"></a>

#### Export: CSV, XLSX, JSON

Three buttons save all results as one report, built locally:

- **JSON**: format `wallet-discovery-report`, version 1, with `containsSecrets: false` and every
  section, metric, finding and history summary.
- **CSV**: one row per finding (or per empty section), with wallet label, coin, network, section,
  state, resource, balance in atomic units and as text, history columns, derivation path, branch,
  index, warnings and proof. It starts with a byte-order mark for spreadsheet programs.
- **XLSX**: a workbook with a **Summary** sheet (one row per section) and a **Resources** sheet (one
  row per finding).

Before a file is saved, the page checks that the report holds no phrase, passphrase, seed, private
key, spending key, viewing key or Demeter key. The file names carry the time, such as
`wallet-discovery-report-<time>.csv`.

<a id="scanner-handoff"></a>

#### Recommended recovery path

The report shows where funds are; it cannot move them. Check it, install a standard wallet for the
network from its official source on a clean device, restore it from your original phrase or backup,
confirm the listed derivation paths, and move the funds to a newly generated wallet. A public-key
build says "original wallet backup" instead of the phrase.

<a id="scanner-release-passport"></a>

### Release passport

The panel at the end of the page identifies the build: version, release date, edition, build
profile, the isolation check of the Secret Vault and Network Worker, the self-test summary and the
source/build fingerprint (SHA-256 of the sources, not of the HTML file). Scanning stays disabled
until the derivation and secret-egress self-tests pass; a check that fails is named in red under
the grid. [SELF_TESTS.md](SELF_TESTS.md) lists every check. The folded licences list the embedded
libraries and their licences. The checksum of the HTML file itself is in the release's single
checksum file.

<a id="viewer-overview"></a>

## Activity Viewer

The Wallet Activity Viewer shows the balance and history behind a public lookup: an address, a list
of addresses, a Dash Platform identity, or the shielded activity of a Dash Orchard viewing key. It
only reads. It takes no recovery phrase or private key, and it refuses input that looks like one
before any request is made.

The Multi-Chain Edition reads Bitcoin, Cardano, Dash, Ethereum and the other EVM networks, and the
account networks Solana, XRP, Stellar, NEAR, Tron, Cosmos, Injective, Hedera and TON. Choose the
coin first. The Dash Community Edition reads Dash only: Dash Core addresses, Dash Platform payment
addresses, Dash Platform identities and Orchard viewing keys, and has no Coin field.

The Viewer needs the network, so it is a tool of its own. Use it to look at a wallet you already
know; to search for a wallet from its phrase, use the [Discovery Scanner](#scanner-overview).

**⚠ Never paste a recovery phrase, passphrase, spending key, private key, WIF or xprv here.
Viewing keys stay in the page, but public lookups tell the provider which addresses interest you.**

<a id="viewer-privacy"></a>

### What stays local and what is sent

The lookup field sits in a separate sandboxed frame, the Orchard boundary, whose Content Security
Policy refuses every network connection, worker and frame. While you type, the page learns only what
kind of value each line is. When a lookup starts, the boundary screens the whole text first. A value
that looks like private key material is refused and erased; only values that pass their type's check
reach the page as public input.

- **Orchard viewing keys** never leave the boundary. The page fetches pages of encrypted notes from
  Dash Platform evonodes, by position only, and the boundary decrypts them locally.
- **Public lookups** go to fixed providers: a Bitcoin address to Blockstream, Mempool.space,
  Blockchain.info or BlockCypher; a Dash Core address to DashScan (`dashscan.pshenmic.dev`); a
  Platform address or identity to Dash Platform evonodes (DAPI) and Platform Explorer
  (`platform-explorer.pshenmic.dev`); an EVM address to the network's JSON-RPC endpoint and, for
  Ethereum and Ethereum Classic, Blockscout; an account network's value to that network's fixed
  endpoint; a Cardano address or stake address to Demeter with your key.

Each provider sees the values you look up, your IP address and the time. A provider that receives
several addresses together can link them to each other. Exports hold no private or viewing-key
input.

<a id="viewer-query-mode"></a>

#### Query mode: Single lookup or Batch

**Single lookup** reads one value. **Batch · mixed inputs** reads a list, one value per line: up to
100 distinct lines, 200 lines in all and 65,536 characters. For Dash, a batch may mix Core
addresses, Platform addresses, identity lookups and Orchard viewing keys; repeated lines are read
once.

<a id="viewer-input-type"></a>

#### Input type: Auto detect or Advanced

For Dash, **Auto detect** works out locally what each value is before any request. **Advanced ·
choose type** fixes the type with the [type override](#viewer-type-override), which helps with a
value that could be read two ways or when a batch should hold one type only. Other coins accept only
their own address form, so the choice is hidden for them.

<a id="viewer-type-override"></a>

#### Type override

The four Dash types: **Dash Core · L1 address**, **Dash Platform address**, **Dash Platform
Identity** and **Dash Orchard · viewing key**. In Auto mode you can skip the buttons and prefix a
value with `core:`, `platform:`, `identity:`, `orchard-fvk:`, `orchard-ivk:` or `orchard-ovk:`. The
field's label, placeholder and help text change with the type.

<a id="viewer-coin"></a>

#### Coin

Sets the coin of the lookup (Multi-Chain Edition only), Bitcoin by default. EVM networks and account
networks are grouped separately in the menu. Choose the coin before entering a value, because the
field checks the value as an address of this coin. See [Coins and networks](#coin-bitcoin).

<a id="viewer-network"></a>

#### Network

Mainnet or Testnet of the chosen coin; for Dash the label reads **Dash network**. Testnet is offered
only for Bitcoin, Dash and Ethereum (Sepolia) and is disabled for other coins. An address from the
other network is refused.

<a id="viewer-key-capability"></a>

#### Key capability

Shown for the Orchard viewing-key type. **Full / Incoming (auto)** reads a full viewing key (FVK) or
an incoming viewing key (IVK) by its length. **Outgoing only (advanced)** reads a 32-byte outgoing
viewing key (OVK). You have to choose the OVK mode yourself because a spending key is also 32 bytes
long, and the page must not guess which one it was given.

<a id="viewer-cardano-key"></a>

#### Your Demeter API key (Cardano mainnet)

Cardano lookups go through Demeter's Blockfrost-compatible API, which needs your own free key.
Sign up at demeter.run, create a Cardano mainnet port of the Blockfrost-compatible API on the Free
tier, and enrol the project in the free-tier program within 30 days.

The page sends the key only to `cardano-mainnet.blockfrost-m1.dmtr.host`, in the `project_id`
header of its Cardano requests, and refuses redirects. It stays in this field while the page is
open and is never saved, exported or shown in results; **Clear** or reloading the page removes it.
Demeter sees each address and stake address looked up, your IP address, and that the lookups came
from your account. A key that reads as a phrase, seed or private key is refused before sending.
The Dash Community Edition has no Cardano.

<a id="viewer-history-limit"></a>

#### Newest history entries to load

The number of newest history entries that each displayed history section loads. For Dash the range
is 1 to 1,000, default 200; totals still cover the complete indexed history where the provider has
it. For Cardano the range is 1 to 200, default 20: each transaction shown costs two Demeter
requests, so an address lookup costs about 5 + 2 × this limit requests.

<a id="viewer-batch-concurrency"></a>

#### Inputs queried at once

In a batch, the number of values looked up at the same time, from **1 · sequential** to **5 ·
highest provider load**, default **2 · recommended**. Higher values finish sooner but put more load
on public providers that limit requests per IP address. Orchard pages are fetched once and checked
against every viewing key in the batch.

<a id="viewer-lookup-input"></a>

### Lookup field

Type the value to look up in the field above the buttons, or one value per line for a batch. Its
label, placeholder and help text follow the coin and type; the badge beside the label shows what the
current value was detected as. Viewing keys and batches that may hold them are shown as dots until
you press **Show**. The sections below list what each coin and type accepts.

<a id="viewer-input-dash-core"></a>

#### Dash Core address

A public Dash Core address: `X…` or `7…` on mainnet, `y…` or `8…` on testnet. The address goes to
DashScan, after the page checks DashScan's synchronisation status and latest indexed block. The
result shows the balance, totals and the newest transactions. No private or viewing key is used. See
[Dash](#coin-dash).

<a id="viewer-input-platform-address"></a>

#### Dash Platform address

A Dash Platform payment address, `dash1k…` on mainnet or `tdash1k…` on testnet
([DIP18](#standard-dip18)). The current balance and outgoing nonce are read from DAPI evonodes with
a GroveDB proof, which the Dash Evo SDK verifies in the page; totals and transitions come from
Platform Explorer. Both services receive the address.

<a id="viewer-input-identity"></a>

#### Dash Platform Identity lookup

Accepts a Base58 identity ID, `idhex:<64-hex identity ID>`, `tx:<64-hex registration transition
hash>`, the 40-hex HASH160 of a registered public key, a compressed ECDSA or BLS public key (hashed
locally), or a DPNS name with or without `.dash`. A bare hex value of 32 digits or more is refused
as possible key material; write a DPNS name made of hex digits as `name.dash`. The identity and its
keys are read with proofs from DAPI, names are resolved with proofs, and history comes from Platform
Explorer.

<a id="viewer-input-orchard"></a>

#### Dash Orchard viewing key

A raw Orchard viewing key or a one-line viewing bundle. A 96-byte full viewing key (FVK, 192 hex
digits) works best: it finds received and sent notes, derives note nullifiers and marks spent notes.
An incoming viewing key (IVK, 128 hex digits) shows received notes only; an outgoing viewing key
(OVK, 64 hex digits, with **Outgoing only**) shows sent outputs only. The key stays in the boundary,
while the whole pool is fetched by position and decrypted locally. A viewing key cannot spend, but
it reveals the wallet's shielded history to whoever holds it.

<a id="viewer-input-bitcoin"></a>

#### Bitcoin address

A Bitcoin address of the chosen network: Base58Check (`1…`, `3…`) or Bech32/Bech32m (`bc1q…`,
`bc1p…`), checked locally ([BIP173](#standard-bip173), [BIP350](#standard-bip350)). The lookup loads
the current BTC balance and the confirmed lifetime history of the address. See
[Bitcoin](#coin-bitcoin).

<a id="viewer-input-evm"></a>

#### EVM address

A `0x` address of Ethereum or another EVM network; a mixed-case address must pass its
[EIP-55](#standard-eip55) checksum. The lookup reads the balance and account nonce from the
network's JSON-RPC endpoint after checking its chain ID. Ethereum and Ethereum Classic also load
address history from Blockscout; the other EVM networks read no history. Tokens are not shown here;
USDT and USDC have their own entries in the Coin menu ([Stablecoin address](#viewer-input-stablecoins)).
See [Ethereum](#coin-ethereum).

<a id="viewer-input-cardano"></a>

#### Cardano address or stake address

A Cardano mainnet base or enterprise address (`addr1…`) or stake address (`stake1…`). Testnet, Byron
(`Ae2…`, `DdzFF…`) and pointer addresses are refused. So is a public key, because it does not name
an address. The lookup needs your [Demeter API key](#viewer-cardano-key). It reads the balance,
native assets, lifetime totals and the newest transactions up to the [history
limit](#viewer-history-limit). See [Cardano](#coin-cardano).

<a id="viewer-input-account-coins"></a>

#### Account network address

An address of Solana (base58), XRP (`r…`), Stellar (`G…`), Tron (`T…`), Cosmos (`cosmos1…`),
Injective (`inj1…` or `0x…`), TON (`UQ…`, `EQ…` or `0:…`), Hedera (`0.0.N`, `0x…` or a DER public
key), or a NEAR account public key (`ed25519:…`). The lookup reads the current balance, and the
account sequence where the network has one; address history is not read. Hedera also lists the
account numbers it finds.

<a id="viewer-input-stablecoins"></a>

#### Stablecoin address (USDT, USDC)

Choose **USDT (Tether)** or **USDC** in the Coin menu and paste one address. The Viewer reads it on
every network of the token whose address format matches it, and shows one result per network. A
`0x` address is read on each EVM network of the token and, for USDC, also as the same account on
Injective and Hedera. A `T…` address is read on Tron, `G…` on Stellar, `r…` on the XRP Ledger, an
`ed25519:…` NEAR key on NEAR, and so on. The networks are those of [USDT](#coin-usdt) and
[USDC](#coin-usdc) whose coin the build includes. Mainnet only.

Each result shows the token balance, the token's identifier on that network, and whether the
address holds a token account, trust line, association or storage registration for it. The token
is matched by its contract, mint, issuer or token ID, never by its symbol, so copies with the same
symbol are ignored. The summary adds the networks together in one unit. A network may write the
token with more decimal places than the others (Stellar uses 7, and XRP Ledger amounts use as many
as they need), and exports give each row its own `decimals`, `token_network` and `token_id`.

Balances come from each network's own provider, the same one the Viewer uses for that coin:
PublicNode for the EVM networks and Solana, TronGrid, TON Center, FastNEAR, the Hedera mirror node,
Horizon, the XRP Ledger cluster and Injective's REST gateway. Transfer history comes from:

| Network                     | History provider                                                | Limits                                                                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ethereum, Avalanche C-Chain | Routescan (`api.routescan.io`), powered by Routescan.io APIs    | 2 requests a second without a key; 20 pages of 100 transfers                                                                                                                              |
| OP Mainnet                  | Blockscout of the OP Mainnet explorer (`explorer.optimism.io`)  | 20 pages of 50 transfers                                                                                                                                                                  |
| Base, Polygon               | Blockscout (`base.blockscout.com`, `polygon.blockscout.com`)    | 20 pages of 50 transfers; Polygon's token filter can be slow                                                                                                                              |
| Injective                   | Blockscout (`blockscout.injective.network`)                     | Always partial: it lists the token's ERC-20 transfers, and whether it also lists sends through Injective's bank module is not established                                                 |
| Tron                        | TronGrid                                                        | 20 pages of 200, one request a second                                                                                                                                                     |
| TON                         | TON Center                                                      | 20 pages of 100, about one request a second; mints and burns are not transfers and are not read                                                                                           |
| NEAR                        | NearBlocks (`api.nearblocks.io`), powered by NearBlocks.io APIs | 5 pages of 100, one request every 10 seconds                                                                                                                                              |
| Hedera                      | Hedera mirror node                                              | Each account from its creation; the mirror node answers about 60 days a page, 40 pages in all; partial when the value names a deleted account                                             |
| Stellar                     | Horizon                                                         | Always partial: SDF's Horizon keeps one year, and claimable balances, liquidity pool operations and trades are not payments                                                               |
| XRP Ledger                  | XRP Ledger cluster (full history)                               | 10 pages of 200, one request every 5 seconds; each transaction counts by how much it changed the address's trust line, so offers, AMM trades, checks, escrows and transfer fees count too |
| Arbitrum One, Solana        | none                                                            | Balance only: no provider without a key serves their token history                                                                                                                        |

A history read to its end shows received and sent totals, the transaction count and dates. One that
reaches its page limit, that its provider keeps only in part, or whose provider leaves out some
movements of the token (Injective, Stellar) is marked partial and shows no totals or dates rather
than wrong ones; its note says why, and for those two networks also what the read found. The
Injective history covers ERC-20 transfers only. If a history provider fails, the balance is still
shown and the history is marked unavailable. If a balance provider fails, that network's result
shows its balance as unavailable, the other networks are still read, and the summary shows a
partial balance that names the network it leaves out. A history that runs past two minutes is
stopped and marked unavailable as timed out. XRP Ledger amounts finer than 10^-30 are rounded toward
zero, and the note says so. On the EVM networks, Tron and Injective no token account exists, so a
zero balance there reads as no balance now, whatever the address did before. On Solana only the associated token account of the address is
read, which is where wallets receive the token; tokens held in any other token account are missed.

Moving the token pays the network's fee in its own coin (ETH, AVAX, TRX, SOL and so on), and each
result names that coin. The lookup does not read that coin's balance; look the address up under the
network's own coin to see whether it can pay the fee. See [Fees of a token
transfer](#deriver-stablecoin-fees).

Each provider sees the addresses it is asked about and your IP address. No API key is needed.

<a id="viewer-show-input"></a>

#### Show

The **Show** buttons beside the field reveal a viewing key or batch hidden behind dots, and hide it
again. They appear only while the field may hold an Orchard viewing key. The value itself does not
change; showing it only affects who can read the screen.

<a id="viewer-load"></a>

#### Load activity

Starts the lookup. Its label follows the coin and type, such as **Detect type & load activity**,
**Verify Identity & load activity** or **Scan complete shielded pool**. Lookups stay blocked until
the page's startup self-test has passed. Proof checks and complete indexed lookups can take a while.

<a id="viewer-cancel-clear"></a>

#### Cancel and Clear

**Cancel** stops the running lookup at its next step; a cancelled lookup is not offered for export.
**Clear** empties the lookup field and the Demeter key field, and removes the results. Browser
memory cannot be guaranteed to be erased, so close the page when you are done with a viewing key.

<a id="viewer-diagnostics"></a>

### Query and scan diagnostics

This panel stays visible during and after every query, so a failed query shows where it stopped:

- **State**: Idle, Running, then passed or failed.
- **Mode / network**: the type or coin and the network, such as `auto · mainnet`.
- **Remote source**: the provider being read.
- **Requests / pages**: how many requests or pool pages were made.
- **Height / protocol**: for proof-verified Dash reads, the platform height and protocol version of
  the proof.
- **Remote time** and **Timing**: the provider's time, and the remote, local and total durations
  in milliseconds.

The line below names the current stage, or the stage that failed.

<a id="viewer-results"></a>

### Results

The heading of the results panel names what was read, such as "Bitcoin address activity" or
"Recovered shielded activity". The summary gives the balance and totals, and a completeness line
says whether the history is complete or capped and what is missing. The **Activity ledger** lists
entries oldest to newest; for a batch, each value gets its own result, and failed values are listed
apart from the completed ones.

<a id="viewer-orchard-results"></a>

#### Orchard results

Orchard results list activity note by note, ordered by position in the shielded pool. The current
DAPI note query does not give a state-transition hash or an exact time for an encrypted note, so the
Viewer shows no transaction IDs or dates for them. "Sent outputs" leave out notes that also decrypt
as the wallet's own change. Protocol fees are not reconstructed.

<a id="viewer-export"></a>

#### Export loaded data: CSV, XLSX, JSON

Saves what is loaded; the files are built locally in the page:

- **CSV** and **XLSX**: for Dash, the query, proofs, balances and history of each lookup; the
  workbook has **Summary**, **Addresses**, **Identities**, **Orchard** and **Errors** sheets, the
  last for failed batch values. For other coins, one row per address (balance in atomic units,
  nonce, history totals, first and last seen, source) and, for Cardano, an extra **Transactions**
  sheet.
- **JSON**: the same data with its proof details.

Amounts stay exact integers in atomic units with their decimals. No private or viewing-key input
is included.

<a id="viewer-dash-specifics"></a>

### Dash: proof-verified Platform reads and local Orchard recovery

Two Dash features do not work like an ordinary block-explorer lookup. With **Proof-verified Platform
DAPI**, Platform balances, nonces, identities and DPNS names are read from Dash Platform evonodes
with GroveDB proofs, and the Dash Evo SDK in the page checks each proof against the platform state
before the value is shown. The evonode list comes from `quorums.mainnet.networks.dash.org`. With
**Local Orchard note recovery**, the Viewer fetches the whole shielded pool in pages of 2,048
encrypted notes and tries to decrypt every note with the viewing key inside the boundary; nobody
else learns which notes matched. Platform history and Dash Core history carry no proof; they come
from the Platform Explorer and DashScan indexes.

<a id="viewer-release-passport"></a>

### Release passport

The panel at the end identifies the build: version, release date, edition, build profile, the
runtime check of the Blob Worker, the self-test summary and the source/build fingerprint (SHA-256
of the sources, not of the HTML file). In the Multi-Chain Edition the Self-test cell has a second
line for the address checks of the coins besides Dash. Queries stay disabled until the
cryptographic runtime and the Blob Worker pass their known-answer checks; a check that fails is
named in red under the grid. [SELF_TESTS.md](SELF_TESTS.md) lists every check. The folded licences
list the embedded libraries and their licences.

<a id="inspector-overview"></a>

## PSBT & Multisig Inspector

The PSBT & Multisig Inspector decodes and builds Bitcoin and Dash scripts inside the page, with no
network connection. It reads partially signed transactions (PSBTs), raw scripts and output
descriptors. It also builds multisig and timelocked spending policies and watch-only multisig
wallets, verifies signed messages and decrypts BIP38-encrypted private keys. It never signs or
broadcasts a transaction, and the page's policy blocks network requests.

Each workflow has its own tab: **Inspect PSBT**, **Decode script**, **Build multisig policy**,
**Multisig wallet**, **Verify message** and **Decrypt BIP38**. A build can leave some of them out.

The Multi-Chain Edition handles [Bitcoin](#coin-bitcoin) and [Dash](#coin-dash). The Dash Community
Edition handles Dash only, with PSBT version 0, legacy Script and P2SH on Mainnet and Testnet;
SegWit, Taproot, Schnorr and MuSig2 are left out.

**⚠ Experimental. Test only with valueless examples or testnet funds until the scripts,
descriptors, imports and recovery procedure have been checked independently. Decode a PSBT before
signing it: it can hide a high fee, disguised change or misleading key paths.**

<a id="feature-psbt-decoder"></a>

### Inspect PSBT

**Inspect PSBT** decodes a partially signed transaction so you can see what a signer is about to
sign. Wallets pass a PSBT between each other until the transaction is complete
([BIP174](#standard-bip174)); version 2 ([BIP370](#standard-bip370)) carries the transaction in
separate fields instead of one unsigned transaction.

The page reads the PSBT, checks its `70736274ff` magic bytes and the key-value maps, names every
known field (BIP174, BIP370, the Taproot fields of
[BIP371](https://github.com/bitcoin/bips/blob/master/bip-0371.mediawiki) and the MuSig2 fields of
[BIP373](https://github.com/bitcoin/bips/blob/master/bip-0373.mediawiki)) and keeps unknown and
proprietary records visible. The chain rules you select decide how amounts and addresses are read.
The page checks relationships inside the PSBT, such as whether a supplied previous transaction
matches the input it funds. It does not verify signatures or query the blockchain.

Use it before you sign a PSBT that another wallet or person prepared: compare the outputs, amounts,
fee and change paths with what you expect. Dash Core PSBTs are read in version 0 only.

<a id="inspector-psbt-chain"></a>

#### Transaction format and address network

**Transaction format** chooses the parser, Bitcoin or Dash Core. You must choose it, because the
PSBT envelope does not say which chain it belongs to. **Address network** sets how output scripts
are shown as addresses: Mainnet, Testnet / Signet (they share address prefixes) or Regtest for
Bitcoin; Mainnet or Testnet for Dash.

<a id="inspector-psbt-input"></a>

#### PSBT · Base64 or hexadecimal

Paste the PSBT as Base64 (it starts with `cHNidP8`) or as hexadecimal (it starts with `70736274ff`).
The decoded PSBT may be at most 16 MiB. **Inspect PSBT** decodes it; **Clear** empties the field.
Changing the text, chain or network hides the previous result, so what you see always matches the
current fields.

<a id="inspector-psbt-summary"></a>

#### Decoded package summary

The summary at the top lists the chain parser, PSBT version, number of inputs and outputs, how many
input values were supplied, the signing state (unsigned, partly signed or finalised), whether UTXO
information is present for every input, whether [BIP32](#standard-bip32) key origins were supplied
for the signers, and how many unknown or pass-through records were kept. If there are unknown
records, the raw maps open automatically.

<a id="inspector-psbt-accounting"></a>

#### Transaction accounting and fee

**Supplied input total** and **Output total** add up the amounts. **Fee from supplied UTXOs (not
chain-verified)** is inputs minus outputs, shown only when every input carries its previous output.
**Fee / current unsigned size** divides that fee by the size of the unsigned transaction, in sat/vB
(duffs/vB for Dash). Signatures make the transaction larger, so this is not the final fee rate. All
amounts come from the PSBT itself and are not checked against the blockchain.

When the outputs add up to more than the supplied inputs, the fee reads "Negative" with the
shortfall, and the global row "Supplied inputs cover the outputs" of the verification matrix
reads **Failed**. BIP174 does not make this a decoding error, so the page still shows the whole
PSBT; such a transaction cannot be valid until its inputs or outputs change.

<a id="inspector-psbt-verification-matrix"></a>

#### Verification matrix

There is one table for the global map and one for each input. Each row names a relationship and its
status: **Internally verified** (the page checked it against data inside this PSBT), **Not
verified**, **Failed** or **N/A**. The rows cover the UTXO binding, PSBT framing and field schema,
redeem and witness script commitments, hash preimages, MuSig2 participant aggregation, Taproot
control blocks, PSBT v2 locktime requirements and whether the supplied inputs cover the outputs. Signature fields are checked for structure only,
so "Not verified" is expected on those rows.

<a id="inspector-psbt-signing-commitments"></a>

#### Signing commitments and transaction mutability

For each input, this part shows whether a signature is present, the signature protocol (ECDSA for
legacy and SegWit v0, Schnorr for Taproot, [BIP341](#standard-bip341)), the requested sighash type
(`SIGHASH_DEFAULT`, `ALL`, `NONE`, `SINGLE`, with or without `ANYONECANPAY`) and what that signature
commits to: this input, the other inputs and their sequences, the outputs, the input amount.
Replace-by-fee signalling, the locktime and the relative locktime are listed too. An unusual sighash
is flagged with "⚠ Unusual or inconsistent signing policy", because it lets others change parts of
the transaction after you sign.

Legacy `SIGHASH_SINGLE` differs from its SegWit and Taproot forms: it commits the output with the
same index as the input, and the earlier outputs only as blank placeholders, so their number is
fixed but their amounts and scripts are not. A witness output of another version, such as Pay to
Anchor (P2A, version 1 with a two-byte program) or a version 2 program, reads "Witness vN · no
signature hash defined": BIP141 leaves those versions without spending rules, and BIP341 defines
only native version 1 outputs with a 32-byte program, so a version 1 program inside P2SH reads the
same way.

<a id="inspector-psbt-transaction"></a>

#### Unsigned transaction, inputs and outputs

For a version 0 PSBT, this part shows the transaction ID (for a Dash special transaction it cannot
be computed from the PSBT alone), serialized size, virtual size, weight, version, Dash transaction
type, locktime and special payload. Each input shows the previous output `txid:vout`, its sequence
in hex and decimal, its value and the referenced output. Each output shows the amount, script type,
address, script ASM and scriptPubKey.

<a id="inspector-psbt-raw-maps"></a>

#### Raw / advanced PSBT maps

These are the exact key-value records of the global map, each input map and each output map, with
field name, key data, value and its interpretation. Unknown and proprietary fields are listed
unchanged, so nothing in the PSBT is hidden. Extended public keys, key origins, partial signatures,
Taproot keys and leaves and MuSig2 participant fields are decoded where the field type is known.

<a id="feature-script-decoder"></a>

### Decode script

**Decode script** takes raw Script hex, such as a redeem script `5221…53ae`, and decodes it
operation by operation. Each operation appears with its byte offset, its name or data push and its
meaning. The page turns a script into a policy only when it recognises the template with high
confidence (multisig, single key, hash locks, timelocks), because an arbitrary script has no unique
Miniscript form.

For a redeem or witness script the page also computes the addresses that commit to it: a P2SH
address for Bitcoin or Dash and, for Bitcoin, a P2WSH address. A scriptPubKey is decoded as it
stands, with the address it pays to.

Use it to check what a multisig or timelock script really requires before you fund its address, or
to read an output script copied from a block explorer. The field holds at most 65,536 characters.
The Dash Community Edition decodes legacy Dash Script.

<a id="feature-descriptor-decoder"></a>

### Decode descriptor

The same panel reads output descriptors and Miniscript ([BIP380](#standard-bip380) and related
BIPs), as wallets such as Nunchuk or Bitcoin Core export them. A descriptor is shown as a policy
tree: its spending paths, each with its availability, requirement, keys, preimages and locks; the
wrapper semantics; the checksum; and whether it is ranged (`*`). When the page can compile the
descriptor, it also shows the compiled script and the address of the chosen branch and index.

For Bitcoin, the panel covers common wallet descriptors, Taproot and MuSig2 (`musig(…)`,
[BIP390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki)), and Miniscript hashlock
and timelock trees, with BitcoinerLab Miniscript safety analysis. `rawtr()` is named after
[BIP394](https://github.com/bitcoin/bips/blob/master/bip-0394.mediawiki). Arbitrary descriptor
address expansion and private-key descriptors are not supported.

Silent Payments descriptors `sp()` follow
[BIP392](https://github.com/bitcoin/bips/blob/master/bip-0392.mediawiki), still a Draft, and every
valid one holds a private scan key: `sp(spscan…)`, `sp(spspend…)`, or `sp(scan, spend)` with a WIF
or `xprv` scan key. The panel accepts public keys only, so it refuses each of these and says why.
`sp()` with two public keys is not a valid BIP392 descriptor and gets its own refusal.

For Dash, it covers legacy `pk()`, `pkh()`, `sh()`, `multi()`, `sortedmulti()`, `addr()`, `raw()`
and supported legacy Miniscript, hashlock and timelock fragments. SegWit, Taproot, Schnorr, MuSig2
and their PSBT fields are refused.

<a id="inspector-script-chain"></a>

#### Chain and network

**Chain** chooses the script rules and address format: Bitcoin or Dash Core (Dash only in the Dash
Community Edition). **Network** chooses the address prefixes: Mainnet, Testnet / Signet or Regtest
for Bitcoin; Mainnet or Testnet for Dash.

<a id="inspector-script-role"></a>

#### Input represents

Tells the page which of the two kinds of script you pasted. The same bytes mean different things in
each role.

- **Redeem / witness script**: the script that a spender reveals when spending, such as a multisig
  script `52 21… 21… 52 ae`. The page decodes it and also shows the addresses that commit to it:
  the P2SH address (the HASH160 of the script) and, for Bitcoin, the P2WSH address (its SHA-256).
- **scriptPubKey**: the locking script of an output itself, as a block explorer shows it, such as
  `0020…` (a P2WSH output) or `a914…87` (a P2SH output). It is decoded as it stands, with the
  address it pays to; no wrapper address is computed.

Picking the wrong kind still gives a technically correct result, but a useless one: a P2SH
scriptPubKey treated as a redeem script yields the address of a script that nobody will use.

In the Dash Community Edition the first choice is a **redeem script** only: Dash has no witness
scripts, and the page shows the P2SH address. The example scriptPubKey is `a914…87`.

<a id="inspector-descriptor-branch"></a>

#### Descriptor multipath branch and wildcard index

A ranged descriptor stands for many addresses. A `<0;1>` in a key path describes two branches,
usually receive and change, and a trailing `*` covers a whole range of indexes. To decode one
concrete output, the page needs both choices:

- **Descriptor multipath branch**: **First / receive** takes the first number of `<0;1>`,
  **Second / change** the second.
- **Descriptor wildcard index**: the number that replaces `*`, from 0 to 2,147,483,647 (the last
  unhardened [BIP32](#standard-bip32) index).

The decoded script and address are those of that branch and index; the policy shown still describes
the whole descriptor. A descriptor without `<0;1>` or `*` ignores both fields, and so does a raw
script. For example, `wsh(sortedmulti(2,[…]xpub…/<0;1>/*,…))` with branch Second and index 5 decodes
the sixth change address of that wallet.

<a id="inspector-script-input"></a>

#### Script hex or output descriptor

Paste one raw script in hex, or one output descriptor, preferably with its 8-character checksum
after `#`. Examples: `522102…53ae` or, in the Multi-Chain Edition, `tr(xpub…/0/*,{multi_a(…)})#…`;
in the Dash Community Edition, `sh(sortedmulti(…))#…`. **Decode input** decodes it; **Clear**
empties the field. A descriptor that contains private keys is refused.

<a id="inspector-script-results"></a>

#### Decoded script results

- **Recognized policy**: the spending paths in words, or the inferred template for a raw script.
- **Compiled ASM**: the script as readable operations.
- **Direct classification**: the script type, the address it pays to where there is one and its
  size in bytes; for a descriptor, its type, checksum and whether it is ranged.
- Wrapper addresses (P2SH, P2WSH), and for a descriptor the spending-path cards, policy tree and
  descriptor structure.
- **Operations**: every operation with its byte offset and meaning.

<a id="feature-policy-builder"></a>

### Build multisig policy

**Build multisig policy** builds one spending script and its funding address from public keys: a
plain M-of-N multisig, or a policy with timelocks, a hashlock or several spending paths, such as
"two of three keys now, or one recovery key after a year". It neither creates a PSBT nor signs
anything.

The page writes the policy as Miniscript, compiles it with BitcoinerLab Miniscript, checks the
consensus limits of the chosen wrapper and the safety of the policy, and derives the address. The
result includes the descriptor to import into a watch-only wallet, the compiled script, a safety
analysis and what each wallet must support.

Nobody can rebuild the policy from the address alone. Back up the script, the public keys in their
exact order and the lock conditions; for HD cosigners also every master
[fingerprint](#concept-fingerprint), account xpub and the derivation convention. Many wallets cannot
sign custom branches automatically.

Use it to design and check a policy before funding it, and test a spend of every path with a small
amount first. The Dash Community Edition builds Dash P2SH policies only and has no custom
Miniscript.

<a id="inspector-builder-chain"></a>

#### Chain and network

**Chain**: Bitcoin or Dash Core (Dash only in the Dash Community Edition). Dash policies use Legacy
P2SH. **Network**: Mainnet, Testnet / Signet or Regtest for Bitcoin; Mainnet or Testnet for Dash.
The network changes only the address prefix, not the script.

<a id="inspector-output-wrapper"></a>

#### Output wrapper

Sets how the policy's script becomes an address and which limits apply.

- **Native P2WSH** (`bc1q…`): the address commits to the SHA-256 of the script. It is the usual
  choice for Bitcoin multisig. The witness script may be up to 10,000 bytes and plain multisig up to
  20 keys.
- **Legacy P2SH** (`3…` for Bitcoin, `7…` for Dash mainnet): the address commits to the HASH160 of
  the script, and the script may be at most 520 bytes. That is about 15 keys in plain multisig,
  because each compressed key takes 34 bytes.
- **Taproot P2TR · Tapscript policy**: the policy becomes one script leaf behind an unspendable
  "nothing up my sleeve" internal key, so only that script can spend; nobody can bypass it with a
  key-path signature ([BIP341](#standard-bip341)). Keys are converted to x-only form and multisig
  uses `multi_a`.
- **Taproot P2TR · MuSig2 key path**: one aggregate key ([BIP327](#standard-bip327)) that all
  participants sign for together. It has no script, so it is N-of-N only, without a timelock, and
  every signer must support the MuSig2 nonce and partial-signature protocol.

In the Dash Community Edition, and for Dash in the Multi-Chain Edition, the only wrapper is
**Legacy P2SH**, with the 520-byte limit.

<a id="inspector-policy-shape"></a>

#### Policy shape

Each shape is a set of spending paths, and its option label names them. A "now" path is open at
once; a "later" path opens only after the timelock under [Additional
condition](#inspector-timelocks) has passed.

- **Plain / HODL multisig**: M-of-N. Its optional lock delays every spend.
- **HTLC-like**: M-of-N plus a 32-byte secret ([hashlock](#inspector-hashlock)) now, or the
  fallback keys later.
- **Staged recovery**: one primary key now, or a first recovery key after the first lock, or a
  second recovery key after the second lock.
- **Recovery key**: M-of-N now, or exactly one recovery key later.
- **Recovery multisig**: M-of-N now, or R-of-K recovery keys later.
- **Flexible multisig**: a primary M-of-N now, or a backup committee later.
- **Decaying multisig**: M-of-N now, and a lower threshold of the same keys later.
- **Expanding multisig**: M-of-N now, and a larger key set (the same keys plus additional ones)
  later.
- **Escalating timelocked recovery**: M-of-N now, recovery keys after the first lock, emergency keys
  after the second.
- **Custom Bitcoin Miniscript**: your own Miniscript fragment (Multi-Chain Edition, Bitcoin only).

Any shape with a timelock or a hashlock, including plain multisig with a lock, needs wallets and
signers that support its exact Miniscript policy. Before funding, test a spend of each path with a
small amount. The Dash Community Edition offers every shape except custom Miniscript.

<a id="inspector-key-order"></a>

#### Key order

The order of the public keys is part of the script, so a different order gives a different script
and address.

- **BIP67 sorted · `sortedmulti()`** ([BIP67](#standard-bip67)): the keys are sorted by their bytes.
  Every cosigner gets the same address however the keys were listed. This is the default.
- **Supplied order · `multi()`**: keeps the keys in the order entered. Choose it only to match an
  existing wallet that used that exact order.

For Taproot the keys are x-only, and the supplied option reads **Supplied x-only order ·
`multi_a()`**. MuSig2 always uses the sorted order. The same choice applies in the
[multisig wallet](#feature-multisig-wallet).

<a id="inspector-required-signatures"></a>

#### Required signatures

The M in M-of-N: how many of the listed keys must sign on the immediate path. It must be from 1 to
the number of keys, and a policy takes at most 20 keys, the limit of one CHECKMULTISIG script. For staged recovery it is fixed at 1; for MuSig2 it equals the number of
participants, because all must sign.

<a id="inspector-timelocks"></a>

#### Additional condition (timelocks)

A timelock delays a spending path. There are two kinds, and they behave differently:

- An **absolute** lock opens at a block height (**Spend after block height**, below 500,000,000) or
  at a moment in time (**Spend after Unix time**, 500,000,000 or more, in seconds). It is the same
  for every coin sent to the address. Script: `OP_CHECKLOCKTIMEVERIFY`, Miniscript `after(n)`
  ([BIP65](#standard-bip65)).
- A **relative** lock counts from the confirmation of each coin received, so every payment waits its
  own full delay. **Spend N blocks after confirmation** takes at most 65,535 blocks. **Relative time
  after confirmation** counts units of 512 seconds, at most 65,535 units, about 388 days; a time is
  rounded up to whole units, so the delay is never shorter than asked. Script:
  `OP_CHECKSEQUENCEVERIFY`, Miniscript `older(n)`
  ([BIP68](https://github.com/bitcoin/bips/blob/master/bip-0068.mediawiki),
  [BIP112](https://github.com/bitcoin/bips/blob/master/bip-0112.mediawiki)).

**Lock value** takes the number, at least 1 and at most 2,147,483,647. **Time unit** (seconds,
minutes, hours, days or months) applies to relative time; months here are 30 days. Unix time is
compared with the median time of the last 11 blocks, which runs behind the clock
([BIP113](https://github.com/bitcoin/bips/blob/master/bip-0113.mediawiki)). For an absolute lock,
the spending transaction must not use a final sequence number.

<a id="inspector-public-keys"></a>

#### Compressed public keys

One key per line, 1 to 20 keys: 33-byte compressed secp256k1 public keys in hex, starting with `02`
or `03`. Each must be a valid point and none may repeat. An account xpub is refused here; use the
[multisig wallet](#feature-multisig-wallet) for xpubs. The label changes with the shape, as in
"Primary compressed public key · exactly one" for staged recovery. See [public
keys](#concept-public-key).

<a id="inspector-recovery-keys"></a>

#### Recovery keys and their threshold

The keys of the delayed path, one per line, and **Recovery/backup required signatures**, the R of
R-of-K. The label names their role: timelocked fallback keys (HTLC-like), the one recovery key,
backup committee keys, additional expansion keys (expanding multisig) or recovery keys. A decaying
multisig reuses the primary keys, so it asks only for the threshold.

<a id="inspector-second-lock"></a>

#### Second recovery lock

For staged and escalating recovery: the lock of the last fallback path, with the same kinds as the
[first lock](#inspector-timelocks), its value and, for relative time, its unit. It should open after
the first lock, to keep the fallback order.

<a id="inspector-hashlock"></a>

#### Hashlock commitment

The HTLC-like shape adds a hashlock to the immediate path: besides the signatures, the spender must
reveal a 32-byte secret, the preimage, whose hash equals the digest entered here. Spending puts the
preimage on the blockchain, where anyone can read it; this is how the other party of a swap learns
it.

- **Hashlock commitment** chooses the hash: `sha256` and `hash256` (double SHA-256) give 32-byte
  digests, entered as 64 hex digits; `ripemd160` and `hash160` (SHA-256, then RIPEMD-160) give
  20-byte digests, 40 hex digits. Use the one the other party's contract expects.
- **Commitment digest hex**: the digest itself.

Miniscript hashlocks require a preimage of exactly 32 bytes. The [preimage
calculator](#inspector-preimage-calculator) makes the digests of a phrase. Do not treat a hashlock
as a backup: if the preimage is lost, that path is closed for good.

<a id="inspector-ranged-keys"></a>

#### Concrete output for ranged descriptor

For staged recovery, a key may be given as a descriptor key with `<0;1>` and `*`, such as
`[fingerprint/48'/0'/0'/2']xpub…/<0;1>/*`. Such a key stands for many keys; these fields pick the
ones used for the address shown:

- the first or second multipath branch, usually receive (0) or change (1);
- **Wildcard index**, the number that replaces `*`, from 0 to 2,147,483,647.

Scure BIP32 derives the chosen child keys. With P2WSH or Taproot, the descriptor shown keeps the
whole range, so a wallet can import every address. A P2SH address is exported as a `raw()`
descriptor of this one address, so keep the ranged keys to make the others. In the Dash Community
Edition every policy is P2SH, so the export is always that one address.

<a id="inspector-emergency-keys"></a>

#### Emergency or second recovery keys

For escalating recovery: **Emergency compressed public keys**, one per line, and **Emergency
required signatures**, used after the [second lock](#inspector-second-lock). For staged recovery the
same field takes exactly one **Second delayed recovery compressed public key**, and no threshold is
asked.

<a id="inspector-custom-miniscript"></a>

#### Custom Bitcoin Miniscript

Available in the Multi-Chain Edition for Bitcoin only. **Bitcoin script context** chooses SegWit v0
P2WSH (`multi`, compressed keys) or a Taproot script path (`multi_a`, x-only keys, behind the
standard unspendable NUMS internal key with one leaf). **Custom Miniscript fragment** takes the
policy, such as `and_v(v:pk(02…),or_i(sha256(…),older(144)))`. BitcoinerLab validates types and
compiles key checks, timelocks, the four hashlocks, AND/OR/threshold combinators and the wrappers
`a s c t d v j n l u`.

<a id="inspector-preimage-calculator"></a>

#### Local 32-byte preimage and HTLC commitment calculator

Type a phrase (kept only in this page, masked until **Show**) and press **Calculate**. A phrase of
exactly 32 UTF-8 bytes becomes the preimage as it is; a phrase of any other length is hashed with
SHA-256 first to get 32 bytes. The page shows the UTF-8 bytes, the 32-byte preimage, which rule
applied, and the `sha256()`, `hash256()`, `ripemd160()` and `hash160()` commitments. **Use in HTLC**
copies the commitment into the hashlock field. Anyone who learns the phrase can spend the hashlock
path.

<a id="inspector-policy-results"></a>

#### Generated policy

After **Build address & scripts**:

- **Funding address** and **Multisig threshold** of each branch.
- **Requirement**: every spending path in words, with the key order.
- **Wallet compatibility**: what wallets and signers must support; custom P2SH policies are marked
  "ADVANCED CUSTOM".
- **Portable output descriptor**, with checksum: `sh(…)`, `wsh(…)` or `tr(…)`; a custom P2SH policy
  is exported as `raw(…)` of its scriptPubKey, which watches the address but does not carry the
  policy.
- **Miniscript fragment**, **Compiled Script ASM**, **Miniscript safety analysis**, **Policy
  expression**, **Policy script / Tapscript leaf** (the redeem or witness script) and
  **scriptPubKey**.

<a id="inspector-dash-import"></a>

#### Dash Core import commands

For Dash policies the page also writes the commands that import the policy into Dash Core:

- **Full policy descriptor · Dash Core v21+**: an `importdescriptors` command for the GUI console.
- **Legacy wallet only · importmulti**: a `dash-cli importmulti` command.
- **Fallback · descriptor wallet watch address only**: imports only the address.
- **RPC request JSON**: the request for the chosen method; **Save RPC JSON** saves it.

They use `timestamp:"now"`, so Dash Core scans only from the current time. If the address has
already received funds, replace it with an early timestamp or `0` before importing.

<a id="feature-multisig-wallet"></a>

### Multisig wallet

**Multisig wallet** builds a watch-only multisig wallet from cosigners' public material. Given one
compressed child public key per cosigner, it builds one concrete address. Given account xpubs or
Dash Core signer descriptors, it derives a range of receive and change addresses and writes the
descriptors and import commands for a watch-only wallet.

For each index, the child key of every cosigner at the same branch and index goes into one multisig
script, which is hashed into a P2SH or P2WSH address. The results rebuild automatically whenever the
keys, threshold, network, order, wrapper, branches or range change.

Every cosigner must use the same keys, order, wrapper and derivation family, or the addresses will
differ. Verify the same receive and change addresses with every cosigner before funding. Public keys
do not contain or recover private keys.

For Dash, the page follows the Purpose48 P2SH paths `m/48'/5'/account'/0'` (mainnet) or
`m/48'/1'/account'/0'` (testnet), a convention outside BIP48, which defines only the script types 1'
and 2', or Dash Core signer `pkh(…/0/*)` descriptors from
`listdescriptors`, which the page combines into `sh(sortedmulti(…))`. The Dash Community Edition
builds P2SH only.

<a id="inspector-wallet-settings"></a>

#### Wallet settings

- **Chain** and **Network**, as in the other panels; mainnet needs `xpub`, testnet `tpub`.
- **Output wrapper**: Legacy P2SH (1 to 15 keys) or, for Bitcoin, Native P2WSH (1 to 20 keys).
- **Key order policy**: [BIP67 sorted or supplied order](#inspector-key-order).
- **Required signatures**: 1 to the number of keys.
- **Start index** and **End index for xpub ranges**: default 0 to 19, the first 20 entries; at most
  200 addresses per branch at once.
- **Branches**: **Receive /0** and **Change /1**.

<a id="inspector-wallet-keys"></a>

#### Compressed child public keys or account xpubs

One cosigner per line; the page detects the input type. If every line is a compressed child public
key, one concrete address is built; if every line is an xpub or tpub (optionally with its key origin
`[fingerprint/path]`) or a checksummed public signer descriptor, a ranged wallet is derived. Never
paste a private descriptor. Use one child key from each signer at the same agreed branch and index.
See [extended keys](#concept-extended-keys).

<a id="inspector-wallet-results"></a>

#### Multisig wallet outputs

A table of addresses with their use, path and address. **Basic** shows those columns; **Advanced**
adds the public keys, scriptPubKey and redeem script of each row. The **Receive addresses** and
**Change addresses** tabs switch between branches. Rows can be selected (**Select all**, **Select
none**, **Invert selection**).

<a id="inspector-wallet-export"></a>

#### Copy and save

**Clipboard format** chooses human-readable structured text, plain values or a tab-separated table.
**Copy addresses**, **Copy public keys** and **Copy selected** copy the selected rows of both
branches; **Copy all displayed fields** copies the shown tab in the shown mode. **Save selected**
saves the selected rows as `multisig-wallet-selected.txt` or `.tsv`.

<a id="inspector-wallet-import"></a>

#### Descriptors and import commands

Advanced mode shows the receive and change descriptors, an **Import command** that creates a blank
watch-only descriptor wallet and runs `importdescriptors` with the chosen range, the same request as
**Import JSON**, and **Derivation details** with every key origin and the index range. The command
uses `timestamp "now"`; for a wallet that is already in use, replace it with the time of its
earliest use and rescan.

<a id="feature-message-verification"></a>

### Verify message

**Verify message** checks a signed message, which proves that whoever controls an address signed
this exact text. It only verifies, so no private key is asked for or needed.

For Bitcoin, [BIP322](#standard-bip322) signatures in the legacy, simple, full and proof-of-funds
formats are checked by the pinned btcutil verifier and its Bitcoin Script engine; a signature
prefixed `smp`, `ful` or `pof` names its format, and unprefixed simple signatures from before BIP322
was final are still accepted. Older 65-byte compact signatures ([BIP137](#standard-bip137)) are
checked for P2PKH addresses. BIP322 allows the compact format for P2PKH only, so for a P2SH, SegWit
or Taproot address a compact signature, Electrum's or Trezor's alike, is refused with "Compact
signature format not accepted for this address type" instead of a VALID or INVALID result; such an
address needs a BIP322 signature.

For Dash, the page checks Dash Core compact P2PKH signatures with the Dash signed-message domain
`DarkCoin Signed Message:\n`.

A valid result means only that the signature matches the address and the exact message, byte for
byte. It does not prove who you are talking to, and a message that differs by a single space fails.

<a id="inspector-verify-inputs"></a>

#### Signature protocol, address, message and signature

- **Signature protocol**: Bitcoin or Dash Core; **Address network** sets the address prefixes.
- **Claimed signer address**: the address the signer claims.
- **Exact message**: the message text exactly as signed.
- **Signature**: Base64. For Dash it must decode to 65 bytes with a header byte from 27 to 34.

**Verify signature** runs the check; **Clear** empties the fields. Any edit hides the previous
result.

<a id="inspector-verify-results"></a>

#### Verification result

- **Result**: VALID or INVALID for the claimed address and exact message.
- **Format**: such as BIP-322 simple, BIP-322 full, BIP-322 proof of funds, Bitcoin compact P2PKH
  (BIP137) or Dash Core compact P2PKH with a compressed or uncompressed key.
- **Message domain**: the BIP322 tagged hash or the signed-message prefix used.
- **Address checked** and the **Recovered public key**: the key that a compact signature (Dash Core
  or Bitcoin BIP137) recovers. A BIP322 proof does not expose its key.
- **Time constraints**: timelocks reported by a BIP322 proof, or "Not applicable".

<a id="feature-bip38-decrypt"></a>

### Decrypt BIP38

**Decrypt BIP38** recovers private keys from [BIP38](#standard-bip38) encrypted keys, the `6P…`
strings that paper wallets and some exports use ([format](#format-bip38)). The encrypted keys, the
password and the recovered keys stay in this page.

The password is normalised to Unicode NFC and stretched with scrypt (N = 16,384, r = 8, p = 8,
64-byte output; about 16 MiB of memory per key), salted with the 4-byte address hash in the key. The
second half of the result is the AES-256 key that decrypts the stored block, and the first half
unmasks it; the page then derives the address and checks it against the address hash, so a wrong
password or a wrong coin or network fails instead of giving a wrong key. Only keys without EC
multiplication (prefix bytes `0x01 0x42`) are supported; keys made from an intermediate code are
refused.

Use it to recover a paper wallet. Sweep the recovered key into a new wallet address rather than
importing it.

<a id="inspector-bip38-inputs"></a>

#### Coin, network, keys and password

- **Coin** and **Address network**: the original coin and network; they decide the address and WIF
  version.
- **Encrypted private keys · BIP38 · one per line**: up to 200 keys, separated by lines, spaces,
  commas or semicolons; repeats are read once. Each must start with `6P`.
- **BIP38 password**: masked until **Show**.

**Decrypt keys** decrypts the keys one at a time ("Decrypting 3 of 10…"); **Clear** empties the
fields and results.

<a id="inspector-bip38-results"></a>

#### Recovered keys

One card per key: **Verified P2PKH address**, **Public-key encoding** (compressed or uncompressed),
**Private key · WIF** ([format](#format-wif)) and **Private key · hexadecimal**, each with a copy
button. The private keys stay hidden until **Show private keys**. A key that fails shows "could not
be decrypted with this password and network". Verify the address against your backup before
importing.

<a id="inspector-release-passport"></a>

### Release passport

The panel at the end identifies the build: version, release date, runtime (offline main thread),
edition, build profile, the startup self-test summary and the source/build fingerprint (SHA-256 of
the sources). Every workflow stays blocked until this build's features pass their known-answer
tests; a check that fails is named in red under the grid. [SELF_TESTS.md](SELF_TESTS.md) lists
every check. The folded lines below the grid hold the full self-test's results, what this build
reads and the embedded libraries with their licences.

<a id="inspector-passport-full-self-test"></a>

#### Run the full self-test (Inspector)

Repeats the startup checks with the slower vectors, such as BIP-322 and BIP38, using public test
data only. The line under the button gives the summary, "Every check passed: n checks in t s", or
names the check that failed, and the Self-test cell's "Full:" line shows the result.

<a id="inspector-passport-full-results"></a>

#### Full self-test results (Inspector)

The folded line "Full self-test results (n)", which appears after the full self-test has run; after
a failure it reads "(n passed, 1 failed)". It holds a table of every check with its time; the check
that failed is the last row, in red, and the table opens by itself on a failure.

<a id="inspector-passport-scope"></a>

#### What this build reads

A folded line with the scope of this build's Inspector: which PSBT versions, scripts, policies,
descriptors and MuSig2 fields it decodes and checks, and what it leaves out, such as signing and
broadcasting. A custom build lists only the features it contains.

<a id="method-overview"></a>

## Backup and recovery methods

The Deriver can write one wallet in several backup forms. This chapter compares those forms as methods. For each one it covers what the method protects against and what it leaves open, which other wallets and devices can read the result, and how a backup made with it gets lost. The panels and their fields are described in the Deriver chapters; every section here links to its panel section and to its standard.

| Method                                            | Splits?                                | Encrypts?                                  | Hand-checkable?                                       | Standard                                                                                              | Wallets and devices that read it                                                       |
| ------------------------------------------------- | -------------------------------------- | ------------------------------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [SeedQR](#method-seedqr)                          | No                                     | No                                         | Standard form: digits map to words by hand            | [SeedSigner SeedQR](https://github.com/SeedSigner/seedsigner/blob/dev/docs/seed_qr/README.md)         | SeedSigner and camera signers that follow its format; 12 and 24 words only by the spec |
| [SLIP-39 shares](#method-slip39)                  | Yes, one group here (up to 16 shares)  | Optional SLIP-39 passphrase                | No                                                    | [SLIP-0039](https://github.com/satoshilabs/slips/blob/master/slip-0039.md)                            | Trezor reads the shares, but opens a different wallet (see below)                      |
| [SSKR shares](#method-sskr)                       | Yes, up to 16 groups of up to 16       | No                                         | No                                                    | [BCR-2020-011](https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md) | Blockchain Commons tools, MnemoCode                                                    |
| [Codex32](#method-codex32)                        | Yes, threshold 2 to 9, up to 31 shares | No                                         | Yes: checksum, split and recovery on paper            | [BIP93](https://github.com/bitcoin/bips/blob/master/bip-0093.mediawiki)                               | BIP93 implementations; in BIP39-entropy mode they open a different wallet              |
| [Gordian Seed Envelope](#method-gordian-envelope) | Through an SSKR permit                 | Yes: ChaCha20-Poly1305 under permits       | No                                                    | [Gordian Envelope draft](https://datatracker.ietf.org/doc/draft-mcnally-envelope/)                    | Blockchain Commons envelope tools; the BIP39 passphrase assertion is this tool's own   |
| [MHFE](#method-mhfe)                              | No                                     | Yes: password, Argon2id at 2 GiB per round | No                                                    | [MHFE specification](https://github.com/hobby-eng/mhfe-spec) (experimental)                           | The mhfe program; any BIP39 wallet reads the container as an unrelated wallet          |
| [MnemoCode](#method-mnemocode)                    | Optional SSKR shares                   | No: masking with dates, not encryption     | Partly: codes map to words with the public word table | [MnemoCode](https://github.com/hobby-eng/mnemocode) (own format)                                      | MnemoCode; its SSKR shares without Seedshift also in other SSKR tools                  |
| [BIP85 child seeds](#method-bip85)                | No                                     | No                                         | No                                                    | [BIP85](https://github.com/bitcoin/bips/blob/master/bip-0085.mediawiki)                               | Wallets that implement BIP85, such as COLDCARD, derive the same children               |
| [BIP38 keys](#method-bip38-encrypt)               | No                                     | Yes: scrypt and AES-256, one key at a time | No                                                    | [BIP38](https://github.com/bitcoin/bips/blob/master/bip-0038.mediawiki)                               | Software that imports BIP38 keys; the Inspector's BIP38 decryption                     |

Four more Deriver features belong to recovery without being a backup format. [Multisig](#method-multisig) rebuilds a shared wallet's addresses from its cosigners. The [Wallet Matcher](#method-wallet-matcher) finds which phrase and path produced a known address. [Message signing](#method-message-signing) proves that you control an address. [Silent Payments](#method-silent-payments) needs its own kind of restore.

Some rules hold for every method. Each backup panel takes the BIP39 phrase and, apart from Seed Envelope and Codex32's master-seed mode, leaves the BIP39 passphrase out, so the passphrase needs a backup of its own. Each result must be compared with the original wallet: the Seed Diagnostic shows the wallet's [fingerprint](#concept-fingerprint) beside the source phrase and beside every restored phrase. They do not reveal the phrase. A backup that has never been restored is untested, so rehearse the restore before you rely on it. Every panel works in this page, without network access, and keeps nothing after the page closes. The browser cannot guarantee that its memory is erased, though, so use an offline computer you trust. Both editions include every method in this chapter except Silent Payments, which the Dash Community Edition leaves out.

<a id="method-shamir"></a>

### Shamir secret sharing

**The idea.** [Shamir's secret sharing](https://dl.acm.org/doi/10.1145/359168.359176) (Adi Shamir, 1979) splits a secret into n shares so that any k of them rebuild it, and fewer than k say nothing about it. That is the "k-of-n" threshold. The secret is the constant term of a random polynomial of degree k − 1, and each share is one point on that polynomial. Any k points fix the polynomial and its constant term, while fewer than k points fit every possible secret equally well. SLIP-39 and SSKR do the arithmetic byte by byte in the field GF(256). Codex32 works character by character in GF(32), the field of its 32-character alphabet, and that is what makes it possible to compute by hand.

**What fewer than k shares reveal.** Nothing about the secret's value. They still show the metadata each share carries openly:

- the set identifier, which ties the shares of one split together (15 bits in SLIP-39, 16 bits in SSKR, four characters in Codex32);
- the threshold, and in SLIP-39 and SSKR the group structure: how many groups exist, how many are needed, and the index of the share's group and of the share inside it;
- the length of the secret, because each share is as long as the secret, so a share tells a 12-word phrase from a 24-word one.

A finder learns that a share belongs to a wallet backup and how many more shares to look for. Keep shares as private as the phrase itself.

**Why splitting the words by hand is dangerous.** A common improvisation cuts a 12-word phrase over three cards so that any two cards together hold all 12 words, which gives each card 8 words. One card then leaves only 4 words unknown: 2,048^4 = 2^44 combinations, of which the BIP39 checksum lets through about 2^40. A search of that size is within reach of a determined attacker with a few graphics cards. A card that holds half of a 24-word phrase leaves the other 12 words to guess, which is still out of reach, but now every card is required and losing one loses the wallet. Shamir shares avoid both problems: one share below the threshold leaves the full strength of the secret, and any k of the n shares are enough.

**What Shamir sharing does not do.** It does not encrypt: any k shares give the secret to whoever holds them. The computer that makes the shares sees the whole secret, and the computer that restores it sees it again, so both should be offline and trusted. The shares are not verifiable on their own: SLIP-39 and SSKR shares carry a digest that detects a wrong combination when the threshold is 2 or more, but nothing proves a share genuine before restore. Rehearse a restore from the written shares and compare the fingerprint. Methods that use Shamir sharing in this tool: [SLIP-39](#method-slip39), [SSKR](#method-sskr), [Codex32](#method-codex32), the SSKR permit of [Seed Envelope](#method-gordian-envelope) and the shares of [MnemoCode](#method-mnemocode). They are not compatible with each other: shares of one scheme cannot be combined with shares of another.

<a id="method-seedqr"></a>

### SeedQR

**What it does.** SeedQR writes a BIP39 phrase as a QR code, so a camera-equipped signing device can read the phrase from paper instead of having it typed. The [SeedQR panel](#feature-seedqr) writes Standard SeedQR (four decimal digits per word, the word's index in the English BIP39 list) or CompactSeedQR (the entropy bytes without the checksum). The format belongs to [SeedSigner](https://github.com/SeedSigner/seedsigner/blob/dev/docs/seed_qr/README.md); the underlying phrase is [BIP39](#standard-bip39).

**Threat it addresses.** Typing errors and the exposure of typing a phrase on a device's keypad: a QR is read in one step and either decodes completely or not at all. It is a transcription method, not a protection.

**Threat it does not address.** Anyone who sees or photographs the QR has the wallet. Most phone cameras decode the Standard form into digits, and the digits map to words with nothing but the public word list. A hidden SeedQR (a Standard SeedQR kept as the hidden record of a decoy QR, built with MnemoCode) shows ordinary scanners a contact card or a web address instead. That is camouflage, not encryption: anyone who reads the raw bytes of the QR finds the record.

**How the tool does it.** The encoding runs in this page from the phrase in the field or the [linked phrase](#deriver-linked-phrase); the QR is drawn with error-correction level L (`apps/key-derivation/src/ui/recovery-seedqr.ts`). Decode reads typed digits, a CompactSeedQR payload or a QR image file chosen on this computer. Nothing is stored; the result is concealed until shown.

**Compatibility.** SeedSigner's specification documents 12- and 24-word phrases only: Standard 25×25 and 29×29 modules, Compact 21×21 and 25×25. This tool also writes 15-, 18- and 21-word phrases (60 to 84 digits, or 20, 24 and 28 bytes in the compact form). Those lengths are outside the published format, and a device may refuse them or misread a compact payload whose length it does not expect. A hidden SeedQR can be read only by this Deriver or by MnemoCode followed by SeedQR decoding: SeedSigner sees the decoy text. SeedQR assumes the English word list and has no field for a language.

**Failure and loss.** The QR adds no redundancy beyond level L, which restores about 7 % of damaged modules; a creased, faded or partly covered print may stop scanning. The digits printed next to the code, or the written words, are the fallback. The BIP39 passphrase is never part of a SeedQR. Use a [split](#method-shamir) or an [encrypted](#method-mhfe) form when no single sheet should hold the whole wallet.

<a id="method-slip39"></a>

### SLIP-39 shares

**What it does.** [SLIP-0039](https://github.com/satoshilabs/slips/blob/master/slip-0039.md) (SatoshiLabs, status Final) splits a master secret into word shares with [Shamir sharing](#method-shamir), in up to 16 groups of up to 16 shares. Each share is a list of words from SLIP-39's own list of 1,024 words, 10 bits per word, with a 3-word RS1024 checksum that detects miscopied words. The [SLIP-39 panel](#feature-slip39) splits the entropy of a BIP39 phrase and restores that phrase; see also [SLIP-39 in Standards](#standard-slip39).

**How the tool does it.** The code is a TypeScript port of Trezor's [python-shamir-mnemonic](https://github.com/trezor/python-shamir-mnemonic) (`packages/recovery-backup/src/slip39.ts`):

- Master secret: the phrase's entropy, 16 to 32 bytes; SLIP-39 refuses less than 128 bits and an odd number of bytes, which every BIP39 length passes.
- Groups: Encode makes one group with group threshold 1, from "Shares required" and "Shares created", each 1 to 16; a threshold of 1 is refused for more than one share. Decode reads sets of several groups as well, such as those other software makes.
- Passphrase: optional, printable ASCII only (code points 32 to 126). It encrypts the master secret with a four-round Feistel network whose round function is PBKDF2-HMAC-SHA256.
- Iteration exponent: 1, the default, so 10,000 × 2^1 = 20,000 iterations in all, 5,000 per round. A set that asks for more work than that needs a second confirmation before restore.
- Extendable flag: set by default ("Current SLIP-39 · extendable — recommended"); "Legacy SLIP-39 · non-extendable" clears it. With the flag set, the identifier is not part of the encryption salt, so further share sets can be made later for the same secret and passphrase. With the flag cleared, the 15-bit identifier is the salt, as in older software.
- Identifier: 15 random bits for each set.

Restore runs in a worker and can be cancelled; nothing is stored, and the entropy buffers are overwritten after use as far as JavaScript allows.

**Threat it addresses.** Theft or loss of one storage place: with 2-of-3 shares in three places, one stolen share gives nothing and one lost share costs nothing.

**Threats it does not address.** A quorum of shares in the wrong hands gives the wallet unless the SLIP-39 passphrase is also known. The passphrase has no check: a wrong or missing one restores a different, valid-looking phrase without any error. SLIP-39 states that there is no way to verify the passphrase, so compare the fingerprint. They do not reveal the phrase.

**⚠ This panel and a Trezor read the same shares as different wallets. The panel stores BIP39 entropy as the master secret and turns it back into BIP39 words, whose seed comes from PBKDF2 over the words and the BIP39 passphrase. A Trezor that restores these shares uses the decrypted master secret directly as its BIP32 seed (SLIP-39: a wallet "MUST use the BIP-0032 master seed as the SLIP-0039 master secret"), and opens a different, empty wallet. The reverse holds too: shares made on a Trezor restore here to a valid BIP39 phrase that does not open the Trezor wallet. On a Trezor, the device passphrase is applied as the SLIP-39 passphrase, not as a BIP39 passphrase.**

**Compatibility.** The share words and checksum follow SLIP-39 exactly, and the page's self-test recovers an official SLIP-39 vector. Any SLIP-39 reader therefore accepts the shares. Only this tool, or another tool that also treats the master secret as BIP39 entropy, gets the original phrase back. SLIP-39 itself calls BIP-39 and SLIP-39 incompatible; the panel's mapping is a deliberate choice, made so that an existing BIP39 wallet can be split and restored.

**Failure and loss.** Losing more than n − k shares loses the wallet. A forgotten SLIP-39 passphrase cannot be detected, only searched for. The BIP39 passphrase is not part of the shares. Shares from different sets do not combine, even for the same phrase, because each set has its own identifier. For a backup in several groups, use [SSKR](#method-sskr) or [MnemoCode](#method-mnemocode); for a wallet that was created on a Trezor, use the Trezor's own recovery.

<a id="method-sskr"></a>

### SSKR shares

**What it does.** SSKR (Sharded Secret Key Reconstruction, [BCR-2020-011](https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md)) is Blockchain Commons' [Shamir sharing](#method-shamir) format. It splits a secret in two levels: a threshold of shares inside each group, and a threshold of groups across them. The [SSKR panel](#feature-sskr) splits the entropy of a BIP39 phrase; [How SSKR groups work](#deriver-threshold-groups) explains the two thresholds.

**How the tool does it.** The shares are made and read by MnemoCode's WebAssembly (release 0.3.0, vendored byte for byte; `packages/recovery-mnemocode-wasm/source.json`), which links the Blockchain Commons `sskr` crate 0.12.0. The limits are at most 16 groups of at most 16 shares (`packages/recovery-backup/src/sskr-limits.ts`), with a member threshold of 1 only for a group of one share. Randomness comes from the browser's `crypto.getRandomValues`. Each share holds a 5-byte header (a 16-bit identifier, the group threshold and count, the group index, the member threshold and the member index) and a value as long as the secret. The panel writes it as Compact UR (`ur:sskr/…`) or as full Bytewords, words of four letters that carry a CRC-32 checksum; Decode reads both, mixed, and every other form MnemoCode writes.

**Threat it addresses.** Loss or theft of a storage place, with more structure than one group allows. For example: group 1 is "2 of 3" held by family, group 2 is "3 of 5" held by friends, and both groups are required. No single circle can restore the wallet alone, and each can lose some of its shares.

**Threats it does not address.** SSKR does not encrypt. BCR-2020-011 drops SLIP-39's passphrase on purpose and leaves encryption to a higher layer. Any quorum gives the phrase, and every share shows its thresholds and the length of the secret. The BIP39 passphrase is not included; [Seed Envelope](#method-gordian-envelope) with an SSKR permit protects the entropy and the passphrase together.

**Compatibility.** BCR-2020-011 is designed so that the same seed gives the same keys through BIP39 or SSKR: the secret is the BIP39 entropy, as here, so SSKR tools of Blockchain Commons such as [seedtool-cli](https://github.com/BlockchainCommons/seedtool-cli-rust) restore the same phrase. This tool's tests do not include shares made by seedtool. SSKR is not compatible with SLIP-39, although its header follows SLIP-39's layout.

**Failure and loss.** A group with fewer shares than its threshold does not count. Too few complete groups, and the secret is lost. Shares of two different splits do not combine, because their identifiers differ. A Bytewords share with a miscopied word fails its checksum rather than giving a wrong result. MnemoCode's share repair (the [Forgotten](#deriver-mnemocode-repair-shares) tab) can search for a missing word of a share.

<a id="method-codex32"></a>

### Codex32 (BIP93)

**What it does.** [BIP93](https://github.com/bitcoin/bips/blob/master/bip-0093.mediawiki) (Informational, Draft) writes a secret as a Bech32-style string under the prefix `ms` with a long error-correcting checksum, and splits it with [Shamir sharing](#method-shamir) over GF(32). Each string carries the threshold, a four-character identifier and a share index. The [Codex32 panel](#feature-codex32) makes an unsplit secret (threshold `0`, index `s`) or shares with a threshold from 2 to 9 and up to 31 shares (`apps/key-derivation/src/index.html`, fields `codex32-threshold` and `codex32-count`). See also [BIP93 in Standards](#standard-bip93).

**By hand.** Codex32 was designed so that every step works with pen and paper and lookup tables: computing and checking the checksum, making shares and recovering the secret. The companion booklet [Codex32: An Illustrated Secret Sharing Guide](https://secretcodex32.com/) provides paper volvelles (rotating wheels, such as the Recovery Wheel) and worksheets for random characters, translation and checksums. A share set can therefore be checked years later without trusting any computer. BIP93 states that the checksum detects any error of up to 8 characters and can correct up to 4 substituted characters or up to 8 unreadable ones.

**How the tool does it.** [rust-codex32](https://github.com/apoelstra/rust-codex32) 0.1.0 compiled to WebAssembly (`packages/recovery-codex32-wasm/rust/Cargo.toml`), checked with the BIP93 vectors. The secret lengths are 16, 20, 24, 28, 32 and 64 bytes (`packages/recovery-codex32-wasm/rust/src/record.rs:5`). Random shares come from the browser's random source; nothing is stored. The identifier field starts as `safe`. It is visible metadata on every share, not a secret, so a distinct identifier per backup keeps sets from being mixed up.

**Two contents.** "BIP39 entropy" stores the phrase's 16 to 32 bytes and restores the words, without the BIP39 passphrase. "BIP32 master seed" stores the 64-byte seed made from the phrase and its passphrase, and restores the wallet but not the words: PBKDF2 cannot be reversed. A Codex32 string does not say which content it holds, so choose the same one when restoring.

**⚠ BIP93 defines the Codex32 secret as the BIP32 master seed itself. A wallet that imports a 16- to 32-byte Codex32 string made here in "BIP39 entropy" mode uses those bytes directly as its seed and opens a different wallet from the one the BIP39 phrase opens. For a string that other BIP93 software should open as the same wallet, use "BIP32 master seed" (64 bytes); BIP93 calls itself "semi-convertible" with BIP39's 512-bit seeds for this reason.**

**Threats.** It protects against loss or theft of single places, as other Shamir schemes do, and against copying errors better than any other method here. It does not encrypt: an unsplit string, or any threshold of shares, is the whole wallet. Hand computation keeps the secret off computers, but it also puts it in front of the person computing.

**Compatibility and loss.** The booklet's site noted in 2022 that no Bitcoin wallet imported Codex32 yet. Treat this tool, rust-codex32 and the paper method as the readers you can count on. Shares are not compatible with SLIP-39 or SSKR. Beyond the checksum's correction bound a string is lost; a wrong content choice on restore gives the wrong wallet without an error.

<a id="method-gordian-envelope"></a>

### Gordian Seed Envelope

**What it does.** A [Gordian Envelope](https://datatracker.ietf.org/doc/draft-mcnally-envelope/) is Blockchain Commons' structured, deterministic CBOR container, carried as `ur:envelope/…`. The [Seed Envelope panel](#feature-gordian-envelope) stores the entropy of a BIP39 phrase in it with the type "seed", an optional name and note, and optionally the BIP39 passphrase. It then locks the whole envelope so that any one of several permits opens it. It is the only method here that encrypts and can also split.

**What is encrypted, and how.** The code is `packages/recovery-envelope-wasm/rust/src/lib.rs`, built on `bc-envelope` 0.43.0 and `bc-components` 0.31.1 (with `bc-crypto` 0.14.0, `argon2` 0.5.3, `chacha20poly1305` 0.10.1 and `sskr` 0.12.0 in `Cargo.lock`). With at least one permit:

- A random 32-byte content key encrypts the whole envelope: the entropy, the name, the note and the passphrase assertion. `Envelope::encrypt` wraps the envelope first and then encrypts it as one subject, using IETF ChaCha20-Poly1305 ([RFC 8439](https://www.rfc-editor.org/rfc/rfc8439)), so the name and the note are encrypted as well.
- A password permit derives a 32-byte key with Argon2id at the `argon2` crate defaults that `bc-crypto` uses: 19 MiB of memory (19 × 1024 KiB), 2 iterations, 1 lane, and a 16-byte random salt per permit. That key wraps the content key.
- A recipient permit wraps the content key for an X25519 public key.
- An SSKR permit splits the content key into SSKR groups and writes one envelope record per share. The records then hold the encrypted envelope and a share of the key, and a quorum of them opens it.

Without any permit, the envelope is plain CBOR with no encryption at all, and the panel refuses to include the BIP39 passphrase in it.

**Threat it addresses.** A single sheet or file that is found: someone who cannot satisfy a permit sees an encrypted envelope and its permits, not the seed, the name or the note. It keeps the entropy and the BIP39 passphrase together, so a restore needs no second backup. Several permits give several independent ways in, for example a password for yourself, a recipient key for an heir, and SSKR shares for a group of trustees.

**Threats it does not address.** Argon2id at 19 MiB and 2 iterations costs an attacker little per guess. Blockchain Commons fixed these parameters for interoperability, and raising them would break other readers. A container password must therefore be long and random on its own. Anyone who satisfies any one permit gets everything inside, the stored passphrase included. A recipient key derived from the wallet being protected is convenient but circular: losing that wallet loses the key (see [the recipient section](#deriver-envelope-recipient-section)).

**Compatibility.** The envelope, its permits and the seed type follow Blockchain Commons' libraries, so their tools read it, for example [seedtool-cli](https://github.com/BlockchainCommons/seedtool-cli-rust), which uses envelopes for seeds with metadata; this tool's tests do not include envelopes made by seedtool. The BIP39 passphrase assertion `ckd-bip39-passphrase` is this tool's own: other software keeps it as an unknown assertion and does not apply it.

**Failure and loss.** A forgotten password with no other permit loses the wallet. A lost recipient private key does the same, and so do too few SSKR records. An SSKR record cannot be combined with a record of another envelope. Protection is all or nothing: there is no hint and no partial recovery.

<a id="method-mhfe"></a>

### MHFE encrypted phrase

**What it does.** MHFE (Memory-Hard Feistel Encryption) encrypts a BIP39 phrase under a password into a container that is itself a valid BIP39 phrase: 24 words by default, or as long as the phrase for 12 to 21 words. The container can be written on the same paper or steel as any phrase, and the right password gives the exact phrase back. The construction is this project author's and is defined in the [MHFE specification](https://github.com/hobby-eng/mhfe-spec). It is experimental and has not been reviewed by independent cryptographers. The [MHFE panel](#feature-mhfe) describes the rounds, the formats and the speed in this page; [Getting started](https://github.com/hobby-eng/mhfe#getting-started) in the mhfe README explains the difference between the MHFE password and the BIP39 passphrase.

**Threat it addresses.** A backup that is found or copied. Without the password the container is a phrase like any other. Each guess costs 12 Argon2id calls over 2 GiB of memory one after another at the default settings, and a PIM or a higher memory level multiplies that cost (see [PIM and memory level](https://github.com/hobby-eng/mhfe#settings-pim-and-memory-level)). On a 24-word container every other password opens another valid wallet, which can serve as a [hidden wallet](https://github.com/hobby-eng/mhfe#several-passwords-and-hidden-wallets) behind one you could disclose under pressure.

**Threats it does not address.** A weak password: memory-hardness slows each guess but cannot make a guessable password safe; see [the MHFE password](https://github.com/hobby-eng/mhfe#mhfe-password). A compromised computer at the time of encryption or recovery. A flaw in the construction itself, which is new and unreviewed. The BIP39 passphrase is not inside the container. A same-length container also cannot tell a wrong password from the right one: every password gives a valid phrase, shown as not verified (see [24 words or the same length](https://github.com/hobby-eng/mhfe#24-words-or-the-same-length)).

**How the tool does it.** The page embeds MHFE's 0.8.0 browser package unchanged (`packages/recovery-mhfe-wasm/source.json`). It runs memory level 0 only, stores nothing, empties password fields when an operation starts and ends each worker after its job. Higher levels and the process protections of a native program need the [mhfe command-line program](https://github.com/hobby-eng/mhfe#getting-started).

**Compatibility.** Only MHFE, the native program or this page, decrypts a container. Any ordinary wallet accepts the container as a BIP39 phrase and opens an unrelated, empty wallet. That is the camouflage, and also a trap for an heir who does not know about the password.

**Failure and loss.**

- Forgotten password: the phrase is lost. A [check word](https://github.com/hobby-eng/mhfe#a-check-word) lets one mistyped or forgotten password word be repaired.
- Forgotten PIM or memory level: nothing in the container records them. They can only be searched for, each try a full recovery.
- Damaged container words: [repair words](https://github.com/hobby-eng/mhfe#mhfe-repair) on a separate card mend them without the password.
- Change password and new settings make a new container, and every hidden wallet changes with it.

Rehearse with [mhfe check](https://github.com/hobby-eng/mhfe#mhfe-check) from the written container, and run the [self-test](https://github.com/hobby-eng/mhfe#mhfe-self-test) on the computer you will recover on. For a new 24-word wallet, Generate & Derive offers the [MHFE wallet check](#deriver-wallet-check).

**⚠ Keep the original backup until a rehearsal from the written container matches your wallet's fingerprint. They do not reveal the phrase.**

<a id="method-mnemocode"></a>

### MnemoCode

**What it does.** [MnemoCode](https://github.com/hobby-eng/mnemocode) writes a BIP39 phrase in another form: English words, word numbers, Unicode codes or colours, optionally masked first with a date-based shift (Seedshift). It can also split the result into SSKR shares, hide its record in an ordinary-looking QR code, and print it on cards or in a cross-stitch pattern. It is this project author's own development, run here as MnemoCode's WebAssembly, release 0.3.0, vendored byte for byte. The [MnemoCode panel](#feature-mnemocode) describes the [transformation modes](#deriver-mnemocode-mode) and the [representations](#deriver-mnemocode-representation).

**Threat it addresses.** Casual discovery. A sheet of colour codes, a stitched picture or a QR that shows a contact card does not look like a wallet backup. With Seedshift, the visible phrase is a valid decoy that opens another wallet, and the real one needs the dates as well.

**Threats it does not address.** Camouflage is not encryption, and MnemoCode's output is not authenticated. Anyone who knows MnemoCode reads a Direct backup straight away, since its formats and word table are public. Seedshift adds only as much as the dates are hard to guess, and dates that relate to you can be guessed. The [hidden QR](https://github.com/hobby-eng/mnemocode/blob/main/docs/HIDDEN_QR.md) is visible to any tool that reads a QR's raw bytes. Treat a MnemoCode backup as secret material, as you would the phrase.

**Shares.** [Split into Shamir shares](#deriver-mnemocode-split) makes standard [SSKR](#method-sskr) shares of the phrase, or of the masked phrase with Seedshift, from 2 to 16 shares in one group. Fewer than the threshold reveal no part of the phrase, but each shows the identifier, the thresholds and the phrase's length. The mode and the dates are not stored in the shares.

**Compatibility.** MnemoCode and this page read every form. A Direct backup in English words is an ordinary BIP39 phrase. SSKR shares made without Seedshift restore in any SSKR tool; with Seedshift those tools give the masked phrase, which opens the decoy wallet.

**Failure and loss.** A wrong date gives no error, only a different valid phrase, so keep the dates separately in exact `DD-MM-YYYY` form, and compare the restored phrase with the original fingerprint. They do not reveal the phrase. With Original Seedshift, keep the original last word as well. MnemoCode's [Forgotten](#deriver-mnemocode-forgotten-words) tab searches for forgotten words, codes, date digits or share elements within limits. More in the MnemoCode README: [Transformation modes](https://github.com/hobby-eng/mnemocode#transformation-modes) and [Split into shares](https://github.com/hobby-eng/mnemocode#4-split-into-shares).

<a id="method-mnemocode-cards"></a>

### MnemoCode cards, SeedStitch and the heirs' sheet

**What it does.** The `mnemocode-cards` feature prints a MnemoCode backup as recovery material. [Printable cards](#feature-mnemocode-cards) (PDF, PNG or JPEG) look like design samples and carry the codes, with extra random decoy codes, or the Shamir shares last split, in the form they are written in. [SeedStitch](#deriver-mnemocode-stitch) hides the phrase in the thread legend of a cross-stitch pattern made from your own picture ([SeedStitch](https://github.com/hobby-eng/mnemocode/blob/main/docs/SEEDSTITCH.md)). The [instructions for heirs](#deriver-mnemocode-heirs) is a sheet with no secret on it, which explains how to restore the backup with this page ([A guide for heirs](https://github.com/hobby-eng/mnemocode/blob/main/docs/HEIRS.md)).

**Threat it addresses.** A backup that must survive in plain sight and be found by the right people. A card set or a framed stitching does not announce itself, and the heirs' sheet tells your heirs what they hold and how to use it, without giving them the secret before they need it.

**Threats it does not address.** Each real card shows part of the encoded phrase. The cards are not Shamir shares, so every real card is needed, and without Seedshift anyone who knows MnemoCode reads the phrase from them. The card files keep the codes in their design metadata (XMP), so a copied file holds the backup in machine-readable form. A pattern's legend holds the masked or, with Direct, the actual phrase. Decoy codes and decoration hide nothing from someone who knows the format.

**Compatibility.** Only MnemoCode and this page read cards, card files and patterns. Decode reads the codes from the files or a PDF legend; a photograph or scan of a printed sheet is not read, and codes are then typed by hand. When typing them, choose the phrase's word count so that the decoy codes are left out.

**Failure and loss.** A lost card of an encoded phrase loses the backup; cards of Shamir shares survive as long as a threshold of them remains. A QR printed at another size may fail to scan, so print at actual size. Keep the heirs' sheet apart from the backup, and keep the dates and mode where the heirs can find them when the time comes. See [Cards and QR codes](https://github.com/hobby-eng/mnemocode#cards-and-qr-codes) in the MnemoCode README.

<a id="method-bip85"></a>

### BIP85 child seeds

[BIP85](https://github.com/bitcoin/bips/blob/master/bip-0085.mediawiki) derives independent secrets from one wallet: child BIP39 phrases, WIF keys, xprvs and raw entropy, each at its own path and index. The [child seeds panel](#feature-bip85) lists the applications and paths; see also [BIP85 in Standards](#standard-bip85).

**As a backup method.** One backup of the parent phrase and its BIP39 passphrase restores every child: a hot wallet, a phrase for a device, a wallet for a family member. For each child, a note of the application, the length and the index is enough; the child phrases themselves need no paper. The wallets also stay apart: a child phrase handed to a device or a person reveals neither the parent nor the other children, because each child comes from a hardened key through HMAC-SHA512.

**Limits of the method.** The parent is a single point of failure. Anyone with the parent phrase and passphrase can recompute every child, and losing the parent loses the means to recreate them; a child is not a backup of the parent. A changed parent passphrase gives different children. A forgotten index means trying indices from 0 upward, and the [Wallet Matcher](#method-wallet-matcher) can test candidate child phrases against a known address, so write down the index of every child in use.

The derivation runs in the page's derivation worker; nothing is stored, and the result stays concealed until shown. Wallets that implement BIP85, for example [COLDCARD](https://coldcard.com/docs/bip85/), derive the same children from the same parent, application, length and index, and a child phrase is an ordinary BIP39 phrase that any wallet opens.

<a id="method-bip38-encrypt"></a>

### BIP38 encrypted private keys

[BIP38](https://github.com/bitcoin/bips/blob/master/bip-0038.mediawiki) encrypts one private key under a password into a `6P…` string. The [BIP38 option](#feature-bip38-encrypt) encrypts the keys shown in the derivation results, for Bitcoin Legacy P2PKH and the Dash Core, legacy mobile and CoinJoin rows; [BIP38 in Standards](#standard-bip38) and [the BIP38 format](#format-bip38) give the construction.

**As a backup method.** It suits single keys: a paper wallet, a key handed to an importer, a sweep key kept apart from the phrase. Whoever finds the sheet also needs the password, and scrypt with N = 16384, r = 8, p = 8 makes each guess slow. It backs up nothing else: the recovery phrase still derives every key and needs its own protection.

**Limits of the method.** scrypt slows a weak password down but does not make it safe. The string carries a 4-byte hash of the address, so anyone can check whether it belongs to a given address, and then look up that address's balance, without the password. A forgotten password loses that copy of the key; the key can still be derived again from the phrase, if the phrase survives.

The derivation worker computes each displayed key again and encrypts it, one by one with a visible count, using the compressed public key (flag 0xE0); nothing is stored. Software that imports non-EC-multiplied BIP38 keys reads the strings, and so does the Inspector's [BIP38 decryption](#feature-bip38-decrypt). Some tools assume uncompressed keys in their BIP38 mode and show a different Legacy address for the same key.

<a id="method-multisig"></a>

### Multisig wallets

A multisig wallet needs m of n cosigner keys to spend, so that no single key, device or person controls the funds, and fewer than m keys can be lost or stolen without loss. The [Multisig panel](#feature-multisig) rebuilds such a wallet's addresses, scripts and watch-only descriptor from its cosigners, given as BIP39 phrases or as account extended public keys. The rules come from [BIP67](#standard-bip67), [BIP48](#standard-bip48), [BIP87](#standard-bip87), [output descriptors](#standard-bip380) and, for MuSig2, [BIP327](#standard-bip327).

**What a multisig backup needs.** Spending needs m private keys. Finding the wallet's addresses at all needs all n public keys, together with the script type, the threshold, the derivation paths and the key order. A frequent loss: m phrases survive, but the other cosigners' extended public keys and the descriptor do not, and the addresses cannot be rebuilt. The descriptor holds no private key; keep a copy of it with every cosigner's backup.

**Limits of the method.** Typing every cosigner's phrase into one page undoes the protection while the page is open, so enter extended public keys for the cosigners whose phrases need not be there, and work offline. Keys are derived in a worker, private keys stay hidden unless shown, and nothing is stored. The panel does not sign: the descriptor imports into wallets that read output descriptors, such as Bitcoin Core, as a watch-only wallet, and spending goes through a PSBT and the cosigners' own wallets or devices. A wrong key order or path gives other addresses without any error, so compare the first address with one you know. With fewer than m private keys left, the funds cannot be spent. The Dash Community Edition offers Dash P2SH only.

<a id="method-wallet-matcher"></a>

### Wallet Matcher

The [Wallet Matcher](#feature-wallet-matcher) is a recovery method for an unclear situation, not a backup format. It finds which of several candidate phrases, each with its passphrase, produced an address you know, and on which account, branch, index and [derivation path](#concept-derivation-path). Typical cases are a box of old paper backups with one known receiving address, a restored wallet that shows no funds because the original software used another path, a [BIP85](#method-bip85) child whose index was not written down, and a phrase restored from [shares](#method-shamir) or an [encrypted container](#method-mhfe) that should be confirmed before funds move.

It guards against a mistaken recovery: you see which phrase and path belong to an address before relying on them. It does not guess passphrases or missing words. Every candidate is typed with its passphrase on its own line, so all of them sit in one page, and that page should run offline. The search runs in workers and no phrase or address leaves the page. The code limits a run to 1,000 known addresses, 21 accounts and 5,000 indices per branch; the [panel section](#feature-wallet-matcher) lists the other limits. A wallet that used an account or index outside the ranges searched is reported as "no match", which can also mean a wrong passphrase or the wrong coin, so widen one thing at a time. To search by balance or from public keys, use the [Discovery Scanner](#feature-seed-discovery), which queries public providers.

<a id="method-message-signing"></a>

### Message signing

[Message signing](#feature-message-signing) proves control of a derived address by signing a text with its private key, in the format each coin's wallets use: [BIP322](#standard-bip322) or compact [BIP137](#standard-bip137) signatures for Bitcoin, [EIP-191](#standard-eip191) for EVM networks, and the formats of the other coins. After a restore it serves two purposes. It shows a support desk, an heir's lawyer or a counterparty that the restored phrase controls the address, without moving funds. And a signature made with the restored key and verified against the expected address confirms that the restore gave the right wallet.

The private key stays in the derivation worker and only the signature comes back; a message is at most 64 KiB of UTF-8 text (`packages/crypto-core/src/signing-message.ts:1`). Verification uses public data only, here or in the Inspector's [message verification](#feature-message-verification). A signature binds the exact message, and a message can be worded to look like something else, so sign only text you have read in full. A signature proves control at the time of signing, not that the funds are still there. A compact Bitcoin signature is also valid for the Bitcoin Cash address of the same key, and a verifier that expects another format may refuse a signature, for example a BIP322 signature where it expects a legacy compact one. The Dash Community Edition offers the Dash compact format only.

<a id="method-silent-payments"></a>

### Silent Payments

[BIP352](https://github.com/bitcoin/bips/blob/master/bip-0352.mediawiki) gives a Bitcoin wallet one reusable `sp1…` address, from which each payer makes a new Taproot output that only the receiver can find. Outsiders cannot connect those outputs to the published address or to each other. The [Silent Payments panel](#feature-silent-payments) derives the scan and spend keys from the phrase and shows the address and its labels; see [BIP352 in Standards](#standard-bip352).

**What a backup must cover.** The phrase restores the scan and spend keys, and with them the address. It does not bring the payments back the way an ordinary wallet does, because there is no list of addresses to look up. A restoring wallet must scan every eligible transaction since the wallet's first use, with the scan key, and finds labelled payments only for the labels it scans for. Keep a note of the wallet's start date and of the label numbers you have published.

Only wallets that support BIP352 receiving can find and spend the outputs; the same phrase restored into a wallet without BIP352 looks empty. Whoever has the scan private key sees every incoming payment, though cannot spend it. This page derives public data only, keeps the private keys in its worker and does not scan the blockchain. Not in the Dash Community Edition.

<a id="coins-and-networks"></a>

## Coins and networks

Every coin and network the tools know has a section here, in the order of the coin menus: Bitcoin first, then the other coins alphabetically by the name the menus show. The connected tools group the EVM networks under "EVM networks" and the account networks under "Other networks"; each group stays together, in alphabetical order, at the place its group name takes in the alphabet. A coin's section names the tools that offer it, its networks, its curve and key tree, the form of its addresses and the paths wallets use. For the connected tools it also names the public provider that answers a lookup, what that provider sees and which limits apply.

The four tools treat coins differently:

- The **Deriver** (Key Derivation tool) derives keys and addresses from a recovery phrase without any network access. It offers Bitcoin, Dash, Ethereum, Litecoin, Dogecoin, Bitcoin Cash, Zcash, XRP, Tron, Ethereum Classic, Cosmos, Injective, Solana, Stellar, NEAR, Hedera, TON and Cardano, and the stablecoins [USDT](#coin-usdt) and [USDC](#coin-usdc) on the networks of those coins where their issuers mint them. A coin with several ways of deriving keys has one tab per way; see [Derivation type](#deriver-derivation-type).
- The **Discovery Scanner** and the **Activity Viewer** are the connected tools. They read public data from the providers named in each coin's section: Bitcoin, Cardano, Dash, Ethereum and the other EVM networks (BNB Chain, Polygon, Arbitrum One, OP Mainnet, Base, Avalanche C-Chain, Gnosis, Ethereum Classic), and Solana, XRP, Stellar, NEAR, Tron, Cosmos, Injective, Hedera and TON.
- The **PSBT & Multisig Inspector** reads Bitcoin and Dash transactions, scripts and descriptors offline.

The Dash Community Edition has Dash only, in every tool. A provider of a connected tool sees the addresses, stake addresses or account IDs it is asked about, the IP address the request comes from and the time of each request; a recovery phrase, a private key or an extended key never leaves the page. The Scanner sends only public values that it derived locally: addresses, stake addresses or, for Dash identities, public-key hashes.

<a id="coin-bitcoin"></a>

### Bitcoin

**Tools:** Deriver, Discovery Scanner (seed, watch-only and custom paths), Activity Viewer and PSBT & Multisig Inspector, in the Multi-Chain Edition. **Networks:** mainnet and testnet in every tool. **Curve and keys:** [secp256k1](#curve-secp256k1) keys in a [BIP32](#standard-bip32) tree under the path `m/purpose'/coin_type'/account'/branch/index`, where coin type is 0 on mainnet and 1 on testnet, branch 0 holds receive addresses and branch 1 change addresses. Extended keys are written `xpub`/`xprv` on mainnet and `tpub`/`tprv` on testnet; private keys as [WIF](#format-wif) with version 0x80 (testnet 0xef).

The Deriver has four tabs, one per address type; Taproot is selected first. The [Silent Payments](#feature-silent-payments) tab and the shared [multisig wallet](#feature-multisig) also work with Bitcoin.

**Connected tools.** Balances are read in batches of at most 100 addresses: on mainnet from Blockchain.com's balance endpoint (`blockchain.info`), then BlockCypher (`api.blockcypher.com`), then Blockchain.com's multi-address endpoint; on testnet BlockCypher alone. If every batch source fails, each address is read from the Esplora APIs of Blockstream.info and then mempool.space, three at a time, with a 15-second timeout and up to three attempts. Address history comes from those Esplora APIs, at most 20 pages of 25 transactions per address. The Scanner checks receive and change addresses of all four types (100 per branch by default) and keeps scanning until 20 unused addresses follow the last used one. Its watch-only scan takes an account or branch xpub or a checksummed `pkh()`, `sh(wpkh())`, `wpkh()` or `tr()` descriptor. No API key is needed.

<a id="coin-bitcoin-legacy"></a>

#### Legacy · BIP44

Path template `m/44'/coin_type'/account'/branch/index` (coin type 0 on mainnet, 1 on testnet), from [BIP44](#standard-bip44) ([text](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)). Each key pays to a P2PKH output; the address is the [Base58Check](#format-base58check) of version 0x00 and the key's HASH160, so mainnet addresses begin with `1` and testnet addresses with `m` or `n`. The descriptor form is `pkh()`. This is the type of the first HD wallets and of any wallet that shows addresses starting with 1. It costs the most in fees of the four types, so pick it to recover or watch an old wallet, not for new funds.

<a id="coin-bitcoin-nested-segwit"></a>

#### Nested SegWit · BIP49

Path template `m/49'/coin_type'/account'/branch/index`, from [BIP49](#standard-bip49) ([text](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki)). The key's SegWit P2WPKH script is wrapped in a P2SH output (P2SH-P2WPKH, descriptor `sh(wpkh())`), so the address is Base58Check with version 0x05 and begins with `3` on mainnet and `2` on testnet. Wallets used this type when SegWit was new and many senders could not yet pay to Bech32 addresses. Pick it when your wallet's receive addresses begin with 3 and were made from a recovery phrase; a 3… address can also be a multisig script, which this tab does not derive.

<a id="coin-bitcoin-native-segwit"></a>

#### Native SegWit · BIP84

Path template `m/84'/coin_type'/account'/branch/index`, from [BIP84](#standard-bip84) ([text](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki)). Each key pays to a P2WPKH output (descriptor `wpkh()`), written in [Bech32](#format-bech32) ([BIP173](#standard-bip173)) with the prefix `bc` on mainnet and `tb` on testnet, so addresses begin with `bc1q` or `tb1q`. Fees are lower than with Legacy and Nested SegWit, and a single key's address is shorter to check than a script's. Use it when your addresses begin with bc1q; a bc1q address that is longer than usual is a P2WSH script, such as a multisig wallet, which this tab does not derive.

<a id="coin-bitcoin-taproot"></a>

#### Taproot · BIP86

Path template `m/86'/coin_type'/account'/branch/index`, from [BIP86](#standard-bip86) ([text](https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki)). The child key becomes the internal key of a P2TR output ([BIP341](#standard-bip341)) with no script path: the output key is the internal key tweaked by its own hash, and the address is that x-only key in Bech32m ([BIP350](#standard-bip350)), beginning with `bc1p` on mainnet and `tb1p` on testnet. The descriptor form is `tr()`. The Deriver selects this tab first. Use it when your wallet's addresses begin with bc1p. A Taproot wallet that spends through scripts or MuSig keys has different outputs.

<a id="coin-bitcoin-cash"></a>

### Bitcoin Cash

**Tools:** Deriver only, Multi-Chain Edition. **Network:** mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1) in a BIP32 tree, path `m/44'/coin_type'/account'/branch/index` with receive (0) and change (1) branches; extended keys use Bitcoin's `xpub`/`xprv` versions and private keys are WIF with version 0x80. **Addresses:** P2PKH in [CashAddr](#format-cashaddr) form with the prefix `bitcoincash:` (addresses begin `bitcoincash:q…`); Advanced mode also shows the legacy Base58Check form of the same key hash (version 0x00, beginning with 1), which Bitcoin Cash wallets still accept. Message signing follows the format of Electron Cash and Trezor.

The coin split from Bitcoin in 2017, and wallets differ in the coin type they kept, so the Deriver has two tabs.

<a id="coin-bitcoin-cash-coin-type-145"></a>

#### BIP44 · coin type 145

Path template `m/44'/145'/account'/branch/index`. 145 is Bitcoin Cash's own coin type in the [SLIP-44](#standard-slip44) registry ([list](https://github.com/satoshilabs/slips/blob/master/slip-0044.md)); the layout is [BIP44](#standard-bip44)'s. Addresses are P2PKH in CashAddr form (`bitcoincash:q…`), with the legacy `1…` form in Advanced mode. This is the tab the Deriver selects first, and the path that Bitcoin Cash wallets created after the fork use. Choose it for a wallet that was made as a Bitcoin Cash wallet; if its addresses do not appear here, try coin type 0.

<a id="coin-bitcoin-cash-coin-type-0"></a>

#### BIP44 · coin type 0

Path template `m/44'/0'/account'/branch/index`: Bitcoin's own [BIP44](#standard-bip44) path, with Bitcoin Cash addresses. Wallets made before or right after the 2017 fork kept this coin type, so the same phrase holds coins on both chains at the same paths, and the Bitcoin Legacy tab shows the same key hashes as Bitcoin addresses. Addresses are shown as CashAddr (`bitcoincash:q…`) with the legacy `1…` form in Advanced mode. Use this tab when a phrase that held Bitcoin before August 2017 should also hold Bitcoin Cash, or when coin type 145 shows nothing.

<a id="coin-cardano"></a>

### Cardano

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition. **Network:** mainnet only. **Curve and keys:** [Ed25519](#curve-ed25519) keys derived by BIP32-Ed25519 below one of [CIP-3](#standard-cip3)'s master keys, on [CIP-1852](#standard-cip1852)'s path `m/1852'/1815'/account'/role/index` (1815 is Cardano's SLIP-44 coin type). **Addresses** ([CIP-19](#standard-cip19)): the base address of a payment key and the account's stake key (`addr1q…`), the enterprise address of a payment key alone (`addr1v…`), and the reward or stake address of the stake key (`stake1u…`). Keys are shown with CIP-5 prefixes such as `stake_xvk`.

The Deriver has one tab per master key and a Role field. A BIP39 passphrase changes all Cardano keys; Yoroi, Lace and Trust Wallet use none.

**Provider: Demeter.** Both connected tools read Cardano from Demeter's Blockfrost-compatible API at `cardano-mainnet.blockfrost-m1.dmtr.host`, and only with your own Demeter API key. To get one, sign up at [demeter.run](https://demeter.run), create a Cardano mainnet port of the Blockfrost-compatible API on the Free tier, and enrol the Demeter project in the free-tier program within 30 days. Paste the key into the field "Your Demeter API key (Cardano mainnet)". The page sends it only to that host, in the `project_id` header of its Cardano requests, refuses redirects, and keeps it in the field while the page is open; it is never saved, exported or shown in results, and Clear or reloading the page removes it. A value that looks like a recovery phrase or private key is refused and not sent. Demeter sees each address and stake address looked up, your IP address, and that the lookups came from your Demeter account.

**Limits:** one request at a time, at least 210 ms apart (the Free tier allows 5 a second); after an HTTP 429 the page waits as asked, at most 60 seconds, then retries once. Lists are read 100 entries per page, at most 20 pages (2,000 entries). A stake lookup takes 1 to 10 stake addresses. The Viewer reads the newest 20 transactions of an address by default, at most 200. The Scanner reads the stake accounts of each master key through a 20-account post-use gap and, under each used account, the further stake keys `/2/1`, `/2/2`… with a look-ahead of 5.

<a id="coin-cardano-icarus"></a>

#### Icarus

Master key: CIP-3's Icarus key ([CIP-3](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/README.md)), PBKDF2-HMAC-SHA512 of the passphrase salted with the phrase's BIP39 entropy (not the BIP39 seed), 4096 rounds, 96 bytes. Below it, path template `m/1852'/1815'/account'/role/index` ([CIP-1852](https://github.com/cardano-foundation/CIPs/blob/master/CIP-1852/README.md)). Addresses are `addr1q…` base addresses with the account's stake key, plus the `addr1v…` enterprise form and the `stake1u…` stake address. Yoroi, Lace, Daedalus (Shelley wallets), Trust Wallet and Trezor use this key; the Deriver selects it first. It is the right tab unless the wallet is a Ledger or BitBox02 device, or a 24-word Trezor wallet made with older firmware.

<a id="coin-cardano-ledger"></a>

#### Ledger

Master key: CIP-3's Ledger key, made from the BIP39 seed (the 64 bytes that BIP39's PBKDF2 gives from phrase and passphrase), not from the phrase's entropy as Icarus does. Path template `m/1852'/1815'/account'/role/index`, the same [CIP-1852](#standard-cip1852) layout, and the same `addr1q…`, `addr1v…` and `stake1u…` address forms. Ledger devices and BitBox02 derive this key, so their addresses always differ from those of the Icarus tab for the same words. Use it when the wallet was created on, or restored into, a Ledger or a BitBox02; see [CIP-3](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/README.md) for the exact construction.

<a id="coin-cardano-icarus-trezor"></a>

#### Icarus-Trezor

Master key: CIP-3's Icarus-Trezor variant, which older Trezor firmware used for 24-word phrases: the PBKDF2 salt is the entropy followed by the phrase's checksum byte. For a phrase of 12 to 21 words the key is exactly Icarus's, so the two tabs show the same addresses; only 24-word phrases differ. Path template `m/1852'/1815'/account'/role/index` ([CIP-1852](#standard-cip1852)), with the same address forms (`addr1q…`, `addr1v…`, `stake1u…`). Pick it for a 24-word Trezor Cardano wallet whose addresses do not appear under Icarus. Trezor uses a BIP39 passphrase where one was set; enter it in the passphrase field.

<a id="coin-cardano-roles"></a>

#### Roles (CIP-1852)

The fourth level of `m/1852'/1815'/account'/role/index` is the role. The Deriver's Role field offers 0, receive addresses; 1, change addresses; and 2, the stake key ([CIP-11](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0011/README.md)). Roles 0 and 1 give payment keys, each shown with its base address (payment key plus the account's stake key at `/2/0`) and its enterprise address; role 2 gives the stake key and its `stake1u…` reward address, where staking rewards accrue. CIP-11 recommends index 0 for the stake key, so wallets show one stake address per account. Roles 3 to 5 (CIP-105's DRep and committee keys) are not derived. Role 0 finds received funds, role 1 finds change, and role 2 shows delegation.

<a id="coin-dash"></a>

### Dash

**Tools:** Deriver, Discovery Scanner (seed, watch-only and custom paths), Activity Viewer and PSBT & Multisig Inspector, in both editions; the Dash Community Edition has Dash only. **Networks:** mainnet and testnet everywhere. **Keys:** [secp256k1](#curve-secp256k1) BIP32 keys for Core, Platform payments, identities, DashPay and masternode owner and voting keys; [BLS12-381](#curve-bls12-381) for a masternode operator; [Ed25519](#curve-ed25519) for an Evonode's Platform node; [Pallas](#curve-pallas-vesta) for Orchard. Coin type 5 on mainnet, 1 on testnet. **Addresses:** Core P2PKH with version 76 (`X…`), P2SH 16 (`7…`), on testnet 140 (`y…`) and 19 (`8…`), WIF 204 (testnet 239), `xpub`/`tpub` versions; Platform addresses in Bech32m with HRP `dash`/`tdash` (`dash1k…`, `dash1s…`); Orchard addresses `dash1z…`/`tdash1z…`. The [Dash overview](DASH.md) and the [implementation reference](reference/DASH_IMPLEMENTATION.md) give the full model.

**Providers.** Dash Core addresses are read from DashScan (`dashscan.pshenmic.dev`, testnet `testnet.dashscan.pshenmic.dev`), up to 100 addresses per request, after its status reports `ok`. Platform address state, identities and Orchard notes come from Dash Platform's DAPI through the Evo SDK with proofs: the SDK asks `quorums.mainnet.networks.dash.org` (testnet `quorums.testnet.networks.dash.org`) for the list of evonodes and then talks to evonodes it finds at run time, on ports 443 and 1443, up to 100 Platform addresses per request. Platform address history comes from Platform Explorer (`platform-explorer.pshenmic.dev`, testnet `testnet.platform-explorer.pshenmic.dev`); where it disagrees with the DAPI proof, DAPI wins. These services see the addresses, identity IDs or key hashes looked up and your IP address. An Orchard viewing key stays in the page: DAPI only receives public pool position ranges, read in chunks of 2,048 actions, at most 4,096 pages per scan. No API key is needed.

**Scanner limits:** Core receive and change, Platform receive and change, legacy mobile, CoinJoin and masternode holdings each start from a minimum (100 by default, 20 for CoinJoin internal) and extend until 20 unused addresses follow the last used one; identities stop after 20 empty identity indexes by default.

<a id="coin-dash-core"></a>

#### Core · BIP44

Path template `m/44'/coin_type'/account'/branch/index`, coin type 5 on mainnet and 1 on testnet, branch 0 receive and 1 change ([BIP44](#standard-bip44)). Each key gives a P2PKH address in [Base58Check](#format-base58check), `X…` on mainnet and `y…` on testnet, and a WIF private key (version 204, testnet 239). Dash Core's descriptor wallets and the current Dash mobile wallets keep their ordinary addresses here; it is the tab the Deriver selects first. Use it for any ordinary Dash wallet. The CoinJoin chain and, when shown, the legacy mobile path, both described below, are part of the Core tab as well.

<a id="coin-dash-coinjoin"></a>

#### CoinJoin · DIP9

Path template `m/9'/coin_type'/4'/account'/branch/index`, DIP9's feature 4' ([DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md), [assignments](https://github.com/dashpay/dips/blob/master/dip-0009/assignments.md); [standard-dip9](#standard-dip9)). Purpose, coin type, feature and account are hardened; branch and index are not. Branch 0 is the external chain that the Dash mobile wallets and DashSync use for mixed funds; branch 1 is an internal chain kept for compatibility and rarely used. Addresses are ordinary Core P2PKH (`X…`), no Bech32. Dash Core v24's descriptor wallets add an inactive descriptor for this chain. You need it when a mobile wallet mixed coins with CoinJoin; see [CoinJoin](#deriver-coinjoin).

<a id="coin-dash-multisig-purpose48"></a>

#### Multisig · Purpose48

Path template `m/48'/coin_type'/account'/0'/branch/index`: Purpose 48 with script type 0', the legacy P2SH convention that Trezor uses. The tab gives one cosigner's material for a shared P2SH wallet: the origin-tagged account xpub (`[fingerprint/48'/5'/account'/0']xpub…`) and the compressed child public keys for each branch and index, plus private keys hidden until revealed. It shows no addresses, because a single cosigner's key is not the shared wallet; the [Multisig wallet](#feature-multisig) tool combines 2 to 15 cosigners into `7…` and `dash1s…` addresses. [BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki) defines only script types 1' and 2', so confirm every signer supports 0'. Use it only if the wallet's cosigners agreed on this path.

<a id="coin-dash-multisig-core-pkh"></a>

#### Multisig · Core pkh signer

Path template `m/44'/coin_type'/account'/branch/index`: the ordinary Dash Core account, used as one cosigner of a shared P2SH wallet. Dash Core's descriptor multisig takes each signer wallet's account xpub from its public `pkh(…/0/*)` and `pkh(…/1/*)` descriptors; this tab shows those checksummed descriptors, the origin-tagged account xpub and the compressed child keys, with private keys hidden. The signer's own `X…` addresses are not the shared wallet and are not shown. Account 0 matches a default Dash Core signer wallet; another account needs matching keys on the signer side. Pick it when the cosigners use Dash Core's descriptor workflow ([BIP44](#standard-bip44), [BIP67](#standard-bip67) for key order).

<a id="coin-dash-legacy-mobile"></a>

#### Legacy mobile · Core

Path template `m/account'/branch/index`: the historical path of the Dash Wallet app and DashSync before they moved to BIP44. Account 0 was the default. Addresses are Core P2PKH (`X…`, testnet `y…`), and the tab can copy a labelled public scan key (`dash-legacy-xpub:…`) for the Discovery Scanner. No standard defines this path; it is the wallets' own. The tab is hidden by default; see [legacy mobile](#deriver-legacy-mobile) for how to show it. Pick it only to recover coins from an old mobile wallet whose addresses do not appear under Core BIP44.

<a id="coin-dash-platform"></a>

#### Platform · DIP17 / DIP18

Path template `m/9'/coin_type'/17'/account'/key_class'/index` ([DIP17](https://github.com/dashpay/dips/blob/master/dip-0017.md), [standard-dip17](#standard-dip17)). Purpose, coin type, feature, account and key class are hardened; the index is a normal child up to 2^31 − 1. Key class 0' is the receive class; 1' is reserved for internal or change-like use and has its own result tab. There is no BIP44 change level. The address ([DIP18](https://github.com/dashpay/dips/blob/master/dip-0018.md), [standard-dip18](#standard-dip18)) is Bech32m of type byte 0xb0 followed by HASH160 of the compressed key, with HRP `dash` or `tdash`, so it begins `dash1k…` or `tdash1k…`. Private keys are raw 32-byte hex; Advanced mode adds a Dash WIF. Pick it for Dash Platform payment addresses holding credits.

<a id="coin-dash-identity"></a>

#### Identity · DIP13

Path template `m/9'/coin_type'/5'/0'/0'/identity_index'/key_id'`, all seven levels hardened ([DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md), [standard-dip13](#standard-dip13)): feature 5' (identities), sub-feature 0' (authentication), key type 0' (ECDSA secp256k1; DIP13 reserves 1' for BLS). One row is one identity candidate with the four keys of the official Platform Wallet v5.1.1 registration profile: key 0 AUTHENTICATION / MASTER, key 1 AUTHENTICATION / CRITICAL, key 2 AUTHENTICATION / HIGH, key 3 TRANSFER / CRITICAL, all of key type ECDSA_SECP256K1 (0). Purpose and security level are assigned at registration; the key ID does not determine them. Each key shows its HASH160 (a discovery fingerprint, not an address), public key and WIF. An identity ID depends on the funding transaction and cannot be derived. Use it to recover a Platform identity's keys.

<a id="coin-dash-identity-funding"></a>

#### Identity funding · DIP13

Path template `m/9'/coin_type'/5'/feature'/index`, with one Core P2PKH address per kind: 1' identity registration, 2' top-up for any identity, 2' bound to one identity as `m/9'/coin_type'/5'/2'/identity_index'/index`, 3' invitation with a normal index (Dash mobile wallets, Dash Evo Tool, the Platform wallet library) and with a hardened index (the DIP13 text, Dash Core v24), 4' Platform address top-up and 5' shielded pool top-up. Features 1' to 3' are [DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md)'s; 4' and 5' are listed in the [DIP9 assignments](https://github.com/dashpay/dips/blob/master/dip-0009/assignments.md). These addresses receive the credit output of an asset lock. Their keys matter only for a lock that Platform never consumed, for example after a failed registration.

<a id="coin-dash-dashpay"></a>

#### DashPay · DIP15

Path template `m/9'/coin_type'/15'/account'/(your identity ID)/(contact's identity ID)/index` ([DIP15](https://github.com/dashpay/dips/blob/master/dip-0015.md), [standard-dip15](#standard-dip15)). Purpose, coin type, feature and account are hardened; the two identity IDs are 256-bit normal children by [DIP14](https://github.com/dashpay/dips/blob/master/dip-0014.md), and the index is normal. Enter both IDs in Base58 or as 64 hex digits; they must differ. Each row is a Core P2PKH address on which that contact pays you. The summary shows the 69-byte contact payload (parent fingerprint, chain code and public key) that your wallet encrypts into its contact request; anyone with it can see these payments. What you paid the contact lies on the contact's chain and cannot be derived from your phrase.

<a id="coin-dash-masternode"></a>

#### Masternode · DIP9

Path templates under DIP9's feature 3': `m/9'/coin_type'/3'/2'/index` owner key and `…/3'/1'/index` voting key, both secp256k1 with a P2PKH address and key ID (HASH160, the ProRegTx `keyIDOwner`/`keyIDVoting`); `…/3'/3'/index` operator key on [BLS12-381](#curve-bls12-381), derived as dashbls's "BLS HD" does, shown in the basic (IETF) and legacy public-key encodings; and `…/3'/4'/index'` an Evonode's Platform node key on Ed25519 by [SLIP-10](#standard-slip10), every level hardened ([DIP28](https://github.com/dashpay/dips/blob/master/dip-0028.md)), whose node ID is the first 20 bytes of SHA-256 of the public key. These are the paths of dashj (Dash mobile wallets) and the Platform wallet library; Dash Core does not derive them. See [DIP9](https://github.com/dashpay/dips/blob/master/dip-0009/assignments.md).

<a id="coin-dash-shielded"></a>

#### Shielded · Orchard / ZIP-32

Account path `m/32'/coin_type'/account'` by [ZIP-32](#standard-zip32) ([ZIP 32](https://zips.z.cash/zip-0032)), computed by the pinned official Dash Orchard implementation (`dashpay/orchard`) compiled to WebAssembly. Each row is an external diversifier index, from 0 up to the tool's limit of 2^32 − 1 (Orchard itself allows any index below 2^88): a new receive address of the same account with the same keys. The address is the raw 43-byte Orchard address (11-byte diversifier and 32-byte transmission key on the [Pallas](#curve-pallas-vesta) curve) after type byte 0x10, in Bech32m with HRP `dash` or `tdash` (`dash1z…`); it is not a Zcash unified address. The summary holds the spending key and the full, incoming and outgoing viewing keys, all hidden until revealed. Use it for funds in Dash's shielded pool.

<a id="coin-dogecoin"></a>

### Dogecoin

**Tools:** Deriver only, Multi-Chain Edition. **Network:** mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1), path `m/44'/3'/account'/branch/index` ([BIP44](#standard-bip44) with Dogecoin's [SLIP-44](#standard-slip44) coin type 3), branch 0 receive and 1 change. Extended keys use Dogecoin's own versions, `dgpv` (0x02fac398) and `dgub` (0x02facafd), not `xpub`; private keys are WIF with version 158. **Address:** P2PKH in Base58Check with version 30, so addresses begin with `D`, as in Dogecoin Core's chain parameters. The single tab, BIP44, gives the D… addresses of wallets that derive Dogecoin from a BIP39 phrase. Message signing follows Dogecoin Core's `signmessage`. The connected tools do not read Dogecoin.

<a id="coin-arbitrum"></a>

### Arbitrum One

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition; the menus list it under "EVM networks". **Network:** Arbitrum One mainnet, chain ID 42161. **Keys and addresses:** the same as [Ethereum](#coin-ethereum): secp256k1 keys at Ethereum's coin type 60 and [EIP-55](#format-eip55) `0x…` addresses, so the Deriver's Ethereum rows are your Arbitrum addresses too. The Scanner checks the three Ethereum layouts (standard BIP44 as MetaMask and Trezor derive it, Ledger Live accounts, and the legacy Ledger/MEW path) with a 20-address post-use gap.

**Provider:** PublicNode's JSON-RPC endpoint `arbitrum-one-rpc.publicnode.com`. Each lookup first asks `eth_chainId` and refuses an endpoint of another chain, then reads every address's balance and nonce at one block height, up to 100 addresses in one JSON-RPC batch. The provider sees the addresses and your IP address; no API key is needed. Transaction history is not read: this network has no history provider.

<a id="coin-avalanche"></a>

### Avalanche C-Chain

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition, under "EVM networks". **Network:** Avalanche C-Chain mainnet, chain ID 43114, native asset AVAX. Only the C-Chain is read; the X-Chain and P-Chain use other address forms that the tools do not derive. **Keys and addresses:** those of [Ethereum](#coin-ethereum) (secp256k1, coin type 60, EIP-55 `0x…` addresses); the Deriver's Ethereum rows are the same addresses here. The Scanner checks the three Ethereum layouts through a 20-address post-use gap.

**Provider:** PublicNode, `avalanche-c-chain-rpc.publicnode.com`. A lookup proves the chain ID with `eth_chainId`, then reads balance and nonce of up to 100 addresses at one block height in one JSON-RPC batch. The provider sees the queried addresses and your IP address. No API key is needed, and no transaction history is read.

<a id="coin-base"></a>

### Base

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition, under "EVM networks". **Network:** Base mainnet, chain ID 8453, native asset ETH. **Keys and addresses:** those of [Ethereum](#coin-ethereum): secp256k1 keys at coin type 60 and EIP-55 `0x…` addresses, so an Ethereum wallet's address is also its Base address. The Scanner's seed scan checks the standard BIP44 path, Ledger Live's accounts and the legacy Ledger/MEW path, each until 20 unused addresses follow the last used one.

**Provider:** PublicNode's JSON-RPC at `base-rpc.publicnode.com`. Every lookup checks the endpoint's chain ID first, then reads balances and nonces of up to 100 addresses at one block height in one batch. The provider sees the addresses asked about and your IP address. No API key is needed; transaction history is not available for Base in these tools.

<a id="coin-bnb-chain"></a>

### BNB Chain

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition, under "EVM networks". **Network:** BNB Smart Chain mainnet, chain ID 56, native asset BNB. **Keys and addresses:** BNB Smart Chain is an EVM network, so its accounts are [Ethereum](#coin-ethereum)'s: secp256k1 keys at coin type 60 and EIP-55 `0x…` addresses. The older BNB Beacon Chain's `bnb1…` addresses are not derived. The Scanner checks the three Ethereum layouts with a 20-address post-use gap.

**Provider:** PublicNode's JSON-RPC at `bsc-rpc.publicnode.com`. A lookup checks the chain ID with `eth_chainId` before any account is read, then reads balance and nonce of up to 100 addresses at one block height in one batch. The provider sees those addresses and your IP address. No API key is needed; transaction history is not read for this network.

<a id="coin-ethereum"></a>

### Ethereum

**Tools:** Deriver, Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition. **Networks:** the Deriver derives keys without a network; the connected tools read Ethereum mainnet (chain ID 1) and the Sepolia testnet (chain ID 11155111). **Curve and keys:** [secp256k1](#curve-secp256k1), path `m/44'/60'/account'/branch/index`; the Deriver's single tab, EOA · BIP44, has an Address branch field with 0 (the common path) and 1. **Address:** the last 20 bytes of Keccak-256 of the public key, in [EIP-55](#format-eip55) mixed case (`0x…`). The same address is yours on every EVM network, such as Arbitrum One, Avalanche C-Chain, Base, BNB Chain, Gnosis, OP Mainnet and Polygon.

**Scanner layouts:** standard BIP44 `m/44'/60'/a'/0/i` (MetaMask, Trezor), Ledger Live accounts `m/44'/60'/i'/0/0`, and legacy Ledger/MEW `m/44'/60'/0'/i`, each through a 20-address post-use gap. Watch-only takes a public key or an account, branch or leaf xpub.

**Providers:** PublicNode's JSON-RPC (`ethereum-rpc.publicnode.com`, Sepolia `ethereum-sepolia-rpc.publicnode.com`) for balances and nonces, up to 100 addresses per batch after an `eth_chainId` check; Blockscout (`eth.blockscout.com`, Sepolia `eth-sepolia.blockscout.com`) for history, at most 20 pages of 50 entries per stream. Both see the queried addresses and your IP address; no API key is needed.

<a id="coin-ethereum-classic"></a>

### Ethereum Classic

**Tools:** Deriver, Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition; listed under "EVM networks" in the connected tools. **Network:** mainnet, chain ID 61, asset ETC. **Curve and keys:** [secp256k1](#curve-secp256k1); the Deriver's tab BIP44 · coin type 61 derives `m/44'/61'/account'/branch/index` with an Address branch field. **Address:** Ethereum's form, EIP-55 `0x…`. Wallets that keep Ethereum Classic at Ethereum's coin type 60 show the Ethereum addresses of the same phrase.

**Scanner layouts**, in order: coin type 61's address index and Ledger Live account index, Ledger's legacy path `m/44'/60'/160720'/0'/i` (Ledger Live's `etcM` mode and MyEtherWallet's Ledger path, which the Deriver does not show), then Ethereum's three layouts at coin type 60, each through a 20-address post-use gap.

**Providers:** HebeBlock's JSON-RPC `etc.etcdesktop.com` for balances and nonces (100 addresses per batch, chain ID checked first) and Blockscout `etc.blockscout.com` for history (20 pages of 50 entries at most). They see the addresses and your IP address; no API key is needed.

<a id="coin-gnosis"></a>

### Gnosis

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition, under "EVM networks". **Network:** Gnosis Chain mainnet, chain ID 100, native asset xDAI. **Keys and addresses:** those of [Ethereum](#coin-ethereum): secp256k1 keys at coin type 60 and EIP-55 `0x…` addresses; the Deriver's Ethereum rows are the Gnosis addresses of the same phrase. The Scanner's seed scan checks the standard BIP44 path, Ledger Live's account index and the legacy Ledger/MEW path, each until 20 unused addresses follow the last used one.

**Provider:** PublicNode's JSON-RPC at `gnosis-rpc.publicnode.com`. A lookup proves the chain ID before it reads any account, then reads balances and nonces of up to 100 addresses at one block height in one batch. The provider sees the addresses and your IP address. No API key is needed, and transaction history is not read for Gnosis.

<a id="coin-optimism"></a>

### OP Mainnet

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition, under "EVM networks" (coin id `optimism`). **Network:** OP Mainnet, chain ID 10, native asset ETH. **Keys and addresses:** those of [Ethereum](#coin-ethereum): secp256k1 keys at coin type 60 and EIP-55 `0x…` addresses, so the Deriver's Ethereum rows show your OP Mainnet addresses. The Scanner checks the three Ethereum layouts (standard BIP44, Ledger Live accounts, legacy Ledger/MEW), each through a 20-address post-use gap.

**Provider:** PublicNode's JSON-RPC at `optimism-rpc.publicnode.com`. A lookup checks `eth_chainId` against 10 first, then reads balance and nonce of up to 100 addresses at one block height in one batch. The provider sees the addresses and your IP address; no API key is needed. OP Mainnet has no history provider in these tools.

<a id="coin-polygon"></a>

### Polygon

**Tools:** Discovery Scanner (seed, watch-only and custom paths) and Activity Viewer, Multi-Chain Edition, under "EVM networks". **Network:** Polygon PoS mainnet, chain ID 137, native asset POL. **Keys and addresses:** those of [Ethereum](#coin-ethereum): secp256k1 keys at coin type 60 and EIP-55 `0x…` addresses; an Ethereum wallet's address is the same account on Polygon. The Scanner checks the standard BIP44 path, Ledger Live's account index and the legacy Ledger/MEW path, each through a 20-address post-use gap.

**Provider:** PublicNode's JSON-RPC at `polygon-bor.publicnode.com`. Each lookup proves the chain ID before reading accounts, then reads balance and nonce of up to 100 addresses at one block height in one JSON-RPC batch. The provider sees the addresses asked about and your IP address. No API key is needed; transaction history is not read for Polygon.

<a id="coin-litecoin"></a>

### Litecoin

**Tools:** Deriver only, Multi-Chain Edition. **Network:** mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1) in a BIP32 tree under Litecoin's [SLIP-44](#standard-slip44) coin type 2, path `m/purpose'/2'/account'/branch/index`, branch 0 receive and 1 change. Extended keys use Bitcoin's `xpub`/`xprv` version bytes; private keys are WIF with version 176. **Addresses** (Litecoin Core's mainnet parameters): P2PKH version 48 (`L…`), P2SH version 50 (`M…`), Bech32 prefix `ltc` (`ltc1q…`). Early wallets showed P2SH addresses with Bitcoin's version 5 (`3…`); the Nested SegWit rows show that old form too. Message verification also reads Electrum-LTC's signatures on SegWit addresses. Three tabs match three address types; Native SegWit is selected first.

<a id="coin-litecoin-legacy"></a>

#### Legacy · BIP44

Path template `m/44'/2'/account'/branch/index` ([BIP44](#standard-bip44), [text](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)). Each key pays to P2PKH; the address is [Base58Check](#format-base58check) of version 48 and the key's HASH160 and begins with `L`. The private key is WIF with version 176. This is the type of older Litecoin HD wallets and of any wallet whose receive addresses begin with L. Its fees are the highest of the three. Use it to recover or watch such a wallet; for new funds the SegWit types are cheaper.

<a id="coin-litecoin-nested-segwit"></a>

#### Nested SegWit · BIP49

Path template `m/49'/2'/account'/branch/index` ([BIP49](#standard-bip49), [text](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki)). The key's P2WPKH script is wrapped in P2SH (P2SH-P2WPKH); the address is Base58Check with version 50 and begins with `M`. The same script used to be written with Bitcoin's version 5, beginning with `3`, and each row shows that old form as well, since early Litecoin wallets displayed it. Pick this tab when your Litecoin addresses begin with M or with 3; both forms pay the same script.

<a id="coin-litecoin-native-segwit"></a>

#### Native SegWit · BIP84

Path template `m/84'/2'/account'/branch/index` ([BIP84](#standard-bip84), [text](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki)). Each key pays to P2WPKH, written in [Bech32](#format-bech32) with Litecoin's prefix `ltc`, so addresses begin with `ltc1q`. Private keys are WIF with version 176, as on the other two tabs. The Deriver selects this tab first. Native SegWit outputs have the lowest fees of the three types. Use it when your addresses begin with ltc1q; if your wallet shows L… or M… addresses, use the matching tab instead.

<a id="coin-cosmos"></a>

### Cosmos

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition; the connected tools list it under "Other networks". **Network:** Cosmos Hub mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1), path `m/44'/118'/account'/branch/index` with coin type 118 ([SLIP-44](#standard-slip44)), as Keplr and the Cosmos SDK derive it; the Address branch field offers 0 (the common path) and 1. **Address:** [Bech32](#format-bech32) with the prefix `cosmos` of HASH160 of the compressed public key (`cosmos1…`). Message signing follows ADR-036 as Keplr's signArbitrary writes it.

**Provider:** PublicNode's REST gateway `cosmos-rest.publicnode.com`, one address per request (20 per batch): the auth module's account, and its bank balance in uatom (1 ATOM = 1,000,000 uatom). Staked ATOM and history are not read. The Scanner checks the BIP44 address index and Ledger Live's account index `m/44'/118'/i'/0/0`, each through a 20-address post-use gap. The provider sees the addresses and your IP address; no API key is needed.

<a id="coin-hedera"></a>

### Hedera

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** mainnet. **Keys:** two kinds, as the Hiero (Hedera) SDK derives them: Ed25519 and ECDSA secp256k1, one Deriver tab each. **Accounts:** Hedera numbers an account `0.0.N` when the network creates it, so no account number can be derived from a phrase. What the Deriver shows is the key's alias `0.0.<DER public key>` ([HIP-32](https://hips.hedera.com/hip/hip-32)); sending HBAR to an alias creates the account, and wallets then show its number.

**Provider:** the public mainnet mirror node `mainnet.mirrornode.hedera.com`, one request at a time (20 per batch). An account number or EVM address reads that account; a key's alias reads every account that key alone controls (one page of at most 100); an ECDSA key's alias also reads the account of its EVM address alias. Balances count tinybars (10^8 per HBAR); tokens and unpaid staking rewards are not read here; USDC is read under [its own entry](#viewer-input-stablecoins). The Viewer also takes `0.0.N` numbers with or without their checksum. An account behind a key list or threshold key is not found from the seed. The mirror node sees the keys, aliases or numbers asked about and your IP address; no API key is needed.

<a id="coin-hedera-ed25519"></a>

#### Ed25519

Path template `m/44'/3030'/0'/0'/i'`, every level hardened, derived by [SLIP-10](#standard-slip10) for [Ed25519](#curve-ed25519) ([SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md)), as the Hiero SDK's `toStandardEd25519PrivateKey` does; 3030 is Hedera's [SLIP-44](#standard-slip44) coin type. The row index i is the key index. Each row shows the account alias `0.0.302a300506032b6570032100…` (the DER public key after `0.0.`), the public key in DER, and the private key in the SDK's PKCS#8 DER form (raw 32-byte hex in Advanced mode). HashPack and Hedera's own wallets use these keys, and the Deriver selects this tab first. Pick it unless your wallet says its account key is ECDSA.

<a id="coin-hedera-ecdsa"></a>

#### ECDSA

Path template `m/44'/3030'/account'/branch/index`, BIP32 on [secp256k1](#curve-secp256k1) in the [BIP44](#standard-bip44) layout; the Hiero SDK's `toStandardECDSAsecp256k1PrivateKey` derives `m/44'/3030'/0'/0/i`, which is account 0 and Address branch 0, the defaults. Each row shows the key's EVM address alias in EIP-55 form (`0x…`), with the compressed public key in DER (`302d300706052b8104000a032200…`) in Advanced mode, and the private key as 32-byte hex, which Hedera wallets import. A transfer to that EVM address creates the account, which holds the funds before the key has signed anything. Use this tab when your wallet says the account key is ECDSA (secp256k1) or shows a 0x… address for the account.

<a id="coin-injective"></a>

### Injective

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1) at Ethereum's coin type 60, path `m/44'/60'/account'/branch/index`, as Injective's wallets derive its eth_secp256k1 keys. **Address:** [Bech32](#format-bech32) with the prefix `inj` of the same Keccak account bytes that Ethereum uses, so `inj1…` and the `0x…` address shown in Advanced mode name one account, controlled by the same key. Message signing offers ADR-036 as Keplr writes it (with Keccak-256) and EIP-191 for EVM wallets such as MetaMask.

**Provider:** PublicNode's REST gateway `injective-rest.publicnode.com`, one address per request (20 per batch): the auth account and the bank balance in inj (10^-18 INJ). Staked INJ and history are not read. The Scanner checks the BIP44 address index and Ledger Live's account index through 20-address post-use gaps. The Viewer takes an `inj1…` or `0x…` address. The provider sees the addresses and your IP address; no API key is needed.

<a id="coin-near"></a>

### NEAR

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** mainnet. **Curve and keys:** [Ed25519](#curve-ed25519) by [SLIP-10](#standard-slip10), every level hardened, on two tabs: `m/44'/397'/i'`, where i = 0 is the path of the `near-seed-phrase` library, and Ledger, `m/44'/397'/0'/0'/i'`. **Address:** the key's implicit account, the 64 lowercase hex digits of its public key. A named account such as `name.near` is a separate account that may hold this key; only the network knows that, so the tools do not find named accounts. Message signing follows NEP-413.

**Provider:** FastNEAR's free JSON-RPC `free.rpc.fastnear.com`: `view_account` of each implicit account at final finality, one request at a time (20 per batch). The balance is the liquid amount in yoctoNEAR (10^24 per NEAR); staked or locked NEAR is not read. The Viewer takes the public key (`ed25519:…`) or the 64-hex account. The Scanner checks both layouts through 20-address post-use gaps. The provider sees the accounts and your IP address; no API key is needed.

<a id="coin-near-ledger"></a>

#### NEAR Ledger

Path template `m/44'/397'/0'/0'/i'`, five hardened levels by [SLIP-10](#standard-slip10). The NEAR Ledger app and the wallets that use it derive their keys here; its default key is i = 1 (`44'/397'/0'/0'/1'` in near-ledger-js), so the row at index 1 is the account a Ledger shows first, and a wallet that lets you change the path changes the last level. [NEP-649](https://github.com/near/NEPs/blob/master/neps/nep-0649.md) (Final), mainly about deriving ML-DSA keys, also names `m/44'/397'/0'` and `m/44'/397'/0'/0'/1'` as the two default paths a recovering wallet must check, so for an unknown phrase compare both tabs.

<a id="coin-solana"></a>

### Solana

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** mainnet. **Curve and keys:** [Ed25519](#curve-ed25519) by [SLIP-10](#standard-slip10), every level hardened, under Solana's [SLIP-44](#standard-slip44) coin type 501. **Address:** the base58 of the 32-byte public key, without a checksum. The private key is shown as the base58 64-byte keypair that Phantom imports. Two tabs cover the two common layouts.

**Provider:** PublicNode's JSON-RPC `solana-rpc.publicnode.com`, one batch per lookup of up to 10 addresses: `getMultipleAccounts` for the balances and `getSignaturesForAddress` with limit 1 for each address, which tells an emptied, used address from an unused one as far as the node keeps signatures. Balances count lamports (10^9 per SOL); tokens, stake and history are not read here; USDT and USDC are read under [their own entries](#viewer-input-stablecoins). The Scanner checks both layouts through 20-address post-use gaps. The provider sees the addresses and your IP address; no API key is needed.

<a id="coin-solana-phantom"></a>

#### Phantom, Solflare

Path template `m/44'/501'/i'/0'`, every level hardened ([SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md) for Ed25519; coin type 501 from [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md)). The row index i is the account: Phantom, Solflare and Backpack show account i at this path, and `solana-keygen` reaches the same key with `?key=i/0`. The address is the base58 public key. This is the tab the Deriver selects first. Use it for a phrase created in or restored into one of these wallets; if the expected address is missing, try the Ledger tab.

<a id="coin-solana-ledger"></a>

#### Ledger

Path template `m/44'/501'/i'`, three hardened levels by [SLIP-10](#standard-slip10), one level shorter than Phantom's. Ledger Live derives its Solana account i at this path, so the same words give other addresses here than under the Phantom, Solflare tab. The address is the base58 public key, and the key is shown as the base58 keypair. Pick this tab for a Solana account created with Ledger Live on a Ledger device. When you do not know which wallet made an account, compare the addresses of both tabs with the one you expect.

<a id="coin-stellar"></a>

### Stellar

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** mainnet. **Curve and keys:** [Ed25519](#curve-ed25519) by [SLIP-10](#standard-slip10), path `m/44'/148'/i'` with every level hardened, as [SEP-0005](#standard-sep5) ([text](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0005.md)) defines for every Stellar wallet that derives from a BIP39 phrase; 148 is Stellar's SLIP-44 coin type. The single tab, SEP-0005, takes i as the row index. **Address:** the StrKey account ID beginning with `G`; the secret seed begins with `S`. An account exists only after it receives the base reserve in XLM. Message signing follows SEP-53, as Freighter and the Stellar SDKs write it.

**Provider:** Stellar's Horizon at `horizon.stellar.org`, `GET /accounts/{G…}` for each address, one request at a time (20 per batch). Balances are read exactly in stroops (10^7 per XLM), including any reserve the network keeps locked; tokens and history are not read here; USDC is read under [its own entry](#viewer-input-stablecoins). The Scanner checks `m/44'/148'/i'` through a 20-address post-use gap. Horizon sees the account IDs and your IP address; no API key is needed.

<a id="coin-ton"></a>

### TON

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks"; not in the Dash Community Edition. **Network:** mainnet basechain. **Curve and keys:** [Ed25519](#curve-ed25519). A TON key has one address per wallet contract (W5, v4R2, v3R2), each shown non-bounceable (`UQ…`) with the bounceable form (`EQ…`) in Advanced mode. The secret key is shown as 64-byte hex (seed and public key). The three tabs differ in how the key is made from the words. Message signing follows TON Connect's signData, as Tonkeeper writes it.

**Provider:** TON Center's API v3 at `toncenter.com`, `walletInformation` for each address with `use_v2=true` (the chain's own state, not the indexer), one request at a time and at least 1,100 ms apart, because TON Center answers 429 to a client without a key that sends more than about one request a second; a 429 is retried once. Up to 10 addresses per batch. Balances count nanotons (10^9 per TON); jettons and staked TON are not read. The Scanner reads only each Trust Wallet and Ledger key's v4R2 wallet; the Viewer takes any `UQ…`, `EQ…` or raw `0:…` address. TON Center sees the addresses and your IP address; no API key is needed.

<a id="coin-ton-telegram"></a>

#### Telegram wallet · TON phrase

This tab reads a TON phrase, which is not a BIP39 phrase: the words' entropy is HMAC-SHA512 keyed by the words, a phrase counts as TON's when PBKDF2-SHA512 with the salt "TON seed version" and 390 rounds gives a first byte of zero, and the key is the first 32 bytes of PBKDF2-SHA512 with the salt "TON default seed" and 100,000 rounds ([ton-crypto](https://github.com/ton-org/ton-crypto)). There is no path and one key per phrase; a BIP39 passphrase plays no part. TON's own wallets keep this key and show its W5 address, older ones v4R2. Telegram's own wallet uses its own contract, WalletTg ([TON documentation](https://docs.ton.org/standard/wallets/history)), which this tab does not derive, so its address differs from all three. See [TON phrase](#deriver-ton-phrase). The Scanner cannot reach this key, since it starts from a BIP39 seed.

<a id="coin-ton-trust-wallet"></a>

#### Trust Wallet

Path template `m/44'/607'/i'`, every level hardened, by [SLIP-10](#standard-slip10) for Ed25519 from the BIP39 seed; 607 is TON's [SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) coin type, and the path is Trust Wallet's entry in [wallet-core's registry](https://github.com/trustwallet/wallet-core/blob/master/registry.json). Any BIP39 phrase has these keys, so the Deriver selects this tab first. Rows show the v4R2 address first, Trust Wallet's default, then W5 and v3R2. Pick it for a TON wallet kept in Trust Wallet, or for any BIP39 phrase whose TON funds do not appear under the Ledger tab.

<a id="coin-ton-ledger"></a>

#### Ledger

Path template `m/44'/607'/0'/0'/i'/0'`, every level hardened, by [SLIP-10](#standard-slip10) from the BIP39 seed. In Ledger's TON app library (`ton-ledger-ts`, `pathForAccount`) the levels mean mainnet (0'), the basechain (0'), the account i, and a last level reserved at 0'. Rows show the v4R2 address first, Ledger's default, then W5 and v3R2, each non-bounceable (`UQ…`). The same words give other keys here than under Trust Wallet. Use this tab for a TON account created on a Ledger device; check the v4R2 and W5 addresses against the one your wallet shows.

<a id="coin-ton-contracts"></a>

#### Wallet contracts W5, v4R2, v3R2

A TON address is not a hash of the key alone: it is the hash of the wallet contract's initial state, its code and its data, which hold the public key. One key therefore has a different address for each contract version. The Deriver builds three: v3R2 and v4R2 with the subwallet ID 698983191 on the basechain, and W5 (wallet v5) with the mainnet wallet ID 2147483409. The code hashes come from ton-org/ton, Ledger's TON app and the [wallet-contract-v5](https://github.com/ton-blockchain/wallet-contract-v5) build. The address is 36 bytes in base64url: tag 0x51 non-bounceable (`UQ…`) or 0x11 bounceable (`EQ…`), workchain, account ID and a CRC16. A wallet shows the contract it deployed or holds funds in.

<a id="coin-tron"></a>

### Tron

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1), path `m/44'/195'/account'/branch/index` with Tron's [SLIP-44](#standard-slip44) coin type 195 and an Address branch field (0 is the common path). **Address:** the last 20 bytes of Keccak-256 of the public key, as Ethereum takes them, after the byte 0x41, in [Base58Check](#format-base58check), so addresses begin with `T`. Message signing follows TronLink and the Ledger Tron app. The single tab, BIP44, gives the T… accounts of Tron wallets.

**Provider:** TronGrid at `api.trongrid.io`, `GET /v1/accounts/{T…}` for each address, one request at a time (20 per batch). An account exists once it was activated. The balance counts sun (10^6 per TRX); frozen (staked) TRX, tokens and history are not read here; USDT is read under [its own entry](#viewer-input-stablecoins). The Scanner checks the BIP44 address index and Ledger Live's account index `m/44'/195'/i'/0/0` through 20-address post-use gaps. TronGrid sees the addresses and your IP address; no API key is needed.

<a id="coin-usdc"></a>

### USDC

**Tools:** Deriver; Activity Viewer and Discovery Scanner ([balances and history](#viewer-input-stablecoins), [in scans](#scanner-stablecoins)); Multi-Chain Edition. **Issuer:** Circle, which lists the networks and contracts it issues USDC on at [developers.circle.com](https://developers.circle.com/stablecoins/usdc-contract-addresses). **Networks in the Deriver:** Ethereum, Arbitrum One, OP Mainnet, Base, Polygon, Avalanche C-Chain, Solana, Stellar, NEAR, Hedera, the XRP Ledger and Injective. **Keys and addresses:** those of each network's own coin; USDC has none of its own (see [Tokens and coins](#concept-tokens-vs-coins)).

Choose USDC in the Coin menu, then the network in the [Network](#deriver-token-network) picker. The derivation type tabs and the rows are then the network coin's, and each result names the token, its network and its identifier, together with the [fee](#deriver-stablecoin-fees) and anything the network needs before the address can hold the token. Message signing, the address search, exports and copies work as for that coin. The payment QR code shows the plain address, because a coin's payment URI would ask for the coin.

| Network           | Standard                          | Identifier                                                                                              | Decimals                   | Address that receives it           | Fee coin |
| ----------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------- | -------- |
| Ethereum          | ERC-20, chain ID 1                | contract `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48`                                                   | 6                          | [Ethereum](#coin-ethereum) 0x      | ETH      |
| Arbitrum One      | ERC-20, chain ID 42161            | contract `0xaf88d065e77c8cC2239327C5EDb3A432268e5831`                                                   | 6                          | Ethereum 0x                        | ETH      |
| OP Mainnet        | ERC-20, chain ID 10               | contract `0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85`                                                   | 6                          | Ethereum 0x                        | ETH      |
| Base              | ERC-20, chain ID 8453             | contract `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`                                                   | 6                          | Ethereum 0x                        | ETH      |
| Polygon           | ERC-20, chain ID 137              | contract `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359`                                                   | 6                          | Ethereum 0x                        | POL      |
| Avalanche C-Chain | ERC-20, chain ID 43114            | contract `0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E`                                                   | 6                          | Ethereum 0x                        | AVAX     |
| Solana            | SPL token                         | mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`                                                     | 6                          | [Solana](#coin-solana)             | SOL      |
| Stellar           | Stellar asset                     | code `USDC`, issuer `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`                          | 7, as every Stellar amount | [Stellar](#coin-stellar) G…        | XLM      |
| NEAR              | NEP-141                           | contract account `17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1`                     | 6                          | [NEAR](#coin-near)                 | NEAR     |
| Hedera            | Hedera Token Service              | token ID `0.0.456858`                                                                                   | 6                          | [Hedera](#coin-hedera)             | HBAR     |
| XRP Ledger        | issued currency                   | currency `5553444300000000000000000000000000000000` (USDC), issuer `rGm7WCVp9gb4jZHWTEtGUr4dd74z2XuWhE` | none: decimal amounts      | [XRP](#coin-xrp) r…                | XRP      |
| Injective         | MultiVM ERC-20, EVM chain ID 1776 | contract `0xa00C59fF5a080D2b954d0c75e46E22a0c371235a`, bank denom `erc20:0xa00C…235a`                   | 6                          | [Injective](#coin-injective) inj1… | INJ      |

On Ethereum and the other EVM networks the address is the same 0x address; on Injective it is the inj1… account. USDC there is an EVM contract, so the result also shows the account's 0x form, the same 20 bytes, in Basic mode: a sender on Injective's EVM side, such as MetaMask or an exchange that withdraws on Injective EVM, needs that 0x address. Some networks need a step before an address can hold USDC: on Solana the token sits in an associated token account of the address, which a sending wallet usually creates; on Stellar the account needs a trustline to the issuer, and on the XRP Ledger a trust line, each of which raises the account's reserve; on Hedera the account must be associated with the token or have a free automatic association slot; on NEAR the account must be registered with the token contract.

**Left out:** Circle stopped minting USDC on Tron in February 2024 and ended its Circle Mint support in February 2025 ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)); the old Tron contract `TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8` is therefore not offered. Circle has no USDC on BNB Chain, Gnosis, Ethereum Classic, TON or Cardano. The USDC on Cosmos Hub is Noble's, carried over IBC. Linea, ZKsync Era, Celo and other EVM networks that Circle lists are not among the EVM networks the tools support yet, so they are not offered; an Ethereum 0x address is still valid on them. Networks Circle lists whose coin the Deriver does not derive, such as Algorand, Aptos, Noble, Sui or Starknet, are not offered either.

<a id="coin-usdt"></a>

### USDT (Tether)

**Tools:** Deriver; Activity Viewer and Discovery Scanner ([balances and history](#viewer-input-stablecoins), [in scans](#scanner-stablecoins)); Multi-Chain Edition. **Issuer:** Tether, which lists the networks and contracts it issues USDT on at [tether.to](https://tether.to/en/supported-protocols). **Networks in the Deriver:** Ethereum, Avalanche C-Chain, Tron, Solana, NEAR and TON. **Keys and addresses:** those of each network's own coin; USDT has none of its own (see [Tokens and coins](#concept-tokens-vs-coins)).

Choose USDT (Tether) in the Coin menu, then the network in the [Network](#deriver-token-network) picker. The derivation type tabs and the rows are then the network coin's: Phantom and Ledger on Solana, the Telegram wallet, Trust Wallet and Ledger on TON. Each result names the token, its network and its identifier, together with the [fee](#deriver-stablecoin-fees) and anything the network needs before the address can hold the token. Message signing, the address search, exports and copies work as for that coin. The payment QR code shows the plain address, because a coin's payment URI would ask for the coin.

| Network           | Standard               | Identifier                                                       | Decimals | Address that receives it      | Fee coin |
| ----------------- | ---------------------- | ---------------------------------------------------------------- | -------- | ----------------------------- | -------- |
| Ethereum          | ERC-20, chain ID 1     | contract `0xdAC17F958D2ee523a2206206994597C13D831ec7`            | 6        | [Ethereum](#coin-ethereum) 0x | ETH      |
| Avalanche C-Chain | ERC-20, chain ID 43114 | contract `0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7`            | 6        | Ethereum 0x                   | AVAX     |
| Tron              | TRC-20                 | contract `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`                    | 6        | [Tron](#coin-tron) T…         | TRX      |
| Solana            | SPL token              | mint `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`              | 6        | [Solana](#coin-solana)        | SOL      |
| NEAR              | NEP-141                | contract account `usdt.tether-token.near`                        | 6        | [NEAR](#coin-near)            | NEAR     |
| TON               | Jetton (TEP-74)        | jetton master `EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs` | 6        | [TON](#coin-ton) UQ…          | TON      |

Tether's symbol is `USDt` on Avalanche C-Chain and NEAR and `USDT` elsewhere; the identifier, not the symbol, tells the real token from a copy. On Solana the token sits in an associated token account of the address, which a sending wallet usually creates; on NEAR the account must be registered with the token contract; on TON the first transfer creates the jetton wallet of the address.

**Left out:** USDT0 on Arbitrum One, OP Mainnet and Polygon is a bridged token, minted against USDT locked on Ethereum, and Binance-Peg USDT on BNB Chain is Binance's; Tether lists neither, so the Deriver does not offer them. Tether no longer issues or redeems USDT on Kusama, Bitcoin Cash SLP, Omni, EOS and Algorand. Kava, Celo and Kaia are EVM networks that Tether lists, but they are not among the EVM networks the tools support yet, so they are not offered; an Ethereum 0x address is still valid on them. Networks Tether lists whose coin the Deriver does not derive, such as Liquid, Polkadot Asset Hub, Tezos and Aptos, are not offered either.

<a id="coin-xrp"></a>

### XRP

**Tools:** Deriver, Discovery Scanner (seed scan) and Activity Viewer, Multi-Chain Edition, under "Other networks". **Network:** XRP Ledger mainnet. **Curve and keys:** [secp256k1](#curve-secp256k1), path `m/44'/144'/account'/branch/index` with XRP's [SLIP-44](#standard-slip44) coin type 144 and an Address branch field; Ledger Live counts its XRP accounts with the Account field. **Address:** the classic address, HASH160 of the public key in Base58Check with Ripple's own alphabet, beginning with `r`. The private key is shown as hex. A family seed (`s…`), which some XRP wallets use instead of a BIP39 phrase, is a different secret and is not derived. An account exists only after it receives the reserve.

**Provider:** the public rippled cluster `xrplcluster.com`, JSON-RPC `account_info` of each address in the latest validated ledger, one request at a time (20 per batch), since rippled has no batch call. Balances count drops (10^6 per XRP), including the locked reserve; tokens and history are not read here; USDC is read under [its own entry](#viewer-input-stablecoins). The Scanner checks the BIP44 address index and Ledger Live's account index through 20-address post-use gaps. The provider sees the addresses and your IP address; no API key is needed.

<a id="coin-zcash"></a>

### Zcash

**Tools:** Deriver only, Multi-Chain Edition; the connected tools do not read Zcash. **Network:** mainnet. **Keys:** two kinds under Zcash's [SLIP-44](#standard-slip44) coin type 133. Transparent keys are [secp256k1](#curve-secp256k1) BIP32 keys whose P2PKH addresses begin `t1…` (version bytes 0x1CB8, WIF 0x80). Shielded keys follow [ZIP-32](#standard-zip32): Orchard on the [Pallas](#curve-pallas-vesta) curve, computed by the Orchard WebAssembly module, and Sapling on [Jubjub](#curve-jubjub). Shielded addresses are written as `zs1…` Sapling addresses and as [ZIP-316](#standard-zip316) unified addresses (`u1…`), and the account's viewing keys as `uview…`, `uivk…` and `zxviews…`. Viewing keys show every payment of the account, so the Deriver hides them like the spending key. The Wallet Matcher can check Zcash addresses of both kinds.

<a id="coin-zcash-transparent"></a>

#### Transparent · BIP44

Path template `m/44'/133'/account'/branch/index` ([BIP44](#standard-bip44)), branch 0 receive and 1 change. Each key gives a P2PKH address in Base58Check with the two version bytes 0x1C 0xB8, so addresses begin with `t1`; private keys are WIF with version 0x80 and extended keys use Bitcoin's `xpub`/`xprv` versions. Transparent payments are public on the chain, like Bitcoin's. This is the tab the Deriver selects first. The external branch also supplies the transparent receiver that a shielded row's unified address can include at the same index. Use it for exchange deposits, transparent wallets, or a wallet whose addresses begin with t1.

<a id="coin-zcash-shielded"></a>

#### Shielded Orchard and Sapling · ZIP-32

Account paths `m_Orchard/32'/133'/account'` and `m_Sapling/32'/133'/account'` ([ZIP 32](https://zips.z.cash/zip-0032)); each row is a diversifier index j below 2^31, the tool's limit, so that each row can pair with a transparent receiver at the same index (Orchard itself allows any index below 2^88). Every j has an Orchard receiver; about half also have a Sapling receiver. A row shows the unified address ([ZIP 316](https://zips.z.cash/zip-0316), Revision 0, `u1…`) of the Orchard receiver alone; where j has a Sapling receiver, the unified address of Orchard and Sapling and the `zs1…` Sapling address; and in Advanced mode the unified address that adds the transparent receiver `m/44'/133'/account'/0/j`. Zodl and Zkool show the Orchard and Sapling form, zcashd and Zallet the form with the transparent receiver, and Zingo the Orchard-only form. No Orchard spending key is shown; the phrase restores it. ZIP-32 asks for at least 256 bits of entropy, as a 24-word phrase has.

<a id="standard-overview"></a>

## Standards: BIPs and their relatives

A BIP, a Bitcoin Improvement Proposal, is a design document published in the
[bitcoin/bips](https://github.com/bitcoin/bips) repository. The process is now set out by
[BIP 3](https://github.com/bitcoin/bips/blob/master/bip-0003.md), which replaced
[BIP 2](https://github.com/bitcoin/bips/blob/master/bip-0002.mediawiki). Authors discuss an idea on
the bitcoindev mailing list and open a pull request; the BIP editors assign the number, merge the
text and keep the index. Their work is editorial: a published BIP is not an endorsement, and
nothing obliges a wallet to adopt it. Under BIP 3 a BIP is Draft, Complete, Deployed or Closed, and
its type is Specification, Informational or Process. The statuses named below are those of each
repository's index as read on 2026-12-13.

Other projects keep documents of the same kind:

- SLIPs, SatoshiLabs Improvement Proposals ([satoshilabs/slips](https://github.com/satoshilabs/slips)), for what reaches beyond Bitcoin: key derivation on other curves, Shamir shares, the registry of coin types.
- EIPs and ERCs for Ethereum ([eips.ethereum.org](https://eips.ethereum.org/)).
- ZIPs for Zcash ([zcash/zips](https://github.com/zcash/zips)).
- CIPs for Cardano ([cardano-foundation/CIPs](https://github.com/cardano-foundation/CIPs)).
- DIPs for Dash ([dashpay/dips](https://github.com/dashpay/dips)).
- SEPs, Stellar Ecosystem Proposals ([stellar/stellar-protocol](https://github.com/stellar/stellar-protocol/tree/master/ecosystem)).
- NEPs, NEAR Enhancement Proposals ([near/NEPs](https://github.com/near/NEPs)).
- Tron's TIPs ([tronprotocol/tips](https://github.com/tronprotocol/tips)), Hedera's HIPs ([hashgraph/hedera-improvement-proposal](https://github.com/hashgraph/hedera-improvement-proposal)) and the Cosmos SDK's architecture decision records (ADRs), which these tools need for message signing.

TON's 24-word phrase has no proposal document. Its reference implementation,
[ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts), is the
specification. The sections below cover only standards that the tools' code implements or
follows. Each says what the standard defines, why it matters when you restore or check a wallet,
and which tool, panel and coins use it, with the numbers taken from the code.

<a id="standard-bip16"></a>

### BIP16 · Pay to script hash

[BIP16](https://github.com/bitcoin/bips/blob/master/bip-0016.mediawiki) defines pay to script hash
(P2SH): an output commits to the HASH160 of a redeem script, and the spender reveals the script and
satisfies it. [BIP13](https://github.com/bitcoin/bips/blob/master/bip-0013.mediawiki) gives such
outputs their own address version, which is why Bitcoin P2SH addresses begin with 3 and Dash's
with 7. A redeem script may be at most 520 bytes, so a P2SH multisig holds at most 15 compressed keys.

Dash has no SegWit, so its multisig is P2SH. The Deriver's
[multisig panel](#feature-multisig) builds Bitcoin legacy P2SH and Dash P2SH multisig addresses
(at most 15 keys each), and Bitcoin's nested SegWit addresses wrap a SegWit program in P2SH
([BIP49](#standard-bip49)). The Inspector's [multisig wallet](#feature-multisig-wallet),
[script decoder](#feature-script-decoder) and [policy builder](#feature-policy-builder) read and
build P2SH scripts for [Bitcoin](#coin-bitcoin) and [Dash](#coin-dash), in both editions.

<a id="standard-bip21"></a>

### BIP21 · Payment URIs

[BIP21](https://github.com/bitcoin/bips/blob/master/bip-0021.mediawiki) defines the `bitcoin:` URI
that a wallet opens from a link or a QR code: the scheme, the address, and optional parameters such
as an amount. Other chains have the same kind of scheme: `ethereum:` (ERC-681), `zcash:`
([ZIP-321](https://github.com/zcash/zips/blob/main/zips/zip-0321.rst)), `solana:` (Solana Pay), and
the `dash:`, `litecoin:` and `dogecoin:` schemes their wallets read.

A scanned URI tells the paying wallet which coin the address belongs to, so a Bitcoin wallet does
not try to read a Litecoin address. The Deriver's payment QR code of a receive address encodes
`scheme:address`, with no amount, for Bitcoin, Ethereum, Dash, Litecoin, Dogecoin, Zcash and
Solana; for a coin without a standard scheme the QR code holds the address alone. The Inspector's
multisig wallet shows the same kind of QR code for a multisig address.

<a id="standard-bip32"></a>

### BIP32 · Hierarchical deterministic wallets

[BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki) (Informational, Deployed)
turns one seed into a tree of secp256k1 keys. HMAC-SHA512 of the seed under the key "Bitcoin seed"
gives the master private key and its chain code, and every child comes from its parent and a 32-bit
index. Indexes from 2^31 on are hardened: a hardened child needs the parent's private key, while an
ordinary child can be computed from the parent's public key. That is how an xpub can watch a
wallet's addresses. An extended key is 78 bytes in Base58Check and keeps its depth in one byte, so a
path has at most 255 steps.

Almost every wallet restored from a phrase is a BIP32 tree, and the same phrase under another path
gives other addresses. The Deriver derives every secp256k1 coin by BIP32 (Bitcoin, Dash, Litecoin,
Dogecoin, Bitcoin Cash, Zcash transparent, Ethereum and the EVM networks, Ethereum Classic, XRP,
Tron, Cosmos, Injective and Hedera's ECDSA keys) and shows each account's xprv and xpub with the
mainnet versions 0x0488ADE4 and 0x0488B21E. Indexes run from 0 to 2^31 − 1, and one worker call
derives at most 50 rows. The Scanner's [watch-only discovery](#feature-watch-only-discovery)
derives addresses from an account or branch xpub, and the Inspector reads BIP32 key origins in
PSBTs and descriptors. See [extended keys](#concept-extended-keys),
[hardened derivation](#concept-hardened-derivation) and [fingerprints](#concept-fingerprint).

<a id="standard-bip38"></a>

### BIP38 · Passphrase-protected private key

[BIP38](https://github.com/bitcoin/bips/blob/master/bip-0038.mediawiki) (Specification, Deployed)
encrypts one private key under a passphrase. scrypt with N = 16384, r = 8 and p = 8 turns the
passphrase into 64 bytes, salted with four bytes of a hash of the key's address; the key is masked
with the first 32 bytes and encrypted with AES-256 under the other 32. The result is Base58Check
text beginning with 6P. Because the salt comes from the address, decryption detects a wrong
passphrase or a wrong network.

A single key, such as one on a paper wallet, can then be stored encrypted: whoever finds the text
still needs the passphrase. The Deriver's [BIP38 encryption](#feature-bip38-encrypt) encrypts the derived
keys of Bitcoin and Dash rows, and the Inspector's [BIP38 decryption](#feature-bip38-decrypt)
decrypts them; both are in both editions. Only the non-EC-multiplied form is supported (prefix bytes
0x01 0x42, flag 0xC0 for an uncompressed key and 0xE0 for a compressed one); EC-multiplied keys made
from intermediate codes are refused. The passphrase is normalised to NFC as BIP38 asks. See the
[BIP38 format](#format-bip38).

<a id="standard-bip39"></a>

### BIP39 · Recovery phrases

[BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) (Specification, Deployed)
encodes 128 to 256 bits of entropy as 12, 15, 18, 21 or 24 words of a 2,048-word list. Each word
carries 11 bits, and the last word includes a checksum of one bit for every 32 bits of entropy. The
seed is PBKDF2-HMAC-SHA512 of the phrase, salted with "mnemonic" followed by the optional
passphrase: 2048 rounds and 64 bytes. Phrase and passphrase are normalised with NFKD first.

Most wallets show this phrase as their backup, and its seed is the root of the
[BIP32](#standard-bip32) tree. The Deriver's [Generate & derive panel](#feature-derive) generates,
checks and reads English phrases and computes the seed; the Scanner's
[seed discovery](#feature-seed-discovery) starts from the same seed. NFKD uses the tools' own table
of Unicode 18.0.0, not the browser's, so the result does not depend on the browser's Unicode
version. Cardano's Icarus key starts from the phrase's entropy instead of the seed
([CIP-3](#standard-cip3)), and a TON phrase uses the same word list without BIP39's checksum
([TON phrase](#standard-ton-mnemonic)). See [seed and master key](#concept-seed-and-master-key).

**⚠ Every passphrase gives a valid wallet. A mistyped [BIP39 passphrase](#deriver-bip39-passphrase) opens another, empty wallet with no error.**

<a id="standard-bip43"></a>

### BIP43 · Purpose field

[BIP43](https://github.com/bitcoin/bips/blob/master/bip-0043.mediawiki) (Specification, Deployed)
reserves the first level of a [BIP32](#standard-bip32) path, `m/purpose'`, for the number of the
standard that defines the rest of the tree. A wallet that sees purpose 84 knows the layout of
[BIP84](#standard-bip84) follows; another number means another layout and other addresses.

The purpose is the first thing to compare when a wallet shows a balance of zero: the same phrase
under another purpose is another set of addresses. The tools derive paths under purposes 44, 49,
84 and 86 for Bitcoin's single-key types, 48, 87 and 45 for multisig, 352 for
[Silent Payments](#standard-bip352), 83696968 for [BIP85](#standard-bip85), 1852 for Cardano
([CIP-1852](#standard-cip1852)), 9 for Dash's feature paths ([DIP9](#standard-dip9)) and 32 for
shielded keys ([ZIP-32](#standard-zip32)). Dash's legacy mobile path `m/account'` has no purpose
level. See [derivation paths](#concept-derivation-path).

<a id="standard-bip44"></a>

### BIP44 · Multi-account hierarchy

[BIP44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki) (Specification, Deployed)
lays out `m/44'/coin_type'/account'/change/address_index`. The coin type comes from the
[SLIP-44](#standard-slip44) registry; `change` is 0 for receive addresses and 1 for change; the
first three levels are hardened. For discovery BIP44 sets a gap limit of 20: a wallet stops looking
after 20 unused addresses in a row.

Most single-key wallets use this layout or a variant of it. The Deriver shows it as Account,
Receive and Change ([receive and change addresses](#concept-receive-and-change)) for Bitcoin's
legacy addresses, Dash Core, Litecoin legacy, Dogecoin, Bitcoin Cash (coin type 145, or Bitcoin's 0
for wallets from around the 2017 fork), Zcash transparent, XRP, Tron, Ethereum Classic, Cosmos,
Injective, Hedera's ECDSA keys and Ethereum (`m/44'/60'/a'/0/i`). The Ed25519 coins keep the shape
but harden every level ([SLIP-10](#standard-slip10)). The Scanner uses the same gap: it keeps
extending each branch until 20 unused addresses follow the last used one.

<a id="standard-bip45"></a>

### BIP45 · P2SH multisig hierarchy

[BIP45](https://github.com/bitcoin/bips/blob/master/bip-0045.mediawiki) (Specification, Complete)
defines `m/45'/cosigner_index/change/address_index` for P2SH multisig wallets: each cosigner keeps
its own branch under a cosigner index taken from the order of the sorted keys
([BIP67](#standard-bip67)).

The tools follow it only as far as Electrum's legacy multisig does. The Deriver's
[multisig panel](#feature-multisig) offers the cosigner key at `m/45'/0` ("Electrum legacy") for a
Bitcoin legacy P2SH wallet, and the Inspector's [multisig wallet](#feature-multisig-wallet) notes
that Dash Electrum keeps its legacy P2SH cosigner keys at `m/45'/0`, which is only partially
BIP45-compatible: the path stops at the cosigner level, which is 0 for every cosigner. A key from
such a wallet must be combined with keys from the same path in every cosigner wallet.

<a id="standard-bip48"></a>

### BIP48 · Multi-script multisig hierarchy

[BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki) (Specification, Deployed)
lays out `m/48'/coin_type'/account'/script_type'/change/address_index` for multisig cosigners. It
defines two script types: 1' for P2SH-wrapped P2WSH and 2' for native P2WSH, the recommended
default. A BIP48 wallet sorts its keys by [BIP67](#standard-bip67).

The account xpub at this path is what a cosigner hands to the others. The Deriver's
[multisig panel](#feature-multisig) derives Bitcoin cosigner keys at 2' (`wsh(sortedmulti(…))`, up
to 20 keys) and 1' (`sh(wsh(sortedmulti(…)))`). Two further script types are wallet conventions
outside the BIP48 text: 0' for Trezor's legacy P2SH and 3' for Taproot, a proposed extension
([bitcoin/bips#1473](https://github.com/bitcoin/bips/pull/1473)). For [Dash](#coin-dash), which has
only P2SH, the "Purpose48" option uses `m/48'/5'/account'/0'` (`m/48'/1'/…` on testnet), the
legacy P2SH script type 0' outside the BIP48 text, so confirm that every signer supports it. The Inspector's multisig wallet explains the same option.

<a id="standard-bip49"></a>

### BIP49 · Nested SegWit accounts

[BIP49](https://github.com/bitcoin/bips/blob/master/bip-0049.mediawiki) (Specification, Deployed)
derives P2WPKH-nested-in-P2SH addresses under `m/49'/coin_type'/account'/change/address_index`.
The SegWit program sits inside a P2SH script ([BIP16](#standard-bip16)), so older wallets that
could only pay to P2SH could still pay these addresses.

On Bitcoin mainnet they begin with 3, on Litecoin with M. The Deriver's Nested SegWit tab derives
them for [Bitcoin](#coin-bitcoin) and [Litecoin](#coin-litecoin), and the Scanner's seed discovery
checks the Bitcoin layout. The Deriver writes the account key with the plain xpub version bytes;
the Scanner also reads the ypub form of [SLIP-132](#standard-slip132). Signing a message for such an
address uses [BIP322](#standard-bip322)'s full form, or BIP137's typed header for Litecoin. Not in
the Dash Community Edition.

<a id="standard-bip65"></a>

### BIP65, BIP68, BIP112 · Timelocks

[BIP65](https://github.com/bitcoin/bips/blob/master/bip-0065.mediawiki) adds
`OP_CHECKLOCKTIMEVERIFY` (CLTV): a script cannot be spent before an absolute block height or time.
Values below 500,000,000 count blocks, larger ones seconds since 1970.
[BIP68](https://github.com/bitcoin/bips/blob/master/bip-0068.mediawiki) gives an input's sequence
number a relative lock: its low 16 bits hold the delay, bit 22 switches from blocks to units of 512
seconds, and bit 31 disables the lock; it applies from transaction version 2.
[BIP112](https://github.com/bitcoin/bips/blob/master/bip-0112.mediawiki) adds
`OP_CHECKSEQUENCEVERIFY` (CSV), which enforces such a delay in a script. All three are consensus
rules, Deployed.

Recovery and inheritance policies are built on timelocks: a backup key that can spend only after a year,
for example. The Inspector's [policy builder](#feature-policy-builder) builds them with `after()` and
`older()`, rounding a requested time up to whole 512-second units so the delay is never shorter;
the [descriptor](#feature-descriptor-decoder) and [script](#feature-script-decoder) decoders read
them, and the PSBT decoder reports which input sequences are relative locks. Both editions, for
Bitcoin and Dash. See [timelocks](#inspector-timelocks).

<a id="standard-bip67"></a>

### BIP67 · Sorted multisig keys

[BIP67](https://github.com/bitcoin/bips/blob/master/bip-0067.mediawiki) (Specification, Complete)
sorts the compressed public keys of a multisig script by their bytes before the script is built.
In a descriptor this is `sortedmulti(…)`.

The order of keys is part of the script, so another order gives another address. With sorting,
every cosigner who has the same keys builds the same address whatever order the keys were typed
in. The Deriver's [multisig panel](#feature-multisig) sorts by default ("Sorted (BIP67,
sortedmulti)") and can keep the entered order instead, as `createmultisig` does; Taproot `multi_a`
sorts by the x-only form of the keys. The Inspector's [multisig wallet](#feature-multisig-wallet)
and [policy builder](#feature-policy-builder) select "BIP67 sorted · sortedmulti()" by default, and
the Inspector's self-test checks BIP67's published vector for Bitcoin and Dash Core's for Dash. See
[key order](#inspector-key-order).

<a id="standard-bip84"></a>

### BIP84 · Native SegWit accounts

[BIP84](https://github.com/bitcoin/bips/blob/master/bip-0084.mediawiki) (Specification, Deployed)
derives native SegWit P2WPKH addresses under `m/84'/coin_type'/account'/change/address_index`. The
address is a version 0 witness program written in Bech32 ([BIP173](#standard-bip173)).

These are the bc1q… addresses most current Bitcoin wallets create by default, and the ltc1q…
addresses of Litecoin. The Deriver's Native SegWit tab derives them for [Bitcoin](#coin-bitcoin)
and [Litecoin](#coin-litecoin), where it is Litecoin's default variant; the Scanner's seed
discovery checks the Bitcoin layout and reads the zpub form of [SLIP-132](#standard-slip132) in
watch-only mode. A message for such an address is signed with [BIP322](#standard-bip322)'s simple
form, or BIP137's typed header for Litecoin. Not in the Dash Community Edition.

<a id="standard-bip85"></a>

### BIP85 · Deterministic entropy

[BIP85](https://github.com/bitcoin/bips/blob/master/bip-0085.mediawiki) (Informational, Deployed)
derives new secrets from a [BIP32](#standard-bip32) key under purpose 83696968. The private key at an
application's path is hashed with HMAC-SHA512 under the key "bip-entropy-from-k", and the result
becomes entropy for a new phrase, a WIF key, an extended key or raw bytes.

One backed-up phrase can then stand behind many independent child wallets. The Deriver's
[child seeds panel](#feature-bip85) offers four applications: a BIP39 phrase at
`m/83696968'/39'/0'/words'/index'` (language 0', English), a compressed WIF at
`m/83696968'/2'/index'`, an xprv at `m/83696968'/32'/index'`, and 16 to 64 bytes of hex (32 by
default) at `m/83696968'/128169'/bytes'/index'`. A child phrase can be opened in the Deriver's own
child wallet tabs. In both editions.

**⚠ Whoever has the parent phrase and passphrase can recompute every child. A child is not a separate backup of the parent.**

<a id="standard-bip86"></a>

### BIP86 · Single-key Taproot accounts

[BIP86](https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki) (Specification, Deployed)
derives single-key Taproot addresses under `m/86'/coin_type'/account'/change/address_index`. The
key is tweaked with an empty script tree ([BIP341](#standard-bip341)), so the output can only be
spent with the key, and the address is a version 1 witness program in Bech32m
([BIP350](#standard-bip350)).

These are the bc1p… addresses of Taproot wallets. The Deriver's Taproot tab derives them for
[Bitcoin](#coin-bitcoin) and shows, for each row, the internal x-only key, the TapTweak hash and
the tweaked output key next to the address and the tweaked private key. The Scanner's seed discovery
checks this layout, and watch-only discovery reads `tr(…)` descriptors. Not in the Dash Community
Edition: Dash has no Taproot.

<a id="standard-bip87"></a>

### BIP87 · Generic multisig hierarchy

[BIP87](https://github.com/bitcoin/bips/blob/master/bip-0087.mediawiki) (Specification, Complete)
defines `m/87'/coin_type'/account'` as one cosigner account for any multisig script type. Unlike
[BIP48](#standard-bip48), the script type is not part of the path; the wallet's descriptor says
which script the keys go into.

Since BIP48 defines no Taproot script type, BIP87 is one of the two cosigner paths the Deriver's
[multisig panel](#feature-multisig) offers for Bitcoin's Taproot multisig, both the script-path
`tr(H, sortedmulti_a(…))` form and the MuSig2 key-path form ([BIP327](#standard-bip327)); the other
is BIP48's proposed 3'. Every cosigner must use the same path, or the wallet software will not find
the keys it expects. Not in the Dash Community Edition.

<a id="standard-bip93"></a>

### BIP93 · codex32

[BIP93](https://github.com/bitcoin/bips/blob/master/bip-0093.mediawiki) (Informational, Draft)
writes a seed as a checksummed, error-correcting string in a Bech32-style alphabet under the prefix
"ms", and can split it into shares that are recombined by hand with paper worksheets or by a
computer. Each string carries a threshold, a four-character identifier and a share index; a
threshold of 0 with share index "s" is an unsplit secret.

A codex32 backup can be checked and repaired without a computer, and a share set needs no special
hardware. The Deriver's [codex32 panel](#feature-codex32) creates and recovers strings through the
pinned rust-codex32 reference implementation compiled to WebAssembly: seeds of 16, 20, 24, 28, 32 or
64 bytes, BIP39 entropy or a BIP32 master seed, split with a threshold from 2 to 9, or kept
[unsplit](#deriver-codex32-unsplit). In both editions.

<a id="standard-bip137"></a>

### BIP137 · Compact message signatures

[BIP137](https://github.com/bitcoin/bips/blob/master/bip-0137.mediawiki) (Specification, Deployed)
describes the compact signature that Bitcoin Core's `signmessage` writes and extends its header byte
to name the address type. Headers 27–30 are for uncompressed keys and 31–34 for compressed ones;
BIP137 adds 35–38 for P2SH-P2WPKH and 39–42 for P2WPKH. The signed bytes are the message under the
prefix "Bitcoin Signed Message:\n".

Older software verifies only this form. The Deriver's [message signing](#feature-message-signing)
writes it for Bitcoin's legacy P2PKH addresses, and for Litecoin it adds the typed headers for
nested and native SegWit addresses. The Inspector's
[message verification](#feature-message-verification) verifies Bitcoin's compact P2PKH form.
Dogecoin and Bitcoin Cash read headers 27–34 as their Core does, Zcash only the compressed 31–34 as
Zallet does, and Dash signs with Dash Core's compact form under "DarkCoin Signed Message:\n".

<a id="standard-bip141"></a>

### BIP141 · Segregated Witness

[BIP141](https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki) (Consensus, Deployed)
moves signatures out of the transaction's main body into a witness. Its version 0 outputs are
P2WPKH, the hash of one key (`0x0014` and 20 bytes), and P2WSH, the SHA-256 of a script (`0x0020`
and 32 bytes). [BIP143](https://github.com/bitcoin/bips/blob/master/bip-0143.mediawiki) defines how
version 0 inputs are signed.

SegWit outputs are what [BIP49](#standard-bip49) and [BIP84](#standard-bip84) addresses pay to. The
Deriver derives P2WPKH addresses for Bitcoin and Litecoin, and its
[multisig panel](#feature-multisig) builds P2WSH and P2SH-P2WSH wallets of up to 20 keys. The
Inspector decodes witness scripts and labels version 0 signatures "SegWit v0 / BIP143" in the
PSBT's signing summary. Dash has no SegWit: the Dash Community Edition has none of this, and the
Inspector refuses SegWit fields in a Dash PSBT.

<a id="standard-bip173"></a>

### BIP173 · Bech32

[BIP173](https://github.com/bitcoin/bips/blob/master/bip-0173.mediawiki) (Informational, Deployed)
defines Bech32: a human-readable prefix, the separator 1, data in a 32-character alphabet, and a
six-character checksum that detects any error in up to four characters. Addresses are at most 90
characters and are never in mixed case.

It is the address format of version 0 witness programs: bc1q… and tb1q… for Bitcoin, ltc1q… for
Litecoin, from the Deriver's native SegWit rows and its P2WSH multisig. Other chains reuse the
encoding with their own prefixes: Cosmos (cosmos1…) and Injective (inj1…) accounts, Cardano's
addresses and keys ([CIP-5](#standard-cip5)) and Zcash Sapling addresses
([ZIP-173](#standard-zip173)), the last two without the 90-character limit. Version 1 and later
outputs use [Bech32m](#standard-bip350) instead. See [Bech32](#format-bech32).

<a id="standard-bip174"></a>

### BIP174 · Partially signed transactions

[BIP174](https://github.com/bitcoin/bips/blob/master/bip-0174.mediawiki) (Specification, Deployed)
defines the PSBT, a container that carries an unsigned transaction between the wallets that create,
check and sign it. It begins with the magic bytes `psbt` and 0xFF, followed by a global map and one
map per input and output, each a list of typed key-value pairs: previous outputs, scripts, BIP32 key
origins, partial signatures. [BIP371](https://github.com/bitcoin/bips/blob/master/bip-0371.mediawiki)
adds the Taproot fields.

The Inspector's [PSBT decoder](#feature-psbt-decoder) parses a PSBT and shows what each input
spends, what each output pays, which keys are expected to sign and which signatures are present,
including Taproot key-path and script-path signatures (input types 0x13 and 0x14). Fields it does
not interpret are kept unchanged. For Dash, in both editions, it reads Dash Core's PSBT version 0 and
refuses SegWit and Taproot fields; Bitcoin PSBTs may also be [version 2](#standard-bip370).

<a id="standard-bip322"></a>

### BIP322 · Generic signed messages

[BIP322](https://github.com/bitcoin/bips/blob/master/bip-0322.mediawiki) (Specification, Complete)
signs a message for any address by proving that the address's script could spend a virtual
transaction committing to the message. The "simple" form is the witness alone; the "full" form is
the whole signed transaction, needed for scripts without a witness. A verifier answers valid,
invalid or inconclusive, the last when a proof relies on rules reserved for future upgrades.

Unlike [BIP137](#standard-bip137), it covers SegWit and Taproot addresses without special headers.
The Deriver's [message signing](#feature-message-signing) signs for Bitcoin's four single-key types:
full form for legacy P2PKH and nested SegWit, simple form for native SegWit and Taproot, and it
verifies each signature before showing it. The Inspector's
[message verification](#feature-message-verification) checks BIP322 proofs with a pinned local copy
of btcutil-js 0.5.0 and reports inconclusive proofs as such. Not in the Dash Community Edition.

<a id="standard-bip327"></a>

### BIP327 · MuSig2

[BIP327](https://github.com/bitcoin/bips/blob/master/bip-0327.mediawiki) (Informational, Deployed)
lets n signers produce one Schnorr signature for one aggregate public key. KeySort orders the
participants' keys and KeyAgg combines them; the result looks like any single-key Taproot output.
[BIP328](https://github.com/bitcoin/bips/blob/master/bip-0328.mediawiki) (Complete) derives child
keys from the aggregate key with the chain code SHA256("MuSig2MuSig2MuSig2"), and
[BIP373](https://github.com/bitcoin/bips/blob/master/bip-0373.mediawiki) (Complete) adds PSBT fields
for participants, public nonces and partial signatures.

A MuSig2 address costs no more on chain than a single key, but every cosigner must sign: it is
n-of-n. The Deriver's [multisig panel](#feature-multisig) builds "Bitcoin Taproot MuSig2" wallets
from up to 20 cosigner account keys, aggregates them and derives the addresses by BIP328. The
Inspector analyses `musig()` descriptors ([BIP390](#standard-bip380)) and recognises the BIP373
fields (input types 0x1A, 0x1B, 0x1C; output type 0x08). Neither tool creates nonces or partial
signatures. Not in the Dash Community Edition.

<a id="standard-bip340"></a>

### BIP340 · Schnorr signatures

[BIP340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki) (Specification, Deployed)
defines Schnorr signatures on [secp256k1](#curve-secp256k1): 64-byte signatures, 32-byte "x-only"
public keys that drop the parity byte of the usual compressed form, and tagged hashes,
SHA-256(SHA-256(tag) ‖ SHA-256(tag) ‖ data), that keep one protocol's hashes apart from another's.

Taproot's key-path and Tapscript signatures are BIP340 signatures. The Deriver's Taproot rows show
the internal and output keys in x-only form, its [BIP322](#standard-bip322) signer signs Taproot
messages with BIP340, its Taproot `multi_a` multisig orders keys by their x-only form, and
[Silent Payments](#standard-bip352) derive labels with the tagged hash "BIP0352/Label". The
Inspector reads x-only keys in Taproot descriptors and PSBT fields. Not in the Dash Community
Edition.

<a id="standard-bip341"></a>

### BIP341 · Taproot

[BIP341](https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki) (Consensus, Deployed)
defines witness version 1 outputs. The output key is an internal key tweaked by the TapTweak hash
of that key and, optionally, the Merkle root of a tree of scripts; the output can be spent by a
signature for the tweaked key (key path) or by revealing one script of the tree (script path).
[BIP342](https://github.com/bitcoin/bips/blob/master/bip-0342.mediawiki) defines the scripts of the
tree, Tapscript, with `OP_CHECKSIGADD` for multisig.

[BIP86](#standard-bip86) addresses use the key path with no tree. The Deriver's Taproot multisig
`tr(H, sortedmulti_a(…))` puts one Tapscript leaf under BIP341's provably unspendable internal key
H, so the script is the only way to spend. The Inspector decodes Taproot descriptors and trees (at
most 128 levels deep) and labels Taproot signatures "Taproot / BIP341" in a PSBT's signing summary.
Not in the Dash Community Edition.

<a id="standard-bip350"></a>

### BIP350 · Bech32m

[BIP350](https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki) (Specification, Deployed)
changes one constant of the [Bech32](#standard-bip173) checksum. The original checksum has a
weakness: inserting or deleting a "q" just before a final "p" can go undetected. Bech32m removes it
and is required for witness version 1 and later; version 0 keeps Bech32.

Bitcoin's Taproot addresses (bc1p…, tb1p…) are Bech32m. Several other formats the tools write reuse
it: [Silent Payments](#standard-bip352) addresses (sp1…), Dash Platform addresses
([DIP18](#standard-dip18)) and Dash Orchard addresses, and Zcash unified addresses
([ZIP-316](#standard-zip316)), the last without a length limit. In the Dash Community Edition,
Bech32m appears only in Dash Platform and Orchard addresses. See [Bech32](#format-bech32).

<a id="standard-bip352"></a>

### BIP352 · Silent Payments

[BIP352](https://github.com/bitcoin/bips/blob/master/bip-0352.mediawiki) (Specification, Complete)
defines a reusable address made of two public keys: a scan key and a spend key. A payer combines it
with the keys of the coins it spends to make a fresh Taproot output that outsiders cannot link to
the address; the receiver finds the payment by scanning the chain with its scan key.

The address can be published once, and the payments to it still cannot be linked to one another
from outside. The Deriver's
[Silent Payments tab](#feature-silent-payments) derives the scan key at
`m/352'/coin_type'/account'/1'/0` and the spend key at `m/352'/coin_type'/account'/0'/0`, and writes
the version 0 address as sp1… on mainnet or tsp1… on testnet. Labels are 32-bit numbers; label 0 is
the change address, and the page takes up to 200 labels. The page does not scan for payments; that
needs a wallet that supports BIP352. Bitcoin only; not in the Dash Community Edition.

<a id="standard-bip370"></a>

### BIP370 · PSBT version 2

[BIP370](https://github.com/bitcoin/bips/blob/master/bip-0370.mediawiki) (Specification, Deployed)
is a second version of the [PSBT](#standard-bip174) that leaves out the global unsigned transaction.
Each input and output carries its own fields instead (previous transaction, sequence, amount,
script), inputs may state required lock times, and a global flag byte says whether inputs or outputs
may still be added.

Version 2 lets a transaction be built in steps by several parties. The Inspector's
[PSBT decoder](#feature-psbt-decoder) reads Bitcoin PSBTs of version 2 (global field 0xFB),
computes the transaction's lock time from the inputs' requirements as BIP370 does (height wins
when both units are possible), and explains each modifiable flag; undefined flag bits are kept and
reported. Dash Core PSBTs are limited to version 0, so the Dash Community Edition reads no version
2 PSBT.

<a id="standard-bip380"></a>

### BIP380–BIP394 · Output script descriptors

[BIP380](https://github.com/bitcoin/bips/blob/master/bip-0380.mediawiki) (Deployed) defines output
script descriptors, a text that names exactly which scripts a wallet watches, with key origins
`[fingerprint/path]` (`h` or `'` for hardened steps) and an eight-character checksum after `#`.
Its relatives define the expressions:
[381](https://github.com/bitcoin/bips/blob/master/bip-0381.mediawiki) `pk`, `pkh`, `sh`;
[382](https://github.com/bitcoin/bips/blob/master/bip-0382.mediawiki) `wpkh`, `wsh`;
[383](https://github.com/bitcoin/bips/blob/master/bip-0383.mediawiki) `multi`, `sortedmulti`;
[384](https://github.com/bitcoin/bips/blob/master/bip-0384.mediawiki) `combo`;
[385](https://github.com/bitcoin/bips/blob/master/bip-0385.mediawiki) `raw`, `addr`;
[386](https://github.com/bitcoin/bips/blob/master/bip-0386.mediawiki) `tr`;
[387](https://github.com/bitcoin/bips/blob/master/bip-0387.mediawiki) `multi_a`, `sortedmulti_a`;
[389](https://github.com/bitcoin/bips/blob/master/bip-0389.mediawiki) multipath keys such as
`<0;1>`, all Deployed; [390](https://github.com/bitcoin/bips/blob/master/bip-0390.mediawiki)
`musig()`, still a Draft; [392](https://github.com/bitcoin/bips/blob/master/bip-0392.mediawiki)
`sp()` for Silent Payments, a Draft; and [394](https://github.com/bitcoin/bips/blob/master/bip-0394.mediawiki)
`rawtr()`, Deployed.

A descriptor restores a watch-only wallet without guessing its address type. The Deriver shows
checksummed account descriptors (`pkh`, `sh(wpkh)`, `wpkh`, `tr` for Bitcoin; `pkh` for Dash) and
the descriptors of its multisig wallets. The Scanner's watch-only discovery takes a checksummed
descriptor. The Inspector's [descriptor decoder](#feature-descriptor-decoder),
[multisig wallet](#feature-multisig-wallet) and [policy builder](#feature-policy-builder) read and
write them, with at most one multipath tuple per key; for Dash only the legacy expressions apply.

<a id="standard-slip10"></a>

### SLIP-10 · Key derivation on other curves

[SLIP-10](https://github.com/satoshilabs/slips/blob/master/slip-0010.md) (Final) extends
[BIP32](#standard-bip32) to other curves. For [Ed25519](#curve-ed25519) the master key is
HMAC-SHA512 of the seed under "ed25519 seed", and every child is hardened: Ed25519 has no ordinary
child that a public key alone could derive, so no xpub can watch an Ed25519 account.

Most Ed25519 wallets turn a BIP39 seed into keys this way, which is why their paths end in
hardened indexes. The Deriver uses it for [Solana](#coin-solana) (`m/44'/501'/i'/0'` and Ledger's
`m/44'/501'/i'`), [Stellar](#coin-stellar) ([SEP-5](#standard-sep5)), [NEAR](#coin-near)
(`m/44'/397'/i'`), [TON](#coin-ton)'s Trust Wallet and Ledger paths, [Hedera](#coin-hedera)'s
Ed25519 keys (`m/44'/3030'/0'/0'/i'`) and Dash's Evonode Platform node key
([DIP28](#standard-dip28)); in the Dash Community Edition only the last. Cardano does not use
SLIP-10 but BIP32-Ed25519 ([CIP-3](#standard-cip3)).

<a id="standard-slip39"></a>

### SLIP-39 · Shamir's secret sharing for mnemonic codes

[SLIP-39](https://github.com/satoshilabs/slips/blob/master/slip-0039.md) (Final) splits a master
secret into shares written as words of its own 1,024-word list (10 bits per word), in up to 16
groups of up to 16 shares, with a threshold for the groups and one inside each group. An optional
passphrase encrypts the secret with a four-round Feistel cipher whose rounds use PBKDF2-HMAC-SHA256,
10,000 × 2^e iterations in all for an iteration exponent e.

A threshold of shares rebuilds the secret; fewer reveal nothing about it. The Deriver's
[SLIP-39 panel](#feature-slip39) creates and recovers share sets through a port of Trezor's
python-shamir-mnemonic, which its self-test checks against an official vector. It splits the
entropy of a BIP39 phrase (at least 128 bits) into one group, with iteration exponent 1 by
default; recovery also reads sets of several groups made by other software, and a recovered set
gives the phrase back. [SLIP-39 shares](#method-slip39) has the details. In both editions.

**⚠ A Trezor uses the recovered secret directly as its seed, so it and this panel read the same shares as different wallets. Shares made here open a different wallet on a Trezor than the phrase does here, and shares made on a Trezor restore here to a phrase that does not open the Trezor wallet. See [SLIP-39 shares](#method-slip39).**

<a id="standard-slip44"></a>

### SLIP-44 · Registered coin types

[SLIP-44](https://github.com/satoshilabs/slips/blob/master/slip-0044.md) (Active) is the registry of
the `coin_type'` numbers used at the second level of [BIP44](#standard-bip44) paths, so that two
coins never share a branch by accident.

The coin type is the second number to compare when an address does not match. The coin types these
tools use are 0 Bitcoin (1 on every testnet), 2 Litecoin, 3 Dogecoin, 5 Dash, 60 Ethereum and every
EVM network, 61 Ethereum Classic, 118 Cosmos, 133 Zcash, 144 XRP, 145 Bitcoin Cash, 148 Stellar,
195 Tron, 397 NEAR, 501 Solana, 607 TON, 1815 Cardano and 3030 Hedera. Some wallets depart from the
registry: Injective derives at Ethereum's 60, the Deriver offers Bitcoin Cash at Bitcoin's 0 as well
as at 145, and Ethereum Classic wallets that keep 60 show the Ethereum addresses.

<a id="standard-slip132"></a>

### SLIP-132 · Extended key version bytes

[SLIP-132](https://github.com/satoshilabs/slips/blob/master/slip-0132.md) (Active) registers version
bytes that make an extended key's prefix say which address type it is for: ypub (0x049D7CB2) for
nested SegWit and zpub (0x04B24746) for native SegWit on mainnet, upub and vpub on testnet.

Some wallets export only these forms, so a watch-only tool must read them. The Scanner's
[watch-only discovery](#feature-watch-only-discovery) accepts a Bitcoin ypub, zpub, upub or vpub,
takes the address type and network from its prefix, refuses one whose network differs from the
selected one, and accepts only an account key (depth 3) or a branch key (depth 4). The Deriver
always writes the plain xpub/tpub of [BIP32](#standard-bip32) and the address type in a descriptor
([BIP380](#standard-bip380)), which carries the same information. Bitcoin only.

<a id="standard-eip55"></a>

### EIP-55 · Checksummed Ethereum addresses

[EIP-55](https://eips.ethereum.org/EIPS/eip-55) (ERC, Final) hides a checksum in the case of an
Ethereum address. Keccak-256 is taken of the 40 lowercase hex digits; each letter whose matching
hash nibble is 8 or more is written in upper case. Digits and the 0x prefix are unchanged.

A single mistyped character in a checksummed address is then detected. The Deriver writes the 0x
addresses of [Ethereum](#coin-ethereum) and the EVM networks, [Ethereum Classic](#coin-ethereum-classic),
Hedera's ECDSA keys and Injective's 0x form in EIP-55 case. The Scanner and the Activity Viewer
accept a pasted address in one case or with a correct checksum, and refuse a mixed-case address
whose checksum is wrong. See [EIP-55 format](#format-eip55). Not in the Dash Community Edition.

<a id="standard-eip155"></a>

### EIP-155 · Chain IDs

[EIP-155](https://eips.ethereum.org/EIPS/eip-155) (Final) gives every EVM chain a number, its chain
ID, and puts that number into each signed transaction so that a transaction for one chain cannot be
replayed on another.

The same 0x address exists on every EVM network, so a tool must know which chain answered. Before
the Scanner or the Activity Viewer reads any account from an EVM network's public endpoint, the
endpoint must report the chain ID that the tool expects; an endpoint of another chain is refused.
The result names the reported ID. EIP-155 does not cover messages: an
[EIP-191](#standard-eip191) signature carries no chain ID and is valid on every EVM network. Not in
the Dash Community Edition.

<a id="standard-eip191"></a>

### EIP-191 · Signed data

[EIP-191](https://eips.ethereum.org/EIPS/eip-191) (ERC, Final) starts every signed message with the
byte 0x19 and a version byte, so a signed message can never be read as a transaction. Version 0x45
is `personal_sign`: "\x19Ethereum Signed Message:\n", the message's length in bytes written in
decimal, then the message, hashed with Keccak-256 and signed with a recoverable secp256k1 signature.

This is the signature that "Sign in with Ethereum" and most wallet message prompts produce. The
Deriver's [message signing](#feature-message-signing) writes it for Ethereum (valid on every EVM
network) and Ethereum Classic, and recovers the signer's address to verify it. The same envelope
with another name serves Tron ([TIP-191](#standard-tip191)) and Hedera ([HIP-820](#standard-hip820)).
Versions 0x00 and 0x01 (EIP-712 typed data) are not offered. Not in the Dash Community Edition.

<a id="standard-zip32"></a>

### ZIP-32 · Shielded HD wallets

[ZIP-32](https://github.com/zcash/zips/blob/main/zips/zip-0032.rst) (Final) is the BIP32 of Zcash's
shielded keys. A seed of 32 to 252 bytes gives a Sapling master key and an Orchard master key;
hardened children give an account at `m/32'/coin_type'/account'`. Under one account, a diversifier
index j gives many addresses of the same key; for Sapling about half of the indexes have no address.

Every shielded address a wallet shows comes from these paths. The Deriver's Zcash Shielded tab
derives Orchard and Sapling at `m/32'/133'/account'` and shows one row per index j, kept below
2^31 so that each row can pair with the transparent receiver `m/44'/133'/account'/0/j`. Dash's
Shielded Orchard tab, in both editions, derives `m/32'/5'/account'` with external indexes up to
2^32 − 1. Orchard runs in WebAssembly (the orchard crate, Dash's fork for Dash); change keys are not
derived. See [Jubjub](#curve-jubjub) and [Pallas and Vesta](#curve-pallas-vesta).

<a id="standard-zip173"></a>

### ZIP-173 · Bech32 for Zcash

[ZIP-173](https://github.com/zcash/zips/blob/main/zips/zip-0173.rst) (Final) adopts
[Bech32](#standard-bip173) for Zcash's Sapling addresses and keys, with the prefix "zs" for mainnet
payment addresses, and drops BIP173's 90-character limit, which Sapling's extended viewing and
spending keys would exceed (a `zs1` address has 78 characters).

A Sapling address on its own is still accepted by many Zcash wallets and exchanges that do not
read unified addresses. The Deriver's Zcash Shielded rows show the zs1… address of each index that
has a Sapling receiver, and the Wallet Matcher reads a pasted zs1… address in lower or upper case,
not mixed. Mainnet only; not in the Dash Community Edition.

<a id="standard-zip316"></a>

### ZIP-316 · Unified addresses and viewing keys

[ZIP-316](https://github.com/zcash/zips/blob/main/zips/zip-0316.rst) (Revision 0 Active, Revision 2
Draft) bundles several receivers into one unified address (u1…), and several viewing keys into a
unified full or incoming viewing key (uview…, uivk…). Items are listed by typecode, mixed by the
F4Jumble permutation and written in Bech32m without a length limit; a reader must keep items it
does not recognise.

A unified address lets the payer's wallet choose the best pool it supports. The Deriver's Zcash
Shielded rows show the unified address of the Orchard receiver alone and, where the index has a
Sapling receiver, of Orchard and Sapling together; Advanced mode adds the one with the transparent
receiver. The [Wallet Matcher](#feature-wallet-matcher) decodes pasted Revision 0 encodings and
refuses Revision 2 (zu, tu, uvf, uvi) and testnet ones. Not in the Dash Community Edition.

<a id="standard-cip3"></a>

### CIP-3 · Cardano wallet key generation

[CIP-3](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/README.md) (Active) lists
the ways Cardano wallets turn a BIP39 phrase into a master key. Icarus takes PBKDF2-HMAC-SHA512 of
the passphrase, salted with the phrase's entropy rather than BIP39's seed, 4096 rounds, 96 bytes:
key halves and chain code. Icarus-Trezor is the variant of older Trezor firmware for 24 words.
Ledger's method starts from BIP39's seed.

One phrase opens different Cardano wallets in different wallet apps, so the master key method must
match the wallet. The Deriver's [Cardano](#coin-cardano) tabs are the three masters: Icarus (Yoroi, Lace,
Daedalus Shelley wallets, Trezor), Ledger (Ledger devices, BitBox02) and Icarus-Trezor. Children are
derived by BIP32-Ed25519 under [CIP-1852](#standard-cip1852). Byron-era masters and addresses are not
derived. Multi-chain edition only.

<a id="standard-cip5"></a>

### CIP-5 · Bech32 prefixes for Cardano

[CIP-5](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0005/README.md) (Active) fixes
the [Bech32](#standard-bip173) prefixes of Cardano's texts: `addr` and `stake` for addresses, and
for keys prefixes such as `root_xsk`, `acct_xsk`, `acct_xvk`, `addr_xvk`, `addr_vk` and `stake_vk`.
A prefix ending in `_sk` or `_xsk` marks a secret key; `_vk` or `_xvk` a public one.

The prefix tells a reader what a text is before it is used. The Deriver shows Cardano keys under
these prefixes, without BIP173's length limit. The Activity Viewer accepts a public key text
(acct_xvk1…, addr_vk1…, stake_xvk1…) as well as an address, and the public-input guard of the
connected tools refuses any text under a secret-key prefix. Multi-chain edition only.

<a id="standard-cip8"></a>

### CIP-8 and CIP-30 · Cardano message signing

[CIP-8](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0008/README.md) (Active) signs a
message as a COSE_Sign1 structure whose protected header names the EdDSA algorithm and the address,
with an optional "hashed" mode that signs the message's BLAKE2b-224.
[CIP-30](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0030/README.md) (Active), the
dApp-wallet bridge, returns such a signature from `signData` together with a COSE_Key of the signer.

This is the format that Eternl, Lace, Yoroi and other browser wallets produce. The Deriver's
[message signing](#feature-message-signing) signs Cardano rows in it: a base or enterprise address
with its payment key, a reward address with its stake key, the message as UTF-8 text, not hashed.
Verification accepts a key only when its hash is the address's own, and reads a pasted structure
strictly. It refuses a signature whose header marks the payload "hashed": CIP-30's `signData` signs
the message itself, and that flag sits in the part of the structure the signature does not cover.
Multi-chain edition only.

<a id="standard-cip11"></a>

### CIP-11 · Staking key chain

[CIP-11](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0011/README.md) (Active) puts
Cardano's stake keys on role 2 of the [CIP-1852](#standard-cip1852) path,
`m/1852'/1815'/account'/2/index`, and recommends that wallets use only index 0.

The stake key controls delegation and rewards and is half of every base address, so a wallet that
used another index would show other base addresses. The Deriver's Cardano Role choice includes the
stake key, and derives it at index 0, the key Cardano's wallets use; its reward address is stake1….
Multi-chain edition only.

<a id="standard-cip19"></a>

### CIP-19 · Cardano addresses

[CIP-19](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0019/README.md) (Active) defines
Shelley addresses. A header byte holds the address type in its high four bits and the network in
its low four (1 for mainnet), followed by 28-byte BLAKE2b-224 hashes of the payment and stake keys.
Types 0 (base: payment and stake), 6 (enterprise: payment only) and 14 (reward: stake only) are the
ones of plain keys.

The type decides whether funds at an address earn staking rewards: an enterprise address has no
stake part. The Deriver writes mainnet base, enterprise and reward addresses, and the
[Wallet Matcher](#feature-wallet-matcher) reads a pasted one strictly: a base address has 103
characters, a reward address 59. The Scanner and the Activity Viewer look Cardano addresses up
through their provider. Multi-chain edition only.

<a id="standard-cip1852"></a>

### CIP-1852 · Cardano HD wallets

[CIP-1852](https://github.com/cardano-foundation/CIPs/blob/master/CIP-1852/README.md) (Active)
gives Shelley wallets the path `m/1852'/1815'/account'/role/index`. Role 0 is for receive addresses,
role 1 for change and role 2 for the stake key ([CIP-11](#standard-cip11)); later CIPs add roles 3 to
5 for governance keys.

Every current Cardano wallet derives this path below its [CIP-3](#standard-cip3) master. The
Deriver's [Cardano](#coin-cardano) tabs derive roles 0, 1 and 2 under the master chosen, with the
Account field and a row range; roles 3 to 5 (CIP-105's DRep and committee keys) are not derived. The
Scanner's seed discovery scans the same layout. Multi-chain edition only.

<a id="standard-dip2"></a>

### DIP2 · Special transactions

[DIP2](https://github.com/dashpay/dips/blob/master/dip-0002.md) (Consensus, Final) lets a Dash
transaction of version 3 carry a type number and an extra payload after the lock time, which
masternode registrations, coinbase data and Dash's other special transactions use.

A Dash transaction cannot be read correctly without it. The Inspector's
[PSBT decoder](#feature-psbt-decoder) reads DIP2's version and type in a Dash Core PSBT and in the
previous transactions it carries, and takes the extra payload as its own field instead of treating
it as trailing data. It reads the payload as Dash Core v24.0.6 writes it, with a length prefix, and
only when the version is 3 or more and the type is not 0. The PSBT's unsigned transaction uses the
same framing, so a payload without its length or with a byte after it is refused. Its self-test
frames a coinbase payload of [DIP4](https://github.com/dashpay/dips/blob/master/dip-0004.md) and
reads an asset-lock PSBT. In both editions.

<a id="standard-dip9"></a>

### DIP9 · Feature derivation paths

[DIP9](https://github.com/dashpay/dips/blob/master/dip-0009.md) (Informational, Proposed) gives Dash
`m/9'/coin_type'/feature'/…`, a purpose for Dash-only key families. Its assignments are 3' for
masternode keys, 4' for CoinJoin, 5' for identities ([DIP13](#standard-dip13)), 15' and 16' for
DashPay ([DIP15](#standard-dip15)) and 17' for Platform payment addresses
([DIP17](#standard-dip17)).

Funds or keys under these paths do not appear in a wallet that only scans BIP44. The Deriver's
[Dash](#coin-dash) tabs derive the CoinJoin chains `m/9'/5'/4'/account'/branch/index` (branch 0
external, 1 internal, P2PKH only; [CoinJoin](#deriver-coinjoin)) and the masternode keys
`m/9'/5'/3'/sub'/index`: 1' voting, 2' owner, 3' the BLS operator key, and 4' the Evonode Platform
node key with hardened indexes. The Scanner scans the CoinJoin chains. In both editions.

<a id="standard-dip13"></a>

### DIP13 · Identities in HD wallets

[DIP13](https://github.com/dashpay/dips/blob/master/dip-0013.md) (Informational, Proposed) derives
the keys of Dash Platform identities under feature 5'. Authentication keys are at
`m/9'/5'/5'/0'/key_type'/identity_index'/key_index'`, with key type 0' for secp256k1. Funding keys,
whose asset locks pay for an identity, are at `m/9'/5'/5'/1'/index` for registration,
`m/9'/5'/5'/2'/…` for top-ups (for any identity, or bound to one) and `m/9'/5'/5'/3'/index'` for
invitations.

The Deriver's Identity DIP13 tab derives authentication keys at key type 0', and its Identity
funding DIP13 tab the funding addresses. Invitations come twice: hardened, as the DIP13 text and
Dash Core v24 derive them, and not hardened, as the Dash mobile wallets, Dash Evo Tool and the
Platform wallet library do. Features 4' (Platform address top-up) and 5' (shielded pool top-up) are
derived too, though the DIP13 text does not list them. The Scanner finds identities with an
identity empty-gap limit, 20 by default. In both editions.

<a id="standard-dip14"></a>

### DIP14 · 256-bit child indexes

[DIP14](https://github.com/dashpay/dips/blob/master/dip-0014.md) (Informational, Proposed) extends
[BIP32](#standard-bip32) to child indexes of 256 bits, so that a 32-byte identifier can be one step
of a path. An index below 2^32 is derived exactly as BIP32 derives it, which keeps every ordinary
path unchanged.

DashPay needs it to put two identity IDs into one path ([DIP15](#standard-dip15)). The Deriver
implements the ordinary private step of DIP14 for the DashPay tab; hardened 256-bit steps are not
needed there and are not implemented. In both editions.

<a id="standard-dip15"></a>

### DIP15 · DashPay

[DIP15](https://github.com/dashpay/dips/blob/master/dip-0015.md) (Standard, Proposed) defines
contact payments between Dash identities. Each contact pays you on its own chain,
`m/9'/5'/15'/account'/(your identity ID)/(contact's identity ID)/index`, where the two IDs are
256-bit ordinary steps of [DIP14](#standard-dip14).

Payments from one contact are kept apart from everyone else's, and a restored wallet finds them
only by deriving each contact's chain. The Deriver's DashPay DIP15 tab takes your identity ID and
the contact's, each as Base58 of 32 bytes or 64 hex digits, and derives the receiving addresses of
that one contact. The text it shows for a refused ID never repeats what was typed. In both editions.

<a id="standard-dip17"></a>

### DIP17 · Platform payment derivation

[DIP17](https://github.com/dashpay/dips/blob/master/dip-0017.md) (Standard, Proposed) derives Dash
Platform payment keys at `m/9'/coin_type'/17'/account'/key_class'/index`. Key class 0' holds the
receive keys and 1' is reserved for change-like use; the key class is hardened and the index is
not.

Platform balances live on these keys, not on Dash Core's [BIP44](#standard-bip44) addresses. The
Deriver's Platform DIP17 / DIP18 tab derives both key classes (Receive and Internal / change) and
shows the key-class xprv and xpub. The Scanner's Platform discovery scans the same paths through the
Evo SDK. In both editions.

<a id="standard-dip18"></a>

### DIP18 · Platform payment addresses

[DIP18](https://github.com/dashpay/dips/blob/master/dip-0018.md) (Standard, Proposed) writes a
Platform address in [Bech32m](#standard-bip350) under the prefix "dash" on mainnet and "tdash" on
testnet. The payload is 21 bytes: a type byte, 0xB0 for P2PKH (dash1k…) or 0x80 for P2SH
(dash1s…), and a 20-byte HASH160.

The prefix keeps a Platform address from being mistaken for a Core address (X… or 7…). The
Deriver's Platform tab shows each key's P2PKH address and its DIP18 type byte and payload; its Dash
multisig gives, from the same redeem script, the Core P2SH address and the Platform P2SH address.
The Scanner and the Activity Viewer read Platform addresses. In both editions.

<a id="standard-dip28"></a>

### DIP28 · Evolution masternodes

[DIP28](https://github.com/dashpay/dips/blob/master/dip-0028.md) (Consensus, Final) introduces
Evonodes, masternodes that also run Dash Platform. Each registers a Platform node ID derived from an
Ed25519 key: the first 20 bytes of the key's SHA-256, not its HASH160.

An Evonode operator restoring keys needs this ID to match the registration. The Deriver's Masternode
DIP9 tab derives the Platform node key by [SLIP-10](#standard-slip10) at `m/9'/5'/3'/4'/index'`,
all hardened, as dashj and the Platform wallet library do (DIP28 itself fixes no path), and shows
the node ID next to the owner, voting and BLS operator keys of [DIP9](#standard-dip9). In both
editions.

<a id="standard-sep5"></a>

### SEP-5 · Stellar key derivation

[SEP-5](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0005.md) (Final)
derives Stellar accounts from a BIP39 phrase with [SLIP-10](#standard-slip10) Ed25519 at
`m/44'/148'/x'`, one account per index x.

Stellar wallets that restore from a phrase follow it, so the same phrase shows the same accounts.
The Deriver's [Stellar](#coin-stellar) tab ("SEP-0005 · m/44'/148'/i'") derives account i with its
G… account ID and S… secret seed ([SEP-23](#standard-sep23)), and the Scanner's seed discovery reads
the same accounts. Multi-chain edition only.

<a id="standard-sep23"></a>

### SEP-23 · StrKey

[SEP-23](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md) (Active)
specifies StrKey, Stellar's text form of keys: Base32 without padding of a version byte, the key,
and a two-byte CRC16 checksum. For a 32-byte Ed25519 key that is 56 characters; the version byte
makes an account ID begin with G and a secret seed with S.

The first letter tells a person whether a text may be shared. The Deriver writes both forms for
Stellar rows. The public-input guard of the connected tools refuses any text of a secret seed's
shape, even one with a wrong checksum, since a seed with a typo is just as secret; this guard is in
every connected build, the Dash Community Edition's included.

<a id="standard-sep53"></a>

### SEP-53 · Stellar message signing

[SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md) (Final)
signs a message with the account's Ed25519 key over SHA-256 of "Stellar Signed Message:\n" followed
by the message, with no length field.

Freighter, the Stellar SDKs and stellar-cli write this form, so a signature from the Deriver verifies
in them and the other way round. The Deriver's [message signing](#feature-message-signing) signs and
verifies it for Stellar rows. Multi-chain edition only.

<a id="standard-nep413"></a>

### NEP-413 · NEAR message signing

[NEP-413](https://github.com/near/NEPs/blob/master/neps/nep-0413.md) (Wallet standard, Final)
defines `signMessage`. The wallet signs, with Ed25519, the SHA-256 of a four-byte tag 2^31 + 413
followed by the Borsh encoding of the message, a 32-byte nonce, the recipient and an optional
callback URL.

The nonce and recipient keep a signature made for one app from being replayed to another. The
Deriver's [message signing](#feature-message-signing) signs and verifies it for [NEAR](#coin-near)
rows, taking the recipient (up to 256 characters) and an optional callback URL (up to 2,048) with
the message. Multi-chain edition only.

<a id="standard-adr36"></a>

### ADR-036 · Cosmos arbitrary message signing

[ADR-036](https://github.com/cosmos/cosmos-sdk/blob/main/docs/architecture/adr-036-arbitrary-signature.md)
(Draft) signs a message inside a transaction-shaped document that no chain will accept: an empty
chain ID, account number and sequence 0 as Keplr writes them, a zero fee (gas 0, no amount), and one `sign/MsgSignData` message holding the signer's
address and the data.

Keplr's `signArbitrary` writes it, and the Deriver follows Keplr byte for byte: the message in
Base64, the document as JSON with sorted keys and no whitespace. Its
[message signing](#feature-message-signing) signs [Cosmos](#coin-cosmos) rows over SHA-256 of the
document and [Injective](#coin-injective) rows over Keccak-256, and answers with Keplr's
StdSignature. Multi-chain edition only.

<a id="standard-tip191"></a>

### TIP-191 · Tron signed messages

[TIP-191](https://github.com/tronprotocol/tips/blob/master/tip-191.md) (Final) brings
[EIP-191](#standard-eip191)'s 0x19 prefix to Tron. TronWeb's `signMessageV2`, which TronLink and the
Ledger Tron app use, signs Keccak-256 of "\x19TRON Signed Message:\n", the message's length in bytes
and the message.

The Deriver's [message signing](#feature-message-signing) signs and verifies this form for
[Tron](#coin-tron)'s T… addresses and refuses a signature whose s value lies in the upper half, as
TronWeb's verifier does. TronWeb's older hex-only `signMessage` is not offered. Multi-chain edition
only.

<a id="standard-hip820"></a>

### HIP-820 · Hedera message signing

[HIP-820](https://github.com/hashgraph/hedera-improvement-proposal/blob/main/HIP/hip-820.md)
(Active) defines `hedera_signMessage` for WalletConnect: the message under the prefix
"\x19Hedera Signed Message:\n" and its length, signed the way Hedera signs transactions, Ed25519
over the bytes and ECDSA over their Keccak-256.

The Deriver's [message signing](#feature-message-signing) signs and verifies it for both kinds of
[Hedera](#coin-hedera) keys. The reference implementation counts the message's UTF-16 units and a
later proposal its UTF-8 bytes; the two agree only for ASCII, so the Deriver signs ASCII text only.
Multi-chain edition only.

<a id="standard-ton-mnemonic"></a>

### TON phrase · ton-crypto

TON's own phrase is specified by its reference implementation,
[ton-crypto](https://github.com/ton-org/ton-crypto/blob/master/src/mnemonic/mnemonic.ts). It is 24
words of the English BIP39 list without BIP39's checksum. Its entropy is HMAC-SHA512 keyed by the
words joined with spaces, over an empty password. A phrase is valid when PBKDF2-SHA512 of the
entropy under "TON seed version", 390 rounds, begins with a zero byte, which about one random phrase
in 256 does. The Ed25519 key is the first 32 bytes of PBKDF2-SHA512 under "TON default seed",
100,000 rounds.

The Telegram wallet and TON's own wallets keep this phrase, and no BIP39 passphrase is part of it.
The Deriver's [TON](#coin-ton) "Telegram wallet" tab reads it, and an option draws a 24-word BIP39
phrase that also passes TON's check ([Telegram wallet phrase](#deriver-ton-phrase), about 256
draws). Trust Wallet and Ledger derive TON keys from the BIP39 seed by [SLIP-10](#standard-slip10)
instead. See also [TON and the wallet check](#deriver-ton-wallet-check). Not in the Dash Community
Edition.

<a id="curve-overview"></a>

## Elliptic curves

Every key the tools derive belongs to an elliptic curve: the points that satisfy one equation over a large prime field, plus a rule for adding two of them. Adding a point to itself repeatedly multiplies it by a whole number. A curve used for keys fixes one point, the base point G, whose multiples form a group of prime order n.

A [private key](#concept-private-key) is a number k from 1 to n − 1, and the [public key](#concept-public-key) is the point K = k · G. Computing K from k takes a few hundred point additions (double-and-add), which is fast. The reverse, finding k from K and G, is the elliptic-curve discrete logarithm problem. On a well-chosen curve the best known general method, Pollard's rho, needs about √n steps. With n close to 2^256 that is about 2^128 steps, so a 256-bit curve is said to give about 128 bits of security, far out of reach of any existing computer. A large enough quantum computer running Shor's algorithm would solve this problem on every curve below; no such machine exists today.

The curves differ in their equation, field, base point and the signature schemes built on them. The tools use five families and leave the field arithmetic to audited libraries: secp256k1, Ed25519, Jubjub and BLS12-381 come from the Noble libraries (`@noble/curves` 2.5.0), Pallas from the Zcash and Dash `orchard` Rust crates compiled to WebAssembly.

| Curve                                   | Form                         | Field size | Used for                                                                         |
| --------------------------------------- | ---------------------------- | ---------- | -------------------------------------------------------------------------------- |
| [secp256k1](#curve-secp256k1)           | short Weierstrass            | 256 bits   | Bitcoin, Dash Core and Platform, Ethereum and the EVM networks, most BIP44 coins |
| [Ed25519](#curve-ed25519)               | twisted Edwards              | 255 bits   | Solana, Stellar, NEAR, TON, Hedera, Cardano, Dash's Evonode node key             |
| [Pallas and Vesta](#curve-pallas-vesta) | short Weierstrass            | 255 bits   | Zcash and Dash Orchard shielded addresses                                        |
| [Jubjub](#curve-jubjub)                 | twisted Edwards              | 255 bits   | Zcash Sapling shielded addresses                                                 |
| [BLS12-381](#curve-bls12-381)           | pairing-friendly Weierstrass | 381 bits   | Dash masternode operator keys                                                    |

No code path uses NIST P-256 (secp256r1). Hedera's ECDSA keys are secp256k1 keys, as the object identifier in their DER prefix shows. [Curves, signatures and addresses by coin](#concept-curve-table) lists every coin and key type. The Dash Community Edition has only Dash's curves: secp256k1, BLS12-381 for operator keys, Ed25519 for the Platform node key and Pallas for Dash's shielded addresses.

<a id="curve-secp256k1"></a>

### secp256k1

secp256k1 is the curve y² = x³ + 7 over the prime field of p = 2^256 − 2^32 − 977, defined in [SEC 2](https://www.secg.org/sec2-v2.pdf) (section 2.4.1) by the Standards for Efficient Cryptography Group. It is a Koblitz curve: its coefficients are small and were not derived from a random-looking seed. Bitcoin has used it since 2009. Its group order n is a 256-bit prime just below 2^256 and its cofactor is 1, so every point except the point at infinity generates the whole group.

A private key is a 32-byte number from 1 to n − 1. A public key is a point, written in SEC 1 form in 33 bytes (compressed: 0x02 or 0x03 for the parity of y, then x) or 65 bytes (uncompressed: 0x04, x, y); Taproot writes only the 32-byte x coordinate. See [Public key](#concept-public-key).

#### ECDSA and deterministic nonces

Every ECDSA signature needs a fresh secret number, the nonce k. If one nonce signs two different messages, or if nonces are even slightly predictable, anyone can compute the private key from the public signatures, and wallets have lost funds this way. [RFC 6979](https://www.rfc-editor.org/rfc/rfc6979) takes the random generator out of the picture: it derives the nonce from the private key and the message hash with HMAC-DRBG. The same key and message then always give the same signature, and different messages get unrelated nonces. The Noble signer the tools call uses RFC 6979 without extra entropy by default, and the recoverable signatures of Ethereum and Tron are made that way (`packages/crypto-core/src/message-signing-recoverable.ts`). Cosmos, Injective and Hedera sign the same way but write a 64-byte low-S r ‖ s signature with no recovery id (`packages/coin-protocols/src/coins/message-signing-secp256k1.ts`). Where the wallet format requires it (Cosmos's ADR-036, Tron), the tools also sign with low S: (r, s) and (r, n − s) are both valid, and some verifiers accept only the lower one.

An ECDSA signature is two 32-byte numbers r and s: 64 bytes raw, up to 72 bytes in DER, or 65 bytes in the compact form of Bitcoin message signing and Ethereum's `personal_sign`, whose extra byte lets the verifier recover the public key.

#### BIP340 Schnorr signatures

Taproot outputs ([BIP341](#standard-bip341)) are spent with Schnorr signatures as [BIP340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki) defines them: a 32-byte x-only public key and a 64-byte signature. Schnorr signatures are linear, which allows batch verification and key aggregation, and their security proof is simpler than ECDSA's. BIP340 derives its nonce from the key, the message and 32 bytes of auxiliary randomness; the randomness guards against fault and side-channel attacks, and the nonce stays safe even if it fails. The Noble signer draws fresh auxiliary bytes for each signature, so two BIP340 signatures of the same message differ and both verify. The Deriver uses BIP340 for Taproot [BIP322](#standard-bip322) message signatures and BIP340's tagged hashes for the Taproot tweak and for [Silent Payments](#feature-silent-payments).

Key derivation on secp256k1 follows [BIP32](#standard-bip32), which allows both hardened and normal children because a child key is the parent key plus a tweak modulo n. See [Hardened and normal derivation](#concept-hardened-derivation).

<a id="curve-ed25519"></a>

### Ed25519

Ed25519 is the signature scheme EdDSA on the twisted Edwards curve −x² + y² = 1 + d·x²·y² over the field of p = 2^255 − 19, with d = −121665/121666. This curve is birationally equivalent to Curve25519, the Montgomery curve that Daniel J. Bernstein published in 2006; Bernstein, Duif, Lange, Schwabe and Yang defined Ed25519 in 2011, and [RFC 8032](https://www.rfc-editor.org/rfc/rfc8032) standardises it ([RFC 7748](https://www.rfc-editor.org/rfc/rfc7748) covers the Montgomery form). Its prime subgroup has order ℓ = 2^252 + 27742317777372353535851937790883648493 and cofactor 8. Security is about 128 bits.

An Ed25519 private key is a 32-byte seed, not the scalar itself. Signing hashes the seed with SHA-512: the first half, with its lowest three bits and highest bit cleared and its second-highest bit set ("clamping"), is the scalar; the second half is a secret prefix for nonces. The public key is 32 bytes (the encoded point), the signature 64 bytes. The nonce is SHA-512 of that prefix and the message, so Ed25519 signatures are deterministic by design and carry no random-number risk. The tools verify with RFC 8032's strict rules (`packages/coin-protocols/src/coins/message-signing-ed25519.ts`), as libsodium does. Ed25519 supports batch verification; the tools verify one signature at a time.

#### Why SLIP-10 derives only hardened Ed25519 keys

BIP32's normal derivation adds a tweak to the private scalar, and the matching public key is the parent public key plus the tweak times G. An Ed25519 private key is a seed that is hashed before use, so a tweak added to it changes the public key unpredictably. [SLIP-10](#standard-slip10) therefore defines only hardened Ed25519 children: each child seed is HMAC-SHA512 of the parent seed and the index, keyed by the chain code. No public key can derive child public keys, so Ed25519 coins have no xpub and no watch-only account key. Solana, Stellar, NEAR, TON's BIP39 variants, Hedera's Ed25519 keys and Dash's Evonode Platform node key all derive this way (`packages/coin-protocols/src/slip10-ed25519.ts`).

#### Cardano's exception: BIP32-Ed25519

Cardano works with the extended key directly: a 64-byte kL ‖ kR (the already-hashed and clamped scalar and nonce prefix) plus a 32-byte chain code. Khovratovich and Law's [BIP32-Ed25519](https://input-output-hk.github.io/adrestia/static/Ed25519_BIP.pdf) adds 8 times a 28-byte tweak to kL, which keeps the scalar a multiple of the cofactor and below 2^255 for up to 2^20 levels. That makes normal derivation possible: an account public key (acct_xvk) derives every address of the account, as in BIP32. The root key comes from [CIP-3](#standard-cip3) (Icarus, Icarus-Trezor or Ledger) and the path from [CIP-1852](#standard-cip1852). Signatures are ordinary Ed25519 signatures made from kL and kR, so any Ed25519 verifier checks them (`packages/coin-protocols/src/bip32-ed25519.ts`).

<a id="curve-pallas-vesta"></a>

### Pallas and Vesta

Pallas and Vesta are two curves with the same equation y² = x³ + 5, published by the Zcash developers in the [zcash/pasta](https://github.com/zcash/pasta) repository and specified in the [Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf) (section "Pallas and Vesta"). Pallas is defined over a prime p just above 2^254 and has prime order q; Vesta is defined over q and has order p. This "cycle" lets the Halo 2 proof system check arithmetic of one curve inside proofs built on the other, which makes recursive proofs practical without a trusted setup. Both have prime order, so there is no cofactor to handle.

Zcash's Orchard pool (since Network Upgrade 5) and Dash's shielded pool on Platform keep their keys and addresses on Pallas. Spend authorisation uses RedPallas, a Schnorr-style re-randomisable signature (RedDSA over Pallas); the Halo 2 proofs that go with an Orchard transaction use Vesta. An Orchard spending key is 32 bytes; its full viewing key is ak ‖ nk ‖ rivk, 96 bytes; a raw address is an 11-byte diversifier d and a 32-byte Pallas point pk_d, 43 bytes. Every diversifier index j below 2^88 (it fills the 11 bytes) gives a valid Orchard address. The tools use fewer: Zcash's tab stops below 2^31 so that each row can pair with a transparent receiver, and Dash's Shielded Orchard tab stops at 2^32 − 1.

Keys follow [ZIP-32](#standard-zip32)'s Orchard tree, hardened at every level: m_Orchard/32'/133'/account' for Zcash and m/32'/5'/account' for Dash mainnet (coin type 1 on testnet). The tools never compute on Pallas in JavaScript. Zcash keys come from the upstream `orchard` 0.16.0 crate built without its proving circuit (`packages/zcash-orchard-wasm/rust/src/lib.rs`), Dash keys from Dash's pinned `orchard` fork `dashified-0.14.1` (`packages/dash-shielded-wasm/rust/src/lib.rs`). They derive keys and addresses; they build no proofs and sign nothing. With group orders just above 2^254, Pollard's rho needs about 2^127 steps; the pasta README lists which SafeCurves criteria the curves meet.

<a id="curve-jubjub"></a>

### Jubjub

Jubjub is a twisted Edwards curve, −u² + v² = 1 + d·u²·v², defined by the Zcash developers for the Sapling upgrade (2018) and specified in the [Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf) (section "Jubjub"). Its base field is the scalar field of [BLS12-381](#curve-bls12-381), a 255-bit prime r. The curve was designed around that choice: Sapling's Groth16 proofs are built on BLS12-381, so Jubjub's point arithmetic is cheap inside them. Jubjub has cofactor 8 and a prime-order subgroup of order r_J, a 252-bit prime; Sapling's spending scalars ask and nsk are reduced modulo r_J.

Sapling's spend authorisation and its binding signature both use RedJubjub (RedDSA over Jubjub). A Sapling payment address is an 11-byte diversifier d and the 32-byte encoding of pk_d = ivk · g_d, where g_d is a hash of d to a Jubjub point; for about half of all diversifiers the hash yields no valid point, and that index has no Sapling address. That is why some Zcash shielded rows in the Deriver show an Orchard receiver only.

The Deriver derives Sapling keys in TypeScript on Noble's Jubjub implementation, following ZIP-32's Sapling tree with BLAKE2b personalisation `ZcashIP32Sapling` and hardened children only: m_Sapling/32'/133'/account' (`packages/coin-protocols/src/zip32-sapling.ts`). It produces the zs1 address, the extended full viewing key and the extended spending key, and checks the Sapling items of unified encodings. It makes no proofs and signs nothing. BigInt scalars that Noble creates during these steps cannot be wiped from memory.

<a id="curve-bls12-381"></a>

### BLS12-381

BLS12-381 is a pairing-friendly curve that Sean Bowe designed for Zcash's Sapling upgrade in 2017; the [Zcash protocol specification](https://zips.z.cash/protocol/protocol.pdf) defines it in its section "BLS12-381". A pairing is a map e(P, Q) from a pair of points to an element of a larger field, with e(a·P, b·Q) = e(P, Q)^(a·b). BLS signatures rest on that property: a signature is the message hashed to a curve point, times the secret key, and a verifier checks it with two pairings. They need no nonce, so they are deterministic, and many signatures on one message add up to one aggregate signature of the same size.

The curve has a 381-bit base field, a 255-bit prime group order r, embedding degree 12, and two groups G1 (points of 48 bytes compressed) and G2 (96 bytes). It was aimed at 128-bit security; the IRTF draft on [pairing-friendly curves](https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-pairing-friendly-curves-11) estimates about 126 bits.

Dash uses BLS12-381 for masternode operator keys and for the threshold signatures of its long-living masternode quorums (DIP6, DIP7), with public keys in G1 and signatures in G2. The Deriver derives the operator key of DIP9's path m/9'/5'/3'/3'/index as dashbls's "BLS HD" scheme does: HMAC-SHA256 keyed `BLS HD seed`, not BIP32's HMAC-SHA512 (`packages/coin-protocols/src/coins/dash/masternode-keys.ts`). It shows the 32-byte secret key and the 48-byte public key in two encodings: the basic (IETF) form for ProRegTx version 2 and later, and dashbls's legacy form for version 1, which differ only in the flag bits of the first byte. It signs nothing with BLS. The secret is held as a JavaScript BigInt, which cannot be wiped.

<a id="concept-curve-table"></a>

### Curves, signatures and addresses by coin

The table lists every coin of the tools and the key types of Dash Platform, Dash masternodes and the Zcash shielded pools. "Key tree" names the standard that turns the [seed](#concept-seed-and-master-key) into keys and the default [path](#concept-derivation-path); a, i and j stand for the account, the address index and the diversifier index. The EVM networks other than Ethereum and Ethereum Classic appear only in the Discovery Scanner and the Activity Viewer, which derive their addresses at Ethereum's path.

| Coin or key type                           | Curve                   | Signatures                        | Key tree                                                                                               | Address format                                                                                                           |
| ------------------------------------------ | ----------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| [Bitcoin](#coin-bitcoin)                   | secp256k1               | ECDSA; BIP340 Schnorr for Taproot | BIP32: BIP44, BIP49, BIP84, BIP86 at m/purpose'/0'/a'/change/i; BIP352 m/352'/0'/a'                    | [Base58Check](#format-base58check) 1…, 3…; [Bech32](#format-bech32) bc1q…; Bech32m bc1p…; [sp1…](#format-silent-payment) |
| [Dash](#coin-dash)                         | secp256k1               | ECDSA                             | BIP32: BIP44 m/44'/5'/a'/change/i; CoinJoin m/9'/5'/4'/a'; legacy mobile m/a'; multisig m/48'/5'/a'/0' | Base58Check X…, 7…                                                                                                       |
| Dash Platform payment keys                 | secp256k1               | ECDSA                             | BIP32, DIP17 m/9'/5'/17'/a'/class'/i                                                                   | [Bech32m dash1…](#format-dash-platform-address)                                                                          |
| Dash identity keys                         | secp256k1               | ECDSA (key type ECDSA_SECP256K1)  | BIP32, DIP13 m/9'/5'/5'/0'/0'/identity'/key'                                                           | none; registered on Platform                                                                                             |
| Dash identity funding keys                 | secp256k1               | ECDSA                             | BIP32, DIP13 m/9'/5'/5'/feature'/i                                                                     | Base58Check X…                                                                                                           |
| DashPay contact keys                       | secp256k1               | ECDSA                             | DIP14 and DIP15 m/9'/5'/15'/a'/(ID)/(ID)/i                                                             | Base58Check X…                                                                                                           |
| Dash masternode owner and voting keys      | secp256k1               | ECDSA                             | BIP32, DIP9 m/9'/5'/3'/2'/i and m/9'/5'/3'/1'/i                                                        | Base58Check X…                                                                                                           |
| Dash masternode operator key               | BLS12-381               | BLS                               | dashbls BLS HD, m/9'/5'/3'/3'/i                                                                        | 48-byte [public key in hex](#format-dash-masternode-keys)                                                                |
| Dash Evonode Platform node key             | Ed25519                 | EdDSA                             | SLIP-10, m/9'/5'/3'/4'/i'                                                                              | 20-byte [node ID in hex](#format-dash-masternode-keys)                                                                   |
| Dash shielded (Orchard)                    | Pallas                  | RedPallas                         | ZIP-32 m/32'/5'/a', index j                                                                            | [Bech32m dash1…](#format-dash-shielded-address)                                                                          |
| [Ethereum](#coin-ethereum)                 | secp256k1               | ECDSA, recoverable                | BIP32, m/44'/60'/a'/0/i                                                                                | [0x + 40 hex, EIP-55](#format-eip55)                                                                                     |
| [Litecoin](#coin-litecoin)                 | secp256k1               | ECDSA                             | BIP32: BIP44, BIP49, BIP84 at coin type 2                                                              | L…, M… (old 3…), ltc1q…                                                                                                  |
| [Dogecoin](#coin-dogecoin)                 | secp256k1               | ECDSA                             | BIP32: BIP44 coin type 3                                                                               | D…                                                                                                                       |
| [Bitcoin Cash](#coin-bitcoin-cash)         | secp256k1               | ECDSA                             | BIP32: BIP44 coin type 145, or 0                                                                       | [CashAddr](#format-cashaddr) bitcoincash:q…; legacy 1…                                                                   |
| [Zcash](#coin-zcash) transparent           | secp256k1               | ECDSA                             | BIP32: BIP44 m/44'/133'/a'/change/i                                                                    | [t1…](#format-zcash)                                                                                                     |
| Zcash Sapling                              | Jubjub                  | RedJubjub                         | ZIP-32 m_Sapling/32'/133'/a', index j                                                                  | [zs1…](#format-zcash), inside u1…                                                                                        |
| Zcash Orchard                              | Pallas                  | RedPallas                         | ZIP-32 m_Orchard/32'/133'/a', index j                                                                  | [u1…](#format-zcash) (ZIP-316)                                                                                           |
| [XRP](#coin-xrp)                           | secp256k1               | ECDSA                             | BIP32: m/44'/144'/a'/0/i                                                                               | [r…](#format-xrp)                                                                                                        |
| [Tron](#coin-tron)                         | secp256k1               | ECDSA, recoverable                | BIP32: m/44'/195'/a'/0/i                                                                               | [T…](#format-tron)                                                                                                       |
| [Ethereum Classic](#coin-ethereum-classic) | secp256k1               | ECDSA, recoverable                | BIP32: m/44'/61'/a'/0/i                                                                                | 0x, EIP-55                                                                                                               |
| [Cosmos](#coin-cosmos)                     | secp256k1               | ECDSA (ADR-036 for messages)      | BIP32: m/44'/118'/a'/0/i                                                                               | [cosmos1…](#format-cosmos)                                                                                               |
| [Injective](#coin-injective)               | secp256k1               | ECDSA (eth_secp256k1)             | BIP32: m/44'/60'/a'/0/i                                                                                | [inj1…](#format-cosmos)                                                                                                  |
| [Solana](#coin-solana)                     | Ed25519                 | EdDSA                             | SLIP-10: m/44'/501'/i'/0' or m/44'/501'/i'                                                             | [base58 public key](#format-solana)                                                                                      |
| [Stellar](#coin-stellar)                   | Ed25519                 | EdDSA                             | SLIP-10, SEP-5: m/44'/148'/i'                                                                          | [StrKey G…](#format-stellar)                                                                                             |
| [NEAR](#coin-near)                         | Ed25519                 | EdDSA                             | SLIP-10: m/44'/397'/i'; Ledger m/44'/397'/0'/0'/i'                                                     | [64 hex implicit account](#format-near)                                                                                  |
| [Hedera](#coin-hedera)                     | Ed25519 or secp256k1    | EdDSA or ECDSA                    | SLIP-10 m/44'/3030'/0'/0'/i'; BIP32 m/44'/3030'/a'/0/i                                                 | [alias 0.0.(DER key)](#format-hedera); 0x for ECDSA                                                                      |
| [TON](#coin-ton)                           | Ed25519                 | EdDSA                             | TON phrase (PBKDF2), or SLIP-10 m/44'/607'/i' and m/44'/607'/0'/0'/i'/0'                               | [UQ…, EQ…](#format-ton)                                                                                                  |
| [Cardano](#coin-cardano)                   | Ed25519 (BIP32-Ed25519) | EdDSA                             | CIP-3 root, CIP-1852 m/1852'/1815'/a'/role/i                                                           | [addr1…, stake1…](#format-cardano)                                                                                       |
| [BNB Chain](#coin-bnb-chain)               | secp256k1               | ECDSA                             | BIP32 at Ethereum's m/44'/60'/a'/0/i                                                                   | 0x, EIP-55                                                                                                               |
| [Polygon](#coin-polygon)                   | secp256k1               | ECDSA                             | as Ethereum                                                                                            | 0x, EIP-55                                                                                                               |
| [Arbitrum One](#coin-arbitrum)             | secp256k1               | ECDSA                             | as Ethereum                                                                                            | 0x, EIP-55                                                                                                               |
| [OP Mainnet](#coin-optimism)               | secp256k1               | ECDSA                             | as Ethereum                                                                                            | 0x, EIP-55                                                                                                               |
| [Base](#coin-base)                         | secp256k1               | ECDSA                             | as Ethereum                                                                                            | 0x, EIP-55                                                                                                               |
| [Avalanche C-Chain](#coin-avalanche)       | secp256k1               | ECDSA                             | as Ethereum                                                                                            | 0x, EIP-55                                                                                                               |
| [Gnosis](#coin-gnosis)                     | secp256k1               | ECDSA                             | as Ethereum                                                                                            | 0x, EIP-55                                                                                                               |
| [USDT (Tether)](#coin-usdt)                | as each network's coin  | as each network's coin            | the key tree of Ethereum, Tron, Solana, NEAR or TON                                                    | the address of the network's coin                                                                                        |
| [USDC](#coin-usdc)                         | as each network's coin  | as each network's coin            | the key tree of Ethereum, Solana, Stellar, NEAR, Hedera, XRP or Injective                              | the address of the network's coin                                                                                        |

The Signatures column names the scheme each chain verifies. The tools sign only messages, with the schemes the [message signing](#feature-message-signing) panel lists; they sign no transactions, and they make no RedPallas, RedJubjub or BLS signatures.

<a id="concept-recovery-phrase"></a>

## The recovery phrase and how words become a seed

The Deriver and the Scanner's seed discovery start from a BIP39 recovery phrase. This chapter explains what such a phrase is, how random bits become words, why the last word is special, how the words are turned into the 64-byte seed that every key comes from, what the phrase length changes and what a mistake in the words does. The panel that reads and generates phrases is [Generate & Derive](#feature-derive), and its [Seed Diagnostic](#deriver-seed-diagnostic) shows most of the values named here for a phrase you type. The rules come from [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki); the [BIP39 summary](#standard-bip39) in the Standards chapter lists where the tools use it. What happens after the seed is explained under [Seed and master key](#concept-seed-and-master-key).

<a id="concept-recovery-phrase-what"></a>

### What a recovery phrase is

A recovery phrase is the wallet written as words. It holds a random number, the entropy, and every private key of every coin and account is computed from it by fixed public rules. Whoever has the phrase can rebuild all of those keys on any compatible wallet, without the device, app or account where it was created, and can spend everything they control.

It is not a password that unlocks a wallet stored somewhere else. No server keeps a copy, and nothing can reset or replace it: a lost phrase cannot be recovered, and a copied phrase gives the copier the same wallet you have. A PIN or an app password protects one device only, and an optional [BIP39 passphrase](#deriver-bip39-passphrase) is a second secret that selects another wallet from the same words.

**⚠ Anyone who has the phrase controls the wallet. Never send it to anyone, and never enter it in an online form or chat that asks for it.**

The words come from a fixed list of 2,048 English words, and a phrase has 12, 15, 18, 21 or 24 of them. The order matters. The Deriver can also generate phrases with extra conditions, for the [Telegram wallet](#deriver-ton-phrase) or with a [chosen word](#deriver-chosen-word); each is still an ordinary BIP39 phrase. The Dash Community Edition has no Telegram option.

<a id="concept-entropy-to-words"></a>

### From random bits to words

A phrase starts as ENT bits of entropy: 128, 160, 192, 224 or 256. The Deriver draws them with the browser's `crypto.getRandomValues()`. BIP39 then adds a checksum of CS = ENT / 32 bits, which are the first CS bits of SHA-256 of the entropy. The ENT + CS bits are cut into groups of 11 bits, and each group is a number from 0 to 2047 that picks one word of the 2,048-word list (2^11 = 2048). The word count is (ENT + CS) / 11.

| Words | Entropy ENT (bits) | Checksum CS (bits) | ENT + CS (bits) |
| ----- | ------------------ | ------------------ | --------------- |
| 12    | 128                | 4                  | 132             |
| 15    | 160                | 5                  | 165             |
| 18    | 192                | 6                  | 198             |
| 21    | 224                | 7                  | 231             |
| 24    | 256                | 8                  | 264             |

#### A worked example

BIP39's published test vectors start with 128 bits of zeros. This example is public and empty; never use it for funds.

The entropy is 16 zero bytes, `00000000000000000000000000000000` in hexadecimal. SHA-256 of those 16 bytes is `374708fff7719dd5…`. Its first byte, `0x37`, is `0011 0111` in binary, and a 12-word phrase takes the first CS = 128 / 32 = 4 bits: `0011`.

The 132 bits are 128 zeros followed by `0011`. Cut into 11-bit groups, they give eleven groups of zeros and a last group made of the seven remaining zero bits of entropy and the four checksum bits:

```text
00000000000 00000000000 00000000000 00000000000 00000000000 00000000000
00000000000 00000000000 00000000000 00000000000 00000000000 00000000011
```

The first eleven groups are index 0, the word `abandon`. The last group is `00000000011`, index 3. The list begins `abandon`, `ability`, `able`, `about`, so index 3 is `about`.

The phrase is therefore `abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about`. The last word is not `abandon` because the checksum bits are not zero. The 24-word vector works the same way: SHA-256 of 32 zero bytes begins with `0x66`, its 8 checksum bits `01100110` follow three zero bits of entropy, and the last group is index 102, `art`. The Seed Diagnostic's [Mnemonic construction details](#deriver-mnemonic-construction) show these steps for your own phrase.

<a id="concept-last-word"></a>

### Why the last word is constrained

Every word but the last carries 11 bits of entropy and nothing else. The last word carries the final 11 − CS bits of entropy and all CS checksum bits, and the checksum bits are fixed by the entropy before them. Once the other words are chosen, only one value of the checksum bits is correct, so only 2^(11 − CS) of the 2,048 words can end the phrase.

| Words | Checksum CS | Entropy bits in the last word | Valid last words |
| ----- | ----------- | ----------------------------- | ---------------- |
| 12    | 4           | 7                             | 128              |
| 15    | 5           | 6                             | 64               |
| 18    | 6           | 5                             | 32               |
| 21    | 7           | 4                             | 16               |
| 24    | 8           | 3                             | 8                |

This is why a phrase made by picking all the words yourself is usually refused: the last word you picked matches the checksum only about once in 16 tries for 12 words and once in 256 for 24. Choosing words by hand also takes away the randomness the phrase depends on. The Deriver's [chosen word](#deriver-chosen-word) option fixes a word you want and still draws the rest at random and computes the checksum, and its costs are set out there. The same arithmetic tells you how many phrases are left when a word is lost; MnemoCode's [Forgotten words](#deriver-mnemocode-forgotten-words) search uses it.

<a id="concept-wordlist"></a>

### The word list

BIP39's English list has 2,048 words of 3 to 8 letters, sorted alphabetically from `abandon` (index 0) to `zoo` (index 2047). It was built so that the first four letters identify every word: no two words share them, so `aban` can only be `abandon`. Of word pairs that are easy to confuse, such as `build` and `built` or `woman` and `women`, only one is on the list. A shorter word can still be the start of a longer one (`act` and `action`), so four letters identify a word only when it has at least four; `act` is typed in full.

The Deriver's phrase field needs whole words. It ignores letter case, extra spaces and full-width letters, but it does not complete `aban` to `abandon`. The [MHFE](#feature-mhfe) panel accepts the unique four-letter beginnings, as MHFE's own tool does, and when you type them it shows the full words it read so you can check them against your backup.

BIP39 also publishes lists in other languages: Czech, French, Italian, Japanese, Korean, Portuguese, Spanish and two Chinese lists. The tools read and generate English phrases only; a word from another list is reported as "not an English BIP39 word". BIP39 itself strongly discourages non-English lists for generating phrases, since most BIP39 wallets support only the English list. A phrase cannot be moved to another language by translating its words either: the seed is computed from the text of the words, so the same entropy written in Spanish gives a different seed and a different wallet than in English. The Scanner and the Activity Viewer know all of BIP39's lists for one purpose: they refuse a phrase from any of them typed into a field meant for public data.

<a id="concept-words-to-seed"></a>

### From words to the seed

The words are not used as a key. BIP39 stretches them into a 512-bit (64-byte) seed with PBKDF2, defined in [RFC 8018](https://www.rfc-editor.org/rfc/rfc8018), using HMAC-SHA512 and 2,048 iterations. The password is the phrase, as its words joined by single spaces. The salt is the text `mnemonic` followed by the BIP39 passphrase, or `mnemonic` alone without one. Both are converted to Unicode NFKD, the compatibility decomposition defined in [Unicode Standard Annex #15](https://www.unicode.org/reports/tr15/), and then encoded as UTF-8.

The tools use their own NFKD tables, generated from the Unicode Character Database of Unicode 18.0.0, rather than the browser's `normalize()`, so the seed does not depend on the Unicode version a browser carries. The [BIP39 passphrase](#deriver-bip39-passphrase) section explains which characters this affects. With the public phrase above and the passphrase `TREZOR`, BIP39's test vector gives a seed beginning `c55257c360c07c72`; the page's startup self-test checks this full value before it allows derivation.

The checksum plays no part in this step. PBKDF2 accepts any text, so a phrase with a wrong word, a misspelling or a missing word would still give a seed, and a wallet that skipped the check would derive a valid but empty wallet from it. For that reason the tools check the word count, every word and the checksum first, and refuse to derive from a phrase that fails. A few coins build their keys from the phrase differently: Cardano's Icarus keys start from the entropy ([CIP-3](#standard-cip3)), and the [Telegram wallet](#deriver-ton-phrase) hashes the words alone ([TON phrase](#standard-ton-mnemonic)).

<a id="concept-phrase-length"></a>

### 12 or 24 words

The length sets how much entropy the phrase holds: 128 bits for 12 words, 256 bits for 24. Nothing else changes. The word list, the checksum rule, the PBKDF2 step, the 64-byte seed and every derivation path are the same, so a 12-word and a 24-word phrase work with the same wallets and coins. A longer phrase is not a different kind of wallet, just a larger random number.

Guessing a 12-word phrase means trying about 2^128 phrases, each through a 2,048-iteration PBKDF2, which slows every guess but adds only about 11 bits of work (2,048 = 2^11). The keys themselves are no stronger than their curve: breaking a [secp256k1](#curve-secp256k1) key from its public key takes about 2^128 steps, as the [elliptic curves](#curve-overview) chapter explains. A 12-word phrase is therefore as hard to attack as the keys it produces, and that is why 12 words are enough today. A 24-word phrase adds margin against an attack on the phrase itself, for example from far more computing power than exists now, but it cannot make the keys stronger than the curve. Some options need 24 words: the [MHFE wallet check](#deriver-wallet-check) and the Telegram phrase.

<a id="concept-phrase-mistakes"></a>

### Mistakes in the words and what they do

The phrase field lowercases the words and ignores extra spaces, so a capital letter or a double space changes nothing. Three kinds of mistake do matter:

- A misspelled word that is not on the list. The Deriver names its position and, while the phrase is shown, suggests up to five list words that differ from it by at most two letters added, removed or changed.
- A word replaced by another list word, for example a misread `build` for `bulk`, or a word copied twice and another left out.
- Two words in the wrong order.

The last two pass the word check, and only the checksum can catch them. It catches most such mistakes but not all: for a random wrong phrase the checksum still matches with probability 1 in 2^CS, that is 1 in 16 for 12 words, 1 in 32 for 15, 1 in 64 for 18, 1 in 128 for 21 and 1 in 256 for 24. When the checksum fails, the Deriver derives nothing and says "The BIP39 checksum of this phrase is invalid: check its words and their order."

When it passes, the phrase is valid and gives a real wallet, just not yours. There is no error, only addresses with no history. The same happens with a mistyped passphrase, which has no checksum at all. Write down the [master fingerprint](#concept-fingerprint) shown by the [Seed Diagnostic](#deriver-seed-diagnostic), or the first receive address, next to your backup, and compare it every time you restore. Fingerprints may be shown openly. They do not reveal the phrase.

**⚠ A phrase that passes the checksum is not proof that it is your phrase. Compare a known address or the master fingerprint before you trust it.**

<a id="concept-keys-overview"></a>

## Keys and formats

A wallet is a tree of key pairs grown from one secret. The recovery phrase gives a seed, the seed gives a master key, and a derivation path leads from the master key to each account and address. Every key is a number or a point on one of the [elliptic curves](#curve-overview); the strings a wallet shows are encodings of those numbers with a prefix and, usually, a checksum.

The sections below follow that order: [private key](#concept-private-key), [public key](#concept-public-key), [seed and master key](#concept-seed-and-master-key), [master and account keys](#concept-master-keys), [extended keys](#concept-extended-keys), [derivation paths](#concept-derivation-path), [hardened derivation](#concept-hardened-derivation), [checksums](#concept-checksums) and [fingerprints](#concept-fingerprint). It then describes each key and address format the tools display or export, starting with [hex](#format-hex) and [WIF](#format-wif).

<a id="concept-private-key"></a>

### Private key

A private key is a secret number. Whoever knows it can sign for the coins and accounts it controls, so holding the key means holding the funds. Its range depends on the curve:

- [secp256k1](#curve-secp256k1): a 32-byte number from 1 to n − 1, where n is the 256-bit group order; a value of 0 or n and above is invalid.
- [Ed25519](#curve-ed25519): a 32-byte seed that SHA-512 turns into the signing scalar and the nonce prefix; any 32 bytes are valid. Solana, NEAR and TON also write a 64-byte form, the seed followed by the public key.
- Cardano's BIP32-Ed25519: a 64-byte extended key kL ‖ kR, plus a 32-byte chain code in its xsk forms.
- [BLS12-381](#curve-bls12-381): a 32-byte number below the 255-bit order r.
- [Pallas](#curve-pallas-vesta) and [Jubjub](#curve-jubjub): spending keys from which the scalars ask and nsk follow; the Deriver shows the Sapling extended spending key and keeps Orchard's inside its WebAssembly module.

The same 32 bytes can be written as [hex](#format-hex), [WIF](#format-wif), a [Stellar secret seed](#format-stellar) or in other forms; the key stays the same in every encoding.

**⚠ A private key that leaves the device it was derived on can be copied without a trace. Anyone holding a copy can move the funds at any time, and nothing can reverse that.** The Deriver computes keys locally and marks every private field as secret; copying one to the clipboard, a screenshot, a cloud note or a chat exposes it to whatever reads those places. Browser memory cannot be guaranteed to be erased after use. Derive private keys on an offline machine and enter them only into the wallet that needs them.

<a id="concept-public-key"></a>

### Public key

A public key is the private key times the curve's base point: a fast calculation that cannot practically be reversed (see [Elliptic curves](#curve-overview)). It can be given to anyone who needs to verify signatures or derive addresses. An address is usually a hash of the public key, which keeps it short and hides the key until the key first signs; Taproot (its tweaked output key), Solana, Stellar and NEAR put the key itself in the address.

secp256k1 public keys have three encodings ([SEC 1](https://www.secg.org/sec1-v2.pdf), section 2.3.3):

- compressed, 33 bytes: 0x02 or 0x03 (the parity of y), then the 32-byte x coordinate; Bitcoin, Dash and the other UTXO coins hash this form for their addresses;
- uncompressed, 65 bytes: 0x04, then x and y; Ethereum hashes x ‖ y (64 bytes, without 0x04) with Keccak-256, so the Deriver shows this form for Ethereum and Ethereum Classic;
- x-only, 32 bytes: x alone, the y coordinate taken as even ([BIP340](#standard-bip340)); Taproot uses it for the internal key and the tweaked output key.

The same private key gives different addresses from its compressed and uncompressed forms, which is why a [WIF](#format-wif) records which one the wallet used.

An Ed25519 public key is always 32 bytes, the encoded y coordinate with one bit for the sign of x. Solana, NEAR and Stellar use it directly as the account name in their own text forms; TON and Cardano hash it into their addresses. A BLS12-381 public key in G1 is 48 bytes. An Orchard or Sapling address carries a diversified transmission key pk_d (32 bytes) rather than the spending public key.

<a id="concept-seed-and-master-key"></a>

### Seed and master key

The recovery phrase is not used as a key. [BIP39](#standard-bip39) stretches it into a 64-byte seed with PBKDF2-HMAC-SHA512: the password is the phrase, the salt is the text `mnemonic` followed by the optional BIP39 passphrase, both normalised to Unicode NFKD, and the count is 2048 iterations (`packages/crypto-core/src/bip39.ts`). A different passphrase gives an unrelated seed and wallet.

Each key tree then derives its master key from the seed with its own fixed key or personalisation string:

| Tree                                    | Master key from the seed                                                                                                                          | Used by                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [BIP32](#standard-bip32)                | HMAC-SHA512, key `Bitcoin seed`; left 32 bytes the master private key, right 32 bytes the chain code                                              | secp256k1 coins, Dash identities and Platform                                       |
| [SLIP-10](#standard-slip10) for Ed25519 | HMAC-SHA512, key `ed25519 seed`; same split                                                                                                       | Solana, Stellar, NEAR, TON (BIP39 variants), Hedera Ed25519, Dash Platform node key |
| [ZIP-32](#standard-zip32) Sapling       | BLAKE2b-512 with personalisation `ZcashIP32Sapling`                                                                                               | Zcash Sapling                                                                       |
| ZIP-32 Orchard                          | BLAKE2b-512 with personalisation `ZcashIP32Orchard`                                                                                               | Zcash and Dash Orchard                                                              |
| [CIP-3](#standard-cip3) Icarus          | PBKDF2-HMAC-SHA512 of the BIP39 passphrase, salted with the phrase's entropy (not the seed), 4096 iterations, 96 bytes, then fixed bits set in kL | Cardano (Yoroi, Lace, Daedalus, Trezor)                                             |
| CIP-3 Ledger                            | HMAC-SHA512 of the BIP39 seed, key `ed25519 seed`, repeated until a bit of kL is clear; chain code HMAC-SHA256 of 0x01 and the seed               | Cardano on Ledger and BitBox02                                                      |
| dashbls BLS HD                          | HMAC-SHA256, key `BLS HD seed`, over the seed and 0x00 (secret) or 0x01 (chain code)                                                              | Dash masternode operator key                                                        |
| [TON phrase](#standard-ton-mnemonic)    | entropy HMAC-SHA512 keyed by the words; Ed25519 seed the first 32 bytes of PBKDF2-SHA512 with salt `TON default seed`, 100 000 iterations         | Telegram wallet and TON's own wallets                                               |

Icarus-Trezor, Trezor's variant for 24-word wallets made with older firmware, also salts with the phrase's checksum byte. ZIP-32 accepts seeds of 32 to 252 bytes; the BIP39 seed has 64. The chain code is 32 bytes of extra secret entropy that each step of derivation carries along; without it no child can be computed. The constants above are read from `@scure/bip32` (`Bitcoin seed`), `packages/coin-protocols/src/ed25519-hd-common.ts`, `zip32-sapling.ts`, `packages/crypto-core/src/cardano-root.ts`, `packages/coin-protocols/src/bip32-ed25519.ts`, `coins/dash/masternode-keys.ts` and `packages/crypto-core/src/ton-mnemonic.ts`.

<a id="concept-master-keys"></a>

### Master and account keys

The Deriver's summary shows, for BIP32 trees, the master key at the root (m) and the account key at the account path (for example m/84'/0'/0'), each as an [extended](#concept-extended-keys) private key (xprv) and public key (xpub), plus the master key's raw private and public key and its [fingerprint](#concept-fingerprint) (`packages/coin-protocols/src/bip32-summary.ts`).

- The **master xprv** is equivalent to the seed for every BIP32 coin: it derives every account of every purpose and coin type. It does not cover other trees (SLIP-10, ZIP-32, CIP-3) or other passphrases.
- The **master xpub** derives only the master's normal children. Standard paths are hardened at their first three levels, so a master xpub reveals no address of a BIP44, BIP49, BIP84 or BIP86 account.
- The **account xprv** controls one account: every receive and change address below it, and nothing else.
- The **account xpub** derives every receive and change address of that account without any private key. A watch-only wallet, the [Discovery Scanner](#feature-watch-only-discovery) and accounting software use it to see balances and history.

An account xpub is not a secret in the sense of a private key, but it reveals the whole address history of the account to whoever holds it, and any service it is given to can link those addresses together.

**⚠ An account xpub together with any one non-hardened child private key of that account gives the account xprv, and with it every key of the account.** [BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki) describes this in its security section: the child key equals the parent key plus a tweak that the xpub's chain code lets anyone compute, so subtracting the tweak recovers the parent. Never hand out a single address's private key (for example a WIF from one row) to someone who has, or may later get, the account xpub. The hardened account level stops the damage at the account: it does not reach the master or other accounts.

<a id="concept-extended-keys"></a>

### Extended keys

An extended key packs a key with the chain code and its position in the tree, so that the holder can continue derivation. [BIP32](#standard-bip32) serialises it as 78 bytes and writes them in [Base58Check](#format-base58check), which gives 111 characters:

| Bytes | Field                                                                              |
| ----- | ---------------------------------------------------------------------------------- |
| 4     | version, which sets the prefix (xpub, xprv, tpub…)                                 |
| 1     | depth: 0 for the master, 1 for its children, up to 255                             |
| 4     | parent [fingerprint](#concept-fingerprint); zero for the master                    |
| 4     | child number, with 2^31 added for a [hardened](#concept-hardened-derivation) child |
| 32    | chain code                                                                         |
| 33    | key: 0x00 and the 32-byte private key, or the compressed public key                |

The version prefixes the tools write or read (`packages/crypto-core/src/networks.ts`, `packages/coin-protocols/src/coins/dogecoin/profiles.ts`, `packages/wallet-recovery/src/watch-only/bitcoin-formats.ts`):

| Prefix      | Version (public / private) | Meaning                                                                                                     |
| ----------- | -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| xpub / xprv | 0x0488B21E / 0x0488ADE4    | BIP32 mainnet; Bitcoin, Dash, Litecoin, Bitcoin Cash, Zcash transparent, Ethereum and other secp256k1 coins |
| tpub / tprv | 0x043587CF / 0x04358394    | BIP32 testnet; Bitcoin and Dash testnet                                                                     |
| ypub / yprv | 0x049D7CB2 / 0x049D7878    | [SLIP-132](#standard-slip132) Bitcoin nested SegWit (BIP49)                                                 |
| zpub / zprv | 0x04B24746 / 0x04B2430C    | SLIP-132 Bitcoin native SegWit (BIP84)                                                                      |
| upub, vpub  | 0x044A5262, 0x045F1CF6     | SLIP-132 testnet nested and native SegWit                                                                   |
| dgub / dgpv | 0x02FACAFD / 0x02FAC398    | Dogecoin                                                                                                    |

The Deriver writes xpub and tpub for every BIP32 coin except Dogecoin and states the script type in an [output descriptor](#format-descriptor) instead of a SLIP-132 prefix. The Discovery Scanner also reads ypub, zpub, upub and vpub. Dash Core uses Bitcoin's xpub and xprv on mainnet; the Dash-specific drkp and drkv prefixes of older software are neither written nor read. A version prefix is only a label: the same key under xpub or zpub derives the same public keys.

Other trees have their own forms. SLIP-10 Ed25519 keys have no extended public key at all, so the Ed25519 coins show no xpub. Cardano writes BIP32-Ed25519 keys in [CIP-5 Bech32](#format-cardano): acct_xvk is the 32-byte public key and 32-byte chain code; acct_xsk, addr_xsk and root_xsk are kL ‖ kR ‖ chain code. Zcash's Sapling account has an extended full viewing key (zxviews…) and extended spending key (secret-extended-key-main…).

**⚠ Any xprv, yprv, zprv, tprv, dgpv or \*\_xsk string is a private key for a whole subtree.** The connected tools refuse xprv, yprv, zprv, tprv, uprv and vprv keys (and the multisig Yprv, Zprv, Uprv, Vprv) pasted into their public inputs.

<a id="concept-derivation-path"></a>

### Derivation path

A derivation path names one key in the tree: m is the master key, and each "/" step derives a child by its index. An apostrophe marks a [hardened](#concept-hardened-derivation) step; descriptors write h instead (`packages/coin-protocols/src/account-descriptors.ts`). [BIP43](#standard-bip43) makes the first level a purpose number that names the scheme, and [BIP44](#standard-bip44) defines the levels after it:

m / purpose' / coin_type' / account' / change / address_index

- **purpose'**: 44 for legacy P2PKH, 49 for nested SegWit ([BIP49](#standard-bip49)), 84 for native SegWit ([BIP84](#standard-bip84)), 86 for Taproot ([BIP86](#standard-bip86)), 352 for Silent Payments ([BIP352](#standard-bip352)); Dash's feature paths use 9 ([DIP9](#standard-dip9)), multisig 48, ZIP-32 32, Cardano 1852 ([CIP-1852](#standard-cip1852)).
- **coin_type'**: the coin's [SLIP-44](#standard-slip44) number, such as 0 for Bitcoin, 5 for Dash, 60 for Ethereum, 133 for Zcash, 1815 for Cardano; 1 for every testnet.
- **account'**: separates independent accounts of one phrase, from 0.
- **change**: 0 for receive addresses, 1 for change ([receive and change](#concept-receive-and-change)); Cardano's role adds 2 for the stake key.
- **address_index**: the address number, from 0.

Indexes run from 0 to 2^31 − 1 (2147483647) at each level, and a path has at most 255 steps (`packages/crypto-core/src/bip32-limits.ts`). Some coins leave the BIP44 pattern. Solana, Stellar, NEAR, TON and Hedera's Ed25519 keys are hardened at every level because SLIP-10 has no other kind, and several put the row index in a hardened level: Stellar's SEP-5 path m/44'/148'/i' ([SEP-5](#standard-sep5)), Solana's m/44'/501'/i'/0'. Dash Platform's DIP17 path hardens the key class too (m/9'/5'/17'/account'/class'/index); DIP13 identity keys are hardened down to the key (m/9'/5'/5'/0'/0'/identity'/key'); DashPay's DIP15 path puts two 256-bit identity IDs into normal steps ([DIP14](https://github.com/dashpay/dips/blob/master/dip-0014.md)). Zcash shielded accounts end at m/32'/133'/account', and a diversifier index j selects the address instead of two more levels. The paths of every coin are in the [table by coin](#concept-curve-table).

**⚠ The same phrase gives different addresses under each path, purpose, coin type or account.** A wallet that seems empty after a restore was often made under another path; the [Discovery Scanner](#feature-seed-discovery) checks the common ones.

<a id="concept-hardened-derivation"></a>

### Hardened and normal derivation

[BIP32](#standard-bip32) has two kinds of child. Indexes 0 to 2^31 − 1 are normal; indexes from 2^31 (2147483648, `BIP32_HARDENED_OFFSET`) are hardened, written with an apostrophe, so 0' is the index 2^31. Both compute HMAC-SHA512 keyed by the parent's chain code; they differ in what goes in:

- A **normal** child hashes the parent's public key and the index. Anyone with the parent's public key and chain code, an xpub, can therefore derive the child public keys and addresses. This is what makes watch-only wallets possible.
- A **hardened** child hashes the parent's private key and the index. Only the holder of the private key can derive it; an xpub cannot derive any hardened child.

Standard paths harden purpose, coin type and account, and leave change and address index normal. The account xpub then derives all of the account's addresses for watch-only use, while the hardened account level keeps a leaked address key and the account xpub from reaching other accounts or the master key (see [Master and account keys](#concept-master-keys)).

Other trees differ. [SLIP-10](#standard-slip10) Ed25519 derivation is hardened at every level, because an Ed25519 seed cannot be tweaked the way a secp256k1 scalar can ([Ed25519](#curve-ed25519)). Cardano's BIP32-Ed25519 has both kinds; CIP-1852 hardens the first three levels. ZIP-32 Orchard is hardened only; ZIP-32 Sapling defines normal children too, but the Deriver derives only the hardened account path. Dash's masternode keys use hardened indexes for the Ed25519 Platform node key and normal ones for the others.

<a id="concept-checksums"></a>

### Checksums

A checksum adds a few bits computed from the data, so that most typing and copying errors are caught before a key or address is used. A checksum detects mistakes; it does not prove who made the string or protect it from deliberate change.

| Where                                                         | Checksum                                                                            | What it catches                                                                                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| BIP39 phrase                                                  | the first ENT/32 bits of SHA-256 of the entropy: 4 bits for 12 words, 8 bits for 24 | a random wrong word passes 1 time in 16 (12 words) or 256 (24 words)                                                                                |
| [Base58Check](#format-base58check)                            | first 4 bytes of SHA-256(SHA-256(payload))                                          | a random error passes about 1 time in 2^32                                                                                                          |
| [Bech32 and Bech32m](#format-bech32)                          | 6-character BCH code (30 bits)                                                      | any error in up to 4 characters is detected (strings up to 90 characters); Bech32m fixes a weakness of Bech32 with inserted or deleted q characters |
| [CashAddr](#format-cashaddr)                                  | 8-character BCH code (40 bits), covering the prefix                                 | errors in the address and a wrong network prefix                                                                                                    |
| [EIP-55](#format-eip55)                                       | letter case of the hex digits                                                       | a typo passes about 1 time in 4000 on average; an all-lowercase address carries no check                                                            |
| [Stellar StrKey](#format-stellar), [TON address](#format-ton) | CRC-16 (XModem), 16 bits                                                            | a random error passes about 1 time in 65 536                                                                                                        |
| [Output descriptor](#format-descriptor)                       | 8 characters (BIP380)                                                               | changed or mistyped descriptors                                                                                                                     |
| Hedera account number                                         | 5 letters (HIP-15), optional                                                        | mistyped account numbers                                                                                                                            |

Some formats have no checksum at all: [hex](#format-hex) keys, [Solana](#format-solana) addresses and keys, [NEAR](#format-near) implicit accounts and keys. A typo in those gives another valid-looking value, so compare such strings in full. The TON phrase's check (one random phrase in 256 passes) tells a TON phrase from a BIP39 phrase; it is not an error check.

<a id="concept-fingerprint"></a>

### Key fingerprint

A [BIP32](https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki) key fingerprint is the first 4 bytes (32 bits, 8 hex digits) of HASH160 of the key's compressed public key, where HASH160 is RIPEMD-160 of SHA-256 (`packages/coin-protocols/src/bip32-summary.ts`). The master key's fingerprint names the wallet: it appears in descriptor key origins such as `[3442193e/84h/0h/0h]`, in PSBT key origins, and as the parent fingerprint inside every depth-1 extended key. The value 3442193e is the master fingerprint of BIP32's test vector 1.

Wallets and signing devices compare fingerprints to decide whether a key belongs to them, for example when a hardware wallet checks a PSBT's inputs. Thirty-two bits can identify a wallet but cannot prove anything: two different wallets can share a fingerprint, so a match is a reason to check further, not evidence of ownership.

Fingerprints may be shown openly. They do not reveal the phrase. The master fingerprint does identify the wallet across descriptors and PSBTs, so share it only where it is needed. A different passphrase gives a different master key and therefore a different fingerprint, which makes the fingerprint a quick way to confirm that a passphrase was typed the same way as before. ZIP-32 Sapling keys have their own fingerprint (BLAKE2b with personalisation `ZcashSaplingFVFP`), which the tools use only inside the extended viewing key encoding.

<a id="format-hex"></a>

### Hex

Hexadecimal writes each byte as two digits from 0–9 and a–f. The tools show raw keys, hashes and payloads in lowercase hex: a 32-byte private key as 64 digits, a compressed secp256k1 public key as 66 digits starting 02 or 03, an uncompressed one as 130 digits starting 04, an Ed25519 public key as 64 digits, a BLS public key as 96 digits. Public inputs also accept an optional 0x prefix and either case (`packages/crypto-core/src/key-text.ts`).

Hex is the native private-key form of Ethereum and the EVM networks, Tron, XRP, Cosmos, Injective, Hedera ECDSA and Dash Platform payment keys (DIP17 defines no WIF), and the form of the Dash masternode operator and Platform node keys. For the UTXO coins the Deriver shows the hex key under "BIP32 child private key (hex)" in Advanced mode beside the WIF.

Hex carries no checksum and no network or address type. A mistyped digit gives another valid key with an empty wallet, and nothing in the string tells which coin or address type it belongs to. **⚠ A 64-digit hex string from a private-key field is the whole secret; treat it exactly like a recovery phrase.**

<a id="format-wif"></a>

### WIF (Wallet Import Format)

WIF writes a secp256k1 private key for the UTXO coins: one version byte, the 32-byte key, a 0x01 byte if the wallet uses the compressed public key, all in [Base58Check](#format-base58check). The Deriver always writes the compressed form (52 characters, `encodeWif` in `packages/crypto-core/src/crypto.ts`); the Inspector's BIP38 decryption also writes the uncompressed form (51 characters) when the encrypted key says so.

| Coin and network                     | Version byte | Compressed WIF starts with | Uncompressed starts with |
| ------------------------------------ | ------------ | -------------------------- | ------------------------ |
| Bitcoin, Bitcoin Cash, Zcash mainnet | 0x80         | K or L                     | 5                        |
| Bitcoin and Dash testnet             | 0xEF         | c                          | 9                        |
| Dash mainnet                         | 0xCC         | X                          | 7                        |
| Litecoin                             | 0xB0 (176)   | T                          | 6                        |
| Dogecoin                             | 0x9E (158)   | Q                          | 6                        |

The version bytes are in `packages/crypto-core/src/wif-version.ts` and the coin profiles. The version byte only labels the network; it does not change the key, so the same 32 bytes have one WIF per coin.

WIF records neither the address type nor the path. A wallet that imports one must also be told the script, otherwise it may show a legacy address of the same key. Bitcoin Core takes the script from a descriptor such as `wpkh(<WIF>)`: its [descriptor documentation](https://github.com/bitcoin/bitcoin/blob/master/doc/descriptors.md) allows a WIF private key wherever a public key is expected. A Taproot row's WIF is the internal key before the BIP341 tweak, so importing it into an arbitrary wallet can produce a different address; the Advanced view shows the tweaked output key separately. **⚠ A WIF is a complete private key. Importing it into a hot wallet exposes that key to that wallet's device.**

<a id="format-base58check"></a>

### Base58Check

Base58 writes bytes with 58 characters: the digits 1–9 and the letters A–Z and a–z without 0, O, I and l, which are easy to confuse. Base58Check prepends a version byte (or bytes) that sets the first character, appends the first 4 bytes of SHA-256(SHA-256(payload)) as a checksum, and encodes the result (`packages/crypto-core/src/crypto.ts`). Each leading zero byte becomes a leading 1, so lengths vary slightly.

| Use                         | Version    | Starts with |
| --------------------------- | ---------- | ----------- |
| Bitcoin P2PKH, P2SH         | 0x00, 0x05 | 1, 3        |
| Bitcoin testnet P2PKH, P2SH | 0x6F, 0xC4 | m or n, 2   |
| Dash P2PKH, P2SH            | 76, 16     | X, 7        |
| Dash testnet P2PKH, P2SH    | 140, 19    | y, 8 or 9   |
| Litecoin P2PKH, P2SH        | 48, 50     | L, M        |
| Dogecoin P2PKH, P2SH        | 30, 22     | D, 9 or A   |
| Zcash transparent P2PKH     | 0x1C 0xB8  | t1          |
| Tron                        | 0x41       | T           |

The same encoding carries [WIF](#format-wif) keys, [extended keys](#concept-extended-keys) and [BIP38](#format-bip38) keys. Bitcoin Cash keeps Bitcoin's versions for its legacy addresses. XRP uses Base58Check with its own alphabet ([XRP addresses](#format-xrp)). Solana and NEAR use plain base58 without a checksum. A Base58Check address is case-sensitive and must be copied exactly. Its checksum catches almost every typo but cannot tell apart two coins with the same version byte (Bitcoin Cash legacy and Bitcoin both start with 1).

<a id="format-bip38"></a>

### BIP38 encrypted private key

[BIP38](#standard-bip38) encrypts a secp256k1 private key with a passphrase, so that the result can be printed or stored where a plain key would be unsafe. The Deriver's [BIP38 encryption](#feature-bip38-encrypt) writes the non-EC-multiplied form for Bitcoin and Dash P2PKH keys with compressed public keys, and the Inspector's [BIP38 decryption](#feature-bip38-decrypt) reads the same form, compressed or uncompressed (`packages/crypto-core/src/bip38.ts`).

The string is 58 characters starting with 6P: Base58Check of 39 bytes, namely the type bytes 0x01 0x42, a flag (0xE0 compressed, 0xC0 uncompressed), a 4-byte address hash and 32 bytes of AES-256 ciphertext. The address hash is the first 4 bytes of SHA-256(SHA-256) of the key's P2PKH address and serves as the salt. The passphrase, normalised to Unicode NFC, goes through scrypt with N = 16384, r = 8, p = 8 to a 64-byte key: one half encrypts, the other masks the key (`packages/crypto-core/src/bip38-password-material.ts`). Decryption recomputes the address and compares its hash, which is how a wrong passphrase is detected. The EC-multiplied form (type bytes 0x01 0x43, made by some paper-wallet generators) is refused.

BIP38 is only as strong as the passphrase: scrypt makes each guess slow, but a short or common passphrase can still be found. The 4-byte address hash lets anyone who knows the address confirm a guess. **⚠ Losing the passphrase loses the key: there is no recovery path.**

<a id="format-bech32"></a>

### Bech32 and Bech32m

Bech32 ([BIP173](#standard-bip173)) writes a human-readable part (HRP) that names the network or kind of data, the separator 1, the data in a 32-character alphabet (`qpzry9x8gf2tvdw0s3jn54khce6mua7l`, no 1, b, i or o) and a 6-character checksum. A Bech32 string is all lowercase or all uppercase, never mixed, which suits QR codes. Bech32m ([BIP350](#standard-bip350)) changes one constant of the checksum, because Bech32 failed to detect some insertions or deletions of q just before a final p.

Bitcoin SegWit version 0 addresses use Bech32 (bc1q…, P2WPKH 42 characters), version 1 and later use Bech32m (bc1p…, Taproot 62 characters). Examples from the BIP test vectors: `bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4` (BIP173) and `bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0` (BIP350). Testnet uses tb, Litecoin ltc.

Other formats reuse the encoding under their own HRPs, some beyond BIP173's 90-character limit:

| HRP                                   | Encoding                | Format                                                                                                      |
| ------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| cosmos, inj                           | Bech32                  | [Cosmos and Injective accounts](#format-cosmos)                                                             |
| addr, stake, acct_xvk…                | Bech32, no length limit | [Cardano addresses and keys](#format-cardano)                                                               |
| zs, zxviews, secret-extended-key-main | Bech32, no length limit | [Zcash Sapling](#format-zcash)                                                                              |
| u, uview, uivk                        | Bech32m with F4Jumble   | [Zcash unified encodings](#format-zcash)                                                                    |
| sp, tsp                               | Bech32m                 | [Silent Payment address](#format-silent-payment)                                                            |
| dash, tdash                           | Bech32m                 | [Dash Platform](#format-dash-platform-address) and [Dash shielded](#format-dash-shielded-address) addresses |

An address for the wrong network or coin still has a valid checksum, so check the HRP as well.

<a id="format-cashaddr"></a>

### CashAddr

CashAddr is Bitcoin Cash's address format ([specification](https://github.com/bitcoincashorg/bitcoincash.org/blob/master/spec/cashaddr.md)): the prefix `bitcoincash`, a colon, then 42 characters in Bech32's alphabet carrying a version byte and the 20-byte HASH160, closed by an 8-character (40-bit) BCH checksum that also covers the prefix (`packages/crypto-core/src/cashaddr.ts`). The version byte is 0x00 for P2KH (type 0), so the address body starts with q, and 0x08 for P2SH (type 1), starting with p; the type sits in bits 3 to 6 of the byte. With the prefix the address has 54 characters; wallets often show it without the prefix, and the tools read both.

The [CashTokens](https://github.com/cashtokens/cashtokens) upgrade (live since May 2023) adds token-aware forms of the same two types: version byte 0x10 (type 2) for a key hash, starting with z, and 0x18 (type 3) for a script hash, starting with r. A wallet shows them to say it can receive tokens; the hash, and so the key, is the same as in the q… or p… form. The Deriver shows the q… form, and the [Wallet Matcher](#feature-wallet-matcher) reads a z… address as the q… address of the same hash.

The Deriver shows the CashAddr form first and, in Advanced mode, the legacy Base58Check form of the same key hash (1…), which Bitcoin Cash wallets still accept. The legacy form is identical to a Bitcoin address. **⚠ Sending Bitcoin to a Bitcoin Cash legacy address, or the reverse, sends it on the wrong chain;** CashAddr exists to prevent that mix-up. Wallets that predate CashAddr (2018) may not accept it.

<a id="format-eip55"></a>

### EIP-55 mixed-case address

An Ethereum address is 0x and 40 hex digits: the last 20 bytes of Keccak-256 of the uncompressed public key without its 0x04 byte (`packages/coin-protocols/src/coins/keccak-account.ts`). [EIP-55](https://eips.ethereum.org/EIPS/eip-55) adds a checksum without adding characters: each letter a–f is written uppercase when the matching hex digit of Keccak-256 of the lowercase address is 8 or more. The EIP's own example is `0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed`. On average about 15 letters carry check bits, so a random typo passes about once in 4000 (`packages/crypto-core/src/eip55.ts`).

The address is chain-independent: Ethereum, Ethereum Classic, BNB Chain, Polygon, Arbitrum One, OP Mainnet, Base, Avalanche C-Chain and Gnosis use the same address for the same key. Injective's 0x detail and Hedera ECDSA keys' EVM alias are written the same way. The tools write EIP-55 and, in public inputs, refuse a mixed-case address whose case does not match; an all-lowercase or all-uppercase address passes without a check.

Because the address is the same on every EVM network, funds sent on the wrong network still belong to the same key, but the receiving wallet must add that network to see them.

<a id="format-descriptor"></a>

### Output descriptor and account export

An output descriptor ([BIP380](#standard-bip380) and the script-type BIPs 381–386) describes which scripts a wallet watches: the script type, the key origin and an extended key with a path pattern. The Deriver exports one descriptor per branch of a Bitcoin or Dash account (`packages/coin-protocols/src/account-descriptors.ts`):

`wpkh([fingerprint/84h/0h/0h]xpub…/0/*)#checksum`

The script is pkh (BIP44), sh(wpkh) (BIP49), wpkh (BIP84) or tr (BIP86); the origin in brackets is the master [fingerprint](#concept-fingerprint) and the account path with h for hardened steps; /0/* means every receive address and /1/* every change address; the 8 characters after # are the BIP380 checksum. The "Bitcoin Core" choice wraps both descriptors in an `importdescriptors` command with timestamp 0 (rescan from the start), active, and the change branch marked internal (`packages/export-core/src/account-export.ts`). For Dash the Discovery Scanner reads a labelled account xpub instead, such as `dash-core-xpub:xpub…`.

The public descriptor is watch-only data: it reveals every address of the account. The private export holds the account xprv and is marked PRIVATE in its file name. **⚠ A private descriptor spends the whole account.** The Inspector's [descriptor decoder](#feature-descriptor-decoder) reads descriptors and checks their checksum.

<a id="format-silent-payment"></a>

### Silent Payment address

A Silent Payment address ([BIP352](#standard-bip352)) lets a payer create a new, unlinkable Taproot output for every payment to one published address, without any interaction. It is Bech32m with HRP sp (mainnet) or tsp (testnet): version 0, then the 33-byte compressed scan public key and the 33-byte spend public key, 116 characters on mainnet beginning `sp1q` (`packages/coin-protocols/src/coins/bitcoin/silent-payments.ts`).

The Deriver's [Silent Payments](#feature-silent-payments) panel derives the scan key at m/352'/coin_type'/account'/1'/0 and the spend key at m/352'/coin_type'/account'/0'/0, and labelled addresses from them; label 0 is reserved for change. Receiving needs the scan private key to find payments, so a light wallet needs a server that it shares the scan key with or that sends it data to scan. Only wallets that support BIP352 can pay to or receive at such an address; older wallets reject it as an invalid address. The Dash Community Edition has no Silent Payments.

<a id="format-dash-platform-address"></a>

### Dash Platform address

Dash Platform payment addresses ([DIP17](#standard-dip17) for keys, [DIP18](#standard-dip18) for the encoding) are Bech32m with HRP dash on mainnet and tdash on testnet. The payload is a type byte and the 20-byte HASH160 of a compressed secp256k1 public key: 0xB0 for P2PKH, which makes the address start `dash1k`, and 0x80 for P2SH (`dash1s`). A P2PKH address has 45 characters on mainnet (`packages/crypto-core/src/dash-platform-address-facts.ts`, `packages/coin-protocols/src/coins/dash/platform.ts`).

The keys sit at m/9'/5'/17'/account'/class'/index, class 0 for receive and 1 for change, both hardened. The Deriver shows the address, the compressed public key and the private key in raw hex, since DIP17 defines no Platform WIF; Advanced mode adds the DIP18 display payload, the different DPP storage payload and the HRP.

Platform addresses hold Platform credits, not Dash Core coins. **⚠ They are not Dash Core addresses: Dash Core wallets do not accept them as payment addresses.**

<a id="format-dash-shielded-address"></a>

### Dash shielded address

Dash's shielded pool on Platform uses Orchard keys ([Pallas](#curve-pallas-vesta)) derived by [ZIP-32](#standard-zip32) at m/32'/5'/account' (coin type 1 on testnet), with each address chosen by an external diversifier index j from 0 to 2^32 − 1 in the Deriver. The raw address is the 43-byte Orchard receiver (11-byte diversifier and 32-byte pk_d). The display form is Bech32m with HRP dash or tdash over a type byte 0x10 and that receiver, 82 characters on mainnet beginning `dash1z` (`packages/coin-protocols/src/coins/dash/shielded-address.ts`).

The keys come from Dash's pinned `orchard` fork compiled to WebAssembly (`packages/dash-shielded-wasm/rust/src/lib.rs`), which also returns the full, incoming and outgoing viewing keys. A viewing key reveals the account's shielded payments without allowing spending; the spending key allows both. **⚠ Treat every viewing key as private: anyone holding it sees the amounts and memos of the account's shielded transactions.**

<a id="format-dash-masternode-keys"></a>

### Dash masternode key forms

The Deriver's masternode rows follow [DIP9](#standard-dip9)'s path m/9'/5'/3'/sub_feature'/index and show each key in the form `protx register` takes (`packages/coin-protocols/src/coins/dash/masternode.ts`):

- Owner key (sub-feature 2') and voting key (1'): secp256k1, shown as a Dash P2PKH address (X…), its HASH160 key ID in hex, the compressed public key and a Dash [WIF](#format-wif).
- Operator key (3'): [BLS12-381](#curve-bls12-381), shown as a 32-byte secret in hex (the `masternodeblsprivkey` of dash.conf) and a 48-byte public key in hex, twice: the basic encoding for ProRegTx version 2 and later, and dashbls's legacy encoding for version 1 and `protx register_legacy`.
- Platform node key (4', hardened index): [Ed25519](#curve-ed25519) by SLIP-10 ([DIP28](https://github.com/dashpay/dips/blob/master/dip-0028.md)), shown as 32-byte private and public keys in hex and the Platform node ID, the first 20 bytes of SHA-256 of the public key (not HASH160), as `protx register_evo` takes it.

Dash Core does not derive masternode keys from a recovery phrase; these are the paths of the Dash mobile wallets (dashj) and the Platform wallet library. The two BLS encodings differ only in the flag bits of the first byte; using the wrong one for the ProRegTx version registers a different key. **⚠ The operator secret signs for the masternode's quorum duties; keep it only on the masternode server.**

<a id="format-zcash"></a>

### Zcash address and key forms

Zcash has a transparent pool, like Bitcoin's, and shielded pools whose addresses hide amounts and counterparties:

- **Transparent (t1…)**: Base58Check with the two-byte version 0x1C 0xB8 over HASH160 of a compressed secp256k1 key, 35 characters, at m/44'/133'/account'/change/index (`packages/coin-protocols/src/coins/zcash/transparent.ts`). Private keys are WIF (0x80).
- **Sapling (zs1…)**: Bech32 with HRP zs over the 43-byte raw address (11-byte diversifier, 32-byte pk_d on [Jubjub](#curve-jubjub)), 78 characters. The account's extended full viewing key is Bech32 zxviews…, its extended spending key secret-extended-key-main… (`zip32-sapling.ts`, `coins/zcash/sapling-address.ts`).
- **Unified (u1…)**: [ZIP-316](#standard-zip316) Revision 0. A list of typed receivers (transparent P2PKH, Sapling, Orchard), with the HRP padded to 16 bytes appended, mixed by F4Jumble so that no receiver can be swapped without changing the whole string, then Bech32m without a length limit. The same encoding gives unified full viewing keys (uview…) and incoming viewing keys (uivk…) (`coins/zcash/unified.ts`).

The Deriver shows for each diversifier index j a unified address with Orchard and Sapling receivers, the Orchard-only unified address, the Sapling address and, in Advanced mode, a unified address that adds the transparent receiver m/44'/133'/account'/0/j. About half of the indexes have no Sapling receiver; those rows show the Orchard-only address. Revision 2 (zu…, uvf…) and testnet encodings are refused. A wallet that does not support Orchard cannot pay an Orchard-only u1 address. **⚠ Viewing keys are shown as secrets: a full viewing key reveals all incoming and outgoing shielded payments of the account.**

<a id="format-cardano"></a>

### Cardano addresses and keys

Cardano addresses ([CIP-19](#standard-cip19)) are Bech32 without a length limit over a header byte and BLAKE2b-224 hashes (28 bytes) of Ed25519 public keys (`packages/coin-protocols/src/coins/cardano/address.ts`). The header's high four bits are the type, the low four the network (1 for mainnet):

- base address `addr1q…` (type 0): payment key hash and stake key hash, 103 characters; this is the first address wallets show;
- enterprise address `addr1v…` (type 6): payment key hash alone, 58 characters, which takes no part in staking;
- reward (stake) address `stake1u…` (type 14): stake key hash alone, 59 characters, where staking rewards accrue.

Keys are written in CIP-5 Bech32: `addr_vk`, `addr_xvk` and `addr_xsk` for payment keys, `stake_vk`, `stake_xvk`, `stake_xsk` for the stake key, `acct_xvk` and `acct_xsk` for the account, `root_xsk` for the root. A vk is the 32-byte public key, an xvk adds the 32-byte chain code, an xsk is the 64-byte extended private key kL ‖ kR with the chain code. The Deriver also shows the 128-byte hex that cardano-cli's .skey files hold (kL ‖ kR ‖ public key ‖ chain code).

An acct_xvk derives every address of the account, as an xpub does, so it serves for watch-only use and reveals the account's whole history to whoever holds it. The same phrase gives different keys under Icarus, Icarus-Trezor and Ledger roots ([CIP-3](#standard-cip3)), so a restored wallet must use the root its device or app used. **⚠ root_xsk and acct_xsk control every address below them.**

<a id="format-xrp"></a>

### XRP classic address

An XRP Ledger classic address is Base58Check in the XRP Ledger's own alphabet (`rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz`), over the type prefix 0x00 and the 20-byte account ID, HASH160 of the 33-byte secp256k1 public key. The prefix makes every address start with r; lengths run from 25 to 35 characters ([XRPL documentation](https://xrpl.org/docs/concepts/accounts/addresses)). The checksum is the first 4 bytes of double SHA-256, as in Bitcoin's Base58Check (`packages/crypto-core/src/ripple-base58check.ts`, `packages/coin-protocols/src/coins/xrp/address.ts`).

The Deriver derives the key at m/44'/144'/account'/0/index and shows the private key in [hex](#format-hex). An XRP family seed (s…) is a different secret, derived another way; the Deriver does not produce one, and the public inputs refuse a pasted family seed. An XRP account exists on the ledger only after it has received the base reserve. Exchanges often add a destination tag to one shared address; a personal address from the Deriver needs none.

<a id="format-tron"></a>

### Tron address

A Tron address is Base58Check over the byte 0x41 followed by the same 20 Keccak-256 account bytes an Ethereum address uses, which makes it 34 characters starting with T (`packages/coin-protocols/src/coins/tron/profiles.ts`, `packages/coin-protocols/src/coins/tron/index.ts`). The Deriver's Advanced mode shows the 21-byte hex form, starting 41, which Tron's APIs also accept.

Because the account bytes are Ethereum's, one secp256k1 key controls a Tron address and an Ethereum address that encode the same 20 bytes, but only at the path used: the Deriver uses Tron's coin type 195 (m/44'/195'/account'/0/index), so its keys differ from the Ethereum rows of the same phrase. The private key is shown in [hex](#format-hex). Tron message signatures are recoverable secp256k1 signatures with low S. A Base58Check T… address catches typos through its checksum; the hex form has none.

<a id="format-cosmos"></a>

### Cosmos and Injective addresses

Cosmos SDK chains write account addresses in [Bech32](#format-bech32) with a chain-specific HRP. The Cosmos Hub address is `cosmos1…` over HASH160 (RIPEMD-160 of SHA-256) of the 33-byte compressed secp256k1 public key, 45 characters, at m/44'/118'/account'/0/index, as Keplr and the Cosmos SDK derive it (`packages/coin-protocols/src/coins/cosmos/index.ts`).

Injective uses Ethereum's key handling instead (eth_secp256k1): the address is `inj1…` over the 20 Keccak-256 account bytes of an Ethereum address, 42 characters, at Ethereum's coin type 60 (`packages/coin-protocols/src/coins/injective/index.ts`). The same key therefore also controls the 0x address that the Deriver shows in Advanced mode. A Cosmos-style wallet that hashes with HASH160 shows a different inj1 address for the same key.

Private keys are shown in [hex](#format-hex). Each Cosmos SDK chain has its own HRP, so the same key hash looks different on each chain; the HRP is part of the checksum, and wallets refuse an address whose HRP belongs to another chain.

<a id="format-solana"></a>

### Solana address and key

A Solana address is the 32-byte Ed25519 public key in plain base58 (Bitcoin's alphabet, no checksum), 32 to 44 characters (`packages/coin-protocols/src/coins/solana/address.ts`). The Deriver derives the key by SLIP-10 at m/44'/501'/i'/0' (Phantom, Solflare, Backpack, `solana-keygen` with `?key=i/0`) or m/44'/501'/i' (Ledger Live).

The private key is shown as base58 of the 64-byte keypair (the 32-byte Ed25519 seed followed by the public key), 87 or 88 characters. Advanced mode adds the 32-byte seed in hex. `solana-keygen` stores the same 64 bytes as a JSON array of numbers.

Neither the address nor the key has a checksum: a mistyped address that still decodes to 32 bytes is a valid, different account, so compare addresses in full or use a QR code. **⚠ The base58 keypair string is the private key; some sites ask users to paste it, which hands over the account.**

<a id="format-stellar"></a>

### Stellar StrKey

Stellar writes keys as StrKey ([SEP-23](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md)): base32 without padding (A–Z and 2–7) of a version byte, the 32-byte key and a CRC-16 (XModem) checksum written low byte first, 56 characters (`packages/coin-protocols/src/coins/stellar/strkey.ts`, `packages/crypto-core/src/strkey.ts`). The version byte sets the first letter:

- account ID, the Ed25519 public key: version 6 << 3, starts with G;
- secret seed, the 32-byte Ed25519 seed: version 18 << 3, starts with S.

The Deriver derives the key by SLIP-10 at SEP-5's path m/44'/148'/i' ([SEP-5](#standard-sep5)) and shows the account ID and the secret seed. LOBSTR, for one, connects a wallet by its public address and secret key ([LOBSTR help](https://lobstr.freshdesk.com/support/solutions/articles/151000001052-how-to-create-an-account-on-lobstr-)). Advanced mode adds the public key in hex. A Stellar account exists only after it receives the minimum balance. The public inputs refuse anything shaped like a secret seed, even with a typo. **⚠ An S… secret seed gives full control of the account.**

<a id="format-near"></a>

### NEAR implicit account and keys

A NEAR implicit account ID is the 32-byte Ed25519 public key as 64 lowercase hex digits ([NEAR protocol specification](https://nomicon.io/DataStructures/Account)); it exists on chain once it receives NEAR. NEAR writes keys as `ed25519:` followed by base58: a public key of 32 bytes, a secret key of 64 bytes (the Ed25519 seed and the public key), as the near-seed-phrase library writes them (`packages/coin-protocols/src/coins/near/account.ts`). The Deriver derives at m/44'/397'/i' by SLIP-10; Advanced mode adds the 32-byte seed in hex.

A named account such as name.near is a separate account that may hold this key as one of its access keys; only the network knows which named accounts do, so the Deriver shows the implicit account only. Neither form has a checksum. **⚠ The `ed25519:` secret key is the full private key.**

<a id="format-hedera"></a>

### Hedera keys and account alias

Hedera numbers an account 0.0.N when the network creates it, optionally with a 5-letter checksum (HIP-15). Before that, a key can be named by its alias 0.0.(DER public key) ([HIP-32](https://hips.hedera.com/hip/hip-32)); sending HBAR to the alias creates the account (`packages/coin-protocols/src/coins/hedera/account.ts`). The Deriver derives two kinds of key:

- **Ed25519** by SLIP-10 at m/44'/3030'/0'/0'/i', the keys of HashPack and Hedera's SDK (`toStandardEd25519PrivateKey`). The public key is shown in DER, `302a300506032b6570032100` and the 32-byte key; the private key in PKCS#8 DER, `302e020100300506032b657004220420` and the 32-byte seed, as the Hiero SDK writes them, and as 32-byte hex.
- **ECDSA (secp256k1)** by BIP32 at m/44'/3030'/account'/0/index (`toStandardECDSAsecp256k1PrivateKey`). The public key in DER starts `302d300706052b8104000a032200` (the secp256k1 object identifier) followed by the compressed key; the address shown is the EVM address of the key, [EIP-55](#format-eip55); the private key is 32-byte hex.

The Discovery Scanner looks up the account number of an alias. A wallet that imports a key must be told whether it is Ed25519 or ECDSA; the DER prefixes say so, the raw hex does not.

<a id="format-ton"></a>

### TON address

A TON wallet address is the hash of the wallet contract's initial state, so one key has a different address for each wallet contract version. The Deriver computes the W5, v4R2 and v3R2 contract addresses on the basechain (`packages/coin-protocols/src/coins/ton/contracts.ts`). The user-friendly form ([TON documentation](https://docs.ton.org/foundations/addresses/formats)) is 36 bytes in URL-safe base64, 48 characters: a flag byte (0x51 non-bounceable, shown first and starting UQ; 0x11 bounceable, starting EQ; 0x80 added for testnet), the workchain byte, the 32-byte account ID and a CRC-16 checksum (`packages/coin-protocols/src/coins/ton/address.ts`). The raw form is `0:` and the account ID in hex, without a checksum.

Bounceable and non-bounceable forms name the same account; the flag tells a sender's wallet whether a transfer to a not-yet-deployed contract should bounce back. Keys come from the TON phrase (Telegram wallet, TON's own wallets) or from a BIP39 phrase by SLIP-10 at m/44'/607'/i' (Trust Wallet) or m/44'/607'/0'/0'/i'/0' (Ledger). The secret key is shown as 64-byte hex, the Ed25519 seed followed by the public key. **⚠ An address from another contract version, or from the TON phrase instead of the BIP39 path, belongs to a different wallet; check the version before sending.**

<a id="concept-receive-and-change"></a>

### Receive and change addresses

**Why a payment returns change.** Bitcoin and the coins built like it keep funds as unspent transaction outputs (UTXOs): each payment you receive is a separate output locked to one address, like a banknote of a fixed value. To pay, a wallet spends whole outputs. If you hold an output of 0.5 BTC and pay 0.2 BTC, the transaction spends the whole 0.5 BTC: 0.2 BTC goes to the payee, the fee to the miner, and the rest comes back to you as a new output called change. The wallet sends the change to an address of its own.

**Receive and change branches.** [BIP44](#standard-bip44) gives every account two chains of addresses, the level after the account in `m/purpose'/coin'/account'/change/index`:

- branch 0, the external chain, for addresses you give out to be paid (receive addresses);
- branch 1, the internal chain, for the change the wallet sends to itself (change addresses).

Both branches come from the same account key, and their private keys spend funds in the same way, so a change key is just as sensitive as a receive key. See [Derivation path](#concept-derivation-path) and [Extended keys](#concept-extended-keys): an account xpub reveals the addresses of both branches.

**A fresh address each time.** Once an address has been used, wallets move to the next index, for payments and for change alike. An address on a public blockchain ties together every payment made to it, so reusing one lets anyone see all of them at once, and change sent back to the paying address would show which output was the payment and which was yours. A fresh address per payment and a separate change chain make those links harder to draw. They do not prevent them: a transaction that spends several of your outputs together still links them.

**The gap limit and missing funds.** A restored wallet does not know how many addresses were used, so it derives addresses in order and looks each one up on the blockchain. BIP44 sets the [address gap limit](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki#address-gap-limit) at 20: the wallet stops looking after 20 unused addresses in a row on the external chain. Funds can be missed in these cases:

- when someone paid an address more than 20 places past the last used one, for example because a shop or another program handed out many addresses that were never paid;
- when funds sit on the change chain and the software looks only at receive addresses;
- when they sit in a later account, since BIP44 discovery stops at the first account with no transactions;
- when they sit under another derivation type or another BIP39 passphrase, which give unrelated addresses.

In the Deriver, raise Number of results or the Start index to look past the first 20, tick Also generate change addresses to see branch 1, and try the other accounts and tabs. The Discovery Scanner runs this search automatically against public blockchain data.

**Which coins have change.** Of the coins in the builds, these keep UTXOs and get the option [Also generate change addresses](#deriver-change-addresses), which derives branch 1 next to branch 0 and shows it in its own result tab, Change addresses, with its own selection, paging and exports:

- [Bitcoin](#coin-bitcoin), every address type (Legacy, Nested SegWit, Native SegWit, Taproot);
- [Litecoin](#coin-litecoin), [Dogecoin](#coin-dogecoin), [Bitcoin Cash](#coin-bitcoin-cash) (both coin types);
- [Zcash](#coin-zcash), transparent addresses;
- [Dash](#coin-dash): Core BIP44, legacy mobile Core, Platform DIP17 / DIP18 (whose classes are hardened, `0'` receive and `1'` internal), and the two multisig cosigner tabs, whose change rows are cosigner keys for shared change scripts rather than addresses.

The Dash Mobile CoinJoin · DIP9 rows have their own pair of branches, shown as the inner tabs External (0) and Internal (1). Bitcoin's account export always includes the descriptors of both branches, whatever rows are selected.

**Account-based coins.** Ethereum and every EVM network, Ethereum Classic, Tron, XRP, Cosmos, Injective, Solana, Stellar, NEAR, Hedera and TON keep a balance per account instead of separate outputs. A payment reduces the balance and nothing comes back, so these coins have no change, and each account usually reuses one address. The Deriver offers no change option for them. Ethereum, Ethereum Classic, Tron, XRP, Cosmos, Injective and Hedera's ECDSA keys show an Address branch choice instead, 0 for the common path and 1 for an alternate path that some software uses; it selects one branch at a time and is not a change chain. The Ed25519 coins (Solana, Stellar, NEAR, Hedera's Ed25519 keys and TON's Trust Wallet and Ledger tabs) put the index at a hardened level and have no branch at all, and TON's Telegram wallet tab has a single key.

**Cardano.** Cardano keeps outputs too (an extended UTXO model), but its paths follow [CIP-1852](https://cips.cardano.org/cip/CIP-1852), `m/1852'/1815'/account'/role/index`, where the role replaces the branch: 0 for receive (external) keys, 1 for change (internal) keys and 2 for the stake key. Instead of a change checkbox, the Deriver offers a Role (CIP-1852) choice and shows one role at a time. A Cardano base address combines a payment key of role 0 or 1 with the account's stake key, role 2, index 0, so receive and change addresses of one account share the stake part. In Advanced mode each row also shows its enterprise address, which has no stake key, and the account's stake address, which collects rewards; rows of role 2 show that stake address itself.

**Zcash shielded.** The Shielded Orchard and Sapling tab derives receiving addresses by diversifier index under the account `m/32'/133'/a'` ([ZIP-32](https://zips.z.cash/zip-0032)); one account has many such addresses, all spent by the same key. It has no change tab.

<a id="concept-tokens-vs-coins"></a>

### Tokens and coins

A coin is the native asset of its network, such as ETH, TRX or SOL: the network's own rules keep its balances, and it pays the network's fees. A token is a balance that a program or a ledger feature keeps on a network: an ERC-20 contract on Ethereum and the other EVM networks, a TRC-20 contract on Tron, an SPL mint on Solana, a jetton master on TON, a NEP-141 contract on NEAR, a Hedera Token Service token, or an asset that an issuer account issues on Stellar and the XRP Ledger.

A token has no keys and no addresses of its own. The holder's address on the network holds it, and the keys of the network's coin move it. That is why the Deriver's USDT and USDC entries show the addresses of each network's coin, and why one recovery phrase holds USDT on Tron and USDT on Ethereum at two different addresses. Moving a token costs a [fee in that coin](#deriver-stablecoin-fees).

The same token on two networks is two separate assets. A transfer on one network never arrives on another, even where the address is the same, as it is on every EVM network; send on the network the receiver expects. Bridged copies, such as USDT0 or Binance-Peg USDT, are further tokens backed by originals locked elsewhere; the Deriver offers only the networks where the issuer mints the token itself. Recognise a token by its contract, mint, token ID or issuer, never by its symbol, which anyone can copy.
