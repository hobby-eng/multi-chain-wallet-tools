// The modes of the Viewer's page and the options of its batch result list, which the page's view,
// its controllers and the presentation of its fields share.

/**
 * The Dash type a lookup reads: Orchard viewing keys, a Core address, a Core transaction, a
 * masternode by its ProTx hash, a Platform address or an Identity lookup.
 */
export type ViewerMode =
  "shielded" | "core" | "transaction" | "masternode" | "platform" | "identity";
/** The modes of a hash lookup at DashScan: a transaction (txid:) or a masternode (protx:). */
export type CoreHashMode = "transaction" | "masternode";

/** Whether `mode`, a Viewer mode or a Dash lookup type, is a hash lookup's. */
export function isCoreHashMode(mode: string): mode is CoreHashMode {
  return mode === "transaction" || mode === "masternode";
}

/** One value in the single field, or one value a line in the batch field. */
export type ViewerQueryMode = "single" | "batch";
/** The type detected for each value, or the advanced type the person chose. */
export type ViewerDetectionMode = "auto" | "advanced";

/** A batch result or refusal, as the page lists it for the person to pick. */
export interface ViewerBatchResultOption {
  id: string;
  label: string;
  status: "complete" | "failed";
  error?: string;
}
