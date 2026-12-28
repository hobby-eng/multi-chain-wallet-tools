# Activity Viewer report fields

[Export a report](GUIDE.md#export-a-report) · [Provider limits](../../../docs/PROVIDERS.md)

## Public activity

| Public activity column               | Meaning                                                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `nonce`                              | EVM nonce, account sequence on Cosmos, Injective, Stellar and XRP, or TON seqno. Blank where it doesn't apply. |
| `account_ids`, `deleted_account_ids` | Hedera accounts found and those marked deleted                                                                 |
| `assets`                             | Number of Cardano native assets. JSON lists each unit and quantity.                                            |
| `included_in`                        | Stake address whose successful lookup includes this Cardano address. Skip the covered row when summing.        |
| `token_network`, `token_id`          | Token network and contract, mint, issuer or token ID                                                           |

Cardano transactions appear in a second CSV table, a **Transactions** sheet in XLSX or each JSON
result's `transactions`.

## Per-record reports

Dash JSON exports use `schema: "wallet-activity-viewer-export"` and `version: 3`. CSV and XLSX
detail rows carry `schema_version=3`. The same rules apply to individual results and Dash or mixed
batches. Every other coin uses the separate normalized public-activity export schema.

Text exports accept `csv` or `json`. The file exporter also accepts `xlsx`. A missing or
unsupported format raises `export.report.format` before a file is created.

### Core balances and changes since version 2

The JSON `balance` object contains exact decimal strings:

| Field                     | Meaning                                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| `reportedBalanceDuffs`    | Current balance reported by the synchronized DashScan index.             |
| `balanceDiscrepancyDuffs` | Reported balance minus net received/spent totals; signed, possibly zero. |
| `totalReceivedDuffs`      | Provider-reported received output total.                                 |
| `totalSentDuffs`          | Provider-reported spent input total.                                     |

Version 2's `confirmedDuffs` is replaced by `reportedBalanceDuffs`; `unconfirmedDuffs` is replaced
by `balanceDiscrepancyDuffs`. The discrepancy is
`reportedBalanceDuffs - (totalReceivedDuffs - totalSentDuffs)`. Those old names assigned
confirmation semantics that the provider contract does not establish.

The discrepancy is already a difference involving the reported balance: do not add it to that
balance or classify it as mempool funds.

CSV and the XLSX Addresses worksheet keep the reported balance in the `address_summary` row's
`amount_atomic` with `amount_unit=duffs`. Their `metadata` contains `reported_balance_duffs`,
`balance_discrepancy_duffs`, `total_received_duffs`, and `total_sent_duffs`, including zero values.

The XLSX Summary worksheet's `balance_atomic` is the same reported balance. Amounts remain exact
strings in JSON and XLSX; CSV writes decimal integers without floating-point conversion.

Core transaction `status` in CSV/XLSX and `confirmationStatus` in JSON are `confirmed`,
`unconfirmed`, or `pending`. Positive confirmations establish `confirmed`; zero confirmations
establish `unconfirmed`.

When the confirmation count is unavailable, a reported block height, including zero, establishes
`confirmed`; otherwise the status is `pending`. In JSON, the transactions of an address, a
looked-up transaction and a masternode's `activity` all carry `confirmationStatus`.

InstantSend and ChainLock flags remain independent fields in JSON and metadata in CSV/XLSX. A lock
never substitutes for confirmation status.

### Core transactions and masternodes

A transaction lookup exports with `mode=transaction` and a masternode lookup with
`mode=masternode`; both carry the same records, and `query_label` is the
typed `txid:<hash>` or `protx:<hash>`.

The `transaction` row holds the output total in `amount_atomic` (duffs) and its confirmation
`status` under the Core rules above; its metadata holds `input_total_duffs` and `fee_duffs` only
when every input amount was reported (a transaction whose outputs exceed its reported inputs is
refused, not exported), and the special payload's public fields by key (for example
`collateral_outpoint`, `payout_address`, `credit_output_1`; amounts in duffs).

A hash DashScan's synchronized index does not hold exports one `transaction` row with
`status=not_found`. Each input is a `transaction_input` row and each output a `transaction_output`
row, with the address, previous outpoint, script type and spending transaction in metadata.

An output that names several addresses, such as a bare multisig script, has no `address`: metadata
`shared_addresses` and JSON `sharedAddresses` list them, and no address is
credited with its amount.

For a masternode registration (ProRegTx), a `masternode` row carries DashScan's list entry:
`status` as the list reports it, or `not_listed` when the list has no entry; the masternode type,
the last paid block in `block_height`, and the addresses, collateral outpoint and operator key in
metadata, with `activity_total`, `activity_loaded` and `history_limit`.

Each `masternode_transaction` row is one of the newest transactions of the masternode's four
addresses; its `amount_atomic` is the net for the payout address (what its outputs paid to it less
what its inputs spent from it, blank when such an input has no reported amount or an output names
the payout address beside others), which `amount_meaning` states, with `direction` from that net
and the gross amount in `payout_received_duffs`.

Where a `txid:` lookup of a registration could not read the masternode, one `masternode` row has
`status=failed` and the reason in `message`, and the transaction's records stay. JSON holds the
same values under `transaction`, `masternode` and `masternodeError`, with `found` false for a hash
the index does not hold.

The XLSX **Transactions** worksheet holds these rows.

### Orchard completeness

Only a complete full-capability scan can establish an unspent note as `spendable`. An incomplete
scan or an incoming/outgoing-only capability exports `unknown` spend state for a note without an
observed spend. An observed spend stays `spent` even during an incomplete scan. CSV/XLSX note
metadata preserves `scan_complete` and `key_capability` alongside the status.

JSON notes include `spendStatus`. Their `spent` value is `true` for an observed spend, `false` for
an established spendable note, and `null` when unknown. A partial scan's provisional `false` ledger
flag is never exported as established unspent state.

The JSON summary's `balanceCredits`, CSV scan summary amount, XLSX Summary balance, and the
displayed spendable balance are unavailable (`null` in JSON, blank in tabular exports) until a
complete full-capability scan. Recovered note amounts remain available and exact.

The scan summary remains explicitly `partial` or `complete` in CSV/XLSX and carries `complete` in
JSON. Batch lookup errors remain `failed` rows or JSON `errors`. In a batch, `query_label` and the
JSON `label` name a result as its single export does: the full address, `txid:`/`protx:` hash or
validated Identity lookup value; an Orchard result by its line number and key capability.

The line number is that of the input's first line in the batch field, blank and repeated lines
counted, and JSON results and errors carry it as `line`; `id` numbers the distinct inputs.

A failed public lookup is named by the whole value it was validated as; a line that never crossed
as a validated public value by its number only, such as `3 · CORE · invalid input`. Orchard and
undetected input stay redacted. No viewing key is included.

### Platform state and auxiliary history

The address info resource must be a valid DIP18 address for the requested network and normalize to
the requested address. Missing, malformed, mixed-case, wrong-network, and unrelated resources are
refused before transition history is loaded.

Uniform uppercase Bech32m representations normalize to the same lowercase resource. A synchronized
Explorer status must identify the requested network; an optional network in address
info must agree as well.

Resource admission does not authenticate Explorer accounting. Proof-backed balance/nonce remain in
JSON `state`; auxiliary indexed balance/nonce remain in `history.explorerState`, with provider and
index height recorded separately.

CSV/XLSX use the proof balance and label disagreement as `proof_takes_precedence`. The proof does
not authenticate auxiliary history. `directionCountsAgree` in the JSON history totals, and
`direction_counts_agree` in CSV/XLSX metadata, are `false` when the index's counts of incoming and
outgoing transitions contradict the transitions it listed.

An Identity lookup exports the validated public value as `query.value` in JSON and as `query_label`
in CSV/XLSX, whether or not an Identity was found. `resolvedDpnsName` is the name only when it
resolved, and `null` otherwise. The query's source is `Dash Platform DAPI proof` only
when a proof was read.

An Identity activity record has direction `unknown` and no net amount (`null` in JSON, blank in
CSV/XLSX) when the history limit may have cut off some of the transition's transfer legs;
`transfers` then holds the legs that were read. The registration's time, type and hash come from
the creation transition and are `null` without one.

Identity JSON history retains `historyWarnings` and `historyCoverage`. CSV and XLSX Identity detail
metadata retain `history_warnings` and `history_coverage`; the XLSX Summary has separate columns
with those names. These qualifications do not change the proof-backed balance or its verification
status. Summary warnings identify the Identity they concern.

Coverage is `limited-or-unverified` when warnings are reported, `no-warnings-reported` for an
explicit empty warning list, `unreported` when a history result supplies no coverage field, and
`unavailable` when indexed history is absent. No label certifies universally complete chain
history. Missing warning information stays `null` in JSON rather than becoming an empty list.
