import type {
  RecoveryField,
  RecoveryMetric,
  RecoveryNetwork,
  RecoverySection,
  RecoverySectionId,
} from "../../types.js";
import { requireRecord } from "@ckd/core/records.js";
import { describeUnknownError } from "@ckd/core/error-handling.js";
import { isPlatformExplorerTimestamp } from "@ckd/dash-network/platform-explorer.js";
import type { RecoveryNetworkGateway } from "../../network-gateway.js";

import { exactSafeInteger, exactUnsigned } from "@ckd/core/numeric-limits.js";
export { exactSafeInteger, exactUnsigned };
export {
  formatDashCredits as formatDashFromCredits,
  formatDashDuffs as formatDashFromDuffs,
} from "@ckd/core/dash-units.js";
export {
  ADDRESS_DISCOVERY_GAP,
  extendAddressTarget,
  AddressGapTracker,
} from "../../address-gap.js";
import type { AddressGapTracker } from "../../address-gap.js";
import { formatDashCredits } from "@ckd/core/dash-units.js";

/**
 * The state of a Dash Platform address section, by seed or by public key, and its first counts:
 * partial once the end of the index space cut a post-use gap short (AUD-035-FUN006), then the
 * balance proved and the funded addresses.
 */
export function platformSectionCounts(
  gap: AddressGapTracker,
  totalBalance: bigint,
  fundedCount: number,
): Pick<RecoverySection, "state"> & { readonly metrics: RecoveryMetric[] } {
  return {
    state: gap.state,
    metrics: [
      {
        label: "Address balance",
        value: formatDashCredits(totalBalance),
        tone: totalBalance > 0n ? "positive" : "neutral",
      },
      { label: "Funded addresses", value: String(fundedCount) },
    ],
  };
}

export function object(value: unknown, context: string): Record<string, unknown> {
  return requireRecord(value, `${context} returned malformed data.`);
}

/**
 * Shared DashScan Core address batch/history plumbing. Both the standard
 * BIP44 scanner and the optional Dash Mobile CoinJoin · DIP9 scanner query the exact same
 * `/addresses/info` and `/address/:address` DashScan operations for locally
 * derived P2PKH addresses; only the derivation path differs. Reusing these
 * validators avoids a second, independently-risky parse of network responses.
 */
export interface DashScanAddressInfo {
  balance: bigint;
  txCount: number;
}

export interface DashScanHistorySummary {
  txCount: number;
  received: bigint;
  sent: bigint;
  firstSeen: string | null;
  lastSeen: string | null;
}

/**
 * A date an index may leave out: null when absent, and refused unless in the indexes' ISO 8601
 * form, as the Network Worker refuses it: Date.parse also reads free text around a date, such as
 * "2024-01-01 (any words | Label: value)", which would then be shown and exported as the date
 * (R64 L-2; DashScan's first-seen and last-seen dates: R65 L-2).
 */
export function optionalIndexTimestamp(
  value: unknown,
  source: string,
  label: string,
): string | null {
  if (value === null || value === undefined) return null;
  if (!isPlatformExplorerTimestamp(value))
    throw new Error(`${source} returned an invalid ${label}.`);
  return value;
}

export function validateDashScanAddressHistory(
  value: unknown,
  expectedAddress: string,
): DashScanHistorySummary {
  const history = object(value, "DashScan address history summary");
  if (history.address !== expectedAddress)
    throw new Error("DashScan address history did not match the requested address.");
  return {
    txCount: exactSafeInteger(history.txCount, "DashScan address history transaction count"),
    received: exactUnsigned(history.received, "DashScan lifetime received amount"),
    sent: exactUnsigned(history.sent, "DashScan lifetime sent amount"),
    firstSeen: optionalIndexTimestamp(
      history.firstSeenBlockTimestamp,
      "DashScan address history",
      "first-seen timestamp",
    ),
    lastSeen: optionalIndexTimestamp(
      history.lastSeenBlockTimestamp,
      "DashScan address history",
      "last-seen timestamp",
    ),
  };
}

export function validateDashScanAddressBatch(
  value: unknown,
  expectedAddresses: readonly string[],
): DashScanAddressInfo[] {
  if (!Array.isArray(value) || value.length !== expectedAddresses.length) {
    throw new Error("DashScan address batch did not preserve the requested result count.");
  }
  return value.map((item, index) => {
    const info = object(item, "DashScan address batch");
    if (info.address !== expectedAddresses[index]) {
      throw new Error("DashScan address batch did not preserve the locally derived address order.");
    }
    return {
      balance: exactUnsigned(info.balance, "DashScan address balance"),
      txCount: exactSafeInteger(info.txCount, "DashScan address transaction count"),
    };
  });
}

export async function fetchDashScanIndexedHeight(
  gateway: RecoveryNetworkGateway,
  network: RecoveryNetwork,
  signal: AbortSignal,
): Promise<number> {
  const status = object(
    await gateway.runPublic(
      { network },
      "core.status",
      () => gateway.networkApi.coreStatus(network, signal),
      signal,
    ),
    "DashScan status",
  );
  if (status.status !== "ok")
    throw new Error("DashScan reports that its index is not synchronized.");

  const tipPage = object(
    await gateway.runPublic(
      { network },
      "core.tip",
      () => gateway.networkApi.coreTip(network, signal),
      signal,
    ),
    "DashScan block page",
  );
  const tipItems = Array.isArray(tipPage.resultSet) ? tipPage.resultSet : [];
  if (tipItems.length !== 1) throw new Error("DashScan did not return exactly one indexed tip.");
  const tip = object(tipItems[0], "DashScan indexed tip");
  return exactSafeInteger(tip.height, "DashScan indexed height");
}

/** A stopped section keeps failed work and a person's cancellation distinct from an empty result. */
export class StoppedScanSection {
  readonly #id: RecoverySectionId;
  readonly #title: string;
  readonly #description: string;
  constructor(id: RecoverySectionId, title: string, description: string) {
    this.#id = id;
    this.#title = title;
    this.#description = description;
  }

  #result(state: "failed" | "partial", status: string, warning: string): RecoverySection {
    const metrics: RecoveryMetric[] = [{ label: "Status", value: status, tone: "warning" }];
    return {
      id: this.#id,
      title: this.#title,
      description: this.#description,
      state,
      metrics,
      findings: [],
      scanned: 0,
      source: "Unavailable",
      proof: "Not completed",
      warning,
    };
  }

  /** A refused operation is recorded as failed, with the existing safe diagnostic projection. */
  failed(cause: unknown): RecoverySection {
    return this.#result("failed", "Stopped", describeUnknownError(cause));
  }

  /** Cancellation returns a visibly partial outcome; it never supplies a zero-balance conclusion. */
  cancelled(): RecoverySection {
    return this.#result("partial", "Cancelled", "This query was cancelled; its result is unknown.");
  }
}

/** Compatibility entry for callers that record an operational section failure. */
export function failedSection(
  id: RecoverySectionId,
  title: string,
  description: string,
  cause: unknown,
): RecoverySection {
  return new StoppedScanSection(id, title, description).failed(cause);
}

/** The first-seen and last-seen fields of a finding's history, each only when the index knows it. */
export function seenFields(history: {
  readonly firstSeen: string | null;
  readonly lastSeen: string | null;
}): RecoveryField[] {
  return [
    ...(history.firstSeen === null ? [] : [{ label: "First seen", value: history.firstSeen }]),
    ...(history.lastSeen === null ? [] : [{ label: "Last seen", value: history.lastSeen }]),
  ];
}
