// The results of the last query on the Viewer's page: the result panel, the batch's list of results
// and the diagnostics beside them. Every lookup of the page, Dash's and the other coins', retires
// them together, so that no part of one query's outcome stays beside the next one's.
import { requireIdElement } from "@ckd/ui/dom.js";

/** The page's results of its last query, which go together with that query. */
export class ResultPanel {
  readonly #results: HTMLElement;
  readonly #batchList: HTMLElement;
  readonly #summary: HTMLElement;
  readonly #activity: HTMLElement;
  readonly #resetDiagnostics: () => void;

  /** `resetDiagnostics` puts the diagnostics panel (diagnostics-panel.ts) back to Idle. */
  constructor(document: Document, resetDiagnostics: () => void) {
    const element = (id: string): HTMLElement =>
      requireIdElement(document, id, "Activity Viewer template");
    this.#results = element("viewer-results");
    this.#batchList = element("viewer-batch-results");
    this.#summary = element("viewer-summary");
    this.#activity = element("viewer-activity");
    this.#resetDiagnostics = resetDiagnostics;
  }

  /**
   * Hides the results and empties them, the batch's list and its selection included, and puts the
   * diagnostics back to Idle.
   */
  clear(): void {
    this.#results.hidden = true;
    this.#batchList.hidden = true;
    for (const element of [this.#batchList, this.#summary, this.#activity])
      element.replaceChildren();
    this.#resetDiagnostics();
  }
}
