// First, so that it holds before any other module is evaluated: the shell asks no host, so its build
// defines a fetch allowlist that refuses every URL. The shell keeps `connect-src https:` only because
// its Network Worker, a Blob worker, takes the shell's policy.
// @help scanner-overview
import "@ckd/network-boundary/build-fetch-allowlist.js";
import { createRecoveryWorkbook } from "./report-workbook.js";
import { downloadBlob } from "@ckd/export/download.js";
import {
  RECOVERY_NETWORK_ATTACH,
  RECOVERY_NETWORK_FATAL,
  RECOVERY_NETWORK_READY,
} from "@ckd/network-boundary/transport-protocol.js";
import {
  exportClockNow,
  RECOVERY_VAULT_HEIGHT,
  type RecoveryVaultHeight,
} from "@ckd/network-boundary/iframe-protocol.js";
import { brokerRecoveryExport, type RecoveryExportEffects } from "./export-broker.js";
import { brokerPublicCopy, userActivated } from "./copy-broker.js";
import { writeClipboard } from "@ckd/export/clipboard.js";
import { startsOnlyAtTopLevel } from "@ckd/ui/top-level-guard.js";
import { bootstrapSelectedBoundary } from "./selected-boundary-bootstrap.js";

declare const __RECOVERY_VAULT_HTML__: string;
declare const __RECOVERY_NETWORK_WORKER_JS__: string;

// The shell's bundle is held to a reviewed list of modules (build-discovery-scanner-html.mjs), which
// leaves out the shared lookup of packages/shared-ui/src/dom.ts: the shell keeps its own.
function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null) throw new Error(`Recovery shell is missing ${selector}.`);
  return element;
}

const MAX_VAULT_HEIGHT = 10_000_000;

/** Sizes the vault to a height report; false for any other message. */
function sizesVault(data: object, vault: HTMLIFrameElement): boolean {
  const viewport = data as Partial<RecoveryVaultHeight>;
  if (viewport.type !== RECOVERY_VAULT_HEIGHT) return false;
  if (
    typeof viewport.height === "number" &&
    Number.isSafeInteger(viewport.height) &&
    viewport.height > 0 &&
    viewport.height <= MAX_VAULT_HEIGHT
  ) {
    vault.style.height = `${viewport.height}px`;
  }
  return true;
}

/** Starts the Network Worker and the vault, linked to this shell by their two ports. */
function startRecoveryShell(): void {
  const vault = required<HTMLIFrameElement>("#recovery-secret-vault");
  const errorBox = required<HTMLElement>("#recovery-shell-error");
  const workerUrl = URL.createObjectURL(
    new Blob([__RECOVERY_NETWORK_WORKER_JS__], { type: "text/javascript" }),
  );
  const networkWorker = new Worker(workerUrl, { name: "wallet-discovery-public-network" });
  const networkChannel = new MessageChannel();
  // The vault's link to this shell. The shell reads no window message: only the document it loaded
  // into the vault holds this port, so another document in the frame can neither export nor be told
  // anything.
  const shellChannel = new MessageChannel();
  const shellPort = shellChannel.port1;
  const vaultBootstrap = bootstrapSelectedBoundary(
    vault,
    __RECOVERY_VAULT_HTML__,
    { network: networkChannel.port2, shell: shellChannel.port2 },
    (cause) => {
      fatal(cause instanceof Error ? cause.message : String(cause));
    },
  );
  let workerReady = false;
  let workerUrlRevoked = false;
  const workerReadyTimeout = setTimeout(() => {
    if (workerReady) return;
    revokeWorkerUrl();
    fatal("The isolated Recovery Network Worker did not complete its startup handshake.");
  }, 15_000);

  function revokeWorkerUrl(): void {
    if (workerUrlRevoked) return;
    workerUrlRevoked = true;
    URL.revokeObjectURL(workerUrl);
  }

  function fatal(message: string): void {
    errorBox.textContent = message;
    errorBox.hidden = false;
    shellPort.postMessage({ type: RECOVERY_NETWORK_FATAL, message });
  }

  networkWorker.addEventListener("error", (event) => {
    revokeWorkerUrl();
    fatal(
      `The isolated Recovery Network Worker failed: ${event.message || "unknown worker error"}`,
    );
  });
  networkWorker.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (typeof event.data !== "object" || event.data === null) return;
    if ((event.data as { type?: unknown }).type !== RECOVERY_NETWORK_READY || workerReady) return;
    workerReady = true;
    clearTimeout(workerReadyTimeout);
    revokeWorkerUrl();
  });
  networkWorker.addEventListener("messageerror", () => {
    fatal("The isolated Recovery Network Worker emitted an unreadable message.");
  });
  networkWorker.postMessage({ type: RECOVERY_NETWORK_ATTACH }, [networkChannel.port1]);

  // Height reports size the vault; Copy and export requests go to their brokers, which answer here.
  const exportEffects: RecoveryExportEffects = {
    active: userActivated,
    createWorkbook: createRecoveryWorkbook,
    download: downloadBlob,
    // The deadline crosses from the vault's document: both read it on HR-Time's shared timeline.
    now: exportClockNow,
    wallClockNow: () => Date.now(),
  };
  shellPort.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (typeof data !== "object" || data === null || sizesVault(data, vault)) return;
    if (brokerPublicCopy(data, (result) => shellPort.postMessage(result), writeClipboard)) return;
    void brokerRecoveryExport(data, (result) => shellPort.postMessage(result), exportEffects);
  };

  window.addEventListener("beforeunload", () => {
    clearTimeout(workerReadyTimeout);
    revokeWorkerUrl();
    networkWorker.terminate();
    vaultBootstrap.stop();
  });
}

// A framed page starts nothing: it shows a message instead of the tool.
if (startsOnlyAtTopLevel()) startRecoveryShell();
