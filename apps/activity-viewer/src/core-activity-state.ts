import type {
  CoreAddressSnapshot,
  CoreAddressTransaction,
} from "@ckd/dash-network/public-address.js";

/** What the page writes for a value that DashScan does not report. */
export const NOT_REPORTED = "Not reported";

/** A transaction's block and its count of confirmations, as DashScan reports them. */
type ReportedConfirmation = Pick<CoreAddressTransaction, "confirmations" | "blockHeight">;

/** Presents provider accounting without inventing a confirmation-based balance split. */
export class CoreActivityState {
  readonly #snapshot: CoreAddressSnapshot;

  constructor(snapshot: CoreAddressSnapshot) {
    this.#snapshot = snapshot;
  }

  get balance() {
    return {
      reportedBalanceDuffs: this.#snapshot.balanceDuffs,
      // The provider adapter's legacy name holds an accounting discrepancy, not mempool funds.
      balanceDiscrepancyDuffs: this.#snapshot.unconfirmedDuffs,
      totalReceivedDuffs: this.#snapshot.totalReceivedDuffs,
      totalSentDuffs: this.#snapshot.totalSentDuffs,
    };
  }

  /**
   * The address's transactions as the ledger counts them: confirmed and pending together, the
   * pending ones, those it shows and those the display limit leaves out (AUD-042-FUN002).
   */
  get historyCounts(): { total: number; pending: number; shown: number; omitted: number } {
    const { transactionCount, pendingCount, omittedCount, transactions } = this.#snapshot;
    return {
      total: transactionCount + pendingCount,
      pending: pendingCount,
      shown: transactions.length,
      omitted: omittedCount,
    };
  }

  static confirmationStatus(
    transaction: ReportedConfirmation,
  ): "confirmed" | "unconfirmed" | "pending" {
    if (transaction.confirmations !== null) {
      return transaction.confirmations > 0 ? "confirmed" : "unconfirmed";
    }
    return transaction.blockHeight === null ? "pending" : "confirmed";
  }

  /**
   * What every view writes of `transaction`'s block and count, each an observation of its own
   * (AUD-042-UI007): the block height, or "Unconfirmed" where none is reported for a transaction
   * that confirmationStatus does not call confirmed; the count, or "Not reported" where DashScan
   * gives none, which says nothing of the block.
   */
  static confirmationText(transaction: ReportedConfirmation): {
    readonly height: string;
    readonly count: string;
  } {
    const confirmed = CoreActivityState.confirmationStatus(transaction) === "confirmed";
    return {
      height:
        transaction.blockHeight?.toLocaleString() ?? (confirmed ? NOT_REPORTED : "Unconfirmed"),
      count: transaction.confirmations?.toLocaleString() ?? NOT_REPORTED,
    };
  }

  /**
   * What every view writes of `transaction`'s locks: a ChainLock or an InstantSend lock where
   * DashScan reports one; else, by confirmationStatus, "Not reported as locked" for a confirmed
   * transaction and "Pending, not locked" or "Unconfirmed, not locked" for the others.
   */
  static lockText(
    transaction: ReportedConfirmation &
      Pick<CoreAddressTransaction, "chainLocked" | "instantLocked">,
  ): string {
    if (transaction.chainLocked) return "ChainLocked";
    if (transaction.instantLocked) return "InstantSend locked";
    const status = CoreActivityState.confirmationStatus(transaction);
    if (status === "confirmed") return "Not reported as locked";
    return status === "pending" ? "Pending, not locked" : "Unconfirmed, not locked";
  }
}
