// The column model of the Viewer's CSV and XLSX records: the fixed header, one record's fields and
// the metadata cell, shared by every lookup type's rows.
import type { CsvValue } from "@ckd/export/csv.js";
import { formatDashCredits, formatDashDuffs } from "@ckd/core/dash-units.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import type { ViewerBatchExportState } from "./export-model.js";
import { VIEWER_EXPORT_SCHEMA_VERSION } from "./export-common.js";

/** An ISO 8601 date of a time in milliseconds, or empty where none is known. */
export function timestamp(value: number | bigint | null): string {
  if (value === null) return "";
  const numeric = typeof value === "bigint" ? Number(value) : value;
  return Number.isFinite(numeric) && numeric > 0 ? new Date(numeric).toISOString() : "";
}

/** The direction of a net amount for the queried resource; an unknown or zero amount is related. */
export function directionFromNet(value: bigint | null): string {
  if (value === null || value === 0n) return "related";
  return value > 0n ? "received" : "sent";
}

/** Column order shared by CSV serialization and XLSX detail projections. */
export const CSV_HEADER: CsvValue[] = [
  "schema_version",
  "generated_at",
  "mode",
  "network",
  "query_label",
  "resource_id",
  "resource_name",
  "record_type",
  "record_id",
  "source",
  "timestamp",
  "status",
  "type",
  "subtype",
  "direction",
  "amount_atomic",
  "amount_unit",
  "amount_dash",
  "transaction_hash",
  "block_height",
  "public_key_hash",
  "public_key",
  "metadata",
];

export interface CsvRecord {
  queryLabel: string;
  resourceId?: CsvValue;
  resourceName?: CsvValue;
  recordType: string;
  recordId?: CsvValue;
  source?: CsvValue;
  timestamp?: CsvValue;
  status?: CsvValue;
  type?: CsvValue;
  subtype?: CsvValue;
  direction?: CsvValue;
  amountAtomic?: bigint | null;
  amountUnit?: "credits" | "duffs";
  transactionHash?: CsvValue;
  blockHeight?: CsvValue;
  publicKeyHash?: CsvValue;
  publicKey?: CsvValue;
  metadata?: CsvValue;
}

/**
 * A metadata value with a backslash before each `\`, `|` and `=`, the characters that separate
 * pairs and labels: text another party chose (an Orchard memo, a provider's message) then stays
 * inside its own value and cannot add a pair (0.1.5 Viewer review L-1).
 */
function metadataValue(value: string): string {
  return value.replace(/[\\|=]/gu, (character) => `\\${character}`);
}

export function metadata(
  entries: ReadonlyArray<readonly [string, CsvValue | readonly string[] | undefined]>,
): string {
  return entries
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(
      ([label, value]) =>
        `${label}=${Array.isArray(value) ? value.map(metadataValue).join("; ") : metadataValue(String(value))}`,
    )
    .join(" | ");
}

function amountDash(value: bigint | null | undefined, unit: CsvRecord["amountUnit"]): string {
  if (value === null || value === undefined || unit === undefined) return "";
  const formatted =
    unit === "duffs" ? formatDashDuffs(value, true) : formatDashCredits(value, true);
  return formatted.replace(/ DASH$/u, "");
}

export function csvRecord(
  mode: ViewerBatchExportState["mode"],
  network: ViewerNetwork,
  generatedAt: string,
  record: CsvRecord,
): CsvValue[] {
  return [
    String(VIEWER_EXPORT_SCHEMA_VERSION),
    generatedAt,
    mode,
    network,
    record.queryLabel,
    record.resourceId ?? null,
    record.resourceName ?? null,
    record.recordType,
    record.recordId ?? null,
    record.source ?? null,
    record.timestamp ?? null,
    record.status ?? null,
    record.type ?? null,
    record.subtype ?? null,
    record.direction ?? null,
    record.amountAtomic ?? null,
    record.amountUnit ?? null,
    amountDash(record.amountAtomic, record.amountUnit),
    record.transactionHash ?? null,
    record.blockHeight ?? null,
    record.publicKeyHash ?? null,
    record.publicKey ?? null,
    record.metadata ?? null,
  ];
}
