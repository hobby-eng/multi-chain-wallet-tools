import type { FetchLike } from "@ckd/dash-network/provider-http.js";
import ANSWERS from "./dashscan-transaction-answers.json" with { type: "json" };

/** Recorded public DashScan answers, which tests may change; no request leaves the test process. */
export class DashScanTransactionFixture {
  /** The recorded masternode's ProTx hash, the ID of its registration. */
  static readonly proTxHash = ANSWERS.transactions.proRegTx.hash;
  /** The payout address of the recorded masternode, shared with other masternodes. */
  static readonly payoutAddress = ANSWERS.masternodeSearch.masternode.payee;
  static readonly coinbase = ANSWERS.transactions.coinbase.hash;
  static readonly assetLock = ANSWERS.transactions.assetLock.hash;
  static readonly assetUnlock = ANSWERS.transactions.assetUnlock.hash;
  static readonly proUpServTx = ANSWERS.transactions.proUpServTx.hash;
  static readonly quorumCommitment = ANSWERS.transactions.quorumCommitment.hash;

  /** Every transaction DashScan answers, by hash; a hash not listed answers 404. */
  readonly transactions: Map<string, Record<string, unknown>> = new Map(
    Object.values(structuredClone(ANSWERS.transactions)).map((transaction) => [
      transaction.hash,
      transaction as Record<string, unknown>,
    ]),
  );
  /** The /search answer; its masternode is null for a masternode the list does not hold. */
  readonly search: Record<string, unknown> = structuredClone(ANSWERS.masternodeSearch);
  readonly activityRows: Record<string, unknown>[] = structuredClone(
    ANSWERS.masternodeTransactions.rows,
  );
  activityTotal: number = ANSWERS.masternodeTransactions.total;
  status = "ok";
  readonly urls: string[] = [];

  readonly fetch: FetchLike = async (input) => {
    this.urls.push(input);
    const url = new URL(input);
    const path = url.pathname;
    if (path === "/status") return DashScanTransactionFixture.#json({ status: this.status });
    if (path === "/blocks") return DashScanTransactionFixture.#json(ANSWERS.tip);
    if (path === "/search") return DashScanTransactionFixture.#json(this.search);
    if (path.startsWith("/transaction/")) {
      const transaction = this.transactions.get(path.slice("/transaction/".length));
      return transaction === undefined
        ? DashScanTransactionFixture.#json({ error: "Transaction not found" }, 404)
        : DashScanTransactionFixture.#json(transaction);
    }
    if (/^\/masternode\/[0-9a-f]{64}\/transactions$/u.test(path)) {
      const page = Number(url.searchParams.get("page"));
      const limit = Number(url.searchParams.get("limit"));
      return DashScanTransactionFixture.#json({
        resultSet: this.activityRows.slice((page - 1) * limit, page * limit),
        pagination: { page, limit, total: this.activityTotal },
      });
    }
    throw new Error(`Unmapped DashScan request: ${path}`);
  };

  static #json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }
}
