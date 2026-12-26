import { RECOVERY_SECTION_GROUPS } from "./recovery-section-groups.js";
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import { validateHistory } from "./history.js";
import { encodeCsvCell } from "@ckd/export/csv.js";
import {
  PublicReportFormat,
  type PublicTextReportFormat,
} from "@ckd/export/public-report-format.js";
import type {
  RecoveryExportEnvelope,
  RecoveryExportResult,
  RecoverySectionId,
  RecoveryWalletResult,
} from "./types.js";

/** Text formats admitted by the shared public report boundary. */
export type RecoveryExportFormat = PublicTextReportFormat;

/** A public Discovery text report with a filename and MIME type matching its admitted format. */
export interface RecoveryExportFile {
  filename: string;
  mimeType: "application/json" | "text/csv";
  text: string;
}

function safeTimestamp(date = new Date()): string {
  return date.toISOString().replace(/[:.]/gu, "-");
}

function exportHistory(
  value: NonNullable<RecoveryWalletResult["sections"][number]["findings"][number]["history"]>,
) {
  const history = validateHistory(value);
  const {
    firstReceived: _firstReceived,
    lastReceived: _lastReceived,
    firstSpent: _firstSpent,
    lastSpent: _lastSpent,
    ...summary
  } = history;
  return summary;
}

function exportableResults(results: RecoveryWalletResult[]): RecoveryExportResult[] {
  return results.map((result) => ({
    inputId: result.inputId,
    label: result.label,
    coinId: result.coinId,
    coinLabel: result.coinLabel,
    network: result.network,
    startedAt: result.startedAt,
    completedAt: result.completedAt,
    overview: result.overview,
    warnings: result.warnings,
    sections: result.sections.map((section) => ({
      id: section.id,
      title: section.title,
      description: section.description,
      state: section.state,
      ...(section.balanceAvailable === undefined
        ? {}
        : { balanceAvailable: section.balanceAvailable }),
      scanned: section.scanned.toString(),
      source: section.source,
      proof: section.proof,
      ...(section.warning === undefined ? {} : { warning: section.warning }),
      metrics: section.metrics,
      findings: section.findings.map((finding) => ({
        id: finding.id,
        title: finding.title,
        subtitle: finding.subtitle,
        balanceAtomic: finding.balanceAtomic?.toString() ?? null,
        balanceLabel: finding.balanceLabel,
        ...(finding.balanceUnit === undefined
          ? {}
          : {
              balanceUnit: {
                asset: finding.balanceUnit.asset,
                atomicUnit: finding.balanceUnit.atomicUnit,
                decimals: finding.balanceUnit.decimals,
              },
            }),
        fields: finding.fields,
        ...(finding.history === undefined ? {} : { history: exportHistory(finding.history) }),
      })),
    })),
  }));
}

function csvCell(value: string): string {
  return encodeCsvCell(value);
}

const CSV_FIELD_COLUMNS = [
  ["Scan family", "scan_family", RECOVERY_SECTION_GROUPS.members("core")],
  ["Derivation path", "derivation_path", RECOVERY_SECTION_GROUPS.members("derivable")],
  ["Branch", "branch", RECOVERY_SECTION_GROUPS.members("addressable")],
  ["Address index", "address_index", RECOVERY_SECTION_GROUPS.members("addressable")],
  ["Transactions reported", "transactions_reported", RECOVERY_SECTION_GROUPS.members("history")],
  ["Incoming credit events", "incoming_credit_events", RECOVERY_SECTION_GROUPS.members("credits")],
  ["Outgoing credit events", "outgoing_credit_events", RECOVERY_SECTION_GROUPS.members("credits")],
  ["Lifetime received", "lifetime_received_display", RECOVERY_SECTION_GROUPS.members("history")],
  ["Lifetime sent", "lifetime_sent_display", RECOVERY_SECTION_GROUPS.members("history")],
  ["Lifetime fees spent", "lifetime_fees_spent_dash", ["identity"]],
  ["First seen", "first_seen", RECOVERY_SECTION_GROUPS.members("history")],
  ["Last seen", "last_seen", RECOVERY_SECTION_GROUPS.members("history")],
  ["Public-key hash", "public_key_hash", RECOVERY_SECTION_GROUPS.members("history")],
  ["Pool position", "pool_position", ["shielded"]],
  ["Spent at pool position", "spent_at_pool_position", ["shielded"]],
  ["Direction", "direction", ["shielded"]],
  ["Note value", "note_value_dash", ["shielded"]],
  ["Spend state", "spend_state", ["shielded"]],
] as const;

const CSV_SECTION_METRIC_COLUMNS = [
  ["Spendable balance", "section_spendable_balance_dash", true, ["shielded"]],
  ["Lifetime received", "section_lifetime_received_dash", true, ["shielded"]],
  ["Lifetime sent", "section_lifetime_sent_dash", true, ["shielded"]],
  ["Lifetime self/change", "section_lifetime_self_change_dash", true, ["shielded"]],
  ["Observed received", "section_observed_received_dash", true, ["shielded"]],
  ["Observed sent", "section_observed_sent_dash", true, ["shielded"]],
  ["Observed self/change", "section_observed_self_change_dash", true, ["shielded"]],
  ["Received, may include change", "section_visible_received_dash", true, ["shielded"]],
  ["Sent outputs, may include change", "section_visible_sent_dash", true, ["shielded"]],
  ["Incoming notes", "section_incoming_notes", false, ["shielded"]],
  ["Outgoing notes", "section_outgoing_notes", false, ["shielded"]],
  ["Self/change notes", "section_self_change_notes", false, ["shielded"]],
  ["Spendable notes", "section_spendable_notes", false, ["shielded"]],
  ["Spent notes", "section_spent_notes", false, ["shielded"]],
  ["Notes with memo", "section_notes_with_memo", false, ["shielded"]],
  ["Recovered notes", "section_recovered_notes", false, ["shielded"]],
  ["First activity pool position", "section_first_activity_pool_position", false, ["shielded"]],
  ["Last activity pool position", "section_last_activity_pool_position", false, ["shielded"]],
] as const;

function appliesToIncludedSection(
  sectionIds: readonly RecoverySectionId[],
  included: ReadonlySet<RecoverySectionId>,
): boolean {
  return sectionIds.some((sectionId) => included.has(sectionId));
}

/** The section metric of a token's total, such as "USDC located". */
const TOKEN_TOTAL = /^\S+ located$/u;

type FindingFields = RecoveryWalletResult["sections"][number]["findings"][number]["fields"];

/**
 * The field that fills the CSV column `label`: the field of that label, or for the path and the
 * hash columns the first field of a matching label. A finding's further paths (a Dash branch's
 * descriptor path, an address's alternate path) stay in the metadata column with their labels.
 */
function columnField(fields: FindingFields, label: string): FindingFields[number] | undefined {
  if (label === "Derivation path")
    return fields.find((field) => /derivation path$/iu.test(field.label));
  if (label === "Public-key hash")
    return fields.find((field) => /public-key hash$/iu.test(field.label));
  return fields.find((field) => field.label === label);
}

/**
 * What no CSV column holds, as the metadata column writes it: a finding's further fields, and the
 * total of each token of its section, in which an account that two rows show counts once
 * (AUD-047-API003).
 */
function metadataText(
  fields: FindingFields,
  metrics: RecoveryWalletResult["sections"][number]["metrics"],
): string {
  const columns = new Set(CSV_FIELD_COLUMNS.map(([label]) => columnField(fields, label)));
  return [
    ...fields.filter((field) => !columns.has(field)),
    ...metrics
      .filter(({ label }) => TOKEN_TOTAL.test(label))
      .map(({ label, value }) => ({ label: `${label} in this section`, value })),
  ]
    .map(({ label, value }) => `${label}: ${value}`)
    .join(" | ");
}

function numericDash(value: string): string {
  return /^(\d+(?:\.\d+)?) DASH(?:\b|$)/u.exec(value)?.[1] ?? "";
}

function findingBalanceDisplay(
  finding: RecoveryWalletResult["sections"][number]["findings"][number],
): string {
  if (finding.balanceAtomic != null && finding.balanceUnit !== undefined) {
    return AtomicAmount.format(finding.balanceAtomic, finding.balanceUnit.decimals);
  }
  return numericDash(finding.balanceLabel);
}

function csvFieldValue(fields: FindingFields, label: string): string {
  const value = columnField(fields, label)?.value ?? "";
  return label === "Lifetime received" ||
    label === "Lifetime sent" ||
    label === "Lifetime fees spent" ||
    label === "Note value"
    ? numericDash(value)
    : value;
}

function sectionMetricValue(
  metrics: RecoveryWalletResult["sections"][number]["metrics"],
  label: string,
  numeric: boolean,
): string {
  const value = metrics.find((metric) => metric.label === label)?.value ?? "";
  return numeric ? numericDash(value) : value;
}

const HISTORY_COLUMNS = [
  ["status", "history_status"],
  ["source", "history_source"],
  ["scope", "history_scope"],
  ["note", "history_note"],
  ["asset", "history_asset"],
  ["atomicUnit", "history_atomic_unit"],
  ["decimals", "history_decimals"],
  ["totalReceivedAtomic", "total_received_atomic"],
  ["totalSentAtomic", "total_sent_atomic"],
  ["totalFeesAtomic", "total_fees_atomic"],
  ["firstSeen", "history_first_seen_utc"],
  ["lastSeen", "history_last_seen_utc"],
  ["transactionCount", "history_transaction_count"],
  ["pendingTransactionCount", "pending_transaction_count"],
] as const;
const HISTORY_AMOUNT_COLUMNS = [
  ["totalReceivedAtomic", "total_received"],
  ["totalSentAtomic", "total_sent"],
  ["totalFeesAtomic", "total_fees"],
] as const;

function toCsv(results: RecoveryWalletResult[]): string {
  const includedSections = new Set<RecoverySectionId>(
    results.flatMap((result) =>
      result.sections.filter((section) => section.state !== "skipped").map((section) => section.id),
    ),
  );
  const fieldColumns = CSV_FIELD_COLUMNS.filter(([, , sectionIds]) =>
    appliesToIncludedSection(sectionIds, includedSections),
  );
  const sectionMetricColumns = CSV_SECTION_METRIC_COLUMNS.filter(([, , , sectionIds]) =>
    appliesToIncludedSection(sectionIds, includedSections),
  );
  const header = [
    "wallet_label",
    "coin",
    "network",
    "section",
    "section_state",
    "resource",
    "description",
    "balance_atomic",
    "balance_asset",
    "balance_atomic_unit",
    "balance_decimals",
    "balance_display",
    ...HISTORY_COLUMNS.map(([, column]) => column),
    ...HISTORY_AMOUNT_COLUMNS.map(([, column]) => column),
    ...fieldColumns.map(([, column]) => column),
    ...sectionMetricColumns.map(([, column]) => column),
    "metadata",
    "warnings",
    "proof",
  ];
  const csvRow = (cells: readonly string[]): string => cells.map(csvCell).join(",");
  const rows = [csvRow(header)];
  for (const result of results) {
    for (const section of result.sections) {
      // Every row of a section ends with the same notes: the warnings and the proof.
      const notes = [
        [...result.warnings, ...(section.warning ? [section.warning] : [])].join(" | "),
        section.proof,
      ];
      if (section.findings.length === 0) {
        rows.push(
          csvRow([
            result.label,
            result.coinLabel,
            result.network,
            section.title,
            section.state,
            "",
            section.description,
            "",
            "",
            "",
            "",
            "",
            ...HISTORY_COLUMNS.map(() => ""),
            ...HISTORY_AMOUNT_COLUMNS.map(() => ""),
            ...fieldColumns.map(() => ""),
            ...sectionMetricColumns.map(([label, , numeric]) =>
              sectionMetricValue(section.metrics, label, numeric),
            ),
            metadataText([], section.metrics),
            ...notes,
          ]),
        );
        continue;
      }
      for (const finding of section.findings) {
        const metadata = metadataText(finding.fields, section.metrics);
        rows.push(
          csvRow([
            result.label,
            result.coinLabel,
            result.network,
            section.title,
            section.state,
            finding.title,
            finding.subtitle,
            finding.balanceAtomic?.toString() ?? "",
            finding.balanceUnit?.asset ?? "",
            finding.balanceUnit?.atomicUnit ?? "",
            String(finding.balanceUnit?.decimals ?? ""),
            findingBalanceDisplay(finding),
            ...HISTORY_COLUMNS.map(([key]) => String(finding.history?.[key] ?? "")),
            ...HISTORY_AMOUNT_COLUMNS.map(([key]) => {
              const history = finding.history;
              if (history === undefined) return "";
              const amount = history[key];
              return amount === null ? "" : AtomicAmount.format(BigInt(amount), history.decimals);
            }),
            ...fieldColumns.map(([label]) =>
              label === "First seen" && finding.history
                ? (finding.history.firstSeen ?? "")
                : label === "Last seen" && finding.history
                  ? (finding.history.lastSeen ?? "")
                  : csvFieldValue(finding.fields, label),
            ),
            ...sectionMetricColumns.map(([label, , numeric]) =>
              sectionMetricValue(section.metrics, label, numeric),
            ),
            metadata,
            ...notes,
          ]),
        );
      }
    }
  }
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}

/** Refuses a report with no completed input results. */
export class RecoveryExportError extends Error {
  readonly code = "recovery.export.empty";
  constructor() {
    super("Run a recovery scan before exporting.");
    this.name = "RecoveryExportError";
  }
}

/** Projects public Discovery results into an admitted text report format. */
export class RecoveryExport {
  /** Serializes a nonempty result list; invalid formats fail before reading any report fields. */
  static create(
    results: RecoveryWalletResult[],
    format: RecoveryExportFormat,
    date = new Date(),
  ): RecoveryExportFile {
    PublicReportFormat.text(format);
    if (results.length === 0) throw new RecoveryExportError();
    const suffix = safeTimestamp(date);
    if (format === "json") {
      const envelope: RecoveryExportEnvelope = {
        format: "wallet-discovery-report",
        version: 1,
        createdAt: date.toISOString(),
        containsSecrets: false,
        safetyNotice:
          "No mnemonic, BIP39 passphrase, seed, private key, spending key, or viewing key is included.",
        results: exportableResults(results),
      };
      return {
        filename: `wallet-discovery-report-${suffix}.json`,
        mimeType: "application/json",
        text: `${JSON.stringify(envelope, null, 2)}\n`,
      };
    }
    return {
      filename: `wallet-discovery-report-${suffix}.csv`,
      mimeType: "text/csv",
      text: toCsv(results),
    };
  }
}

/** Compatibility entry point for public Discovery reports. */
export function createRecoveryExport(
  results: RecoveryWalletResult[],
  format: RecoveryExportFormat,
  date = new Date(),
): RecoveryExportFile {
  return RecoveryExport.create(results, format, date);
}
