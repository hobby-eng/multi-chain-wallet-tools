# Discovery Scanner field reference

[Discovery Scanner README](README.md) · [User guide](GUIDE.md) · [Standards, key formats and coins](../HELP.md)

## Contents

- [Discovery Scanner](#discovery-scanner)
  - [Custom derivation path](#custom-derivation-path)
  - [Discovery map](#discovery-map)
  - [Public key search](#public-key-search)
  - [Recovery source](#recovery-source)
  - [Release passport (Scanner)](#release-passport-scanner)
  - [Running a scan](#running-a-scan)
  - [Scan coverage](#scan-coverage)
  - [Seed phrase search](#seed-phrase-search)
  - [What stays local and what the Scanner sends](#what-stays-local-and-what-the-scanner-sends)

<a id="scanner-overview"></a>

## Discovery Scanner

The selected input mode determines which search controls appear. **Public keys** uses a watch-only
source. **Recovery phrase** unlocks seed-based discovery and, where included, custom paths. A
selective build may omit either mode. Check the
[supported networks](../../README.md#supported-coins-and-networks) for the available sources.

Check [what the Scanner sends](#what-stays-local-and-what-the-scanner-sends) before starting. The
[input guide](GUIDE.md#match-passphrases-to-phrases) explains how to pair each
candidate with its own passphrase.

<a id="feature-custom-paths"></a>

### Custom derivation path

**Custom derivation path** checks one path of your own, for a wallet that uses a path no standard
covers, besides the coin's standard profiles. It is offered for Bitcoin, Dash and the EVM networks,
but not in the [search across selected coins](#search-across-selected-coins).

An empty result covers only the path you entered. Check each path component for typing errors.
The Derivation Tool cannot open a result that requires a custom path.

<a id="scanner-custom-path-range"></a>

#### Scan range and account fields

**Scan range** repeats the path over several accounts. It needs a path
`m/purpose'/coin'/account'/…/{index}` with purpose 44', 49', 84' or 86', shown as **Purpose** and
**Coin type** (fixed), **Account · hardened**, **Finish account · inclusive** (0 to 2,147,483,647)
and **Receive 0 / Change 1**; **Finish path (inclusive)** shows the last path.

Both paths stay editable but may differ only in the account, and each account gets its own minimum
plus a 20-address margin.

<a id="scanner-custom-path-template"></a>

#### Custom path template

An absolute path of at most 10 levels with exactly one `{index}` segment, which may be hardened as
`{index}'`; every other segment is a number up to 2,147,483,647, optionally hardened. It starts as
the coin's first standard path: `m/44'/0'/0'/0/{index}` for Bitcoin, `m/44'/5'/0'/0/{index}` for
Dash (coin type 1 on testnet), `m/44'/60'/0'/0/{index}` for Ethereum.

<a id="scanner-custom-path-format"></a>

#### Address format (custom path)

The address made from each key: Legacy P2PKH, Nested SegWit P2SH-P2WPKH, Native SegWit P2WPKH or
Taproot BIP86 P2TR for Bitcoin, Dash Core P2PKH for Dash, the
[EIP-55](../HELP.md#eip-55-checksummed-ethereum-addresses) EOA address for an EVM
network. Pick the type the wallet showed.

<a id="scanner-custom-path-count"></a>

#### Minimum addresses (custom path)

How many indexes are checked at least, 100 by default; a used address near the end extends the scan
by the [gap limit](#gap-limit-and-large-scans). The minimum plus the range margin must fit in the
2,147,483,648 indexes of one BIP32 branch.

<a id="scanner-results"></a>

### Discovery map

One tab per coin, and in it one card per scanned phrase or key, each opening with
**Wallet-wide located balances**. Dash results have tabs for **Dash Core · L1**,
**Platform addresses**, **Platform identities** and **Orchard pool**, each showing "N funded" and
any warning. An empty result covers only what was scanned, so read every incomplete check before
concluding anything.

<a id="scanner-result-sections"></a>

#### Result sections and their states

Each section shows what it scanned, its metrics, its proof and source, and a state: **complete**
when every lookup answered; **partial** when some failed or a gap was cut short, so more may exist;
**failed** when it could give no authoritative answer; **skipped** when it was not selected.

<a id="scanner-finding-fields"></a>

#### Finding cards

A finding shows the address or identity, the balance and a **Copy** button, with the derivation
path, branch and index, transaction counts, lifetime received and sent, first and last seen, and
the public-key hash; Orchard notes add the pool position, direction, value and spend state. The
live list shown during a scan gives way to the final summary.

<a id="scanner-export"></a>

#### Export (Scanner)

Saves all results as one report, built locally. **JSON** has format `wallet-discovery-report`,
version 1, `containsSecrets: false`, and every section, metric, finding and history summary.

**CSV** has a row per finding or empty section (wallet label, coin, network, section, state,
resource, balance in atomic units and as text, history, path, branch, index, warnings, proof) and
starts with a byte-order mark; its atomic amounts are exact integers for programs, and a
spreadsheet keeps only 15 significant digits of them, so use XLSX there.

**XLSX** has a **Summary** sheet with a row per section and its metrics, and a **Resources** sheet
with a row per finding. Before saving, the page checks that no phrase, passphrase, seed, private,
spending or viewing key, or Demeter key is in the report.

File names carry the time, as in `wallet-discovery-report-<time>.csv`.

**If a download times out**, check your downloads before trying again. The page allows 15 seconds
to save the file and another two seconds to receive confirmation. If the file was saved in time,
a late confirmation can correct the message for up to a minute, unless you cleared the results
or started another scan.

<a id="scanner-handoff"></a>

#### Recommended recovery path

The report cannot move funds. Install the network's standard wallet from its official source on a
clean device, restore it from the original phrase or backup (a public-key build says "original
wallet backup"), confirm the listed paths, and move the funds to a newly generated wallet.

<a id="feature-watch-only-discovery"></a>

### Public key search

The **Public keys** tab ("Limited watch-only search") scans from a public key, an account or branch
xpub, a descriptor or a Dash Orchard viewing key, for Bitcoin, Dash and the EVM networks (Dash only
in the Dash Community Edition).

It refuses phrase- or key-like input, so it checks a wallet or a cosigner's account without a
phrase. It reaches only what the key derives: an account xpub its receive and change chains, a
branch xpub its chain, a public key its own addresses.

Other hardened accounts need the private parent
([hardened derivation](../HELP.md#hardened-and-normal-derivation)), and a Bitcoin
wallet's Legacy, SegWit and Taproot accounts each have their own xpub. The
[seed phrase search](#seed-phrase-search) reaches further.

<a id="scanner-public-keys"></a>

#### Public key or batch

One key per line, coin detected locally. Bitcoin: `xpub`, `ypub`, `zpub` or testnet forms
([SLIP-132](../HELP.md#slip-132-extended-key-version-bytes)), a bare xpub tried as
candidate account formats, or a checksummed descriptor with key origin such as
`wpkh([fingerprint/84'/0'/0']xpub…/0/*)`
([BIP380](../HELP.md#bip380-to-bip394-output-script-descriptors)).

Dash: an account or Platform xpub, a checksummed public Dash Core `pkh(…/0/*)` or `/1/*` descriptor
(BIP44, legacy mobile or DIP9 CoinJoin origin), an identity public key, or an Orchard full,
incoming or (prefixed) outgoing viewing key. EVM networks: a public key or an account, branch or
address-level xpub.

Prefixes settle ambiguous lines: `bitcoin-xpub:`, `ethereum-xpub:`, `dash-core-xpub:`,
`dash-descriptor:`, `dash-legacy-xpub:` (legacy mobile account or branch xpubs),
`dash-coinjoin-xpub:`, `dash-platform-xpub:`, `identity:`, `public-key:`, `orchard-fvk:`,
`orchard-ivk:`, `orchard-ovk:`. Root xpubs, which sit above the hardened levels, and private
descriptors are refused.

<a id="scanner-watch-only-detection"></a>

#### Detected keys

Shows, before any request, how each line was read (coin and key kind) or why it was refused. A line
that fits several coins is listed as a candidate; an explicit prefix picks one.

### Recovery source

Fields shared by the [Recovery phrase](#seed-phrase-search) and [Public keys](#public-key-search)
tabs.

<a id="scanner-coin"></a>

#### Coin (Scanner)

The coin whose wallets are derived, in the Multi-Chain Edition; the Dash Community Edition has no
Coin field and scans [Dash](../HELP.md#dash). EVM and account networks are grouped
apart. The **Public keys** tab offers only Bitcoin, Dash and the EVM networks.

<a id="scanner-network"></a>

#### Network (Scanner)

Mainnet or Testnet. Testnet exists only for Bitcoin, Dash and Ethereum (Sepolia); for other coins
it is disabled and the scan runs on mainnet. The network sets the address format and the coin type
of Dash and Bitcoin paths (1 on testnet).

On the **Public keys** tab, a key that encodes its network (an xpub or tpub, a SLIP-132 key, a
Bitcoin or Dash descriptor, a viewing bundle) is scanned on that network; the field decides only
for keys that encode none.

<a id="scanner-account"></a>

#### Account (Scanner)

The first account number `a`, default 0, at the hardened account level of standard paths such as
`m/44'/0'/a'/…`. Layouts with accounts at the address level, such as Ledger Live's
`m/44'/60'/i'/0/0`, start counting at `a`. See
[derivation paths](../HELP.md#derivation-path).

<a id="scanner-reveal-input"></a>

#### Show input (Scanner)

The phrase and passphrase fields are masked against passers-by and screen recordings.
**Show input** reveals the text and **Hide input** masks it again; the values do not change. The
**Public key or batch** field is never masked and has no such button: an extended public key or a
viewing key pasted there shows the wallet's addresses or notes to anyone who can read the screen.

<a id="scanner-clear-input-on-start"></a>

#### Clear input fields when scanning starts

Empties the phrase, passphrase, candidate list and public-key fields as a scan starts; the vault
keeps what the scan needs. A second scan then needs the input again, so leave it off
to rescan with other settings.

<a id="scanner-release-passport"></a>

### Release passport (Scanner)

Identifies the build; the
[Derivation Tool's passport](../derivation-tool/HELP.md#release-passport-derivation-tool) explains its rows.
The Scanner adds the isolation check of the Secret Vault and Network Worker, and scanning stays
disabled until the derivation and secret-egress self-tests pass;
[SELF_TESTS.md](../dev/SELF_TESTS.md) lists the checks.

<a id="scanner-passport-full-self-test"></a>

<a id="scanner-passport-full-results"></a>

#### Full self-test (Scanner)

**Run the full self-test** repeats the startup checks on public test data inside the Secret Vault.
It checks derivation for the selected coins, candidate input, the public request guard, isolation,
secret handling and the Network Worker's reply.

The test waits for an active scan to finish. Scanning is unavailable during the test. If a check
fails, the results expand to show it and further scans remain blocked.

### Running a scan

Controls at the end of the Scan coverage panel.

<a id="scanner-large-scan-warning"></a>

#### Large scan confirmation

Above 1,000 estimated provider lookups, of a phrase scan or a public-key scan alike, the page shows
the count and asks you to tick **I understand, start anyway**: at this volume public services may
slow or block your IP address, and results may be incomplete. The time estimate assumes about one
second per lookup.

<a id="scanner-start"></a>

#### Scan holdings

Starts the scan with the current settings; the label names the coin, as in **Scan Dash holdings**.
It stays disabled until the startup self-test passes. Progress shows below it, and
findings in the result list.

<a id="scanner-cancel"></a>

#### Cancel (Scanner)

As its tooltip says, it "Stops after the current batch finishes", because a batch already sent may
still answer. Results found so far stay. A section that Cancel or a provider's failure stopped
keeps the addresses it had checked, says **Cancelled** or **Stopped** and marks its amounts
"observed so far"; the wallet's total is then unavailable.

<a id="scanner-clear"></a>

#### Clear all (Scanner)

During a scan, choose **Cancel** first. **Clear all** then removes phrases, passphrases, public
keys, the API key, candidate lists, scan results and prepared exports. Look for confirmation below
the workflow steps. Close the tab when finished. See [memory limits](../../SECURITY.md#secret-handling-and-memory).

<a id="scanner-progress"></a>

#### Status and progress (Scanner)

The bar counts finished scans ("Completed 1 of 3 scans"), and a row per phrase or key gives each
active section's message, such as identity indexes checked, the empty gap so far and the seconds
elapsed. Errors show in the red box above; a status line says what the page is doing.

<a id="scanner-scan-coverage"></a>

### Scan coverage

Choose a coin to see which paths the scan checks. Changing the accounts, branches or custom path
updates the request estimate. Scans can continue beyond that estimate when they find used addresses.

Check the [receive and change minimums](#receive-and-change-minimums) if the wallet left a long
gap between addresses. A minimum tells the Scanner how far to look even when it finds nothing.
The [gap limit](#gap-limit-and-large-scans) determines how far to continue after a match.

A missing history response leaves earlier activity unknown. A token balance can mark an address
as used even when there are no native coins left. If several identifiers resolve to the same
Hedera account, count that account once. Before acting on a match, verify the address, path and
amount in a trusted wallet. Even a synchronised index can return an incorrect balance.

<a id="scanner-coin-note"></a>

#### What a coin's scan covers

Open **?** beside **Scan coverage** to see the selected coin's paths, providers and exclusions.
Bitcoin checks BIP44, BIP49, BIP84 and BIP86 families. EVM networks include the standard MetaMask
path, Ledger Live accounts and the legacy Ledger/MEW path. For Dash, each component has its own
checkbox and help text. A cleared checkbox excludes that component.
For a wallet with a nonstandard path, compare your records with the
[custom path settings](#custom-derivation-path) before expanding the search.

<a id="scanner-stablecoins"></a>

#### USDT and USDC in a scan

In builds with USDT or USDC, mainnet scans also read each checked address's token balance: seed and
public-key scans on EVM networks (BNB Chain with Binance's copies, which the section's note names
as such), seed scans on Tron, Solana, NEAR, TON, Hedera, Stellar, the XRP Ledger and Injective.

The network's own provider
([as in the Viewer](../activity-viewer/HELP.md#stablecoin-address-viewer)) answers the
Network Worker's `token.balances` request, one more request per address batch (per address where
read singly), counted in the estimate. History is not read.

An address with the token, or with its token account, trust line, association or storage
registration, counts as used for the [gap limit](#gap-limit-and-large-scans), so a wallet that only
received stablecoins is scanned past its first addresses.

Where only current balances show (EVM networks, Tron, Injective), an address that sent all its
tokens counts as used only through its own transactions (nonce, or Tron account), and one emptied
by a gasless transfer someone else paid for may not count.

Holders are listed even without the network's coin, with token balance and identifier, under a
**USDT located** or **USDC located** total that JSON fields and the CSV `metadata` column carry.
The note names the fee coin ([tokens and coins](../HELP.md#tokens-and-coins)).

A Hedera account that two keys reach is listed under both, and counts once in the located total:
take that total, not the sum of the CSV rows.

<a id="scanner-cardano-key"></a>

#### Demeter API key (Scanner)

For Cardano, enter your [Demeter key](../dev/PROVIDERS.md#cardano-access). A key is 16 to
128 letters, digits, `-` or `_`; phrase-, seed- or key-like text is refused before sending.
**Show** reveals it.

The key goes only to `cardano-mainnet.blockfrost-m1.dmtr.host` in the `project_id` header,
redirects are refused, and it is never saved, exported or shown; **Clear all** or a reload removes
it. Demeter can link the stake addresses of every checked account, and the addresses of used ones,
to each other and your account. Requests run one at a time, at least 210 ms apart, under the free
tier's 5 per second.

<a id="scanner-dash-core"></a>

#### Dash Core (L1)

The BIP44 receive and change chains of standard Dash wallets, `m/44'/5'/a'/0/i` and `…/1/i` (coin
type 1 on testnet), as far as the [Core minimums](#receive-and-change-minimums) set. A standard HD
Dash wallet keeps its coins here, so leave the box ticked unless the wallet is known
to use other paths.

The vault derives the addresses, and DashScan receives them in batches of 100 or fewer. See
[Core BIP44](../HELP.md#dash-core-bip44).

<a id="scanner-platform-addresses"></a>

#### Platform addresses

[DIP17](../HELP.md#dip17-and-dip18-dash-platform-payment-keys-and-addresses) and
[DIP18](../HELP.md#dip17-and-dip18-dash-platform-payment-keys-and-addresses) payment
addresses on the receive chain `m/9'/5'/17'/a'/0'/i` and the change chain `…/1'/i`, with balances
proved by DAPI evonodes and history from Platform Explorer. The Scanner checks addresses in
batches of 100 or fewer.

**Platform minimum per receive/change chain** (`platform-address-count`, default 100) sets each
chain's minimum. A wallet that never used Dash Platform has nothing here; untick the box to save
the proof requests.

<a id="scanner-platform-identities"></a>

#### Platform identities

At most 2 Identity proof requests run at once. The Scanner counts empty results in index order.

Identities registered with keys of this phrase
([DIP13](../HELP.md#dip13-identities-in-hd-wallets)). For each identity index the vault
derives the first authentication key, `m/9'/5'/5'/0'/0'/identity_index'/key_index'`, sends only its
HASH160 and asks DAPI, with a proof, for an identity that holds it.

The scan starts at **Identity start index** (default 0), stops after **Identity empty-gap limit**
(default 20) indexes in a row without an identity, and checks
at most **Identity maximum attempts** (default 100).

<a id="scanner-orchard-pool"></a>

#### Orchard pool

Scans the whole Orchard shielded pool for notes of the account `m/32'/5'/a'`
([ZIP-32](../HELP.md#zip-32-shielded-hd-wallets)), 2,048 encrypted notes a page, which
the vault decrypts with the account's viewing key. It stops after two empty answers in a
row or at 4,096 pages.

**Spendable balance** requires a complete scan with a full viewing key. An incoming viewing key
shows received notes but cannot tell whether you spent them. An outgoing viewing key shows
only sent notes. Neither gives a current balance. Note counts and amounts alone cannot tell
you how many transactions took place, when they happened or what fees you paid.

Skip the pool scan if the wallet never held shielded funds. It reads the whole pool regardless
of how many notes belong to you.

<a id="scanner-legacy-mobile"></a>

#### Legacy mobile Core (Scanner)

The chains `m/a'/0/i` and `m/a'/1/i` of older Dash Wallet for Android backups (DashSync legacy
layout), each checked to **Legacy mobile per branch** (default 100). Wallets with non-HD random key
pools are not covered and still need `wallet.dat` or exported private keys.

Tick it only for a wallet restored from such a backup, since it adds two more chains of lookups.
See [legacy mobile](../HELP.md#dash-legacy-mobile-core).

<a id="scanner-coinjoin"></a>

#### Dash Mobile CoinJoin (DIP9)

The CoinJoin chains of Dash mobile wallets
([DIP9](../HELP.md#dip9-feature-derivation-paths)), external `m/9'/5'/4'/a'/0/i` and
internal `…/1/i`, as the path line under the boxes shows for the selected network and account.

**CoinJoin external minimum** (default 100) and **CoinJoin internal minimum** (default 20) size
them; at least one must be above 0. Tick it for a Dash mobile wallet that used CoinJoin mixing: the
mixed coins sit on these chains, which the standard scan does not reach.

<a id="scanner-masternode-holdings"></a>

#### Masternode holdings

The path `m/9'/5'/3'/0'/i`, where DashSync-based software (DashSync's "provider funds", dashj's
`MASTERNODE_HOLDINGS`) keeps the 1,000 DASH collateral of a masternode it registered; other
software keeps it elsewhere.

Owner, voting, operator and platform-node keys are masternode credentials that hold no funds, so
they are not scanned. **Masternode holdings minimum** (default 100) sets the range. Tick it only
for a wallet that registered a masternode.

<a id="scanner-identity-funding"></a>

#### Discovered identity funding details

For identities that the scan found, shows the Core asset-lock transaction that funded the
registration and its inputs. **Registration funding keys to compare** (default 100) keys of
`m/9'/5'/5'/1'/i` are compared with the lock's credit output to name the funding key.

It needs **Platform identities** and adds one transaction lookup for each identity found, so leave
it off unless you need to trace where an identity's credits came from.

<a id="scanner-receive-change-minimum"></a>

#### Receive and change minimums

The fewest receive and change addresses checked per chain, 100 each by default. The labels follow
the coin: **Core receive minimum** and **Core change minimum** for Dash,
**Receive minimum per Bitcoin family**, **… EOA address minimum** for EVM networks,
**… address minimum** for account networks.

Cardano reads stake accounts and ignores them. See
[receive and change addresses](../HELP.md#receive-and-change-addresses).

<a id="scanner-watch-only-minimum"></a>

#### Minimum addresses per public-key branch

For the [public key search](#public-key-search): the fewest addresses checked on each branch a key
reaches, from 1 to 2,147,483,648, 100 by default, which the gap limit then extends.

<a id="scanner-request-concurrency"></a>

#### Network requests at once

How many provider requests run at once, 1 to 5, default 5. Lower values are slower but gentler on
public services that limit requests per IP address. Batch phrases have their own limit, and no more
than five network operations ever run at once. Batch seed scans and HTTP or DAPI requests have
separate bounded limits, so a batch never pushes the traffic past that cap.

<a id="scanner-include-zero-balance"></a>

#### Show spent or previously used resources with zero balance

Off by default, so only resources holding a balance are listed. When ticked, the results add
addresses, identities and notes that were used, spent or only sent from, where the coin and
provider can tell; the scan may take longer and the export grow larger. Turn it on to see where
funds were before they moved, for example when tracing an old wallet.

<a id="scanner-gap-limit"></a>

#### Gap limit and large scans

The counts in this panel are minimums. Every chain (a phrase's receive or change chain, a
public-key branch, a custom path) runs on until 20 addresses follow the last used one. This gap
limit (`ADDRESS_DISCOVERY_GAP`) can turn 100 into 120, 140 or more.

Dash Core, Dash Platform, Bitcoin and EVM addresses go in batches of 100, so 100,000 Core addresses
take about 1,000 DashScan requests per chain. Results appear as they arrive, cancellation is
checked between batches, and a used address too near the end of the index range is reported when
its full gap could not be checked.

<a id="feature-seed-discovery"></a>

### Seed phrase search

The **Recovery phrase** tab ("Broad wallet search") is the widest search: a phrase reaches every
hardened account and standard layout of the coin. The vault turns each phrase and passphrase into a
seed ([BIP39](../HELP.md#bip39-recovery-phrases)), derives keys for every path profile
of the coin ([BIP32](../HELP.md#bip32-hierarchical-deterministic-wallets),
[BIP44](../HELP.md#bip44-multi-account-hierarchy) and the coin's own schemes) and passes
only addresses to the Network Worker.

The page has network access even though the vault does not, so use a computer you would trust with
the wallet. To look at a known address without the phrase, use the
[Activity Viewer](../activity-viewer/HELP.md#activity-viewer).

<a id="scanner-seed-mode"></a>

#### Phrase input mode

**Single** scans one phrase with its optional passphrase, even when the phrase is wrapped over
several lines. **Batch** scans one phrase per line, with passphrases on the matching lines of the
second box. Each phrase gets its own result in the [Discovery map](#discovery-map).

<a id="scanner-candidate-coins"></a>

#### Search across selected coins

**Search this phrase or batch across selected coins** checks each phrase in parallel on every coin
ticked under **Coins to check**. "All supported coins" and the "All …" group boxes select only
coins that need no provider key, so Cardano has only its own box.

When the list has groups of networks (the EVM networks, the other networks), an orange line above
it says that each chosen network's provider sees that network's addresses and your IP address.

It also names any operator that runs the endpoints of several of the build's EVM networks, with
their count, since that operator can link their addresses. Phrases must be complete, since no
missing words are filled in, and an invalid phrase or a failed coin stops nothing else.

Custom paths are off; the network, account and minimums apply to every coin.

<a id="scanner-seed-phrase"></a>

#### BIP39 recovery phrase (Scanner)

The wallet's 12, 15, 18, 21 or 24 English BIP39 words, checked against the wordlist and the
checksum before any scan. The field stays masked until you press [Show input](#show-input-scanner).

<a id="scanner-bip39-passphrase"></a>

#### BIP39 passphrase (Scanner)

The extra word or sentence some wallets add, sometimes called the 25th word; leave it blank if none
was used. A different passphrase gives a different wallet, so an empty result under a wrong one
says nothing about the real wallet. See
[from words to the seed](../HELP.md#from-words-to-the-seed).

<a id="scanner-batch-phrases"></a>

#### Batch phrase and passphrase boxes

In **Batch** mode, pair each phrase on the left with the passphrase on the same line on the right.
Leave the corresponding passphrase line blank when there is none. The Scanner skips empty phrase
lines without shifting the remaining pairs. For example, if only the third wallet uses a
passphrase, leave the first two lines on the right empty and type it on line three.

<a id="scanner-batch-concurrency"></a>

#### Recovery phrases scanned at once

Scan one to five phrases at a time. The default is one. Higher values keep more seeds in memory and
can slow Dash Platform lookups. [Network requests at once](#network-requests-at-once) limits
traffic across the batch. For example, setting the phrase limit to three and the request limit to
five still allows only five requests in total. If a provider starts rejecting requests, reduce the
request limit first.

<a id="scanner-candidate-list"></a>

#### Import a MnemoCode candidate list

An encrypted list from the Derivation Tool is called `candidates.age`. A plaintext `candidates.mncl` file
exposes every phrase. The Scanner preserves
[MnemoCode](../derivation-tool/HELP.md#mnemocode) numbering and checks the list without
displaying the phrases.

- **Show the Scanner key** provides a one-time age recipient key. Give this key to the Derivation Tool or
  MnemoCode before saving the file. Keep the Scanner page open until it has read the file. Closing
  it loses the key.
- For password encryption, enter the **List passphrase**. The scrypt step needs about 256 MiB.
- Plaintext requires a separate confirmation. Choose **Open list** to load the file or
  **Remove list** to clear it from the page. Removing it leaves the file on disk.

<a id="scanner-privacy-boundary"></a>

### What stays local and what the Scanner sends

The **Secret Vault** derives addresses inside a network-blocked frame. The Network Worker receives
public queries, including addresses, stake addresses, identity key hashes, Orchard position ranges
or transaction hashes. Your Demeter key is also needed for Cardano requests.

The [provider directory](../dev/PROVIDERS.md) lists destinations and versions. Each service
can associate the addresses in a batch with your IP address and request times. See
[request limits and cancellation](../dev/ARCHITECTURE.md#request-limits-and-cancellation).
