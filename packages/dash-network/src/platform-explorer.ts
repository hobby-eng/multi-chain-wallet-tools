// Dash Platform Explorer, the index that the Platform history clients and the recovery vault ask:
// its origins, its name, the checks of its answers, and the check of its status that every lookup
// starts with.
import { isoTime } from "@ckd/core/iso-time.js";
import { assertPlatformExplorerNetwork } from "./provider-json.js";
import { createProviderHttp, type FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";
import DASH_ENDPOINTS from "./dash-endpoints.json";

/** The Explorer's origin of each network. */
export const PLATFORM_EXPLORER_ENDPOINTS: Readonly<Record<ViewerNetwork, string>> =
  DASH_ENDPOINTS.platformExplorer;

/** The name a result gives as its source. */
export const PLATFORM_EXPLORER_NAME = "Dash Platform Explorer";

/** The checks of the Explorer's answers, each error naming the Explorer. */
export const PLATFORM_EXPLORER_HTTP = createProviderHttp("Platform Explorer");

/**
 * Whether `value` is a real date in the form the Explorer sends its dates in, ISO 8601 such as
 * `2026-09-01T00:00:00.000Z`. Date.parse alone also reads free text around a date, such as
 * "2024-01-01 (any words | Label: value)", which would then be shown and exported as the date
 * (R64 L-2), and a day that does not exist (review R4-SEC-07).
 */
export function isPlatformExplorerTimestamp(value: unknown): value is string {
  return isoTime(value) !== null;
}

/**
 * The time in milliseconds of an ISO 8601 date as Platform Explorer and DashScan send it; NaN for
 * any other value, free text around a date included. Every date the two indexes give is read here
 * (AUD-037-FUN002).
 */
export function indexDateMs(value: unknown): number {
  return isPlatformExplorerTimestamp(value) ? Date.parse(value) : Number.NaN;
}

/**
 * The Explorer's latest indexed block, read from its status. Refuses an index that is not in step
 * with Dash Platform, or that serves another network.
 */
export async function platformExplorerTip(
  fetcher: FetchLike,
  network: ViewerNetwork,
  signal: AbortSignal | undefined,
): Promise<{ indexedHeight: number; indexedTimeMs: number }> {
  const { object, requiredInteger, fetchJson } = PLATFORM_EXPLORER_HTTP;
  const endpoint = PLATFORM_EXPLORER_ENDPOINTS[network];
  const status = object(await fetchJson(fetcher, `${endpoint}/status`, signal), "index status");
  const indexer = object(status.indexer, "indexer status");
  if (indexer.status !== "synced") {
    throw new Error(
      "Platform Explorer reports that its index is not synchronized with Dash Platform.",
    );
  }
  assertPlatformExplorerNetwork(status.network, network);
  const api = object(status.api, "API status");
  const tip = object(api.block, "latest indexed block");
  const indexedHeight = requiredInteger(tip.height, "latest indexed Platform height");
  const indexedTimeMs = indexDateMs(tip.timestamp);
  if (!Number.isFinite(indexedTimeMs))
    throw new Error("Platform Explorer returned an invalid latest indexed block time.");
  return { indexedHeight, indexedTimeMs };
}
