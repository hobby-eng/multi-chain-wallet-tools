import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import type { ViewingKeyInputMode } from "@ckd/dash-network/viewing-key.js";
import { mapViewerBatchTasks, parseViewerConcurrency, type ViewerBatchInput } from "./batch.js";
import { ORCHARD_VALUE_KEPT } from "./orchard-boundary-client.js";
import type { DetectedViewerInput } from "./detection.js";
import type { ActivityViewerDependencies } from "./dependencies.js";
import type { ViewerBatchExportItem, ViewerSingleExportState } from "./export.js";
import type { ActivityViewerView, ViewerMode } from "./view.js";
import { isCoreHashMode } from "./view-types.js";
import {
  queryCoreBatchItem,
  queryIdentityBatchItem,
  queryPlatformBatchItem,
  queryTransactionBatchItem,
} from "./batch-public-query.js";
import { compactActivityLabel } from "./batch-result-presentation.js";
import {
  batchInputs,
  BatchSession,
  errorMessage,
  inputOf,
  type ActivityBatchControllerOptions,
  type BatchProgress,
  type BatchResults,
  type OrchardPreparation,
  type PageBatchInput,
} from "./batch-session.js";

/** A public line of a mixed batch with its detected type, and its Identity lookup where it is one. */
interface DetectedLine {
  readonly input: PageBatchInput;
  readonly detected: DetectedViewerInput;
  readonly identity?: ReturnType<ActivityViewerDependencies["normalizeIdentityLookupInput"]>;
}

/**
 * Records the failure of a mixed batch's line, labelled with the type it was detected as; `query`
 * is the public value the line was validated as, where its lookup failed.
 */
type MixedBatchError = (
  input: PageBatchInput,
  cause: unknown,
  mode?: ViewerMode,
  query?: string,
) => void;

/** What each type's step of a one-type batch needs. */
interface TypedBatchStep {
  readonly network: ViewerNetwork;
  readonly viewerMode: ViewerMode;
  readonly concurrency: number;
  readonly limit: number;
  readonly updateProgress: BatchProgress;
  /** The label of an input's result or failure. */
  readonly errorLabel: (input: ViewerBatchInput) => string;
  /** Records an input refused before any request. */
  readonly addPreflightError: (input: ViewerBatchInput, cause: unknown) => void;
}

/** What a type's step of a batch ran: the results, in the order of their inputs. */
interface TypedBatchOutcome {
  readonly settled: readonly PromiseSettledResult<ViewerSingleExportState>[];
  readonly taskInputs: readonly ViewerBatchInput[];
}

/** How a mixed batch records a line's failure in `results`, labelled with its detected type. */
function mixedBatchError(results: BatchResults): MixedBatchError {
  const errorLabel = (input: PageBatchInput, mode?: ViewerMode): string => {
    const number = input.line;
    if (mode === "shielded" || (mode === undefined && input.kept)) {
      return `${number} · ORCHARD · viewing key`;
    }
    if (mode === undefined) return `${number} · AUTO · line ${input.line}`;
    return `${number} · ${mode.toUpperCase()} · ${compactActivityLabel(input.value)}`;
  };
  return (input, cause, mode, query) => {
    const resolvedMode = mode ?? (input.kept ? "shielded" : undefined);
    results.addError({
      id: input.id,
      line: input.line,
      label: errorLabel(input, resolvedMode),
      message: errorMessage(cause),
      ...(resolvedMode === undefined ? {} : { mode: resolvedMode }),
      ...(query === undefined ? {} : { query }),
    });
  };
}

/** Whether `state` is a DashScan lookup: a Core address, a transaction or a masternode. */
function readsDashScan(
  state: ViewerSingleExportState,
): state is Extract<ViewerSingleExportState, { mode: "core" | "transaction" | "masternode" }> {
  return state.mode === "core" || isCoreHashMode(state.mode);
}

/** The proof heights of a mixed batch's results: Core's highest, and DAPI's highest. */
function mixedProofParts(items: readonly ViewerBatchExportItem[]): string[] {
  const coreHeights = items.flatMap(({ state }) =>
    readsDashScan(state) ? [state.snapshot.indexedHeight] : [],
  );
  const dapiHeights = items.flatMap(({ state }) => {
    if (state.mode === "platform") return [state.snapshot.proofHeight];
    if (state.mode === "identity") return state.snapshot.proofs.map(({ height }) => height);
    if (state.mode === "shielded") return [state.snapshot.proofHeight];
    return [];
  });
  const parts: string[] = [];
  if (coreHeights.length > 0) parts.push(`Core ${Math.max(...coreHeights).toLocaleString()}`);
  if (dapiHeights.length > 0) {
    const dapiHeight = dapiHeights.reduce(
      (highest, height) => (height > highest ? height : highest),
      0n,
    );
    parts.push(`DAPI ${dapiHeight}`);
  }
  return parts;
}

/** The remote times of a mixed batch's results that a provider reported. */
function mixedRemoteTimes(items: readonly ViewerBatchExportItem[]): number[] {
  return items
    .flatMap(({ state }) => {
      if (readsDashScan(state)) return [state.snapshot.indexedTimeMs];
      if (state.mode === "platform") return [state.history.indexedTimeMs];
      if (state.mode === "identity") {
        return state.snapshot.proofs.map(({ responseTimeMs }) => Number(responseTimeMs));
      }
      return [];
    })
    .filter((value) => Number.isFinite(value) && value > 0);
}

/** The source of each type of a mixed batch, as its diagnostics name it. */
const MIXED_SOURCE_LABELS: Record<ViewerMode, string> = {
  core: "DashScan",
  transaction: "DashScan transaction",
  masternode: "DashScan masternode",
  platform: "Platform address proof/index",
  identity: "Identity proof/index",
  shielded: "Orchard proof/local scan",
};

/** Shows a published mixed batch's types, sources, heights and remote times. */
function summarizeMixedBatch(
  view: ActivityViewerView,
  results: BatchResults,
  network: ViewerNetwork,
  concurrency: number,
): void {
  const modes = [...new Set(results.items.map(({ state }) => state.mode))];
  const remoteTimes = mixedRemoteTimes(results.items);
  view.setDiagnosticMode((modes.length === 1 ? modes[0] : undefined) ?? "mixed", network);
  view.setDiagnosticSource(modes.map((mode) => MIXED_SOURCE_LABELS[mode]).join(" + "));
  view.setDiagnosticProof(mixedProofParts(results.items).join(" · "));
  if (remoteTimes.length > 0) view.setDiagnosticRemoteTime(Math.max(...remoteTimes));
  view.setStatus(
    `Mixed batch complete: ${results.items.length.toLocaleString()} succeeded, ${results.errors.length.toLocaleString()} failed.`,
  );
  view.finishDiagnostics(
    `Detected ${modes.length.toLocaleString()} input type(s) locally and used bounded public-query concurrency ${concurrency}. Orchard viewing keys never left this page.`,
  );
}

/** Shows the proof heights and the remote time of a published batch of one public type. */
function summarizeTypedProofs(
  view: ActivityViewerView,
  items: readonly ViewerBatchExportItem[],
  viewerMode: ViewerMode,
): void {
  const states = items.map(({ state }) => state);
  if (viewerMode === "core" || isCoreHashMode(viewerMode)) {
    const snapshots = states.flatMap((state) => (readsDashScan(state) ? [state.snapshot] : []));
    view.setDiagnosticProof(
      `DashScan Core height ${Math.max(...snapshots.map(({ indexedHeight }) => indexedHeight)).toLocaleString()}`,
    );
    view.setDiagnosticRemoteTime(Math.max(...snapshots.map(({ indexedTimeMs }) => indexedTimeMs)));
  } else if (viewerMode === "platform") {
    const platform = states.flatMap((state) => (state.mode === "platform" ? [state] : []));
    const dapiHeight = platform.reduce(
      (highest, { snapshot }) => (snapshot.proofHeight > highest ? snapshot.proofHeight : highest),
      0n,
    );
    const explorerHeight = Math.max(...platform.map(({ history }) => history.indexedHeight));
    view.setDiagnosticProof(`DAPI ${dapiHeight} · Explorer ${explorerHeight.toLocaleString()}`);
    view.setDiagnosticRemoteTime(Math.max(...platform.map(({ history }) => history.indexedTimeMs)));
  } else if (viewerMode === "identity") {
    const identity = states.flatMap((state) => (state.mode === "identity" ? [state] : []));
    const dapiHeight = identity
      .flatMap(({ snapshot }) => snapshot.proofs)
      .reduce((highest, { height }) => (height > highest ? height : highest), 0n);
    const explorerHeights = identity.flatMap(({ histories }) =>
      histories.flatMap(({ history }) => (history === null ? [] : [history.indexedHeight])),
    );
    view.setDiagnosticProof(
      explorerHeights.length === 0
        ? `DAPI ${dapiHeight}`
        : `DAPI ${dapiHeight} · Explorer ${Math.max(...explorerHeights).toLocaleString()}`,
    );
    const proofTimes = identity.flatMap(({ snapshot }) =>
      snapshot.proofs.map(({ responseTimeMs }) => responseTimeMs),
    );
    view.setDiagnosticRemoteTime(
      proofTimes.reduce((latest, value) => (value > latest ? value : latest), 0n),
    );
  }
}

/** Shows a published batch of one type: its proof heights, remote time and outcome. */
function summarizeTypedBatch(
  view: ActivityViewerView,
  results: BatchResults,
  viewerMode: ViewerMode,
  concurrency: number,
): void {
  summarizeTypedProofs(view, results.items, viewerMode);
  view.setStatus(
    `Batch complete: ${results.items.length.toLocaleString()} succeeded, ${results.errors.length.toLocaleString()} failed.`,
  );
  view.finishDiagnostics(
    `Batch completed with bounded concurrency ${concurrency}. Results remain local until a selected export is downloaded.`,
  );
}

/**
 * A mixed batch of Auto detection: each public line's type is detected here and looked up at once,
 * and the boundary scans the pool once for every Orchard key it opened.
 */
class MixedBatchRun {
  readonly #session: BatchSession;

  constructor(session: BatchSession) {
    this.#session = session;
  }

  async run(network: ViewerNetwork): Promise<void> {
    const { view, results, options } = this.#session;
    try {
      // The boundary screens the whole text for private material before any line crosses, and
      // opens its kept lines as viewing keys. The prepare stands inside the try, so that the keys
      // it opened are released however the batch ends, by Cancel during the prepare too.
      const orchard = await view.fields.prepare(network, "detected", "batch");
      const inputs = batchInputs(orchard);
      const concurrency = parseViewerConcurrency(view.batchConcurrencyInput.value);
      const progress = this.#session.open(inputs.length, "Mixed batch");
      const addError = mixedBatchError(results);
      const detected = this.#detect(network, inputs, orchard, addError, progress);
      await this.#query(network, concurrency, detected, addError, progress);
      await this.#scanOrchard(network, inputs, orchard, addError, progress);
      if (this.#session.cancelled()) throw new DOMException("Mixed batch cancelled.", "AbortError");
      results.publish("mixed", network, "Mixed batch", options.setExportState);
      summarizeMixedBatch(view, results, network, concurrency);
    } finally {
      view.fields.release();
    }
  }

  /**
   * The public lines of a mixed batch with their detected types. A line the boundary refused, an
   * Orchard key it could not open and a line no type takes are recorded as failed; private material
   * fails the whole batch.
   */
  #detect(
    network: ViewerNetwork,
    inputs: readonly PageBatchInput[],
    orchard: OrchardPreparation,
    addError: MixedBatchError,
    progress: BatchProgress,
  ): DetectedLine[] {
    const { dependencies } = this.#session;
    const lines: DetectedLine[] = [];
    const rejected = (input: PageBatchInput, cause: unknown, mode?: ViewerMode): void => {
      addError(input, cause, mode);
      progress(`line ${input.line} rejected locally`);
    };
    for (const input of inputs) {
      // The boundary kept a line that no type takes, with the reason the page shows.
      if (input.refusal !== null) rejected(input, new Error(input.refusal));
      else if (input.kept) {
        const refusal = orchard.refused.find((candidate) => candidate.input === input.id);
        if (refusal !== undefined) rejected(input, new Error(refusal.message), "shielded");
      } else {
        let detected: DetectedViewerInput | null = null;
        try {
          detected = dependencies.detectViewerInput(input.value, network);
          lines.push(
            detected.mode === "identity"
              ? {
                  input,
                  detected,
                  identity: dependencies.normalizeIdentityLookupInput(detected.value),
                }
              : { input, detected },
          );
        } catch (cause) {
          if (isPrivateMaterialError(cause)) throw cause;
          rejected(input, cause, detected?.mode);
        }
      }
    }
    return lines;
  }

  /** Queries the public lines of a mixed batch, `concurrency` at a time, and records each result. */
  async #query(
    network: ViewerNetwork,
    concurrency: number,
    lines: readonly DetectedLine[],
    addError: MixedBatchError,
    progress: BatchProgress,
  ): Promise<void> {
    const { view, dependencies, results } = this.#session;
    const limit = Number(view.historyLimitInput.value);
    const needs = (mode: ViewerMode): boolean =>
      lines.some(({ detected }) => detected.mode === mode);
    // A source that cannot connect fails only the inputs that need it.
    const platform = await this.#session.sourceFor(
      needs("platform"),
      () => new dependencies.DashPlatformAddressSource(network),
      "Platform address source",
    );
    const identity = await this.#session.sourceFor(
      needs("identity"),
      () => new dependencies.DashPlatformIdentitySource(network),
      "Platform Identity source",
    );
    const settled = await mapViewerBatchTasks(
      lines,
      concurrency,
      async ({ input, detected, identity: lookup }): Promise<ViewerSingleExportState> => {
        if (this.#session.cancelled())
          throw new DOMException("Mixed batch cancelled.", "AbortError");
        const lineOptions = this.#session.queryOptions(network, limit, () =>
          progress(`${detected.mode} line ${input.line} finished`),
        );
        if (detected.mode === "core") return queryCoreBatchItem(detected.value, lineOptions);
        if (isCoreHashMode(detected.mode))
          return queryTransactionBatchItem(detected.value, lineOptions);
        if (detected.mode === "platform")
          return queryPlatformBatchItem(detected.value, platform(), lineOptions);
        if (lookup === undefined) throw new Error("Normalized Identity input is unavailable.");
        return queryIdentityBatchItem(lookup, identity(), lineOptions);
      },
    );
    settled.forEach((result, index) => {
      const line = lines[index];
      if (line === undefined) return;
      if (result.status === "fulfilled") results.addItem(line.input, result.value);
      else addError(line.input, result.reason, line.detected.mode, line.detected.value);
    });
  }

  /**
   * Scans the pool once for every Orchard key the boundary opened from a mixed batch, and records
   * each key's result; the keys stay in the boundary.
   */
  async #scanOrchard(
    network: ViewerNetwork,
    inputs: readonly PageBatchInput[],
    orchard: OrchardPreparation,
    addError: MixedBatchError,
    progress: BatchProgress,
  ): Promise<void> {
    const { view, results, options } = this.#session;
    const refused = new Set(orchard.refused.map(({ input }) => input));
    const prepared = orchard.prepared
      .filter((id) => !refused.has(id))
      .map((id) => inputOf(inputs, id));
    if (prepared.length === 0) return;
    try {
      const { snapshots } = await view.fields.scanBatch(network, false, view, (refusal) => {
        const input = inputOf(inputs, refusal.input);
        addError(input, new Error(refusal.message), "shielded");
        progress(`Orchard line ${input.line} failed`);
      });
      options.checkCancellation();
      for (const { input: id, snapshot } of snapshots) {
        const input = inputOf(inputs, id);
        results.addItem(input, { mode: "shielded", network, snapshot });
        progress(`Orchard line ${input.line} finished`);
      }
    } catch (cause) {
      if (this.#session.cancelled()) throw cause;
      // Keys that failed on their own were reported already; the others fail with the scan.
      for (const input of prepared) {
        if (results.failed(input.id)) continue;
        addError(input, cause, "shielded");
        progress(`Orchard line ${input.line} failed`);
      }
    }
  }
}

/**
 * A batch of one chosen type: the public lines looked up at once over one connection, or every line
 * opened as a viewing key and the pool scanned once for all of them.
 */
class TypedBatchRun {
  readonly #session: BatchSession;

  constructor(session: BatchSession) {
    this.#session = session;
  }

  async run(network: ViewerNetwork, viewerMode: ViewerMode): Promise<void> {
    const { view } = this.#session;
    try {
      // The boundary screens a public batch's whole text for private material before any line
      // crosses; in the Orchard type it opens every line as a viewing key of the chosen capability
      // instead. Inside the try, so that the keys it opened are released however the batch ends.
      const orchard = await view.fields.prepare(
        network,
        viewerMode === "shielded" ? (view.keyCapabilityInput.value as ViewingKeyInputMode) : "none",
        "batch",
      );
      await this.#runPrepared(network, viewerMode, batchInputs(orchard), orchard);
    } finally {
      view.fields.release();
    }
  }

  /** What each type's batch step needs: its network, limits, progress and preflight refusals. */
  #step(network: ViewerNetwork, viewerMode: ViewerMode, total: number): TypedBatchStep {
    const { view, results } = this.#session;
    const errorLabel = (input: ViewerBatchInput): string => {
      const number = input.line;
      if (viewerMode === "shielded") return `${number} · viewing key`;
      return `${number} · ${compactActivityLabel(input.value)}`;
    };
    const updateProgress = this.#session.open(total, "Batch");
    return {
      network,
      viewerMode,
      concurrency: parseViewerConcurrency(view.batchConcurrencyInput.value),
      limit: Number(view.historyLimitInput.value),
      updateProgress,
      errorLabel,
      addPreflightError: (input, cause) => {
        results.addError({
          id: input.id,
          line: input.line,
          label: errorLabel(input),
          message: errorMessage(cause),
          mode: viewerMode,
        });
        updateProgress(`line ${input.line} rejected locally`);
      },
    };
  }

  async #runPrepared(
    network: ViewerNetwork,
    viewerMode: ViewerMode,
    allInputs: readonly PageBatchInput[],
    orchard: OrchardPreparation,
  ): Promise<void> {
    const { view, results, options } = this.#session;
    const step = this.#step(network, viewerMode, allInputs.length);
    // A public type takes only the lines that passed its check; the boundary keeps the others,
    // and they are refused here with its reason.
    const inputs =
      viewerMode === "shielded"
        ? allInputs
        : allInputs.filter(({ kept, refusal }) => !kept && refusal === null);
    if (viewerMode !== "shielded")
      for (const input of allInputs)
        if (input.kept) step.addPreflightError(input, new Error(ORCHARD_VALUE_KEPT));
        else if (input.refusal !== null) step.addPreflightError(input, new Error(input.refusal));
    const outcome =
      viewerMode === "core"
        ? await this.#core(inputs, step)
        : isCoreHashMode(viewerMode)
          ? await this.#transaction(inputs, step)
          : viewerMode === "platform"
            ? await this.#platform(inputs, step)
            : viewerMode === "identity"
              ? await this.#identity(inputs, step)
              : await this.#orchard(allInputs, orchard, step);
    if (this.#session.cancelled()) throw new DOMException("Batch query cancelled.", "AbortError");
    outcome.settled.forEach((result, index) => {
      const input = outcome.taskInputs[index];
      if (input === undefined) return;
      if (result.status === "fulfilled") results.addItem(input, result.value);
      else
        results.addError({
          id: input.id,
          line: input.line,
          label: step.errorLabel(input),
          message: errorMessage(result.reason),
          mode: viewerMode,
          // The lookup of a value that passed the type's check failed: the exports name it in full.
          ...(viewerMode === "shielded" ? {} : { query: input.value }),
        });
    });
    results.publish(viewerMode, network, "Batch", options.setExportState);
    summarizeTypedBatch(view, results, viewerMode, step.concurrency);
  }

  /** Looks up a batch of Core addresses at DashScan. */
  #core(inputs: readonly ViewerBatchInput[], step: TypedBatchStep): Promise<TypedBatchOutcome> {
    return this.#dashScan(inputs, step, "public Core address", "Core", queryCoreBatchItem);
  }

  /** Looks up a batch of transactions (txid:) or masternodes (protx:) at DashScan. */
  #transaction(
    inputs: readonly ViewerBatchInput[],
    step: TypedBatchStep,
  ): Promise<TypedBatchOutcome> {
    return this.#dashScan(inputs, step, "prefixed hash", "Transaction", queryTransactionBatchItem);
  }

  /**
   * Looks up a batch of DashScan values with `query`, `step.concurrency` at a time, after every
   * value passed the public-input guard here too; `kind` and `noun` name them in the diagnostics.
   */
  async #dashScan(
    inputs: readonly ViewerBatchInput[],
    step: TypedBatchStep,
    kind: string,
    noun: string,
    query: (
      value: string,
      options: ReturnType<BatchSession["queryOptions"]>,
    ) => Promise<ViewerSingleExportState>,
  ): Promise<TypedBatchOutcome> {
    const { view, dependencies } = this.#session;
    for (const input of inputs) dependencies.assertPublicLookupInput(input.value);
    view.setDiagnosticDetail(
      `Validated ${inputs.length.toLocaleString()} ${kind} input(s) locally before networking.`,
    );
    const settled = await mapViewerBatchTasks(inputs, step.concurrency, (input) =>
      query(
        input.value,
        this.#session.queryOptions(step.network, step.limit, () =>
          step.updateProgress(`${noun} line ${input.line} finished`),
        ),
      ),
    );
    view.setDiagnosticSource("DashScan Core API");
    return { settled, taskInputs: inputs };
  }

  /** Verifies a batch of Platform addresses over one DAPI connection. */
  async #platform(
    inputs: readonly ViewerBatchInput[],
    step: TypedBatchStep,
  ): Promise<TypedBatchOutcome> {
    const { view, dependencies } = this.#session;
    for (const input of inputs) dependencies.assertPublicLookupInput(input.value);
    const source = new dependencies.DashPlatformAddressSource(step.network);
    view.setStatus(
      `Connecting once for ${inputs.length.toLocaleString()} Platform address lookup(s)…`,
    );
    await this.#session.connectOnce(source);
    view.setDiagnosticDetail(
      `Validated all public inputs before opening DAPI; running up to ${step.concurrency} address lookup(s) at once.`,
    );
    const settled = await mapViewerBatchTasks(inputs, step.concurrency, (input) =>
      queryPlatformBatchItem(
        input.value,
        source,
        this.#session.queryOptions(step.network, step.limit, () =>
          step.updateProgress(`Platform line ${input.line} finished`),
        ),
      ),
    );
    view.setDiagnosticSource("Proof DAPI + Dash Platform Explorer");
    return { settled, taskInputs: inputs };
  }

  /** Verifies a batch of Identity lookups over one DAPI connection; a refused line fails alone. */
  async #identity(
    inputs: readonly ViewerBatchInput[],
    step: TypedBatchStep,
  ): Promise<TypedBatchOutcome> {
    const { view, dependencies } = this.#session;
    const normalized = new Map<
      string,
      ReturnType<typeof dependencies.normalizeIdentityLookupInput>
    >();
    for (const input of inputs) {
      try {
        normalized.set(input.id, dependencies.normalizeIdentityLookupInput(input.value));
      } catch (cause) {
        if (isPrivateMaterialError(cause)) throw cause;
        step.addPreflightError(input, cause);
      }
    }
    const taskInputs = inputs.filter(({ id }) => normalized.has(id));
    let settled: PromiseSettledResult<ViewerSingleExportState>[] = [];
    if (taskInputs.length > 0) {
      const source = new dependencies.DashPlatformIdentitySource(step.network);
      view.setStatus(
        `Connecting once for ${taskInputs.length.toLocaleString()} valid Identity lookup(s)…`,
      );
      await this.#session.connectOnce(source);
      view.setDiagnosticDetail(
        `All Identity inputs were checked locally before DAPI; running up to ${step.concurrency} lookup(s) at once.`,
      );
      settled = await mapViewerBatchTasks(taskInputs, step.concurrency, (input) => {
        const lookup = normalized.get(input.id);
        if (lookup === undefined) throw new Error("Normalized Identity input is unavailable.");
        return queryIdentityBatchItem(
          lookup,
          source,
          this.#session.queryOptions(step.network, step.limit, () =>
            step.updateProgress(`Identity line ${input.line} finished`),
          ),
        );
      });
    }
    view.setDiagnosticSource("Proof DAPI + Dash Platform Explorer");
    return { settled, taskInputs };
  }

  /** Scans the pool once for every viewing key the boundary opened from the batch. */
  async #orchard(
    allInputs: readonly PageBatchInput[],
    orchard: OrchardPreparation,
    step: TypedBatchStep,
  ): Promise<TypedBatchOutcome> {
    const { view, results } = this.#session;
    for (const refusal of orchard.refused)
      step.addPreflightError(inputOf(allInputs, refusal.input), new Error(refusal.message));
    let settled: PromiseSettledResult<ViewerSingleExportState>[] = [];
    let taskInputs: readonly ViewerBatchInput[] = [];
    if (orchard.prepared.length > 0) {
      const { snapshots } = await view.fields.scanBatch(step.network, true, view, (refusal) => {
        const input = inputOf(allInputs, refusal.input);
        results.addError({
          id: input.id,
          line: input.line,
          label: step.errorLabel(input),
          message: refusal.message,
          mode: step.viewerMode,
        });
      });
      settled = snapshots.map(({ snapshot }): PromiseFulfilledResult<ViewerSingleExportState> => ({
        status: "fulfilled",
        value: { mode: "shielded", network: step.network, snapshot },
      }));
      taskInputs = snapshots.map(({ input }) => inputOf(allInputs, input));
      step.updateProgress("shared Orchard scan finished", snapshots.length);
    }
    view.setDiagnosticSource("Dash Platform DAPI proof + local Orchard recovery");
    return { settled, taskInputs };
  }
}

/**
 * The batch queries of the Viewer's page: one batch at a time, a mixed batch of Auto detection or
 * a batch of one chosen type, with the results, refusals and abort controller they share.
 */
export function createActivityBatchController(
  view: ActivityViewerView,
  dependencies: ActivityViewerDependencies,
  options: ActivityBatchControllerOptions,
) {
  const session = new BatchSession(view, dependencies, options);
  const mixed = new MixedBatchRun(session);
  const typed = new TypedBatchRun(session);
  return {
    runAutoBatch: (network: ViewerNetwork): Promise<void> => mixed.run(network),
    runBatch: (network: ViewerNetwork, viewerMode: ViewerMode): Promise<void> =>
      typed.run(network, viewerMode),
    abort: (): void => session.abort(),
    reset: (): void => session.reset(),
  };
}
