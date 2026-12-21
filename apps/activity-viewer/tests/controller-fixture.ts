// The fakes of the Activity Viewer controller's tests: a page view of test controls, its fields in a
// loopback Orchard boundary, and the controller's dependencies.
import { vi } from "vitest";
import { createActivityViewerController } from "../src/controller.js";
import type { ActivityViewerView } from "../src/view.js";
import { FullSelfTestControl, FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";
import { fullSelfTestPage } from "@ckd/test-support/full-self-test-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";
import type { NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import type { ShieldedPageSource, ViewerNetwork } from "@ckd/dash-network/types.js";
import {
  orchardLoopback,
  type LoopbackFieldText,
  type OrchardLoopback,
} from "./orchard-boundary-loopback.js";

export class TestControl extends EventTarget {
  disabled = false;
  hidden = false;
  value = "";
  dataset: Record<string, string> = {};

  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

export class TestForm extends TestControl {
  submit(): void {
    this.dispatchEvent(new Event("submit", { cancelable: true }));
  }
}

export async function settle(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/** Resolves once the startup checks, the boundary's self-test message among them, have ended. */
export async function started(view: ActivityViewerView): Promise<void> {
  await vi.waitFor(() => {
    const ended =
      vi.mocked(view.showSelfTestPassed).mock.calls.length +
      vi.mocked(view.showSelfTestFailed).mock.calls.length;
    if (ended === 0) throw new Error("The startup checks are still running.");
  });
}

export function testWindow() {
  return {
    addEventListener: vi.fn(),
    setTimeout(callback: () => void): number {
      return globalThis.setTimeout(callback, 0) as unknown as number;
    },
  };
}

/** The boundary's field text of each test view, and its loopback once the controller starts. */
export const boundaryFields = new WeakMap<
  object,
  { text: LoopbackFieldText; loopback?: OrchardLoopback }
>();
export const loopbacks: OrchardLoopback[] = [];

/**
 * A control whose value a test types into the boundary's field `field`. A test awaits the fields'
 * settle first, as a person types only once a mode change has reached the boundary.
 */
export function boundaryField(view: object, field: keyof LoopbackFieldText) {
  return {
    get value(): string {
      return boundaryFields.get(view)!.text[field];
    },
    set value(text: string) {
      const state = boundaryFields.get(view)!;
      if (state.loopback === undefined) state.text[field] = text;
      else state.loopback.type(field, text);
    },
  };
}

export function testView() {
  const form = new TestForm();
  const cancelButton = new TestControl();
  const clearButton = new TestControl();
  const revealButton = new TestControl();
  const revealBatchButton = new TestControl();
  const exportCsvButton = new TestControl();
  const exportXlsxButton = new TestControl();
  const exportJsonButton = new TestControl();
  const coreMode = new TestControl();
  coreMode.dataset.viewerMode = "core";
  const shieldedMode = new TestControl();
  shieldedMode.dataset.viewerMode = "shielded";
  const identityMode = new TestControl();
  identityMode.dataset.viewerMode = "identity";
  const singleQueryMode = new TestControl();
  singleQueryMode.dataset.queryMode = "single";
  const batchQueryMode = new TestControl();
  batchQueryMode.dataset.queryMode = "batch";
  const autoDetectionMode = new TestControl();
  autoDetectionMode.dataset.detectionMode = "auto";
  const advancedDetectionMode = new TestControl();
  advancedDetectionMode.dataset.detectionMode = "advanced";
  const batchConcurrencyInput = new TestControl();
  batchConcurrencyInput.value = "2";
  const keyCapabilityInput = new TestControl();
  keyCapabilityInput.value = "automatic";
  const networkInput = new TestControl();
  networkInput.value = "mainnet";
  const historyLimitInput = new TestControl();
  historyLimitInput.value = "10";
  const passport = fullSelfTestPage("viewer-");
  const fullSelfTestParts = new FullSelfTestParts();
  // The page whose parts register their wipes; the button stands for its Clear all (ClearButtons).
  const page = {};
  clearButton.addEventListener("click", () => clearAll(page));
  const view = {
    document: page,
    handOverClear: vi.fn(),
    clearHandedOver: () => false,
    form,
    fullSelfTestParts,
    fullSelfTest: FullSelfTestControl.install(passport.document, "viewer-", fullSelfTestParts),
    cancelButton,
    revealButton,
    revealBatchButton,
    exportCsvButton,
    exportXlsxButton,
    exportJsonButton,
    modeButtons: [coreMode, identityMode, shieldedMode],
    queryModeButtons: [singleQueryMode, batchQueryMode],
    detectionModeButtons: [autoDetectionMode, advancedDetectionMode],
    batchConcurrencyInput,
    keyCapabilityInput,
    networkInput,
    historyLimitInput,
    setRunning: vi.fn(),
    setExportAvailable: vi.fn(),
    setExportBusy: vi.fn(),
    showError: vi.fn(),
    setStatus: vi.fn(),
    clearMessages: vi.fn(),
    clearResults: vi.fn(),
    renderBatchResults: vi.fn(),
    hideBatchResults: vi.fn(),
    renderShielded: vi.fn(),
    renderCore: vi.fn(),
    renderPlatform: vi.fn(),
    renderIdentity: vi.fn(),
    setDiagnosticDetail: vi.fn(),
    addRemoteDuration: vi.fn(),
    recordRequest: vi.fn(),
    recordRequests: vi.fn(),
    setDiagnosticProof: vi.fn(),
    setDiagnosticRemoteTime: vi.fn(),
    addLocalDuration: vi.fn(),
    updateTiming: vi.fn(),
    finishDiagnostics: vi.fn(),
    failDiagnostics: vi.fn(),
    setRequestCount: vi.fn(),
    setDiagnosticSource: vi.fn(),
    startDiagnostics: vi.fn(),
    showCancellationRequested: vi.fn(),
    resetViewer: vi.fn(() => view.fields.clear()),
    setViewerMode: vi.fn(),
    setDetectionMode: vi.fn(),
    setDiagnosticMode: vi.fn(),
    setQueryMode: vi.fn(),
    showSelfTestPassed: vi.fn(),
    showSelfTestFailed: vi.fn(),
    toggleViewingKeyReveal: vi.fn(),
    updateInputMode: vi.fn(),
    clearQueryInput: vi.fn(() => view.fields.clear()),
  } as unknown as ActivityViewerView;
  boundaryFields.set(view, { text: { single: "viewing-key", batch: "" } });
  return {
    view,
    passport,
    controls: {
      form,
      cancelButton,
      clearButton,
      identityMode,
      shieldedMode,
      batchQueryMode,
      autoDetectionMode,
      advancedDetectionMode,
      viewingKeyInput: boundaryField(view, "single"),
      batchInput: boundaryField(view, "batch"),
      exportCsvButton,
      exportXlsxButton,
      exportJsonButton,
    },
  };
}

export function testDependencies(
  viewingKey: NormalizedViewingKey,
  stream: (options: {
    isCancelled(): boolean;
  }) => Promise<{ complete: boolean; terminalPosition: bigint }>,
  connect: () => Promise<void> = async () => {},
  overrides: Record<string, unknown> = {},
) {
  class Ledger {
    readonly #kind: NormalizedViewingKey["kind"];

    constructor(kind: NormalizedViewingKey["kind"]) {
      this.#kind = kind;
    }

    snapshot() {
      return {
        records: [],
        scannedNotes: 0n,
        balance: 0n,
        receivedExternal: 0n,
        sentExternal: 0n,
        selfOrChange: 0n,
        receivedVisible: 0n,
        sentVisible: 0n,
        proofHeight: 0n,
        protocolVersion: 0,
        complete: true,
        keyKind: this.#kind,
      };
    }

    applyPage(): void {}
  }
  class Source {
    async connect(): Promise<void> {
      await connect();
    }
    async fetchPage(): Promise<never> {
      throw new Error("not used");
    }
  }
  return {
    ShieldedActivityLedger: Ledger,
    DashEvoShieldedSource: Source,
    DashPlatformAddressSource: class {},
    DashPlatformIdentitySource: class {},
    assertCanonicalViewingKey: vi.fn(),
    assertPublicLookupInput: vi.fn(),
    createViewerExport: vi.fn(),
    createViewerWorkbookExport: vi.fn(),
    detectViewerInput: vi.fn((value) => ({ mode: "core", value, explicit: false })),
    downloadBlob: vi.fn(),
    downloadText: vi.fn(),
    normalizeViewingKey: vi.fn(() => viewingKey),
    normalizeIdentityLookupInput: vi.fn(),
    queryCoreAddress: vi.fn(),
    queryPlatformAddressHistory: vi.fn(),
    queryPlatformIdentityHistory: vi.fn(),
    runBlobWorkerSelfTest: vi.fn(async () => 1),
    runPublicInputGuardSelfTest: vi.fn(() => ["guard fixture"]),
    streamShieldedPages: vi.fn(stream),
    scanEncryptedPage: vi.fn(),
    ...overrides,
  } as unknown as TestDependencies;
}

/** The page's dependencies and, for the boundary in the loopback, its Orchard library code. */
export type TestDependencies = Parameters<typeof createActivityViewerController>[1] &
  Omit<
    Parameters<typeof orchardLoopback>[1],
    "pageSize" | "emptyConfirmations" | "maxPagesPerScan" | "yieldTurn"
  > & {
    DashEvoShieldedSource: new (network: ViewerNetwork) => ShieldedPageSource;
  };

/** The controller over the view, with the view's boundary in a loopback of the test's code. */
export function createController(
  view: ActivityViewerView,
  dependencies: TestDependencies,
): ReturnType<typeof createActivityViewerController> {
  const state = boundaryFields.get(view)!;
  const loopback = orchardLoopback(
    state.text,
    {
      ShieldedActivityLedger: dependencies.ShieldedActivityLedger,
      normalizeViewingKey: dependencies.normalizeViewingKey,
      assertCanonicalViewingKey: dependencies.assertCanonicalViewingKey,
      scanEncryptedPage: dependencies.scanEncryptedPage,
      streamShieldedPages: dependencies.streamShieldedPages,
      ...(dependencies.runOrchardRuntimeSelfTest === undefined
        ? {}
        : { runOrchardRuntimeSelfTest: dependencies.runOrchardRuntimeSelfTest }),
      pageSize: 2048,
      emptyConfirmations: 2,
      maxPagesPerScan: 4096,
      yieldTurn: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    },
    (network) => new dependencies.DashEvoShieldedSource(network),
  );
  state.loopback = loopback;
  loopbacks.push(loopback);
  (view as { fields: unknown }).fields = loopback.client;
  return createActivityViewerController(view, dependencies);
}
