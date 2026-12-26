// A section whose scan ended before its last address, because of Cancel or a request that failed:
// what it had checked until then stays in the report, marked as a part (AUD-047-API001).
import { describeUnknownError, isAbortError } from "@ckd/core/error-handling.js";
import type { RecoverySection } from "./types.js";

/** Why a scan ended early. */
export interface ScanStop {
  readonly cause: unknown;
}

/**
 * Runs `scan` and returns what stopped it, if anything did. A scan stopped before `checked` counts
 * its first address has nothing to report, so its cause is thrown on.
 */
export async function runUntilStopped(
  scan: () => Promise<void>,
  checked: () => number,
): Promise<ScanStop | undefined> {
  try {
    await scan();
    return undefined;
  } catch (cause) {
    if (checked() === 0) throw cause;
    return { cause };
  }
}

/**
 * `section` as a scan that `stop` ended leaves it: its findings and counts stay, its balances (the
 * metrics with a tone) are named as observed so far, and no total rests on it.
 */
export function stoppedSection(
  section: RecoverySection,
  stop: ScanStop | undefined,
): RecoverySection {
  if (stop === undefined) return section;
  const cancelled = isAbortError(stop.cause);
  const reason = cancelled ? "This query was cancelled." : describeUnknownError(stop.cause);
  return {
    ...section,
    state: cancelled ? "partial" : "failed",
    balanceAvailable: false,
    metrics: [
      { label: "Status", value: cancelled ? "Cancelled" : "Stopped", tone: "warning" },
      ...section.metrics.map((metric) =>
        metric.tone === undefined
          ? metric
          : { ...metric, value: `${metric.value} · observed so far` },
      ),
    ],
    warning: [
      `${reason} Only what was checked before it stopped is listed; the rest and the total are unknown.`,
      section.warning,
    ]
      .filter(Boolean)
      .join(" "),
  };
}
