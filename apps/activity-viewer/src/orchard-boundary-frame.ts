// The Activity Viewer's Orchard boundary: a sandboxed srcdoc document whose CSP refuses every
// connection that connect-src governs (such as fetch, XMLHttpRequest, WebSocket, EventSource and
// beacons), every worker and every frame (connect-src, worker-src and frame-src 'none'). It holds
// the lookup fields, so that an Orchard viewing key typed or pasted there stays out of the realm of
// the network-capable page, and it runs the trial decryption. While a person types, the page learns
// only the fields' kinds; when a lookup starts, it gets the values that pass their type's check as
// public input, after the boundary screened the whole text; it asks for scans and fetches the pool
// pages for them (orchard-boundary-protocol.ts says exactly what crosses).
//
// WebRTC, for which Chromium and Firefox implement no CSP directive and which
// sandbox="allow-scripts" keeps, is removed from this realm by the entry's first module
// (remove-transports.ts), with the other transports. What stays open (CORE-55): another realm's
// WebRTC, such as that of a frame without `src` that code running here would open. Only this
// document's own modules and the Orchard WASM's glue run here; no page code does.
// @help viewer-privacy
import { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import {
  assertCanonicalViewingKey,
  runOrchardRuntimeSelfTest,
  scanEncryptedPage,
} from "@ckd/dash-network/orchard-scanner.js";
import {
  streamShieldedPages,
  SHIELDED_EMPTY_CONFIRMATIONS,
  SHIELDED_MAX_PAGES_PER_SCAN,
  SHIELDED_PAGE_SIZE,
} from "@ckd/dash-network/shielded-stream-policy.js";
import { normalizeViewingKey } from "@ckd/dash-network/viewing-key.js";
import { onParentMessage } from "@ckd/network-boundary/iframe-protocol.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import { requireIdElement } from "@ckd/ui/dom.js";
import { isolatedFromParent } from "@ckd/ui/top-level-guard.js";
import { FieldValues } from "./field-values.js";
import type { LookupForm } from "./lookup-input.js";
import {
  boundedMessage,
  ORCHARD_BOUNDARY_ATTACH,
  ORCHARD_BOUNDARY_HELLO,
  ORCHARD_BOUNDARY_READY,
  readPageCommand,
  type BoundaryEvent,
  type PageCommand,
} from "./orchard-boundary-protocol.js";
import { networkPortPages, OrchardBoundaryRuntime } from "./orchard-boundary-runtime.js";
import { OrchardBoundarySession, type BoundaryFields } from "./orchard-boundary-session.js";

/** The bytes of a document's token: enough that two documents of one frame never share one. */
const DOCUMENT_TOKEN_BYTES = 8;
/** Why a boundary that the page can read does not start, as its failed self-test says. */
const NOT_ISOLATED =
  "The lookup field is not kept apart from this page (its frame's sandbox was changed), so it stays closed and Orchard viewing keys cannot be typed. Reload the Viewer.";

/** The elements of this document. */
interface BoundaryElements {
  readonly single: HTMLInputElement;
  readonly batch: HTMLTextAreaElement;
  readonly singlePanel: HTMLElement;
  readonly batchPanel: HTMLElement;
}

function boundaryElements(): BoundaryElements {
  const element = <T extends HTMLElement>(id: string): T =>
    requireIdElement<T>(document, id, "Orchard boundary");
  return {
    single: element<HTMLInputElement>("full-viewing-key"),
    batch: element<HTMLTextAreaElement>("viewer-batch-input"),
    singlePanel: element<HTMLElement>("viewer-single-input-panel"),
    batchPanel: element<HTMLElement>("viewer-batch-input-panel"),
  };
}

/** The fields of this document, presented as the page says. */
function boundaryFields({
  single,
  batch,
  singlePanel,
  batchPanel,
}: BoundaryElements): BoundaryFields {
  return {
    single: () => single.value,
    batch: () => batch.value,
    clear: () => {
      single.value = "";
      batch.value = "";
    },
    present: (command) => {
      singlePanel.hidden = command.queryMode !== "single";
      batchPanel.hidden = command.queryMode !== "batch";
      single.placeholder = command.placeholders.single;
      batch.placeholder = command.placeholders.batch;
      single.type = command.concealed.single ? "password" : "text";
      batch.classList.toggle("concealed", command.concealed.batch);
      single.disabled = command.disabled;
      batch.disabled = command.disabled;
      single.setAttribute("aria-label", command.label);
      batch.setAttribute("aria-label", command.label);
      const root = single.ownerDocument.documentElement;
      if (command.theme === null) delete root.dataset.theme;
      else root.dataset.theme = command.theme;
    },
  };
}

/** The Orchard WASM's startup self-test, its failure's message bounded where it is made. */
function selfTestReport(): Extract<BoundaryEvent, { type: "self-test" }> {
  try {
    const report = runOrchardRuntimeSelfTest();
    return { type: "self-test", passed: report.passed, checks: report.checks, message: "" };
  } catch (cause) {
    return { type: "self-test", passed: false, checks: [], message: boundedMessage(cause) };
  }
}

/** The runtime over the network port: it asks the page for pool pages and nothing else. */
function createRuntime(networkPort: MessagePort): OrchardBoundaryRuntime {
  return new OrchardBoundaryRuntime({
    ShieldedActivityLedger,
    normalizeViewingKey,
    assertCanonicalViewingKey,
    scanEncryptedPage,
    streamShieldedPages,
    fetchPage: networkPortPages(networkPort),
    pageSize: SHIELDED_PAGE_SIZE,
    emptyConfirmations: SHIELDED_EMPTY_CONFIRMATIONS,
    maxPagesPerScan: SHIELDED_MAX_PAGES_PER_SCAN,
    // The shared turn, a posted message: a batch left running in another tab keeps its pace there,
    // where requestAnimationFrame stops and a timer turn slows to one a minute, which failed the
    // page's silence limit (R68 Scanner/Viewer M-1).
    yieldTurn: () => BrowserTurn.yield(),
  });
}

/**
 * A token of this document, which its announcements carry: the page tells a second announcement of
 * the same document (the answer to its hello) from that of a new document in the frame (a reload).
 */
function documentToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(DOCUMENT_TOKEN_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Answers the page's handshake: `attach` receives the control port and the network port, once
 * and only from the parent window.
 */
function handshake(attach: (control: MessagePort, network: MessagePort) => void): void {
  const ready = { type: ORCHARD_BOUNDARY_READY, document: documentToken() };
  let attached = false;
  onParentMessage((message, event) => {
    if (attached) return;
    if (message.type === ORCHARD_BOUNDARY_HELLO) window.parent.postMessage(ready, "*");
    else if (message.type === ORCHARD_BOUNDARY_ATTACH) {
      const [control, network] = event.ports;
      if (control === undefined || network === undefined || event.ports.length !== 2) return;
      attached = true;
      attach(control, network);
    }
  });
  // The page may have started before this listener: both sides announce themselves once.
  window.parent.postMessage(ready, "*");
}

/**
 * Keeps a boundary that the page can read closed: its fields empty and disabled, no command
 * answered, and a failed self-test for the page, which keeps Orchard closed or, after a reload of
 * the frame, fails every request.
 */
function refuseToStart({ single, batch }: BoundaryElements): void {
  single.value = "";
  batch.value = "";
  single.disabled = true;
  batch.disabled = true;
  handshake((control) =>
    control.postMessage({ type: "self-test", passed: false, checks: [], message: NOT_ISOLATED }),
  );
}

/**
 * Starts the boundary in this document, with `forms`, the lookup checks of the build's coins
 * besides Dash. A frame that can read the page's document lost its sandbox: it does not start.
 */
export function startOrchardBoundary(forms: readonly LookupForm[]): void {
  const elements = boundaryElements();
  // Checked before any listener, any announcement and the self-test: nothing typed into a frame
  // that the page can read is ever handled.
  if (!isolatedFromParent(window)) {
    refuseToStart(elements);
    return;
  }
  const fields = boundaryFields(elements);
  const values = new FieldValues(forms);
  const selfTest = selfTestReport();
  let session: OrchardBoundarySession | null = null;
  elements.single.addEventListener("input", () => session?.publishInput());
  elements.batch.addEventListener("input", () => session?.publishInput());
  elements.single.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    session?.submit();
  });
  handshake((control, network) => {
    const attached = new OrchardBoundarySession(fields, createRuntime(network), values, (event) =>
      control.postMessage(event),
    );
    session = attached;
    control.addEventListener("message", (event: MessageEvent<unknown>) => {
      let command: PageCommand;
      try {
        command = readPageCommand(event.data);
      } catch {
        // A command the boundary does not admit changes nothing and gets no answer.
        return;
      }
      void attached.handle(command);
    });
    control.start();
    control.postMessage(selfTest);
    attached.publishInput();
  });
}
