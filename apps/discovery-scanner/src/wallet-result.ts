// The parts every coin's wallet result is made of, so that each adapter states only what is its own.
import { groupedAmount } from "@ckd/export/amount-text.js";
import type {
  RecoveryAmountUnit,
  RecoveryCoinAdapter,
  RecoveryFinding,
  RecoveryMetric,
  RecoveryNetwork,
  RecoverySectionId,
  RecoveryWalletResult,
} from "./types.js";

/** An amount in a native asset's atomic units, written in whole units with its ticker. */
export function amountFormatter(unit: { readonly asset: string; readonly decimals: number }) {
  return (atomic: bigint): string => `${groupedAmount(atomic, unit.decimals)} ${unit.asset}`;
}

const LOCATED_VALUE = "Total located value";

/** The total of a scan that left a balance unread. */
export const INCOMPLETE_TOTAL = "Unavailable · incomplete balance coverage";

/** The overview line of the value a scan located. */
export function locatedValueMetric(
  balance: bigint,
  format: (amount: bigint) => string,
): RecoveryMetric {
  return {
    label: LOCATED_VALUE,
    value: format(balance),
    tone: balance > 0n ? "positive" : "neutral",
  };
}

/** The overview line of the funded addresses, or of whatever else holds the funds. */
export function fundedMetric(count: number, label = "Funded addresses"): RecoveryMetric {
  return { label, value: String(count), tone: count > 0 ? "positive" : "neutral" };
}

/** The warning of a watch-only result: a balance is spendable only once a wallet confirms it. */
export function verifyFundsWarning(coinLabel: string): string {
  return `Independently verify every funded address in a standard ${coinLabel} wallet before treating a balance as spendable.`;
}

/** What a wallet's scan needs of its coin: its name, and the units of its balances. */
type ScannedCoin = Pick<RecoveryCoinAdapter, "id" | "label" | "amountUnit">;

/**
 * The unit of `finding`'s balance in a section `section` of `coin`: the unit the scan stated, or
 * else the coin's unit of the section; undefined for a coin that states none.
 */
export function findingUnit(
  finding: Pick<RecoveryFinding, "balanceUnit">,
  coin: Pick<RecoveryCoinAdapter, "amountUnit">,
  section: RecoverySectionId,
): RecoveryAmountUnit | undefined {
  return finding.balanceUnit ?? coin.amountUnit?.(section);
}

/** One wallet's scan, from its start: the result it ends with carries both times. */
export class WalletScan {
  readonly #input: { readonly id: string; readonly label: string };
  readonly #coin: ScannedCoin;
  readonly #network: RecoveryNetwork;
  readonly #startedAt = new Date().toISOString();

  constructor(
    input: { readonly id: string; readonly label: string },
    coin: ScannedCoin,
    network: RecoveryNetwork,
  ) {
    this.#input = input;
    this.#coin = coin;
    this.#network = network;
  }

  /**
   * The result of the scan, completed now. Each finding takes the unit of its balance here, before
   * any history is read, so that the unit stays when its history is cancelled or fails
   * (AUD-042-API003).
   */
  result(
    parts: Pick<RecoveryWalletResult, "overview" | "sections" | "warnings">,
  ): RecoveryWalletResult {
    for (const section of parts.sections)
      for (const finding of section.findings) {
        const unit = findingUnit(finding, this.#coin, section.id);
        if (unit !== undefined) finding.balanceUnit = unit;
      }
    // What a stopped section observed is no total of the wallet (AUD-047-API001).
    const unread = parts.sections.some(
      ({ state, balanceAvailable }) => state !== "complete" && balanceAvailable === false,
    );
    return {
      inputId: this.#input.id,
      label: this.#input.label,
      coinId: this.#coin.id,
      coinLabel: this.#coin.label,
      network: this.#network,
      startedAt: this.#startedAt,
      completedAt: new Date().toISOString(),
      ...parts,
      overview: parts.overview.map((metric) =>
        unread && metric.label === LOCATED_VALUE
          ? { label: LOCATED_VALUE, value: INCOMPLETE_TOTAL, tone: "neutral" }
          : metric,
      ),
    };
  }
}

/** What a scan stopped by Cancel says: what it found stays, what it did not finish is unknown. */
export const CANCELLED_SCAN =
  "Scan cancelled. Available reports remain exportable; unfinished checks and history are unknown.";

/** The warning of a report with a section that was not checked to its end. */
export const INCOMPLETE_SCAN =
  "Scan incomplete: some sections were not fully checked; see section warnings.";

/** Whether a wallet's scan left a section failed or partial, so that its report is not complete. */
export function resultIncomplete(result: Pick<RecoveryWalletResult, "sections">): boolean {
  return result.sections.some(({ state }) => state === "failed" || state === "partial");
}

/** Whether a wallet's scan ended before all it was asked for, its history included. */
export function resultUnfinished(
  result: Pick<RecoveryWalletResult, "sections" | "warnings">,
): boolean {
  return resultIncomplete(result) || result.warnings.includes(CANCELLED_SCAN);
}

/** What a report says of itself: its balances, and apart from them its history (AUD-047-UI006). */
export function resultState(result: Pick<RecoveryWalletResult, "sections" | "warnings">): {
  readonly label: string;
  readonly complete: boolean;
} {
  if (resultIncomplete(result)) return { label: "Completed with warnings", complete: false };
  if (result.warnings.includes(CANCELLED_SCAN))
    return { label: "Balances complete · history stopped", complete: false };
  const unread = result.sections.some(({ findings }) =>
    findings.some(({ history }) => history?.status === "unavailable"),
  );
  return unread
    ? { label: "Balances complete · history unavailable", complete: false }
    : { label: "Scan complete", complete: true };
}

/** The report of a coin check of `input` that gave none; `message` says why. */
export function failedReport(
  input: { readonly id: string; readonly label: string },
  { network }: { readonly network: RecoveryNetwork },
  coinId: string,
  coinLabel: string,
  message: string,
): RecoveryWalletResult {
  const now = new Date().toISOString();
  return {
    inputId: input.id,
    label: input.label,
    coinId,
    coinLabel,
    network,
    startedAt: now,
    completedAt: now,
    overview: [],
    warnings: [message],
    sections: [
      {
        id: "core",
        title: "Check incomplete",
        description: message,
        state: "failed",
        balanceAvailable: false,
        metrics: [],
        findings: [],
        scanned: 0,
        source: "Not established",
        proof: "Not established",
        warning: message,
      },
    ],
  };
}
