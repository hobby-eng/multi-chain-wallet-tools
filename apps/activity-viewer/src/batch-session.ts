// What the Viewer's batch runs share (batch-controller.ts): the batch's results and refusals, its
// abort controller and progress, and the connections and query options of its public lookups.
import { describeUnknownError } from "@ckd/core/error-handling.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import { assertBatchSize, batchInputNumber, byInputLine, type ViewerBatchInput } from "./batch.js";
import type { BoundaryPreparation } from "./orchard-boundary-client.js";
import type { OrchardRefusal } from "./orchard-boundary-protocol.js";
import type { ActivityViewerDependencies } from "./dependencies.js";
import type {
  ViewerBatchExportError,
  ViewerBatchExportItem,
  ViewerBatchExportState,
  ViewerExportState,
  ViewerSingleExportState,
} from "./export.js";
import type { ActivityViewerView, ViewerBatchResultOption } from "./view.js";
import { activityBatchResultLabel, renderActivityResult } from "./batch-result-presentation.js";

/**
 * A batch line as the page sees it: its public value; or, for a line the boundary holds, `kept` as
 * Orchard input, or the `refusal` of the check that kept it there.
 */
export interface PageBatchInput extends ViewerBatchInput {
  readonly kept: boolean;
  readonly refusal: string | null;
}

/** What the boundary opened of a batch: the lines prepared as viewing keys, and those refused. */
export interface OrchardPreparation {
  readonly prepared: readonly string[];
  readonly refused: readonly OrchardRefusal[];
}

/** Counts `finished` inputs of a batch (one by default) and says what finished. */
export type BatchProgress = (label: string, finished?: number) => void;

/** What the page's controller gives the batch runs. */
export interface ActivityBatchControllerOptions {
  isCancellationRequested: () => boolean;
  checkCancellation: () => void;
  setExportState: (state: ViewerExportState | null) => void;
}

/**
 * The batch's distinct lines as the boundary let them cross when the lookup started, after it
 * screened the whole batch; a line the boundary keeps has no value here.
 */
export function batchInputs(preparation: BoundaryPreparation): PageBatchInput[] {
  return [...assertBatchSize(preparation.batch)].map((entry) => ({
    id: entry.id,
    line: entry.line,
    value: entry.kind === "public" ? entry.value : "",
    kept: entry.kind === "orchard",
    refusal: entry.kind === "refused" ? entry.message : null,
  }));
}

/** The input of a boundary answer, by its id. */
export function inputOf(inputs: readonly PageBatchInput[], id: string): PageBatchInput {
  const input = inputs.find((candidate) => candidate.id === id);
  if (input === undefined) throw new Error("The Orchard boundary named an unknown batch line.");
  return input;
}

/** The message of a batch line's failure. */
export function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : describeUnknownError(cause);
}

/** A batch's results and refusals, ordered by their input lines once published. */
export class BatchResults {
  readonly #view: ActivityViewerView;
  #items: ViewerBatchExportItem[] = [];
  #errors: ViewerBatchExportError[] = [];

  constructor(view: ActivityViewerView) {
    this.#view = view;
  }

  get items(): readonly ViewerBatchExportItem[] {
    return this.#items;
  }

  get errors(): readonly ViewerBatchExportError[] {
    return this.#errors;
  }

  /** Starts with no results; a published batch's export keeps the lists it was given. */
  clear(): void {
    this.#items = [];
    this.#errors = [];
  }

  /** Adds a result of the batch, labelled by its input. */
  addItem(input: ViewerBatchInput, state: ViewerSingleExportState): void {
    this.#items.push({
      id: input.id,
      label: activityBatchResultLabel(input, state, batchInputNumber(input.id) - 1),
      state,
    });
  }

  addError(error: ViewerBatchExportError): void {
    this.#errors.push(error);
  }

  /** Whether the input `id` has failed already. */
  failed(id: string): boolean {
    return this.#errors.some((error) => error.id === id);
  }

  /**
   * Orders the results and the refusals by input line, refuses a batch without any result (`name`
   * names it), offers the results for export through `setExportState` and shows the first.
   */
  publish(
    mode: ViewerBatchExportState["mode"],
    network: ViewerNetwork,
    name: string,
    setExportState: ActivityBatchControllerOptions["setExportState"],
  ): void {
    this.#items.sort(byInputLine);
    this.#errors.sort(byInputLine);
    const [first] = this.#items;
    if (first === undefined) {
      const firstError = this.#errors[0]?.message ?? "No query returned a result.";
      throw new Error(`${name} completed without a successful result. ${firstError}`);
    }
    setExportState({ batch: true, mode, network, items: this.#items, errors: this.#errors });
    this.#show(first.id);
  }

  /** Shows the result `id` and the list of every result and refusal, `id` selected. */
  #show(id: string): void {
    const item = this.#items.find((candidate) => candidate.id === id);
    if (item === undefined) return;
    renderActivityResult(this.#view, item.state);
    const options: ViewerBatchResultOption[] = [
      ...this.#items.map(({ id: itemId, label }) => ({
        id: itemId,
        label,
        status: "complete" as const,
      })),
      ...this.#errors.map(({ id: errorId, label, message }) => ({
        id: errorId,
        label,
        status: "failed" as const,
        error: message,
      })),
    ].sort(byInputLine);
    this.#view.renderBatchResults(options, id, (selected) => this.#show(selected));
  }
}

/** What a batch run shares with the page: its view, library code, results and abort controller. */
export class BatchSession {
  readonly view: ActivityViewerView;
  readonly dependencies: ActivityViewerDependencies;
  readonly options: ActivityBatchControllerOptions;
  readonly results: BatchResults;
  #abort: AbortController | null = null;

  constructor(
    view: ActivityViewerView,
    dependencies: ActivityViewerDependencies,
    options: ActivityBatchControllerOptions,
  ) {
    this.view = view;
    this.dependencies = dependencies;
    this.options = options;
    this.results = new BatchResults(view);
  }

  /**
   * Clears the last batch and opens a new one of `total` inputs (`name` names it); returns the step
   * that counts `finished` inputs (one by default) and says what finished.
   */
  open(total: number, name: string): BatchProgress {
    const abort = new AbortController();
    this.#abort = abort;
    this.results.clear();
    let completed = 0;
    return (label, finished = 1) => {
      // A line that settles after Cancel or Clear aborted its batch reports nothing: Clear emptied
      // the status and the timing, and a cancelled batch says so itself (R69 L-1).
      if (abort.signal.aborted) return;
      completed += finished;
      this.view.setStatus(
        `${name} ${completed.toLocaleString()}/${total.toLocaleString()} · ${label}`,
      );
      this.view.updateTiming();
    };
  }

  /** Stops the running batch's requests. */
  abort(): void {
    this.#abort?.abort();
  }

  /** Stops the running batch's requests and forgets its results. */
  reset(): void {
    this.#abort?.abort();
    this.#abort = null;
    this.results.clear();
  }

  /** Whether the person cancelled the query. */
  cancelled(): boolean {
    return this.options.isCancellationRequested();
  }

  /** What every public query of a batch needs, with the step it takes when it finishes. */
  queryOptions(network: ViewerNetwork, limit: number, onFinished: () => void) {
    return {
      dependencies: this.dependencies,
      view: this.view,
      network,
      limit,
      signal: this.#abort?.signal,
      isCancellationRequested: this.options.isCancellationRequested,
      onFinished,
    };
  }

  /** Connects a source once for the whole batch, counting the time as remote time. */
  async connectOnce(source: { connect(): Promise<void> }): Promise<void> {
    const started = performance.now();
    await source.connect();
    this.options.checkCancellation();
    this.view.addRemoteDuration(performance.now() - started);
  }

  /**
   * Connects the source `create` makes when the batch `needed` it (`name` names it), counting the
   * time as remote time. Returns what gives the source to an input: it throws the connection's
   * failure, so that only the inputs that need the source fail. A batch cancelled before the source
   * starts ends here, with no connection (AUD-042-API004).
   */
  async sourceFor<Source extends { connect(): Promise<void> }>(
    needed: boolean,
    create: () => Source,
    name: string,
  ): Promise<() => Source> {
    if (!needed)
      return () => {
        throw new Error(`${name} is unavailable.`);
      };
    // Outside the try: the cancellation ends the batch instead of failing the inputs one by one.
    this.options.checkCancellation();
    const startedAt = performance.now();
    try {
      const source = create();
      await source.connect();
      return () => source;
    } catch (cause) {
      return () => {
        throw cause;
      };
    } finally {
      // A connection that settles after Cancel or Clear changes no figure (AUD-037-API003).
      if (!this.options.isCancellationRequested())
        this.view.addRemoteDuration(performance.now() - startedAt);
    }
  }
}
