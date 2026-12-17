// DashScan, the Core-chain index that the Viewer's Core lookups ask: its origins, the check of its
// synchronization that every lookup starts with, and its latest indexed block.
import { indexDateMs } from "./platform-explorer.js";
import { createProviderHttp, type FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";
import DASH_ENDPOINTS from "./dash-endpoints.json";

/** The DashScan origin of each network, which every Core-chain lookup of the tools asks. */
export const DASHSCAN_ENDPOINTS: Readonly<Record<ViewerNetwork, string>> = DASH_ENDPOINTS.dashScan;

/** The name a result gives as its source. */
export const DASHSCAN_NAME = "DashScan";

/** The checks of DashScan's answers, each error naming DashScan. */
export const DASHSCAN_HTTP = createProviderHttp(DASHSCAN_NAME);

/** DashScan's latest indexed block. */
export interface DashScanTip {
  readonly indexedHeight: number;
  readonly indexedTimeMs: number;
}

/**
 * Refuses an index that reports itself out of step with Dash Core, before any lookup value is
 * sent: one request.
 */
export async function requireDashScanSynchronized(
  fetcher: FetchLike,
  network: ViewerNetwork,
  signal: AbortSignal | undefined,
): Promise<void> {
  const { object, fetchJson } = DASHSCAN_HTTP;
  const status = object(
    await fetchJson(fetcher, `${DASHSCAN_ENDPOINTS[network]}/status`, signal),
    "index status",
  );
  if (status.status !== "ok")
    throw new Error("DashScan reports that its index is not synchronized with Dash Core.");
}

/** DashScan's latest indexed block, read in one request; a page without exactly one is refused. */
export async function readDashScanTip(
  fetcher: FetchLike,
  network: ViewerNetwork,
  signal: AbortSignal | undefined,
): Promise<DashScanTip> {
  const { object, requiredInteger, fetchJson } = DASHSCAN_HTTP;
  const tipPage = object(
    await fetchJson(
      fetcher,
      `${DASHSCAN_ENDPOINTS[network]}/blocks?page=1&limit=1&order=desc`,
      signal,
    ),
    "latest-block page",
  );
  const tipItems = Array.isArray(tipPage.resultSet) ? tipPage.resultSet : [];
  if (tipItems.length !== 1) throw new Error("DashScan did not return its latest indexed block.");
  const tip = object(tipItems[0], "latest indexed block");
  const indexedHeight = requiredInteger(tip.height, "latest indexed block height");
  const indexedTimeMs = indexDateMs(tip.timestamp);
  if (!Number.isFinite(indexedTimeMs))
    throw new Error("DashScan returned an invalid latest indexed block time.");
  return { indexedHeight, indexedTimeMs };
}
