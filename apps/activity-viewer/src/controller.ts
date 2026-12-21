// @help viewer-overview
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import { PublicExportSession } from "@ckd/export/public-export-session.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { ActivityStateSelfTest } from "./activity-state-self-test.js";
import type { ActivitySnapshot, ViewerNetwork } from "@ckd/dash-network/types.js";
import type { ViewingKeyInputMode } from "@ckd/dash-network/viewing-key.js";
import { runDashCoreActivity } from "./dash-core-activity.js";
import { runDashPlatformActivity } from "./dash-platform-activity.js";
import { runDashIdentityActivity } from "./dash-identity-activity.js";
import { runDashTransactionActivity } from "./dash-transaction-activity.js";
import type {
  DashLookupType,
  OrchardKeyMode,
  OrchardSelfTestOutcome,
} from "./orchard-boundary-protocol.js";
import { createActivityBatchController } from "./batch-controller.js";
import { CANCELLED_DETAIL, stoppedDetail } from "./diagnostics-panel.js";
import { createViewerExportController } from "./export-controller.js";
import { scopeText } from "./orchard-boundary-client.js";
import type { ViewerExportState } from "./export.js";
import type {
  ActivityViewerView,
  ViewerDetectionMode,
  ViewerMode,
  ViewerQueryMode,
} from "./view.js";
import { isCoreHashMode } from "./view-types.js";

import type { ActivityViewerDependencies } from "./dependencies.js";

/** The startup check that runs code in a Blob Worker, as the CSP of the page allows it. */
const BLOB_WORKER_CHECK = "Blob Worker execution";

/** What a single lookup needs of the running query: its cancellation and its export. */
interface SingleLookupHost {
  cancelled(): boolean;
  checkCancellation(): void;
  setExportState(state: ViewerExportState | null): void;
}

/** The source line the diagnostics show for a query of `mode` until the query names its own. */
const DIAGNOSTIC_SOURCES: Record<ViewerMode, string> = {
  core: "DashScan Core API · synchronization checked",
  transaction: "DashScan Core API · synchronization checked",
  masternode: "DashScan Core API · synchronization checked",
  platform: "Dash Platform DAPI proof + Platform Explorer history",
  identity: "Dash Platform Identity proof + Platform Explorer history",
  shielded: "Dash Platform DAPI · trusted quorum discovery",
};

/**
 * The single lookups of each Dash type: the boundary screens the single field when one starts, and
 * a public value crosses for the lookup; an Orchard key stays in the boundary, which scans with it.
 */
class SingleLookups {
  readonly #view: ActivityViewerView;
  readonly #dependencies: ActivityViewerDependencies;
  readonly #host: SingleLookupHost;
  #abort: AbortController | null = null;

  constructor(
    view: ActivityViewerView,
    dependencies: ActivityViewerDependencies,
    host: SingleLookupHost,
  ) {
    this.#view = view;
    this.#dependencies = dependencies;
    this.#host = host;
  }

  /** Stops the running lookup's requests. */
  abort(): void {
    this.#abort?.abort();
  }

  /** Forgets the abort controller of a lookup that ended. */
  forget(): void {
    this.#abort = null;
  }

  /**
   * Scans the pool with the single field's key, which stays in the Orchard boundary: the page
   * shows the scan's progress and offers its last snapshot for export once the scan ends.
   */
  async shielded(
    network: ViewerNetwork,
    mode: OrchardKeyMode = this.#view.keyCapabilityInput.value as ViewingKeyInputMode,
  ): Promise<void> {
    try {
      await this.#view.fields.prepare(network, mode, "single");
      await this.#scan(network);
    } finally {
      this.#view.fields.release();
    }
  }

  /** Looks up one Core address at DashScan. */
  core(network: ViewerNetwork, typed?: string): Promise<void> {
    return this.#dashScan(network, typed, (value, signal) =>
      runDashCoreActivity(
        {
          view: this.#view,
          assertPublicLookupInput: this.#dependencies.assertPublicLookupInput,
          queryCoreAddress: this.#dependencies.queryCoreAddress,
          cancelled: () => this.#host.cancelled(),
        },
        network,
        value,
        signal,
      ),
    );
  }

  /** Looks up one transaction (txid:) or masternode (protx:) at DashScan. */
  transaction(network: ViewerNetwork, typed?: string): Promise<void> {
    return this.#dashScan(network, typed, (value, signal) =>
      runDashTransactionActivity(
        {
          view: this.#view,
          queryCoreTransaction: this.#dependencies.queryCoreTransaction,
          cancelled: () => this.#host.cancelled(),
        },
        network,
        value,
        signal,
      ),
    );
  }

  /**
   * Runs the DashScan lookup `run` with the typed value, or the single field's value once it
   * crossed, and offers its result for export unless the lookup was cancelled.
   */
  async #dashScan(
    network: ViewerNetwork,
    typed: string | undefined,
    run: (value: string, signal: AbortSignal) => Promise<ViewerExportState>,
  ): Promise<void> {
    const value = typed ?? (await this.#publicValue(network));
    const signal = this.#start();
    const state = await run(value, signal);
    if (!this.#host.cancelled()) this.#host.setExportState(state);
  }

  async platform(network: ViewerNetwork, typed?: string): Promise<void> {
    const value = typed ?? (await this.#publicValue(network));
    const signal = this.#start();
    const state = await runDashPlatformActivity(
      {
        view: this.#view,
        AddressSource: this.#dependencies.DashPlatformAddressSource,
        assertPublicLookupInput: this.#dependencies.assertPublicLookupInput,
        queryHistory: this.#dependencies.queryPlatformAddressHistory,
        checkCancellation: () => this.#host.checkCancellation(),
      },
      network,
      value,
      signal,
    );
    this.#host.setExportState(state);
  }

  async identity(network: ViewerNetwork, typed?: string): Promise<void> {
    const value = typed ?? (await this.#publicValue(network));
    const signal = this.#start();
    const state = await runDashIdentityActivity(
      {
        view: this.#view,
        IdentitySource: this.#dependencies.DashPlatformIdentitySource,
        normalizeInput: this.#dependencies.normalizeIdentityLookupInput,
        queryHistory: this.#dependencies.queryPlatformIdentityHistory,
        checkCancellation: () => this.#host.checkCancellation(),
      },
      network,
      value,
      signal,
    );
    this.#host.setExportState(state);
  }

  /**
   * Starts the single lookup of Auto detection: the boundary screens the field, opens it as a key
   * when it is Orchard input, and otherwise lets its public value cross for detection here.
   */
  async auto(network: ViewerNetwork): Promise<void> {
    try {
      const preparation = await this.#view.fields.prepare(network, "detected", "single");
      if (preparation.single?.kind === "orchard") {
        this.#view.setDiagnosticMode("shielded", network);
        await this.#scan(network);
        return;
      }
      const detected = this.#dependencies.detectViewerInput(
        scopeText(preparation, "single"),
        network,
      );
      this.#view.setDiagnosticMode(detected.mode, network);
      if (detected.mode === "core") await this.core(network, detected.value);
      else if (isCoreHashMode(detected.mode)) await this.transaction(network, detected.value);
      else if (detected.mode === "platform") await this.platform(network, detected.value);
      else await this.identity(network, detected.value);
    } finally {
      this.#view.fields.release();
    }
  }

  /** A new abort controller for the lookup that starts; its signal. */
  #start(): AbortSignal {
    this.#abort = new AbortController();
    return this.#abort.signal;
  }

  /**
   * Scans with the single key the boundary prepared. The snapshots of a running scan are previews
   * for the page alone; the last one is offered for export once the scan ends, so that a scan that
   * Cancel stops or that fails leaves nothing to save (AUD-042-API002).
   */
  async #scan(network: ViewerNetwork): Promise<void> {
    let last: ActivitySnapshot | null = null;
    await this.#view.fields.scanSingle(network, {
      ...this.#view,
      renderShielded: (snapshot) => {
        last = snapshot;
        this.#view.renderShielded(snapshot);
      },
    });
    if (last !== null && !this.#host.cancelled())
      this.#host.setExportState({ mode: "shielded", network, snapshot: last });
  }

  /**
   * The single field's public value, which crosses once the boundary screened the field; throws
   * the refusal of a value the boundary keeps.
   */
  #publicValue(network: ViewerNetwork): Promise<string> {
    return this.#view.fields.lookupText(network, "single");
  }
}

/** The Viewer's Dash queries: the modes, the running query and its export. */
class ActivityViewerController {
  readonly #view: ActivityViewerView;
  readonly #dependencies: ActivityViewerDependencies;
  readonly #exportSession: PublicExportSession;
  readonly #batch: ReturnType<typeof createActivityBatchController>;
  readonly #single: SingleLookups;
  #started = false;
  #cancellationRequested = false;
  #resetRevision = 0;
  #running = false;
  #selfTestPassed = false;
  #viewerMode: ViewerMode = "core";
  #queryMode: ViewerQueryMode = "single";
  #detectionMode: ViewerDetectionMode = "auto";
  #currentExport: ViewerExportState | null = null;

  constructor(view: ActivityViewerView, dependencies: ActivityViewerDependencies) {
    this.#view = view;
    this.#dependencies = dependencies;
    this.#exportSession = PublicExportSession.forHost(view);
    const host = {
      cancelled: () => this.#cancellationRequested,
      checkCancellation: () => this.#checkCancellation(),
      setExportState: (state: ViewerExportState | null) => this.#setExportState(state),
    };
    this.#batch = createActivityBatchController(view, dependencies, {
      isCancellationRequested: host.cancelled,
      checkCancellation: host.checkCancellation,
      setExportState: host.setExportState,
    });
    this.#single = new SingleLookups(view, dependencies, host);
  }

  /** Installs the page's handlers once and runs the startup checks. */
  start(): void {
    if (this.#started) return;
    this.#started = true;
    const view = this.#view;
    createViewerExportController({
      view,
      state: () => (this.#exportSession.contains(this.#currentExport) ? this.#currentExport : null),
      session: this.#exportSession,
      createTextExport: this.#dependencies.createViewerExport,
      createWorkbookExport: this.#dependencies.createViewerWorkbookExport,
      downloadBlob: this.#dependencies.downloadBlob,
      downloadText: this.#dependencies.downloadText,
    }).install();
    view.form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#submit();
    });
    view.cancelButton.addEventListener("click", () => this.#cancel());
    // Clear all (ClearButtons), unless an external lookup owns the page (handOverClear).
    WipeRegistry.of(view.document).register(view.document, () => {
      if (!view.clearHandedOver()) this.#reset();
    });
    for (const button of [view.revealButton, view.revealBatchButton])
      button.addEventListener("click", () => view.toggleViewingKeyReveal(this.#viewerMode));
    for (const button of view.modeButtons)
      button.addEventListener("click", () =>
        this.#setViewerMode(button.dataset.viewerMode as ViewerMode),
      );
    for (const button of view.queryModeButtons)
      button.addEventListener("click", () =>
        this.#setQueryMode(button.dataset.queryMode as ViewerQueryMode),
      );
    for (const button of view.detectionModeButtons)
      button.addEventListener("click", () =>
        this.#setDetectionMode(button.dataset.detectionMode as ViewerDetectionMode),
      );
    this.#installFields();
    this.#installFullSelfTest();
    this.#setRunning(false);
    void this.#initializeRuntime();
  }

  /**
   * Adds Dash's part to the person's full self-test: the startup checks again, the Orchard WASM's
   * in its boundary. A query waits while it runs, and a failure closes queries as at startup.
   */
  #installFullSelfTest(): void {
    const view = this.#view;
    view.fullSelfTestParts.add(async () =>
      (await this.#runChecks(() => view.fields.rerunSelfTest())).map((name) => ({ name })),
    );
    view.fullSelfTest.onRunningChange(() => this.#setRunning(this.#running));
    view.fullSelfTest.onFailure((cause) => this.#failSelfTest(cause, false));
  }

  /** Routes the fields, follows what is typed into them, and shows the modes. */
  #installFields(): void {
    const view = this.#view;
    this.#routeFields();
    view.fields.onInput(() => view.updateInputMode(this.#viewerMode));
    view.fields.onSubmit(() => view.form.requestSubmit());
    view.keyCapabilityInput.addEventListener("change", () =>
      view.updateInputMode(this.#viewerMode),
    );
    view.networkInput.addEventListener("change", () => {
      this.#routeFields();
      // The last query's outcome belongs to the network that gave it (AUD-042-UI009).
      this.#retireResult();
      view.updateInputMode(this.#viewerMode);
    });
    view.setDetectionMode(this.#detectionMode, this.#viewerMode);
    view.setQueryMode(this.#queryMode, this.#viewerMode);
    view.updateInputMode(this.#viewerMode);
  }

  #checkCancellation(): void {
    if (this.#cancellationRequested)
      throw new DOMException("Viewer query cancelled.", "AbortError");
  }

  #setRunning(value: boolean): void {
    this.#running = value;
    // A query waits for the full self-test, which runs the startup checks again.
    const ready = this.#selfTestPassed && !this.#view.fullSelfTest.running;
    this.#view.setRunning(value, ready, this.#viewerMode);
  }

  #setExportState(state: ViewerExportState | null): void {
    this.#currentExport = state;
    this.#exportSession.replace(state);
    this.#view.setExportBusy(false);
    this.#view.setExportAvailable(state !== null);
  }

  async #submit(): Promise<void> {
    if (this.#running || this.#view.fullSelfTest.running) return;
    const view = this.#view;
    if (!this.#selfTestPassed) {
      view.showError("Cryptographic startup self-test has not passed. Queries remain disabled.");
      return;
    }
    const submittedRevision = this.#resetRevision;
    view.clearMessages();
    view.clearResults();
    this.#setExportState(null);
    this.#cancellationRequested = false;
    this.#single.forget();
    this.#setRunning(true);
    const network = view.networkInput.value as ViewerNetwork;
    view.startDiagnostics(this.#viewerMode, network, DIAGNOSTIC_SOURCES[this.#viewerMode]);
    try {
      // Each run starts its lookup in the boundary, which screens the fields as they are now.
      await this.#run(network);
    } catch (cause) {
      if (submittedRevision === this.#resetRevision) this.#showFailure(cause);
    } finally {
      this.#single.forget();
      this.#setRunning(false);
    }
  }

  /** Runs the lookup that the modes name. */
  async #run(network: ViewerNetwork): Promise<void> {
    const batch = this.#queryMode === "batch";
    const auto = this.#detectionMode === "auto";
    if (batch && auto) await this.#batch.runAutoBatch(network);
    else if (batch) await this.#batch.runBatch(network, this.#viewerMode);
    else if (auto) await this.#single.auto(network);
    else if (this.#viewerMode === "shielded") await this.#single.shielded(network);
    else if (this.#viewerMode === "core") await this.#single.core(network);
    else if (isCoreHashMode(this.#viewerMode)) await this.#single.transaction(network);
    else if (this.#viewerMode === "platform") await this.#single.platform(network);
    else await this.#single.identity(network);
  }

  /** Shows why a query stopped; private material is erased from the fields. */
  #showFailure(cause: unknown): void {
    const view = this.#view;
    if (this.#cancellationRequested) {
      view.setStatus("Query cancelled.");
      view.failDiagnostics(CANCELLED_DETAIL);
      return;
    }
    const message = cause instanceof Error ? cause.message : String(cause);
    if (isPrivateMaterialError(cause)) view.clearQueryInput();
    view.showError(message);
    view.setStatus("");
    view.failDiagnostics(stoppedDetail(message));
  }

  #cancel(): void {
    this.#cancellationRequested = true;
    this.#single.abort();
    this.#view.fields.cancel();
    this.#batch.abort();
    this.#view.showCancellationRequested(this.#viewerMode);
  }

  #reset(): void {
    this.#resetRevision++;
    this.#cancellationRequested = true;
    this.#single.abort();
    this.#retireResult();
    this.#view.resetViewer(this.#viewerMode);
  }

  /**
   * Retires the last query's outcome, the fields aside: its results and the batch's selection, its
   * export and its diagnostics.
   */
  #retireResult(): void {
    this.#batch.reset();
    this.#setExportState(null);
    this.#view.clearResults();
  }

  /**
   * Tells the boundary which type the fields are read as, and on which network: it lets the page
   * see only values that pass that type's check. In the advanced Orchard type every value is a
   * viewing key, so the boundary keeps whatever is typed, an OVK's 64 hex included.
   */
  #routeFields(): void {
    const type: DashLookupType =
      this.#detectionMode === "auto"
        ? "auto"
        : this.#viewerMode === "shielded"
          ? "orchard"
          : this.#viewerMode;
    this.#view.fields.selectDashType(type, this.#view.networkInput.value as ViewerNetwork);
  }

  #setViewerMode(mode: ViewerMode): void {
    if (this.#running || mode === this.#viewerMode) return;
    this.#detectionMode = "advanced";
    this.#viewerMode = mode;
    this.#routeFields();
    this.#view.setDetectionMode(this.#detectionMode, this.#viewerMode);
    this.#view.setViewerMode(mode);
    this.#reset();
    this.#setRunning(false);
  }

  #setQueryMode(mode: ViewerQueryMode): void {
    if (this.#running || mode === this.#queryMode) return;
    this.#queryMode = mode;
    this.#view.setQueryMode(mode, this.#viewerMode);
    this.#reset();
    this.#setRunning(false);
  }

  #setDetectionMode(mode: ViewerDetectionMode): void {
    if (this.#running || mode === this.#detectionMode) return;
    this.#detectionMode = mode;
    this.#routeFields();
    this.#view.setDetectionMode(mode, this.#viewerMode);
    this.#reset();
    this.#setRunning(false);
  }

  /**
   * The startup checks, which the full self-test runs again: the Blob Worker, the public-input
   * guard, the activity states and the Orchard WASM, whose report `orchard` gives. The names of the
   * checks; the first failure throws.
   */
  async #runChecks(orchard: () => Promise<OrchardSelfTestOutcome>): Promise<string[]> {
    await this.#dependencies.runBlobWorkerSelfTest();
    // Secret material is refused before any lookup can be sent.
    const guard = this.#dependencies.runPublicInputGuardSelfTest();
    const activityChecks = ActivityStateSelfTest.run();
    // The Orchard WASM runs, and is checked, inside the boundary only.
    const report = await orchard();
    if (!report.passed) throw new Error(report.message);
    return [...guard, ...activityChecks, ...report.checks, BLOB_WORKER_CHECK];
  }

  async #initializeRuntime(): Promise<void> {
    const view = this.#view;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    const started = performance.now();
    try {
      const checks = await this.#runChecks(() => view.fields.selfTest());
      this.#selfTestPassed = true;
      view.showSelfTestPassed(checks, Math.round(performance.now() - started));
      this.#setRunning(false);
    } catch (cause) {
      this.#failSelfTest(cause, true);
    }
  }

  /** Closes queries after a failed check of the startup or the full self-test. */
  #failSelfTest(cause: unknown, startup: boolean): void {
    this.#selfTestPassed = false;
    this.#view.showSelfTestFailed(cause, startup);
    this.#setRunning(this.#running);
    this.#view.showError(
      `${startup ? "Cryptographic startup self-test" : "The full self-test"} failed. This build will not query or scan wallet activity.`,
    );
  }
}

/** The Viewer's Dash queries over `view`, with the library code `dependencies`. */
export function createActivityViewerController(
  view: ActivityViewerView,
  dependencies: ActivityViewerDependencies,
): { start(): void } {
  const controller = new ActivityViewerController(view, dependencies);
  return { start: () => controller.start() };
}
