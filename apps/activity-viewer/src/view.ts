import { ReleasePassport } from "@ckd/ui/release-passport.js";
import { DashHistoryBudget } from "@ckd/dash-network/history-budget.js";
import { requireIdElement } from "@ckd/ui/dom.js";
import { installArrowKeys, markRadio } from "@ckd/ui/tabs.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import {
  PassportSelfTest,
  SELF_TEST_TEXT,
  SelfTestFailureLine,
  announceSelfTestPassed,
} from "@ckd/ui/passport-self-test.js";
import { FullSelfTestControl, FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";
import type { BUILD_INFO } from "@ckd/build-info";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import { createActivityRenderers, formatDate } from "./activity-renderers.js";
import { createActivityResultsView } from "./activity-results-view.js";
import { createCoreTransactionResultsView } from "./core-transaction-results-view.js";
import type { OrchardBoundaryFields } from "./orchard-boundary-client.js";
import {
  ADVANCED_PRESENTATIONS,
  autoPresentation,
  type InputState,
  type ModePresentation,
} from "./input-mode-presentation.js";
import type {
  ViewerBatchResultOption,
  ViewerDetectionMode,
  ViewerMode,
  ViewerQueryMode,
} from "./view-types.js";

export type {
  ViewerBatchResultOption,
  ViewerDetectionMode,
  ViewerMode,
  ViewerQueryMode,
} from "./view-types.js";

/** The elements of the Viewer's page that its view reads and writes. */
function viewerElements(document: Document) {
  const required = <T extends HTMLElement>(id: string): T =>
    requireIdElement<T>(document, id, "Activity Viewer template");
  const all = (selector: string): HTMLButtonElement[] => [
    ...document.querySelectorAll<HTMLButtonElement>(selector),
  ];
  return {
    form: required<HTMLFormElement>("viewer-form"),
    networkInput: required<HTMLSelectElement>("viewer-network"),
    keyCapabilityInput: required<HTMLSelectElement>("viewer-key-capability"),
    capabilityControls: required<HTMLDivElement>("viewer-capability-controls"),
    historyField: required<HTMLDivElement>("viewer-history-field"),
    historyLimitInput: required<HTMLInputElement>("viewer-history-limit"),
    batchControls: required<HTMLDivElement>("viewer-batch-controls"),
    batchConcurrencyInput: required<HTMLSelectElement>("viewer-batch-concurrency"),
    boundaryFrame: required<HTMLIFrameElement>("viewer-orchard-boundary"),
    advancedModes: required<HTMLDivElement>("viewer-advanced-modes"),
    inputLabel: required<HTMLLabelElement>("viewer-input-label"),
    inputHelp: required<HTMLParagraphElement>("viewer-input-help"),
    keyMode: required<HTMLSpanElement>("viewer-key-mode"),
    privacyChip: required<HTMLElement>("viewer-privacy-chip"),
    revealButton: required<HTMLButtonElement>("reveal-viewing-key"),
    revealBatchButton: required<HTMLButtonElement>("reveal-batch-input"),
    scanButton: required<HTMLButtonElement>("scan-button"),
    scanButtonLabel: required<HTMLSpanElement>("scan-button-label"),
    cancelButton: required<HTMLButtonElement>("cancel-button"),
    errorBox: required<HTMLDivElement>("viewer-error"),
    statusBox: required<HTMLDivElement>("viewer-status"),
    results: required<HTMLElement>("viewer-results"),
    resultsHeading: required<HTMLHeadingElement>("viewer-results-heading"),
    resultsDescription: required<HTMLParagraphElement>("viewer-results-description"),
    batchResults: required<HTMLDivElement>("viewer-batch-results"),
    resultHelp: required<HTMLElement>("viewer-result-help"),
    summary: required<HTMLDivElement>("viewer-summary"),
    activityList: required<HTMLDivElement>("viewer-activity"),
    completeness: required<HTMLParagraphElement>("viewer-completeness"),
    ledgerTitle: required<HTMLElement>("viewer-ledger-title"),
    ledgerOrder: required<HTMLElement>("viewer-ledger-order"),
    exportActions: required<HTMLElement>("viewer-export-actions"),
    exportCsvButton: required<HTMLButtonElement>("viewer-export-csv"),
    exportXlsxButton: required<HTMLButtonElement>("viewer-export-xlsx"),
    exportJsonButton: required<HTMLButtonElement>("viewer-export-json"),
    diagnosticState: required<HTMLElement>("diagnostic-state"),
    diagnosticMode: required<HTMLElement>("diagnostic-mode"),
    diagnosticSource: required<HTMLElement>("diagnostic-source"),
    diagnosticRequests: required<HTMLElement>("diagnostic-requests"),
    diagnosticProof: required<HTMLElement>("diagnostic-proof"),
    diagnosticRemoteTime: required<HTMLElement>("diagnostic-remote-time"),
    diagnosticTiming: required<HTMLElement>("diagnostic-timing"),
    diagnosticDetail: required<HTMLElement>("diagnostic-detail"),
    selfTestStatus: required<HTMLElement>("viewer-crypto-self-test-status"),
    selfTestDetails: required<HTMLElement>("viewer-crypto-self-test-details"),
    selfTestSummary: required<HTMLElement>("viewer-self-test-summary"),
    addressSelfTestSummary: required<HTMLElement>("viewer-address-self-test-summary"),
    runtimeStatus: required<HTMLElement>("viewer-runtime"),
    modeButtons: all("[data-viewer-mode]"),
    queryModeButtons: all("[data-query-mode]"),
    detectionModeButtons: all("[data-detection-mode]"),
  };
}

type ViewerElements = ReturnType<typeof viewerElements>;

/**
 * The diagnostics panel: a query's state, mode, source, requests, proof, remote time and timing.
 * `methods` are the view's; `reset` shows no query, for the mode `label` names.
 */
function createDiagnostics(elements: ViewerElements) {
  let queryStarted = 0;
  let requestCount = 0;
  let remoteDuration = 0;
  let localDuration = 0;
  const setState = (state: "idle" | "running" | "passed" | "failed", label: string): void => {
    elements.diagnosticState.className = `diagnostic-state ${state}`;
    elements.diagnosticState.textContent = label;
  };
  const showRequests = (): void => {
    elements.diagnosticRequests.textContent = requestCount.toLocaleString();
  };
  const updateTiming = (): void => {
    const total = Math.round(performance.now() - queryStarted);
    elements.diagnosticTiming.textContent = `remote ${Math.round(remoteDuration)} ms · local ${Math.round(localDuration)} ms · total ${total} ms`;
  };
  const end = (state: "passed" | "failed", label: string, detail: string): void => {
    updateTiming();
    showRequests();
    elements.diagnosticDetail.textContent = detail;
    setState(state, label);
  };
  const methods = {
    setDiagnosticMode(mode: ViewerMode | "auto" | "mixed", network: string): void {
      elements.diagnosticMode.textContent = `${mode} · ${network}`;
    },
    startDiagnostics(
      mode: ViewerMode | "auto" | "mixed",
      network: ViewerNetwork,
      source: string,
    ): void {
      queryStarted = performance.now();
      requestCount = 0;
      remoteDuration = 0;
      localDuration = 0;
      setState("running", "Running");
      methods.setDiagnosticMode(mode, network);
      elements.diagnosticSource.textContent = source;
      elements.diagnosticRequests.textContent = "0";
      elements.diagnosticProof.textContent = "Pending";
      elements.diagnosticRemoteTime.textContent = "—";
      elements.diagnosticTiming.textContent = "Running…";
      elements.diagnosticDetail.textContent = "Input validation started.";
    },
    addRemoteDuration(duration: number): void {
      remoteDuration += duration;
    },
    addLocalDuration(duration: number): void {
      localDuration += duration;
    },
    recordRequest(): void {
      requestCount += 1;
      showRequests();
    },
    recordRequests(count: number): void {
      requestCount += count;
      showRequests();
    },
    setRequestCount(count: number): void {
      requestCount = count;
      showRequests();
    },
    setDiagnosticProof(value: string): void {
      elements.diagnosticProof.textContent = value;
    },
    setDiagnosticRemoteTime(timestampMs: number | bigint | null): void {
      elements.diagnosticRemoteTime.textContent = formatDate(timestampMs);
    },
    setDiagnosticSource(value: string): void {
      elements.diagnosticSource.textContent = value;
    },
    setDiagnosticDetail(value: string): void {
      elements.diagnosticDetail.textContent = value;
    },
    updateTiming,
    finishDiagnostics(detail: string): void {
      end("passed", "Complete", detail);
    },
    failDiagnostics(detail: string): void {
      end("failed", "Stopped", detail);
    },
  };
  const reset = (label: ViewerMode | "auto"): void => {
    setState("idle", "Idle");
    methods.setDiagnosticMode(label, elements.networkInput.value);
    elements.diagnosticSource.textContent = "Not connected";
    elements.diagnosticRequests.textContent = "0";
    elements.diagnosticProof.textContent = "—";
    elements.diagnosticRemoteTime.textContent = "—";
    elements.diagnosticTiming.textContent = "—";
    elements.diagnosticDetail.textContent =
      "Enter an input and start a query. Failures are reported at the exact stage that stopped.";
  };
  return { methods, reset };
}

type ViewerDiagnostics = ReturnType<typeof createDiagnostics>;

/** The page's error and status messages, its batch result buttons and its export buttons. */
function createMessagesView(document: Document, elements: ViewerElements) {
  const { errorBox, statusBox, results, batchResults, exportActions } = elements;
  const exportButtons = [
    elements.exportCsvButton,
    elements.exportXlsxButton,
    elements.exportJsonButton,
  ];
  return {
    showError(message: string): void {
      errorBox.textContent = message;
      errorBox.hidden = false;
    },
    setStatus(message: string): void {
      statusBox.textContent = message;
      statusBox.hidden = message.length === 0;
    },
    clearMessages(): void {
      errorBox.textContent = "";
      errorBox.hidden = true;
      statusBox.textContent = "";
      statusBox.hidden = true;
    },
    clearResults(): void {
      results.hidden = true;
      batchResults.hidden = true;
      batchResults.replaceChildren();
      elements.summary.replaceChildren();
      elements.activityList.replaceChildren();
    },
    renderBatchResults(
      options: readonly ViewerBatchResultOption[],
      activeId: string | null,
      activate: (id: string) => void,
    ): void {
      batchResults.replaceChildren(
        ...options.map((option) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = `viewer-batch-result ${option.status}${option.id === activeId ? " active" : ""}`;
          button.textContent = option.label;
          button.disabled = option.status === "failed";
          button.setAttribute("aria-pressed", String(option.id === activeId));
          if (option.error !== undefined) button.title = option.error;
          if (option.status === "complete")
            button.addEventListener("click", () => activate(option.id));
          return button;
        }),
      );
      batchResults.hidden = options.length === 0;
    },
    hideBatchResults(): void {
      batchResults.hidden = true;
      batchResults.replaceChildren();
    },
    setExportAvailable(available: boolean): void {
      exportActions.hidden = !available;
      for (const button of exportButtons) button.disabled = !available;
    },
    setExportBusy(busy: boolean): void {
      exportActions.setAttribute("aria-busy", String(busy));
      for (const button of exportButtons) button.disabled = busy;
    },
  };
}

/** The label of the address checks' line in the Self-test cell. */
const ADDRESS_CHECKS_LABEL = "Address checks: ";

/**
 * The self-tests' results, as the page shows them: the startup core checks and, in a build with
 * coins besides Dash, the address checks, each on its own line of the Self-test cell, so that a
 * pass of one never hides a failure of the other; then the full self-test, which runs both again.
 * Every stage names a failed check on the same line under the grid.
 */
function createSelfTestView(document: Document, elements: ViewerElements) {
  const { selfTestStatus, runtimeStatus } = elements;
  const summary = new PassportSelfTest(elements.selfTestSummary);
  const addressSummary = new PassportSelfTest(
    elements.addressSelfTestSummary,
    ADDRESS_CHECKS_LABEL,
  );
  const failure = new SelfTestFailureLine(elements.selfTestDetails);
  // The parts come from the code that runs them at startup: Dash's checks, then the address checks.
  const fullSelfTestParts = new FullSelfTestParts();
  fullSelfTestParts.note(SELF_TEST_TEXT.startupChecksOnly);
  const fullSelfTest = FullSelfTestControl.install(document, "viewer-", fullSelfTestParts);
  const blocked = (): void => {
    selfTestStatus.classList.remove("checking", "passed");
    selfTestStatus.classList.add("failed");
    selfTestStatus.textContent = SELF_TEST_TEXT.badgeFailed;
    runtimeStatus.textContent = "Blocked · self-test failure";
  };
  return {
    fullSelfTestParts,
    fullSelfTest,
    /** Opens the full self-test while a query may start, unless a check has failed. */
    setFullSelfTestReady(ready: boolean): void {
      fullSelfTest.enabled = ready && failure.checks.length === 0;
    },
    /** `durationMs` is the time of every startup check, the Blob Worker's included. */
    showSelfTestPassed(checks: readonly string[], durationMs: number): void {
      summary.passed(checks.length, durationMs);
      announceSelfTestPassed(document, "startup", checks);
      // A failure of the address checks keeps the badge and the runtime blocked.
      if (failure.checks.length > 0) return;
      selfTestStatus.classList.remove("checking", "failed");
      selfTestStatus.classList.add("passed");
      selfTestStatus.textContent = SELF_TEST_TEXT.badgePassed;
      // One part a line: the passport shows each on its own (no line starts with a separator).
      runtimeStatus.textContent =
        "Core, Platform, Identity & Orchard network reads\nOrchard key processing local\nBlob Worker verified";
    },
    /** A failed check of the startup core checks or, with `startup` false, of the full self-test. */
    showSelfTestFailed(cause: unknown, startup = true): void {
      const check = failure.add(cause);
      // The full self-test's failure shows on its own "Full:" line.
      if (startup) summary.failed([check]);
      blocked();
    },
    showAddressChecksPassed(checks: readonly string[]): void {
      addressSummary.passed(checks.length);
      announceSelfTestPassed(document, "startup", checks);
    },
    showAddressChecksFailed(cause: unknown): void {
      failure.add(cause);
      addressSummary.failed();
      blocked();
    },
  };
}

/**
 * Whether each field shows dots, applied to the boundary's own fields, and the Show/Hide buttons
 * that reveal them.
 */
function createConcealment(elements: ViewerElements, fields: OrchardBoundaryFields) {
  const { revealButton, revealBatchButton } = elements;
  const state = { single: false, batch: false };
  const conceal = (single: boolean, batch: boolean): void => {
    state.single = single;
    state.batch = batch;
    fields.setConcealed(single, batch);
  };
  const setSingle = (revealed: boolean): void =>
    SecretToggle.present(revealButton, revealed, { subject: "viewing key", short: true });
  const setBatch = (revealed: boolean): void =>
    SecretToggle.present(revealBatchButton, revealed, { subject: "batch input", short: true });
  setSingle(false);
  setBatch(false);
  return {
    state,
    conceal,
    /** Whether the person pressed `button` to show what its field holds. */
    revealed: (button: HTMLButtonElement): boolean =>
      button.getAttribute("aria-pressed") === "true",
    /** Puts the batch field's button back to Show. */
    resetBatchButton: (): void => setBatch(false),
    /** Puts both buttons back to Show. */
    resetButtons(): void {
      setSingle(false);
      setBatch(false);
    },
    /** Shows or hides what the field of `queryMode` holds. */
    toggle(queryMode: ViewerQueryMode): void {
      if (queryMode === "batch") {
        const revealing = state.batch;
        conceal(state.single, !revealing);
        setBatch(revealing);
      } else {
        const revealing = state.single;
        conceal(!revealing, state.batch);
        setSingle(revealing);
      }
    },
  };
}

type Concealment = ReturnType<typeof createConcealment>;

/** Applies `presentation` to the fields, their label, help, Show buttons and scan button. */
function applyPresentation(
  document: Document,
  elements: ViewerElements,
  fields: OrchardBoundaryFields,
  concealment: Concealment,
  presentation: ModePresentation,
): void {
  const privacyText = elements.privacyChip.lastChild;
  if (privacyText === null) throw new Error("The Viewer page lost the privacy chip text.");
  privacyText.textContent = presentation.privacy;
  elements.capabilityControls.hidden = !presentation.capability;
  elements.historyField.hidden = !presentation.history;
  elements.revealButton.hidden = !presentation.reveal.single;
  elements.revealBatchButton.hidden = !presentation.reveal.batch;
  concealment.conceal(presentation.concealed.single, presentation.concealed.batch);
  fields.setPlaceholders(presentation.placeholders.single, presentation.placeholders.batch);
  // The label above the fields, and the boundary's fields for assistive technology.
  elements.inputLabel.replaceChildren(
    document.createTextNode(`${presentation.label} `),
    elements.keyMode,
  );
  fields.setLabel(presentation.label);
  elements.keyMode.textContent = presentation.keyMode;
  const { help } = presentation;
  if (typeof help === "string") elements.inputHelp.textContent = help;
  else
    elements.inputHelp.replaceChildren(
      Object.assign(document.createElement("strong"), { textContent: help.lead }),
      document.createTextNode(help.text),
    );
  elements.scanButtonLabel.textContent = presentation.scanLabel;
}

/** Checks the one choice of `buttons` that `active` names, in its radio group. */
function checkOnly(
  buttons: readonly HTMLButtonElement[],
  active: (button: HTMLButtonElement) => boolean,
): void {
  for (const button of buttons) markRadio(button, active(button));
}

/**
 * What the page knows of the fields in `queryMode` and of its controls. While a person types, the
 * page knows the fields' kinds and shapes only, never a value.
 */
function inputState(
  elements: ViewerElements,
  fields: OrchardBoundaryFields,
  concealment: Concealment,
  queryMode: ViewerQueryMode,
): InputState {
  const single = fields.singleSummary();
  const batch = fields.batchSummary();
  return {
    queryMode,
    network: elements.networkInput.value,
    batchCount: queryMode === "batch" ? batch.lines : 1,
    orchard: queryMode === "batch" ? batch.orchard : single?.kind === "orchard",
    lookup: single?.kind === "public" ? single.lookup : null,
    shape: single?.kind === "orchard" ? single.shape : undefined,
    outgoing: elements.keyCapabilityInput.value === "outgoing",
    revealed: {
      single: concealment.revealed(elements.revealButton),
      batch: concealment.revealed(elements.revealBatchButton),
    },
  };
}

/** Whether a query runs, and the modes the page's controls follow while none does. */
interface RunState {
  readonly running: boolean;
  readonly selfTestPassed: boolean;
  readonly mode: ViewerMode;
  readonly detectionMode: ViewerDetectionMode;
  readonly queryMode: ViewerQueryMode;
}

/**
 * Disables the page's controls and fields while a query runs, and enables those of the modes when
 * none does; the scan button stays closed until the startup self-test passed.
 */
function applyRunning(
  document: Document,
  elements: ViewerElements,
  fields: OrchardBoundaryFields,
  state: RunState,
): void {
  const { running, mode, detectionMode } = state;
  const coinInput = document.querySelector<HTMLSelectElement>("#viewer-coin");
  if (coinInput !== null) coinInput.disabled = running;
  document.body.classList.toggle("viewer-is-scanning", running);
  elements.scanButton.disabled = running || !state.selfTestPassed;
  elements.networkInput.disabled = running;
  elements.keyCapabilityInput.disabled =
    running || detectionMode !== "advanced" || mode !== "shielded";
  elements.historyLimitInput.disabled =
    running || (detectionMode === "advanced" && mode === "shielded");
  elements.batchConcurrencyInput.disabled = running || state.queryMode !== "batch";
  fields.setDisabled(running);
  for (const button of [
    elements.revealButton,
    elements.revealBatchButton,
    ...elements.modeButtons,
    ...elements.queryModeButtons,
    ...elements.detectionModeButtons,
  ])
    button.disabled = running;
  elements.cancelButton.disabled = !running;
}

/** Empties the page's results, batch list and messages. */
function clearPage(elements: ViewerElements): void {
  for (const element of [elements.summary, elements.activityList, elements.batchResults])
    element.replaceChildren();
  for (const element of [elements.batchResults, elements.results, elements.errorBox])
    element.hidden = true;
  elements.errorBox.textContent = "";
  elements.statusBox.textContent = "";
  elements.statusBox.hidden = true;
}

/**
 * The page's modes and controls: Auto detection or an advanced type, a single lookup or a batch,
 * whether a query runs, and how the fields are presented in each of them. `queryReady` hears
 * whether a query may start now, which opens the full self-test too.
 */
function createModeView(
  document: Document,
  elements: ViewerElements,
  fields: OrchardBoundaryFields,
  diagnostics: ViewerDiagnostics,
  queryReady: (ready: boolean) => void,
) {
  let queryRunning = false;
  let cryptoReady = false;
  let activeMode: ViewerMode = "shielded";
  let queryMode: ViewerQueryMode = "single";
  let detectionMode: ViewerDetectionMode = "auto";
  const concealment = createConcealment(elements, fields);
  const updateInputMode = (mode: ViewerMode): void => {
    // With another coin selected, its own label and placeholder are shown (external-activity.ts);
    // Dash's must not replace them when a field is typed in or the network changes.
    const coin = document.querySelector<HTMLSelectElement>("#viewer-coin");
    if (coin !== null && coin.value !== "dash") return;
    const auto = detectionMode === "auto";
    if (!auto && mode !== "shielded") concealment.resetBatchButton();
    const presentation = auto ? autoPresentation : ADVANCED_PRESENTATIONS[mode];
    applyPresentation(
      document,
      elements,
      fields,
      concealment,
      presentation(inputState(elements, fields, concealment, queryMode)),
    );
    diagnostics.methods.setDiagnosticMode(auto ? "auto" : mode, elements.networkInput.value);
  };
  const setRunning = (value: boolean, selfTestPassed: boolean, mode: ViewerMode): void => {
    queryRunning = value;
    cryptoReady = selfTestPassed;
    activeMode = mode;
    applyRunning(document, elements, fields, {
      running: value,
      selfTestPassed,
      mode,
      detectionMode,
      queryMode,
    });
    queryReady(selfTestPassed && !value);
  };
  return {
    setDetectionMode(mode: ViewerDetectionMode, viewerMode: ViewerMode): void {
      detectionMode = mode;
      elements.advancedModes.hidden = mode !== "advanced";
      checkOnly(elements.detectionModeButtons, (button) => button.dataset.detectionMode === mode);
      updateInputMode(viewerMode);
    },
    setQueryMode(mode: ViewerQueryMode, viewerMode: ViewerMode): void {
      queryMode = mode;
      fields.setQueryMode(mode);
      elements.boundaryFrame.classList.toggle("batch", mode === "batch");
      elements.batchControls.hidden = mode !== "batch";
      checkOnly(elements.queryModeButtons, (button) => button.dataset.queryMode === mode);
      updateInputMode(viewerMode);
    },
    setViewerMode(mode: ViewerMode): void {
      checkOnly(elements.modeButtons, (button) => button.dataset.viewerMode === mode);
    },
    updateInputMode,
    canStartQuery: (): boolean => cryptoReady && !queryRunning,
    isQueryRunning: (): boolean => queryRunning,
    setExternalRunning: (value: boolean): void => setRunning(value, cryptoReady, activeMode),
    setRunning,
    showCancellationRequested(mode: ViewerMode): void {
      elements.cancelButton.disabled = true;
      elements.statusBox.textContent =
        mode === "shielded" && detectionMode === "advanced"
          ? "Cancellation requested; waiting for the current verified DAPI page…"
          : "Cancellation requested; waiting for the current network operation…";
      elements.statusBox.hidden = false;
    },
    toggleViewingKeyReveal(mode: ViewerMode): void {
      if (mode !== "shielded" && detectionMode !== "auto") return;
      concealment.toggle(queryMode);
    },
    resetViewer(mode: ViewerMode): void {
      fields.clear();
      const keysOnly = detectionMode === "advanced" && mode === "shielded";
      concealment.conceal(keysOnly, keysOnly);
      concealment.resetButtons();
      clearPage(elements);
      diagnostics.reset(detectionMode === "auto" ? "auto" : mode);
      updateInputMode(mode);
    },
    clearQueryInput(): void {
      fields.clear();
      concealment.conceal(false, false);
      concealment.resetButtons();
    },
  };
}

/**
 * The Viewer's page view. `fields` are the lookup fields, kept in the Orchard boundary: the view
 * presents them and reads only their public values and the shapes of kept ones.
 */
export function createActivityViewerView(
  document: Document,
  buildInfo: typeof BUILD_INFO,
  fields: OrchardBoundaryFields,
) {
  const elements = viewerElements(document);
  for (const group of [
    elements.modeButtons,
    elements.queryModeButtons,
    elements.detectionModeButtons,
  ])
    installArrowKeys(group);
  const { historyLimitInput } = elements;
  historyLimitInput.min = String(DashHistoryBudget.minimum);
  historyLimitInput.max = String(DashHistoryBudget.maximum);
  historyLimitInput.value = String(DashHistoryBudget.defaultLimit);
  const resultElements = {
    document,
    results: elements.results,
    resultsHeading: elements.resultsHeading,
    resultsDescription: elements.resultsDescription,
    resultHelp: elements.resultHelp,
    summary: elements.summary,
    activityList: elements.activityList,
    completeness: elements.completeness,
    ledgerTitle: elements.ledgerTitle,
    ledgerOrder: elements.ledgerOrder,
    renderers: createActivityRenderers(document),
  };
  const activityResults = createActivityResultsView(resultElements);
  const transactionResults = createCoreTransactionResultsView(resultElements);
  new ReleasePassport(document, "viewer-").populate(buildInfo);
  const diagnostics = createDiagnostics(elements);
  const selfTests = createSelfTestView(document, elements);
  // Clear all is the Dash queries' until the external lookups take it over (handOverClear).
  let clearOwnedElsewhere = (): boolean => false;
  return {
    document,
    /**
     * Gives Clear all to the external lookups while `owns()` holds: the Dash queries' own wipe
     * leaves the page alone then (`clearHandedOver`).
     */
    handOverClear(owns: () => boolean): void {
      clearOwnedElsewhere = owns;
    },
    /** True while Clear all belongs to the external lookups. */
    clearHandedOver: (): boolean => clearOwnedElsewhere(),
    form: elements.form,
    networkInput: elements.networkInput,
    keyCapabilityInput: elements.keyCapabilityInput,
    historyLimitInput,
    fields,
    batchConcurrencyInput: elements.batchConcurrencyInput,
    revealButton: elements.revealButton,
    revealBatchButton: elements.revealBatchButton,
    cancelButton: elements.cancelButton,
    exportCsvButton: elements.exportCsvButton,
    exportXlsxButton: elements.exportXlsxButton,
    exportJsonButton: elements.exportJsonButton,
    modeButtons: elements.modeButtons,
    queryModeButtons: elements.queryModeButtons,
    detectionModeButtons: elements.detectionModeButtons,
    ...activityResults,
    ...transactionResults,
    ...createMessagesView(document, elements),
    ...diagnostics.methods,
    ...createModeView(document, elements, fields, diagnostics, (ready) =>
      selfTests.setFullSelfTestReady(ready),
    ),
    ...selfTests,
  };
}

export type ActivityViewerView = ReturnType<typeof createActivityViewerView>;
