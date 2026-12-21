import { isExactRecord } from "@ckd/core/records.js";
import { DashHistoryBudget } from "./history-budget.js";
import { PlatformAddressHistoryAdmission } from "./platform-address-history-admission.js";
import { validateAddressHistoryPage } from "./provider-json.js";
import { validatePlatformAddress } from "./address-forms.js";
import { MISSING_RESOURCE, type FetchLike } from "./provider-http.js";
import {
  PLATFORM_EXPLORER_ENDPOINTS,
  PLATFORM_EXPLORER_HTTP,
  PLATFORM_EXPLORER_NAME,
  indexDateMs,
  platformExplorerTip,
} from "./platform-explorer.js";
import type { ViewerNetwork } from "./types.js";

const EXPLORER_PAGE_SIZE = 100;

/**
 * One state transition in a Platform address's history as Platform Explorer lists it. `incoming`
 * when it paid the address; `gasUsed` is in credits and `timestampMs` in Unix milliseconds.
 */
export interface PlatformAddressTransition {
  hash: string;
  incoming: boolean;
  type: string;
  batchType: string | null;
  status: string;
  error: string | null;
  timestampMs: number | null;
  blockHeight: number | null;
  blockHash: string | null;
  gasUsed: bigint | null;
}

/**
 * A Platform address's history from Platform Explorer: its transition counts, totals and balance in
 * credits, and its newest transitions up to `historyLimit`, read at the explorer's indexed height.
 */
export interface PlatformAddressHistorySnapshot {
  provider: string;
  address: string;
  base58Address: string | null;
  totalTransitions: number;
  incomingTransitions: number;
  outgoingTransitions: number;
  totalIncomingCredits: bigint;
  totalOutgoingCredits: bigint;
  explorerBalanceCredits: bigint;
  explorerNonce: number;
  transitions: PlatformAddressTransition[];
  historyLimit: number;
  endpoint: string;
  indexStatus: "synced";
  indexedHeight: number;
  indexedTimeMs: number;
  requests: number;
}

interface PlatformHistoryProvider {
  readonly id: string;
  readonly displayName: string;
  endpoint(network: ViewerNetwork): string;
  query(
    address: string,
    network: ViewerNetwork,
    historyLimit: number,
    signal: AbortSignal | undefined,
    fetcher: FetchLike,
  ): Promise<PlatformAddressHistorySnapshot>;
}

const {
  object,
  optionalInteger,
  requiredInteger,
  exactInteger: exactCredits,
  fetchJson,
  fetchJsonOrMissing,
} = PLATFORM_EXPLORER_HTTP;

/**
 * Platform Explorer's own answer for a Platform address it holds no row for: 404 with exactly this
 * body (PlatformAddressesController.getPlatformAddressInfo). A missing route answers 404 too, with
 * "Route GET:… not found", and a proxy with a page of its own: both fail instead of reading as an
 * unused address, as does the documented field beside any other (AUD-035-FUN003).
 */
function platformAddressNotFound(body: unknown): boolean {
  return isExactRecord(body, { message: "not found" });
}

function transitionView(value: unknown): PlatformAddressTransition {
  const transition = object(value, "address transition");
  // Platform Explorer documents `incoming` as a boolean. Without one the direction is unknown, and
  // reading it as false would show the row as outgoing (AUD-042-FUN010).
  if (typeof transition.incoming !== "boolean")
    throw new Error("Platform Explorer returned an invalid transition direction.");
  const timestampMs = indexDateMs(transition.timestamp);
  const gasUsed =
    transition.gasUsed === null || transition.gasUsed === undefined
      ? null
      : exactCredits(transition.gasUsed, "transition gas");
  return {
    hash: typeof transition.hash === "string" ? transition.hash : "unknown",
    incoming: transition.incoming,
    type: typeof transition.type === "string" ? transition.type : "UNKNOWN",
    batchType: typeof transition.batchType === "string" ? transition.batchType : null,
    status: typeof transition.status === "string" ? transition.status : "UNKNOWN",
    error: typeof transition.error === "string" ? transition.error : null,
    timestampMs: Number.isFinite(timestampMs) ? timestampMs : null,
    blockHeight: optionalInteger(transition.blockHeight),
    blockHash: typeof transition.blockHash === "string" ? transition.blockHash : null,
    gasUsed,
  };
}

async function queryPlatformExplorer(
  address: string,
  network: ViewerNetwork,
  historyLimit: number,
  signal: AbortSignal | undefined,
  fetcher: FetchLike,
): Promise<PlatformAddressHistorySnapshot> {
  const endpoint = PLATFORM_EXPLORER_ENDPOINTS[network];
  let requests = 1;
  const { indexedHeight, indexedTimeMs } = await platformExplorerTip(fetcher, network, signal);

  requests += 1;
  const infoValue = await fetchJsonOrMissing(
    fetcher,
    `${endpoint}/platformAddress/${encodeURIComponent(address)}/info`,
    signal,
    platformAddressNotFound,
  );
  if (infoValue === MISSING_RESOURCE) {
    return {
      provider: PLATFORM_EXPLORER_PROVIDER.displayName,
      address,
      base58Address: null,
      totalTransitions: 0,
      incomingTransitions: 0,
      outgoingTransitions: 0,
      totalIncomingCredits: 0n,
      totalOutgoingCredits: 0n,
      explorerBalanceCredits: 0n,
      explorerNonce: 0,
      transitions: [],
      historyLimit,
      endpoint,
      indexStatus: "synced",
      indexedHeight,
      indexedTimeMs,
      requests,
    };
  }

  const info = new PlatformAddressHistoryAdmission(address, network).admitInfo(infoValue);
  const totalTransitions = requiredInteger(info.totalTxs, "total transition count");
  const incomingTransitions = requiredInteger(info.incomingTxs, "incoming transition count");
  const outgoingTransitions = requiredInteger(info.outgoingTxs, "outgoing transition count");
  const transitions: PlatformAddressTransition[] = [];
  let target = Math.min(totalTransitions, historyLimit);
  // Page-number APIs calculate offsets from the requested limit. Keep it fixed.
  const limit = Math.min(EXPLORER_PAGE_SIZE, historyLimit);
  const seen = new Set<string>();
  for (let pageNumber = 1; transitions.length < target; pageNumber += 1) {
    requests += 1;
    // Platform Explorer serves an address's history at /transitions; the former /transactions
    // route now answers 404 (AUD-019-API003). Identities keep their /transactions route.
    const page = object(
      await fetchJson(
        fetcher,
        `${endpoint}/platformAddress/${encodeURIComponent(address)}/transitions?page=${pageNumber}&limit=${limit}&order=desc`,
        signal,
      ),
      "address-transition page",
    );
    const items: unknown = page.resultSet;
    const pagination = object(page.pagination, "address-transition pagination");
    validateAddressHistoryPage(items, pagination.total, totalTransitions, limit, seen);
    const fullPage = items.map(transitionView);
    target = Math.min(totalTransitions, historyLimit);
    const remaining = target - transitions.length;
    const parsed = fullPage.slice(0, remaining);
    transitions.push(...parsed);
    if (items.length < limit && transitions.length < target) {
      throw new Error(
        "Address history ended before the reported transaction count. Retry the query.",
      );
    }
  }
  return {
    provider: PLATFORM_EXPLORER_PROVIDER.displayName,
    address,
    base58Address: typeof info.base58Address === "string" ? info.base58Address : null,
    totalTransitions,
    incomingTransitions,
    outgoingTransitions,
    totalIncomingCredits: exactCredits(
      info.totalIncomingAmount,
      "total incoming amount",
      incomingTransitions,
    ),
    totalOutgoingCredits: exactCredits(
      info.totalOutgoingAmount,
      "total outgoing amount",
      outgoingTransitions,
    ),
    explorerBalanceCredits: exactCredits(info.balance, "current address balance"),
    explorerNonce: requiredInteger(info.nonce, "address nonce"),
    transitions,
    historyLimit,
    endpoint,
    indexStatus: "synced",
    indexedHeight,
    indexedTimeMs,
    requests,
  };
}

const PLATFORM_EXPLORER_PROVIDER: PlatformHistoryProvider = {
  id: "platform-explorer",
  displayName: PLATFORM_EXPLORER_NAME,
  endpoint(network) {
    return PLATFORM_EXPLORER_ENDPOINTS[network];
  },
  query: queryPlatformExplorer,
};

/**
 * Reads the history of the Platform address `addressInput` on `network` from Platform Explorer,
 * newest first, at most `historyLimit` (1 to 1,000) transitions. Throws on an invalid address or
 * limit, an explorer that is not synced or whose pages disagree with its totals, and on
 * cancellation through `signal`.
 */
export async function queryPlatformAddressHistory(
  addressInput: string,
  network: ViewerNetwork,
  historyLimit: number,
  signal?: AbortSignal,
  fetcher: FetchLike = fetch,
  provider: PlatformHistoryProvider = PLATFORM_EXPLORER_PROVIDER,
): Promise<PlatformAddressHistorySnapshot> {
  const address = validatePlatformAddress(addressInput, network);
  DashHistoryBudget.admit(historyLimit, "Platform history limit");
  return provider.query(address, network, historyLimit, signal, fetcher);
}
