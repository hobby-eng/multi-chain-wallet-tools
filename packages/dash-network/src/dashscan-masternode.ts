// A masternode as DashScan indexes it: its entry in the current masternode list, found by its ProTx
// hash through /search, and the newest transactions of its four addresses (payout, owner, voting
// and collateral) from /masternode/:proTxHash/transactions. Both answers are untrusted and read
// with explicit limits; a list cut by the history limit stays visibly partial.
import { DashHistoryBudget } from "./history-budget.js";
import { readCoreTransactionDetail } from "./core-transaction-detail.js";
import { dashScanTotal } from "./core-transaction.js";
import { DASHSCAN_ENDPOINTS, DASHSCAN_HTTP } from "./dashscan-index.js";
import {
  dashScanAddress,
  dashScanDate,
  dashScanHash,
  dashScanInteger,
  isDashScanService,
} from "./dashscan-values.js";
import type { FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";

/** The masternode's entry in DashScan's copy of the current masternode list. */
export interface MasternodeState {
  readonly proTxHash: string;
  readonly type: string | null;
  readonly status: string | null;
  readonly posPenaltyScore: number | null;
  readonly consecutivePayments: number | null;
  /** Null when the list reports no payment yet. */
  readonly lastPaidBlock: number | null;
  readonly lastPaidTimeMs: number | null;
  readonly serviceAddress: string | null;
  readonly payoutAddress: string | null;
  readonly ownerAddress: string | null;
  readonly votingAddress: string | null;
  readonly collateralAddress: string | null;
  readonly collateralOutpoint: string | null;
  readonly operatorPublicKey: string | null;
  readonly platformNodeId: string | null;
  /** When DashScan last updated the entry. */
  readonly indexUpdatedMs: number | null;
}

/**
 * One transaction of the masternode's addresses: what its outputs paid to the payout address, and
 * that less what its inputs spent from it. Both are null when the list names no payout address, or
 * when an output names it beside other addresses, so that no amount is its own; the net is null too
 * when an input from the payout address has no reported amount.
 */
export interface MasternodeActivity {
  readonly txid: string;
  readonly type: string;
  readonly timestampMs: number | null;
  readonly blockHeight: number | null;
  readonly confirmations: number | null;
  readonly payoutReceivedDuffs: bigint | null;
  readonly payoutNetDuffs: bigint | null;
}

/** The masternode's state, or null when DashScan's current list has no entry for it. */
export interface MasternodeSnapshot {
  readonly state: MasternodeState | null;
  readonly activity: readonly MasternodeActivity[];
  readonly activityTotal: number;
  readonly historyLimit: number;
  readonly requests: number;
}

const ERRORS = {
  "core.masternode.registration":
    "This hash names a Dash Core transaction that is no masternode registration (ProRegTx). Look it up as txid:<hash>.",
  "core.masternode.shape": "DashScan returned malformed masternode data.",
  "core.masternode.hash": "DashScan returned a different masternode than the one requested.",
  "core.masternode.pagination":
    "The masternode's transaction list changed during pagination or returned an invalid page. Retry the query.",
} as const;

/** Stable refusals of a masternode lookup and of DashScan's masternode answers. */
export type MasternodeErrorCode = keyof typeof ERRORS;

/** Carries a safe refusal of a masternode answer, never provider-controlled text. */
export class MasternodeError extends Error {
  constructor(readonly code: MasternodeErrorCode) {
    super(ERRORS[code]);
    this.name = "MasternodeError";
  }
}

/** DashScan's largest page of a list. */
const DASHSCAN_PAGE_SIZE = 100;
const WORD = /^[A-Za-z_]{1,32}$/u;
const OUTPOINT = /^([0-9a-f]{64})-(\d{1,6})$/u;
const OPERATOR_KEY = /^[0-9a-f]{96}$/u;
const PLATFORM_NODE_ID = /^[0-9a-f]{40}$/u;

/** DashScan's total of a list without rows. */
const EMPTY_LIST_TOTAL = -1;

const { object, fetchJson } = DASHSCAN_HTTP;
const shape = (): MasternodeError => new MasternodeError("core.masternode.shape");
const pagination = (): MasternodeError => new MasternodeError("core.masternode.pagination");

function matching(value: unknown, pattern: RegExp): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !pattern.test(value)) throw shape();
  return value;
}

const count = (value: unknown): number | null => dashScanInteger(value, shape);
/** The service address of the list entry, in the form the payload reader writes. */
function service(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !isDashScanService(value)) throw shape();
  return value;
}
const address = (value: unknown, network: ViewerNetwork): string | null =>
  dashScanAddress(value, network, shape);
/** The list gives a masternode never paid the epoch as its last payment, which reads as none. */
const date = (value: unknown): number | null => dashScanDate(value, shape);

function readState(value: unknown, proTxHash: string, network: ViewerNetwork): MasternodeState {
  const entry = object(value, "masternode entry");
  if (entry.proTxHash !== proTxHash) throw new MasternodeError("core.masternode.hash");
  const outpoint = matching(entry.outpoint, OUTPOINT);
  const [, outpointTxid, outpointIndex] = outpoint === null ? [] : (OUTPOINT.exec(outpoint) ?? []);
  const lastPaidBlock = count(entry.lastPaidBlock);
  return {
    proTxHash,
    type: matching(entry.type, WORD),
    status: matching(entry.status, WORD),
    posPenaltyScore: count(entry.posPenaltyScore),
    consecutivePayments: count(entry.consecutivePayments),
    lastPaidBlock: lastPaidBlock === 0 ? null : lastPaidBlock,
    lastPaidTimeMs: lastPaidBlock === 0 ? null : date(entry.lastPaidTime),
    serviceAddress: service(entry.address),
    payoutAddress: address(entry.payee, network),
    ownerAddress: address(entry.ownerAddress, network),
    votingAddress: address(entry.votingAddress, network),
    collateralAddress: address(entry.collateralAddress, network),
    collateralOutpoint:
      outpointTxid === undefined || outpointIndex === undefined
        ? null
        : `${outpointTxid}:${Number(outpointIndex)}`,
    operatorPublicKey: matching(entry.pubKeyOperator, OPERATOR_KEY),
    platformNodeId: matching(entry.platformNodeId, PLATFORM_NODE_ID),
    indexUpdatedMs: date(entry.updatedAt),
  };
}

function activityOf(
  value: unknown,
  network: ViewerNetwork,
  payout: string | null,
): MasternodeActivity {
  const row = object(value, "masternode transaction");
  const txid = dashScanHash(row.hash, shape);
  if (txid === null) throw shape();
  const detail = readCoreTransactionDetail(row, txid, network);
  const received =
    payout === null || detail.outputs.some((o) => o.sharedAddresses.includes(payout))
      ? null
      : dashScanTotal(detail.outputs.filter((o) => o.address === payout).map((o) => o.valueDuffs));
  const spent =
    payout === null
      ? null
      : dashScanTotal(detail.inputs.filter((i) => i.address === payout).map((i) => i.amountDuffs));
  return {
    txid,
    type: detail.type,
    timestampMs: detail.timestampMs,
    blockHeight: detail.blockHeight,
    confirmations: detail.confirmations,
    payoutReceivedDuffs: received,
    payoutNetDuffs: received === null || spent === null ? null : received - spent,
  };
}

/**
 * A page's rows and total. DashScan gives a list without rows the total -1, which reads as 0; a
 * page with more rows than `limit` is refused.
 */
function readPage(answer: Record<string, unknown>, limit: number) {
  const items = answer.resultSet;
  if (!Array.isArray(items) || items.length > limit) throw pagination();
  const total = object(answer.pagination, "pagination").total;
  if (total === EMPTY_LIST_TOTAL && items.length === 0) return { items, total: 0 };
  const read = dashScanInteger(total, pagination);
  if (read === null) throw pagination();
  return { items, total: read };
}

/**
 * Reads the newest transactions of the masternode's addresses, `historyLimit` at most, in pages of
 * DashScan's size. Every page must report the same total and new, unique transactions, and the rows
 * received must fit that total, those past the limit included (AUD-048-FUN008).
 */
async function readActivity(
  fetcher: FetchLike,
  network: ViewerNetwork,
  state: MasternodeState,
  historyLimit: number,
  signal: AbortSignal | undefined,
): Promise<{ activity: MasternodeActivity[]; total: number; requests: number }> {
  const limit = Math.min(DASHSCAN_PAGE_SIZE, historyLimit);
  const activity: MasternodeActivity[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  let requests = 0;
  for (let page = 1; activity.length < Math.min(total ?? historyLimit, historyLimit); page += 1) {
    requests += 1;
    const answer = object(
      await fetchJson(
        fetcher,
        `${DASHSCAN_ENDPOINTS[network]}/masternode/${state.proTxHash}/transactions?page=${page}&limit=${limit}&order=desc`,
        signal,
      ),
      "masternode transaction page",
    );
    const read = readPage(answer, limit);
    if (total !== null && read.total !== total) throw pagination();
    total = read.total;
    for (const item of read.items) {
      const row = activityOf(item, network, state.payoutAddress);
      if (seen.has(row.txid)) throw pagination();
      seen.add(row.txid);
      if (activity.length < historyLimit) activity.push(row);
    }
    // More rows than the total, or fewer than it promises, mean the list moved under the pages.
    if (seen.size > total || (read.items.length < limit && seen.size < total)) throw pagination();
  }
  return { activity, total: total ?? 0, requests };
}

/**
 * The masternode registered by `proTxHash` on `network`: its entry in DashScan's current list and
 * the newest `historyLimit` transactions of its addresses. A masternode the list does not hold
 * (revoked, its collateral spent, or not yet indexed) is returned with a null state.
 */
export async function readDashScanMasternode(
  fetcher: FetchLike,
  network: ViewerNetwork,
  proTxHash: string,
  historyLimit: number,
  signal: AbortSignal | undefined,
): Promise<MasternodeSnapshot> {
  DashHistoryBudget.admit(historyLimit);
  if (dashScanHash(proTxHash, shape) !== proTxHash)
    throw new MasternodeError("core.masternode.hash");
  const search = object(
    await fetchJson(fetcher, `${DASHSCAN_ENDPOINTS[network]}/search?query=${proTxHash}`, signal),
    "search answer",
  );
  if (search.masternode === null || search.masternode === undefined)
    return { state: null, activity: [], activityTotal: 0, historyLimit, requests: 1 };
  const state = readState(search.masternode, proTxHash, network);
  const read = await readActivity(fetcher, network, state, historyLimit, signal);
  return {
    state,
    activity: read.activity,
    activityTotal: read.total,
    historyLimit,
    requests: 1 + read.requests,
  };
}
