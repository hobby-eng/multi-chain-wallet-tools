// The provider lookups of a public-key scan: counted from the branches its keys derive, for the
// estimate line, the warning above the large-scan limit and the check at the start (AUD-047-UI010).
import {
  assertEstimateConfirmed,
  seedLookupEstimate,
  type LookupEstimate,
} from "./scan-estimate.js";
import type {
  DetectedWatchOnlyMaterial,
  RecoveryCoinAdapter,
  RecoveryNetwork,
  RecoveryWatchOnlyScanConfig,
} from "./types.js";
import type { RecoveryInputSnapshot } from "./view.js";

/** One coin scan of a public key, on the network its form names or else on the selected one. */
interface EstimatedTarget {
  readonly adapter: Pick<RecoveryCoinAdapter, "id" | "minimumWatchOnlyLookups">;
  readonly input: DetectedWatchOnlyMaterial;
  readonly network?: RecoveryNetwork;
}

type EstimateConfig = Pick<RecoveryWatchOnlyScanConfig, "network" | "minimumCount">;

function targetLookups({ adapter, input, network }: EstimatedTarget, config: EstimateConfig) {
  // A new coin adapter must state its lookups, or the estimate would silently drop it.
  if (adapter.minimumWatchOnlyLookups === undefined)
    throw new Error(`No public-key lookup estimate for coin ${adapter.id}.`);
  try {
    return adapter.minimumWatchOnlyLookups(input, {
      network: network ?? config.network,
      minimumCount: config.minimumCount,
    });
  } catch {
    // The scan refuses such a key, of another network say, before it asks any provider.
    return 0;
  }
}

/** The minimum lookups and time of a scan of `targets`, before post-use gaps extend a branch. */
export function watchOnlyLookupEstimate(
  targets: readonly EstimatedTarget[],
  config: EstimateConfig,
  requestConcurrency: string,
): LookupEstimate {
  const lookups = targets.reduce((sum, target) => sum + targetLookups(target, config), 0);
  return seedLookupEstimate(1, lookups, requestConcurrency);
}

/** Refuses a public-key scan above the large-scan limit unless the person confirmed the warning. */
export function assertLargeWatchOnlyScanConfirmed(
  snapshot: Pick<RecoveryInputSnapshot, "requestConcurrency" | "largeScanConfirmed">,
  config: EstimateConfig,
  targets: readonly EstimatedTarget[],
): void {
  assertEstimateConfirmed(
    watchOnlyLookupEstimate(targets, config, snapshot.requestConcurrency),
    snapshot.largeScanConfirmed,
  );
}
