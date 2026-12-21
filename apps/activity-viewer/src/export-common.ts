import { batchInputNumber } from "./batch.js";
import type {
  ViewerBatchExportError,
  ViewerBatchExportState,
  ViewerExportState,
} from "./export-model.js";

/** Version 3 removes unsupported Core confirmation accounting and provisional spend claims. */
export const VIEWER_EXPORT_SCHEMA_VERSION = 3;

export function exactJson(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

export function fileStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/gu, "")
    .replace(/\.\d{3}Z$/u, "Z");
}

export function isBatchExportState(state: ViewerExportState): state is ViewerBatchExportState {
  return "batch" in state && state.batch;
}

/**
 * A batch's failure as the exports hold it: a failed public lookup named by the whole value it was
 * validated as; a line that never crossed as one, Orchard input and undetected input by the number
 * of the line, without its text (AUD-042-API005).
 */
export function exportError(
  error: ViewerBatchExportError,
  fallbackMode?: ViewerBatchExportState["mode"],
): ViewerBatchExportError {
  const mode = error.mode ?? (fallbackMode === "mixed" ? undefined : fallbackMode);
  const ordinal = batchInputNumber(error.id);
  const number = Number.isFinite(ordinal) ? ordinal : "?";
  if (mode === undefined) {
    return {
      id: error.id,
      label: `${number} · AUTO · invalid input`,
      message: "Automatic input detection failed. Raw input is omitted from exports.",
    };
  }
  if (mode === "shielded")
    return {
      id: error.id,
      label: `${number} · ORCHARD · viewing key`,
      message: "Orchard lookup failed. Viewing-key input is omitted from exports.",
      mode,
    };
  return {
    id: error.id,
    label: error.query ?? `${number} · ${mode.toUpperCase()} · invalid input`,
    message: error.message,
    mode,
  };
}
