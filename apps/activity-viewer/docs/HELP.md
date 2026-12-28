# Activity Viewer field reference

[Overview](../README.md) · [User guide](GUIDE.md) · [Standards, key formats and coins](../../../docs/HELP.md)

## Contents

- [Activity Viewer](#activity-viewer)
  - [Dash: proof-verified Platform reads and local Orchard recovery](#dash-proof-verified-platform-reads-and-local-orchard-recovery)
  - [Lookup field](#lookup-field)
  - [Query and scan diagnostics](#query-and-scan-diagnostics)
  - [Query settings](#query-settings)
  - [Release passport (Viewer)](#release-passport-viewer)
  - [Results (Viewer)](#results-viewer)
  - [What stays local and what the Viewer sends](#what-stays-local-and-what-the-viewer-sends)

<a id="viewer-overview"></a>

## Activity Viewer

**Coin** determines which identifiers the lookup field accepts. In a single-network build the
selector may be absent. Check [network support](../../../README.md#supported-coins-and-networks)
before interpreting a missing transaction list. Some providers return balances only.

**Single** checks one record. In **Batch**, each line is a separate lookup. When several record
types share the same format, add the [record prefix](GUIDE.md#record-types-and-prefixes).
For recovery phrases, use the [Discovery Scanner](../../discovery-scanner/docs/GUIDE.md).

<a id="viewer-dash-specifics"></a>

### Dash: proof-verified Platform reads and local Orchard recovery

Platform balances, nonces, identities and DPNS names come from Dash Platform evonodes with GroveDB
proofs, which the Dash Evo SDK in the page checks against the platform state before showing a
value; the evonode list comes from `quorums.mainnet.networks.dash.org`.

For Orchard notes, the Viewer fetches the whole shielded pool, 2,048 encrypted notes a page, and
tries each note with the viewing key inside the boundary, so nobody else learns which notes
matched. Platform and Dash Core history carry no proof: they come from the
Platform Explorer and DashScan indexes.

<a id="viewer-lookup-input"></a>

### Lookup field

One value, or one per line for a batch. The label, placeholder and help text follow the coin and
type, and the badge beside the label shows what the value was detected as. Viewing keys, and
batches that may hold them, show as dots until you press **Show**. The type is detected in the page
before any request.

A Dash batch may mix Dash Core and Platform addresses, transactions (`txid:`), masternodes
(`protx:`), Identity lookups and Orchard viewing keys, and a prefix settles an ambiguous value.
Each coin and type accepts the following.

<a id="viewer-input-dash-core"></a>

#### Dash Core address (Viewer)

`X…` or `7…` on mainnet, `y…` or `8…` on testnet. Any Core address works, whatever path made it: a
BIP44 account, CoinJoin (DIP9), a legacy mobile wallet, a masternode's collateral or an identity's
funding. The Viewer reads the address, not the path that derived it.

After checking DashScan's synchronisation status and latest indexed block, the page reads the
balance, totals and newest transactions there. An address DashScan has not seen shows a zero
balance only when DashScan says so in its own answer (`Address not found`), and a Platform address
only on Platform Explorer's own `not found`; any other failed answer, such as a
proxy's page, fails the lookup.

See [Dash](../../../docs/HELP.md#dash).

<a id="viewer-input-dash-transaction"></a>

#### Dash Core transaction (Viewer)

`txid:` and the 64-hex transaction ID. The prefix is required, under the
**Dash Core · transaction** type too: a bare 64-hex value has the form of a private key, so the
page erases it without a request and says to paste the hash again with its prefix, as in
`txid:e0028eb9…a662c7`.

After checking DashScan's synchronisation, the page shows the inputs and outputs with their
addresses and amounts (an output that names several addresses, such as bare multisig, as shared by
them), the confirmations, time, block, InstantSend and ChainLock state, and the fee when every
input amount is reported.

A special transaction (DIP2) also shows its payload: the credit outputs of an asset lock that funds
a Platform identity or address, an asset unlock's withdrawal, the coinbase payload (CbTx), or the
fields of a masternode transaction (ProRegTx, ProUpServTx, ProUpRegTx, ProUpRevTx).

A masternode registration also shows [its masternode](#dash-masternode-viewer). DashScan's index
carries no proof, and a transaction it does not hold is reported as not found.

<a id="viewer-input-dash-masternode"></a>

#### Dash masternode (Viewer)

`protx:` and the masternode's 64-hex ProTx hash, the ID of its registration transaction (ProRegTx);
the prefix is required as for a transaction ID. The page reads the registration from DashScan, then
the masternode's entry in DashScan's copy of the current masternode list: status (enabled or
PoSe-banned), type (regular or evonode), PoSe penalty score, service address, payout, owner, voting
and collateral addresses, collateral outpoint, operator public key, and the last
paid block and time.

It also lists the newest transactions of those four addresses, up to the
[history limit](#newest-history-entries-to-load), with each one's net for the payout address: what
it received less what it spent.

A coinbase row is a masternode payment, but another masternode that shares the payout address may
have received it. If a `txid:` lookup of a registration cannot read the masternode, the transaction
is still shown with a warning.

A registration missing from the list belongs to a masternode that was revoked, whose collateral was
spent, or that DashScan has not indexed yet. No key is needed; everything shown
is public chain data.

<a id="viewer-input-platform-address"></a>

#### Dash Platform address (Viewer)

`dash1k…`, or `tdash1k…` on testnet ([format](../../../docs/HELP.md#dash-platform-address)). The
balance and outgoing nonce are read from DAPI evonodes with a
[verified proof](#dash-proof-verified-platform-reads-and-local-orchard-recovery), totals and
transitions from Platform Explorer; both receive the address.

<a id="viewer-input-identity"></a>

#### Dash Platform identity (Viewer)

A Base58 identity ID, `idhex:<64-hex identity ID>`, `tx:<64-hex registration transition hash>` (a
Platform state transition; a Dash Core transaction is [`txid:`](#dash-core-transaction-viewer)),
the 40-hex HASH160 of a registered key, a compressed ECDSA or BLS public key (hashed locally), or a
DPNS name: with or without `.dash` in a single lookup, and written as `name.dash` in a batch, where
a bare name could be a line of a key wrapped over the batch.

A bare hex value of 32 digits or more is refused as possible key material, so write a hex-digit
DPNS name as `name.dash`. The identity, its keys and names are read with DAPI proofs; history comes
from Platform Explorer.

<a id="viewer-input-orchard"></a>

#### Dash Orchard viewing key (Viewer)

A raw viewing key or a one-line viewing bundle. A 96-byte full viewing key (FVK, 192 hex digits)
works best: it finds received and sent notes, derives nullifiers and marks spent notes. An incoming
key (IVK, 128 hex digits) shows received notes only, an outgoing key (OVK, 64 hex digits, with
**Outgoing only**) sent outputs only.

A viewing key cannot spend, but it reveals the shielded history to whoever holds it.

<a id="viewer-input-bitcoin"></a>

#### Bitcoin address (Viewer)

Base58Check (`1…`, `3…`) or Bech32/Bech32m (`bc1q…`, `bc1p…`) of the chosen network, checked
locally ([format](../../../docs/HELP.md#bip173-and-bip350-bech32-and-bech32m)). The lookup loads
the current BTC balance and the confirmed lifetime history. See
[Bitcoin](../../../docs/HELP.md#bitcoin).

<a id="viewer-input-evm"></a>

#### EVM address (Viewer)

A `0x` address; a mixed-case one must pass its
[EIP-55](../../../docs/HELP.md#eip-55-checksummed-ethereum-addresses) checksum. After checking the
endpoint's chain ID, the page reads the balance and nonce over JSON-RPC; only Ethereum and Ethereum
Classic also load history, from Blockscout.

Tokens are not shown here: USDT and USDC have their own Coin entries
([stablecoin address](#stablecoin-address-viewer)). See [Ethereum](../../../docs/HELP.md#ethereum).

<a id="viewer-input-cardano"></a>

#### Cardano address or stake address (Viewer)

A mainnet base or enterprise address (`addr1…`) or stake address (`stake1…`). Testnet, Byron
(`Ae2…`, `DdzFF…`) and pointer addresses are refused, and so is a public key,
which names no address.

The lookup needs your [Demeter API key](#demeter-api-key-viewer) and reads the balance, native
assets, lifetime totals and the newest transactions up to the
[history limit](#newest-history-entries-to-load).

Where the provider lists another number of transactions than it counts, the newest may be missing,
so the result keeps the totals but shows no transaction and no date, and says so. A batch counts an
address within its stake address only when the stake address's own lookup succeeded.

See [Cardano](../../../docs/HELP.md#cardano).

<a id="viewer-input-account-coins"></a>

#### Account network address (Viewer)

For Litecoin, Dogecoin, Bitcoin Cash, transparent Zcash and the Avalanche X and P chains, select
the network that matches the address. See [providers and API versions](../../../docs/PROVIDERS.md)
for the data available on each network.

Other account formats include Solana (base58), XRP (`r…`), Stellar (`G…`), Tron (`T…`), Cosmos
(`cosmos1…`), Injective (`inj1…` or `0x…`), TON (`UQ…`, `EQ…` or `0:…`), Hedera (`0.0.N`, `0x…` or
a DER public key), or a NEAR account public key (`ed25519:…`).

The lookup reads the balance and, where the network has one, the account sequence, but no history.
Hedera also lists the account numbers it finds, deleted ones apart. When two lookups of a batch
reach one Hedera account and the provider gives them different states of it, the summary shows no
balance and names the account.

<a id="viewer-input-stablecoins"></a>

#### Stablecoin address (Viewer)

Choose **USDT (Tether)** or **USDC** and paste one mainnet address; no API key is needed. It is
read on each network of the token ([USDT](../../../docs/HELP.md#usdt-tether),
[USDC](../../../docs/HELP.md#usdc)) whose coin the build includes and whose format matches, one
result per network: `0x` on the EVM networks and, for USDC, Injective and Hedera; `T…` on Tron,
`G…` on Stellar, `r…` on the XRP Ledger, `ed25519:…` on NEAR, and so on.

Each result shows the balance, the token's identifier and whether a token account, trust line,
association or storage registration exists. Tokens are matched by contract, mint, issuer or token
ID, never by symbol, so look-alikes are ignored.

The summary adds networks in one unit; as decimals differ (Stellar 7, Binance's copies on BNB Smart
Chain 18, the XRP Ledger as many as needed), exports carry `decimals`, `token_network` and
`token_id` per row.

A result on BNB Smart Chain is titled "BNB Smart Chain · Binance-Peg (bridged by Binance)" and has
an Issuer line that says Tether or Circle does not issue it. Balances come from the provider the
Viewer uses for each network's coin: PublicNode (EVM networks, Solana), TronGrid, TON Center,
FastNEAR, the Hedera mirror node, Horizon, the XRP Ledger cluster or Injective's REST gateway.

History comes from:

| Network                               | Provider                                                        | Limits                                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Ethereum, Avalanche C-Chain           | Routescan (`api.routescan.io`), powered by Routescan.io APIs    | 2 requests a second without a key; 20 pages of 100                                                                                          |
| OP Mainnet                            | Blockscout (`explorer.optimism.io`)                             | 20 pages of 50                                                                                                                              |
| Base, Polygon                         | Blockscout (`base.blockscout.com`, `polygon.blockscout.com`)    | 20 pages of 50; Polygon's token filter can be slow                                                                                          |
| Injective                             | Blockscout (`blockscout.injective.network`)                     | Always partial: ERC-20 transfers; bank-module sends not established                                                                         |
| Tron                                  | TronGrid                                                        | 20 pages of 200, one request a second                                                                                                       |
| TON                                   | TON Center                                                      | 20 pages of 100, about one request a second; no mints or burns                                                                              |
| NEAR                                  | NearBlocks (`api.nearblocks.io`), powered by NearBlocks.io APIs | 5 pages of 100, one request per 10 seconds                                                                                                  |
| Hedera                                | Mirror node                                                     | From account creation, about 60 days a page, 40 pages; partial for a deleted account                                                        |
| Stellar                               | Horizon                                                         | Always partial: one year kept; claimable balances, pool operations and trades are not payments                                              |
| XRP Ledger                            | XRP Ledger cluster (full history)                               | 10 pages of 200, one request per 5 seconds; every trust-line change counts, including offers, AMM trades, checks, escrows and transfer fees |
| Arbitrum One, Solana, BNB Smart Chain | none                                                            | Balance only: no keyless provider serves their token history                                                                                |

A complete history shows totals, transaction count and dates. A history cut by its page limit, kept
only in part or missing movements (Injective, Stellar) is partial: no totals or dates, and a note
saying why and, for those two, what was found.

A failed history provider, or a read stopped as timed out after two minutes, leaves the history
unavailable but the balance shown. A failed balance provider marks that network unavailable, the
rest are still read, and the summary's partial balance names it.

When no balance provider answers, the summary shows the balance as unavailable, not as zero. XRP
Ledger amounts round toward zero at 10^-30; a balance that was rounded says so on the page and in
the export's note, whether or not its history was read.

The EVM networks, Tron and Injective have no token account, so zero means no balance now, whatever
came before. On Solana only the associated token account, where wallets receive, is read, as the
result and the export's note say; tokens in other token accounts are missed.

Fees are paid in the network's coin (ETH, AVAX, BNB, POL, TRX, SOL and so on), which each result
names but does not read; look the address up under that coin to check it can pay
([tokens and coins](../../../docs/HELP.md#tokens-and-coins)).

<a id="viewer-show-input"></a>

#### Show (Viewer)

The **Show** buttons reveal a viewing key or batch hidden behind dots, and hide it again. They
appear only while the field may hold an Orchard viewing key. The value does not change; only who
can read the screen does.

<a id="viewer-load"></a>

#### Load activity

Starts the lookup; the label follows the coin and type, such as **Detect type and load activity**,
**Verify Identity and load activity** or **Scan complete shielded pool**. Lookups stay blocked
until the startup self-test passes, and proof checks and complete indexed lookups can take a while.

<a id="viewer-cancel-clear"></a>

#### Cancel and Clear all (Viewer)

**Cancel** stops the lookup at its next step. A cancelled or failed lookup cannot be exported; an
Orchard scan is offered for export once it ends, complete or stopped at its page limit.
**Clear all**, in the top bar, stops a running lookup too.

It empties the lookup and Demeter key fields and removes the results; a line under the workflow
steps says the page was cleared. The browser cannot guarantee that its memory is erased, so close
the page when you are done with a viewing key.

<a id="viewer-diagnostics"></a>

### Query and scan diagnostics

Stays visible during and after every query, so a failure shows where it stopped. **State** reads
Idle, Running, then Complete or Stopped; **Mode / network** shows the type or coin and network,
such as `auto · mainnet`; **Remote source** names the provider; **Requests / pages** counts
requests or pool pages, and reads Not measured for the coins besides Dash, whose lookups count
none; **Height / protocol** gives the platform height and protocol version of a Dash proof;
**Remote time** and **Timing** give the provider's time and the remote, local and total
milliseconds, or only the total where remote time is not measured.

The line below names the current or failed stage. Each lookup, a coin or network change and Clear
all start the panel afresh.

### Query settings

The settings at the top of the **Start an activity query** panel, above the
[lookup field](#lookup-field).

<a id="viewer-query-mode"></a>

#### Query mode: Single lookup or Batch

**Single lookup** reads one value. **Batch · mixed inputs** reads one value per line: up to 100
distinct lines, 200 lines in all and 65,536 characters, repeated lines read once. A Dash batch may
mix Core and Platform addresses, transactions, masternodes, identity lookups and Orchard viewing
keys.

<a id="viewer-input-type"></a>

#### Input type: Auto detect or Advanced

For Dash, **Auto detect** works out locally what each value is before any request, and
**Advanced · choose type** fixes the type with the [type override](#type-override), for a value
that could be read two ways or a one-type batch. Other coins accept only their own address form and
hide the choice.

<a id="viewer-type-override"></a>

#### Type override

**Dash Core · L1 address**, **Dash Core · transaction**, **Dash masternode · ProTx**,
**Dash Platform address**, **Dash Platform Identity** or **Dash Orchard · viewing key**; the
field's label, placeholder and help text follow the choice.

In Auto mode a prefix does the same: `core:`, `platform:`, `identity:`, `orchard-fvk:`,
`orchard-ivk:` or `orchard-ovk:`. A transaction is always written `txid:<hash>`
and a masternode `protx:<hash>`.

Use it when a value could be read as two types, or to restrict a batch to one type; Auto detect
stays the default.

<a id="viewer-coin"></a>

#### Coin (Viewer)

The coin of the lookup, Bitcoin by default (Multi-Chain Edition only), with EVM and account
networks grouped apart. Choose it first, because the field checks the value as an address of this
coin. See [Coins and networks](../../../docs/HELP.md#coins-and-networks).

<a id="viewer-network"></a>

#### Network (Viewer)

Mainnet or Testnet of the chosen coin. Testnet exists only for Bitcoin, Dash and Ethereum (Sepolia)
and is disabled for other coins. An address of the other network is refused. Changing the coin or
the network removes the previous lookup's results, diagnostics and export.

<a id="viewer-key-capability"></a>

#### Key capability

For Orchard viewing keys. **Full / Incoming (auto)** tells a full viewing key (FVK) from an
incoming one (IVK) by length. **Outgoing only (advanced)** reads a 32-byte outgoing viewing key
(OVK); you choose it by hand because a spending key is also 32 bytes long, and the page must not
guess which one it was given. In auto mode a 32-byte key is not taken as an outgoing key.

<a id="viewer-cardano-key"></a>

#### Demeter API key (Viewer)

For Cardano, enter your [Demeter key](../../../docs/PROVIDERS.md#cardano-access). The key belongs
to your mainnet project. Text that reads as a phrase, seed or private key is refused before
sending. The key goes only to `cardano-mainnet.blockfrost-m1.dmtr.host`, in the `project_id`
header, with redirects refused; it is never saved, exported or shown, and **Clear all** or a reload
removes it. Demeter learns that the lookups came from your account.

<a id="viewer-history-limit"></a>

#### Newest history entries to load

How many of the newest entries each history section loads. The field appears only for Dash and
Cardano, whose lookups take a limit. For Dash: 1 to 1,000, default 200, with totals still covering
the complete indexed history where the provider has it.

A Dash Core address lists its pending transactions first, and they count toward the limit; the
ledger says how many transactions it leaves out. For Cardano: 1 to 200, default 20; each
transaction shown costs two Demeter requests, so an address lookup costs about 5 + 2 × this limit.

Each history section on the page is capped at this limit.

<a id="viewer-batch-concurrency"></a>

#### Inputs queried at once

How many batch values are looked up together, from **1 · sequential** to
**5 · highest provider load**, default **2 · recommended**. Higher values finish sooner but load
public providers that limit requests per IP address. Orchard pages are fetched once for all viewing
keys of the batch.

Concurrency is bounded across all public lookups of the batch, and each Orchard page is scanned
locally against every viewing key. In a batch of a coin besides Dash, a value whose lookup fails
stays in the list with its balance and history unknown and the reason, beside
the other values' results.

<a id="viewer-release-passport"></a>

### Release passport (Viewer)

Identifies the build; the
[Deriver's passport](../../key-derivation/docs/HELP.md#release-passport-deriver) explains its rows.
The Viewer adds the runtime check of the Blob Worker and, in the Multi-Chain Edition, a second
Self-test line for the address checks of the coins besides Dash.

Queries stay disabled until the cryptographic runtime and the Blob Worker pass their known-answer
checks; [SELF_TESTS.md](../../../docs/SELF_TESTS.md) lists the checks.

<a id="viewer-passport-full-self-test"></a>

<a id="viewer-passport-full-results"></a>

#### Full self-test (Viewer)

**Run the full self-test** checks the Blob Worker, public input screening, activity states and the
Orchard vector in the lookup frame where available. The Multi-Chain edition also checks address
formats for its other networks. All checks use public test data.

The test and a lookup cannot run together. If a check fails, **Full self-test results** opens at
the failed row. The Viewer blocks new lookups.

<a id="viewer-results"></a>

### Results (Viewer)

The heading names what was read, such as "Bitcoin address activity" or "Recovered shielded
activity". The summary gives the balance and totals, and a completeness line says whether the
history is complete or capped and what is missing.

The list is named for the lookup: the **Activity ledger** of an Orchard key runs oldest to newest;
the **Transaction ledger** of a Dash Core address, the **Platform transition ledger** of a Platform
address and the transactions of a Cardano address run newest first.

A batch gives each value its own result and lists failed values apart.

<a id="viewer-export"></a>

#### Export (Viewer)

**CSV**, **XLSX** and **JSON** save what is loaded, built locally. For Dash they hold each lookup's
query, proofs, balances and history, with **Summary**, **Addresses**, **Transactions**
(transactions and masternodes, with every input and output), **Identities**, **Orchard** and
**Errors** sheets, the last for failed batch values.

For other coins they hold one row per address with balance, nonce, history totals, first and last
seen and source, plus a **Transactions** sheet for Cardano. JSON adds the proof details. Amounts
stay exact integers in atomic units with their decimals; no private or
viewing-key input is included.

A spreadsheet keeps only 15 significant digits of a number it reads from CSV, so open the XLSX
file, whose amounts are text, where a larger amount must stay exact.

<a id="viewer-orchard-results"></a>

#### Orchard results

Notes in order of their pool position. The current DAPI note query gives no state-transition hash
or exact time for an encrypted note, so no transaction IDs or dates are shown. With a full viewing
key, "External sent outputs" leave out notes that also decrypt as the wallet's own change.

An incoming or outgoing viewing key sees one side of each note and cannot tell change or a transfer
to yourself from a payment, so its total may include them and the external and self/change totals
show as unavailable. Protocol fees are not reconstructed.

<a id="viewer-privacy"></a>

### What stays local and what the Viewer sends

In builds with Orchard, the lookup frame checks the input before releasing public values. It
keeps viewing keys local and requests encrypted notes by position. The page can observe input
types, counts and timing. See [viewing key isolation](../SECURITY.md#how-viewing-keys-stay-local).

The [provider directory](../../../docs/PROVIDERS.md) lists the services for each network. A
[stablecoin lookup](#stablecoin-address-viewer) can contact several of them. Public reports omit
viewing keys but can still link addresses to one person.
