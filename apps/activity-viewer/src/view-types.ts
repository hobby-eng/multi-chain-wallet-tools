// The modes of the Viewer's page and the options of its batch result list, which the page's view,
// its controllers and the presentation of its fields share.

/** The Dash type a lookup reads: Orchard viewing keys, or a Core, Platform or Identity lookup. */
export type ViewerMode = "shielded" | "core" | "platform" | "identity";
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
