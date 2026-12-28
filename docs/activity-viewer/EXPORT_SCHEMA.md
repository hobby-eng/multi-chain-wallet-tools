# Activity Viewer report fields

[Activity Viewer README](README.md) · [Export a report](GUIDE.md#export-a-report) · [Network coverage](../../README.md#supported-coins-and-networks) · [Providers](../PROVIDERS.md)

Start with the header. The Viewer writes two layouts. The version numbers belong to different
layouts, so a file with `schemaVersion: 1` is current.

| Layout           | CSV and Excel                                                                                                   | JSON                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Address activity | `coin`, `network`, `address` and `asset` identify a result. Excel calls the sheet **Addresses**.                | `schemaVersion: 1`, with one entry per result in `results`.                                 |
| Detailed records | `schema_version=3`. Each lookup can produce several kinds of row. Excel separates the summary from the details. | `schema: "wallet-activity-viewer-export"`, `version: 3`. Read `mode`, `network` and `data`. |

Most networks use address activity. Dash lookups, including batches with several record types,
use detailed records. Both layouts can represent a single lookup or a batch.

## Read a balance

Keep the original integer as text when importing CSV into a spreadsheet. Some spreadsheets round
long numbers on import. The Excel export stores exact amounts as text.

| Address activity columns             | How to read them                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `coin`, `network`, `address`         | Identify what was queried. The same address can be valid on several chains.                                        |
| `asset`, `decimals`                  | Divide the integer by 10 raised to the power of `decimals` to get whole currency units. Use the value on that row. |
| `balance_atomic`                     | Current balance in the asset's smallest unit. Zero is a result. An empty cell means the amount is unknown.         |
| `block_height`                       | Height associated with the lookup, when available. Results in one batch can come from different heights.           |
| `nonce`                              | Account nonce on EVM networks, sequence on Cosmos, Injective, Stellar and XRP, or seqno on TON.                    |
| `token_network`, `token_id`          | Chain and contract, mint, issuer or token ID. Use both to distinguish assets with the same symbol.                 |
| `account_ids`, `deleted_account_ids` | Live and deleted Hedera account numbers returned for the input.                                                    |
| `assets`                             | Number of Cardano native assets. JSON lists their units and quantities.                                            |
| `included_in`                        | Stake address whose result already covers this Cardano payment address.                                            |

In JSON, look for `balanceAtomic` and `blockHeight` on each result. For a token, use the
result's `decimals` when present, otherwise the file's `decimals`. A token lookup can return
more than one result for a single input.

For detailed records, read `amount_atomic` with `amount_unit` and `record_type`. Only a balance
row represents a holding. A payment, a fee and a transaction's output total can all refer to
money already reflected in that holding. The `amount_dash` column gives the converted value
for both duffs and credits.

## Check how much history is available

| Address activity columns                        | What they measure                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `history_status`, `source`, `note`              | Coverage, provider and any reason the history is incomplete. JSON also gives the scope under `history`. |
| `transactions`, `pending_transactions`          | Reported counts. A blank pending count means the provider didn't supply one.                            |
| `received_atomic`, `sent_atomic`, `fees_atomic` | Totals for the reported scope in the row's atomic units.                                                |
| `first_seen`, `last_seen`                       | Earliest and latest activity the provider could establish.                                              |

Read `history_status` before using the totals. `complete` covers the stated scope. `partial`
means some data is missing. `unavailable` means the lookup couldn't establish history.
`unsupported` means this lookup doesn't provide it. A balance can still be valid in each case.

| What you see                                                          | How to interpret it                                                                                                                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bitcoin, Bitcoin Cash, Dogecoin, Litecoin or transparent Zcash totals | The address summary can contain counts and amounts without a list of transaction IDs.                                                                                                             |
| An Ethereum or Ethereum Classic balance with missing history          | Balance and history use different sources. Check `note` for the history result.                                                                                                                   |
| An EVM nonce with no transfers                                        | A nonce counts outgoing account operations. It cannot tell you how many payments arrived.                                                                                                         |
| Cardano totals with only a few transactions                           | The history limit applies to the recent list. The totals can cover a longer period.                                                                                                               |
| A balance on a network with no history support                        | The address may have received and spent funds earlier. See [network coverage](../../README.md#supported-coins-and-networks).                                                                      |
| Verified state alongside indexed activity                             | For a Dash Platform address, compare the balance and nonce in JSON `state` with `history.explorerState`. CSV and XLSX mark a difference as `proof_takes_precedence`. The proof covers state only. |

If transaction details are available for Cardano, CSV adds a second table after a blank line.
Excel adds **Transactions**. JSON keeps `transactions` on the address result. Match `transaction`
to `address` before using `direction` or `net_atomic`. The net is signed from that address's
perspective. `fee_atomic` can be blank. `assets_moved` concerns native assets.

## Interpret detailed records

Use `query_label` to group the rows from a lookup and `record_type` to decide what an amount
means. The `metadata` column carries fields specific to that record.

| Record type                                        | Meaning                                                                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `address_summary`                                  | Current balance. In Core JSON, `reportedBalanceDuffs` is the reported amount. `balanceDiscrepancyDuffs` is the difference from net receipts. Never add it to the balance. |
| `transaction`                                      | Net change for an address lookup, total outputs for a transaction lookup. `not_found` means the index had no record for that hash.                                        |
| `transaction_input`, `transaction_output`          | Individual inputs and outputs. If `shared_addresses` lists several recipients, the row assigns the amount to none of them individually.                                   |
| `masternode`, `masternode_transaction`             | Registration status and activity. `not_listed` means the list has no entry. The transaction amount is the payout address's net change when known.                         |
| `transition`, `activity`, `transfer`               | A transition can have multiple transfer legs. An incomplete set can leave the direction `unknown` and the net amount blank.                                               |
| `query`, `identity`, `public_key`, `alias`         | The requested identifier, any resolved identity and its associated public records.                                                                                        |
| `document`, `data_contract`, `withdrawal`, `token` | Individual records attached to a lookup. A token record and an account balance can use different units.                                                                   |
| `scan_summary`, `note`                             | Shielded scan totals and individual notes. A partial scan or a one-sided viewing key leaves the spendable balance blank.                                                  |
| `error`                                            | A failed batch entry. Read the reason before counting successful results.                                                                                                 |

## Distinguish unknown values from zero

| Situation                | What to check                                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing balance          | A blank amount or JSON `null` means unknown. Keep it out of sums and report the missing entry.                                                                                                     |
| No transaction date      | The provider may have returned counts without a reliable date. Check the history status and note.                                                                                                  |
| No input total or fee    | The service may have omitted an input amount. A transaction's output total can still be available.                                                                                                 |
| Uncertain confirmation   | `pending` means neither a confirmation count nor a block height was available. Zero confirmations gives `unconfirmed`. A positive count, or a height when the count is missing, gives `confirmed`. |
| Limited identity history | Check `historyCoverage` and `historyWarnings`. An empty warning list alone doesn't establish complete history.                                                                                     |
| Uncertain note status    | An observed spend is `spent`. Only a complete Orchard scan with a full viewing key can establish `spendable`. Otherwise the status is `unknown` and JSON `spent` is `null`.                        |

## Reconcile a batch

1. Group results by network and asset. For tokens, include the token network and identifier.
2. Exclude rows covered by `included_in`. For Hedera, check repeated account numbers before
   adding balances. Resolve conflicting live and deleted records first.
3. In a detailed JSON batch, check that `data.batch.requested` equals the sum of
   `data.batch.succeeded` and `data.batch.failed`.
   Read `data.results` and `data.errors` together. `id` identifies a distinct input and `line`
   points to its first occurrence, counting blank and repeated lines.
4. Keep the totals and the list of missing results together. Report the heights and history
   scope if you compare two exports.
