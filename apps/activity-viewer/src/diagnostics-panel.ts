// The diagnostics panel of the Viewer's page: the state, mode, source, requests, proof, remote time
// and timing of the last query. Every lookup reports there, Dash's and the other coins', and each
// one starts from an empty panel. Dash's queries count their requests and split remote from local
// time; the lookups of the other coins count neither, and the panel says so instead of showing zero.
import { requireIdElement } from "@ckd/ui/dom.js";
import type { ViewerMode } from "./view-types.js";

/** What the panel shows for a figure that the query does not measure (AUD-042-UI006). */
const NOT_MEASURED = "Not measured";
/** What the panel shows for a figure that is not known yet, or not reported. */
const NONE = "—";

/** The detail line of a query that a person cancelled. */
export const CANCELLED_DETAIL = "Cancelled by the user. No additional results were applied.";

/** The detail line of a query that stopped with the error `message`. */
export function stoppedDetail(message: string): string {
  return `Stopped during the current stage. Error: ${message}`;
}

/**
 * What a lookup of a coin besides Dash shows in the panel, which counts no requests and no remote
 * time. The page's results clear (clearResults) puts the panel back to Idle.
 */
export interface LookupDiagnostics {
  /** Names the coin and the network of the lookups on the mode line. */
  setMode(mode: string, network: string): void;
  /** A lookup started: Running, every figure of the last query cleared, `detail` below. */
  start(detail: string): void;
  /** The lookup ended with results read from `source`, at `proof`. */
  finish(source: string, proof: string): void;
  /** The lookup stopped; `detail` says why. */
  fail(detail: string): void;
}

function panelElements(document: Document) {
  const element = (id: string): HTMLElement =>
    requireIdElement(document, id, "Activity Viewer template");
  return {
    state: element("diagnostic-state"),
    mode: element("diagnostic-mode"),
    source: element("diagnostic-source"),
    requests: element("diagnostic-requests"),
    proof: element("diagnostic-proof"),
    remoteTime: element("diagnostic-remote-time"),
    timing: element("diagnostic-timing"),
    detail: element("diagnostic-detail"),
  };
}

/**
 * The diagnostics panel of `document`. `methods` are the view's, which Dash's queries report with;
 * `lookups` serves the lookups of the other coins; `reset` shows no query and leaves the mode line
 * to the presentation that follows it; `setRemoteTime` writes the remote time as the caller formats
 * it.
 */
export function createDiagnostics(document: Document) {
  const panel = panelElements(document);
  let queryStarted = 0;
  /** Whether the query counts its requests and its remote and local time, as Dash's queries do. */
  let measured = true;
  let requestCount = 0;
  let remoteDuration = 0;
  let localDuration = 0;
  const setState = (state: "idle" | "running" | "passed" | "failed", label: string): void => {
    panel.state.className = `diagnostic-state ${state}`;
    panel.state.textContent = label;
  };
  const showRequests = (): void => {
    panel.requests.textContent = measured ? requestCount.toLocaleString() : NOT_MEASURED;
  };
  const updateTiming = (): void => {
    const total = `total ${Math.round(performance.now() - queryStarted)} ms`;
    panel.timing.textContent = measured
      ? `remote ${Math.round(remoteDuration)} ms · local ${Math.round(localDuration)} ms · ${total}`
      : total;
  };
  /** Starts a query: Running, every figure of the last one cleared. */
  const begin = (counts: boolean, source: string, proof: string, detail: string): void => {
    queryStarted = performance.now();
    measured = counts;
    requestCount = 0;
    remoteDuration = 0;
    localDuration = 0;
    setState("running", "Running");
    panel.source.textContent = source;
    showRequests();
    panel.proof.textContent = proof;
    panel.remoteTime.textContent = NONE;
    panel.timing.textContent = "Running…";
    panel.detail.textContent = detail;
  };
  const end = (state: "passed" | "failed", label: string): void => {
    updateTiming();
    showRequests();
    setState(state, label);
  };
  /** Names the query's type or coin, and its network, on the mode line. */
  const setDiagnosticMode = (mode: string, network: string): void => {
    panel.mode.textContent = `${mode} · ${network}`;
  };
  const failDiagnostics = (detail: string): void => {
    panel.detail.textContent = detail;
    end("failed", "Stopped");
  };
  const methods = {
    setDiagnosticMode,
    startDiagnostics(mode: ViewerMode | "auto" | "mixed", network: string, source: string): void {
      setDiagnosticMode(mode, network);
      begin(true, source, "Pending", "Input validation started.");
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
      panel.proof.textContent = value;
    },
    setDiagnosticSource(value: string): void {
      panel.source.textContent = value;
    },
    setDiagnosticDetail(value: string): void {
      panel.detail.textContent = value;
    },
    updateTiming,
    finishDiagnostics(detail: string): void {
      panel.detail.textContent = detail;
      end("passed", "Complete");
    },
    failDiagnostics,
  };
  const lookups: LookupDiagnostics = {
    setMode: setDiagnosticMode,
    start: (detail) => begin(false, NONE, NONE, detail),
    finish(source, proof) {
      panel.source.textContent = source;
      panel.proof.textContent = proof;
      end("passed", "Complete");
    },
    fail: failDiagnostics,
  };
  const reset = (): void => {
    setState("idle", "Idle");
    panel.source.textContent = "Not connected";
    panel.requests.textContent = "0";
    panel.proof.textContent = NONE;
    panel.remoteTime.textContent = NONE;
    panel.timing.textContent = NONE;
    panel.detail.textContent =
      "Enter an input and start a query. Failures are reported at the exact stage that stopped.";
  };
  const setRemoteTime = (text: string): void => {
    panel.remoteTime.textContent = text;
  };
  return { methods, lookups, reset, setRemoteTime };
}
