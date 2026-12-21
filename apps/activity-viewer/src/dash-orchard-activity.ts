import type { OrchardViewingCapability } from "@ckd/dash-network/viewing-capability.js";
import type { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type {
  ActivitySnapshot,
  ShieldedPageSource,
  ViewerNetwork,
} from "@ckd/dash-network/types.js";

const PAINT_INTERVAL_MS = 500;

/** The progress a scan shows: the page's view, reached from the Orchard boundary by messages. */
export interface OrchardScanView {
  setStatus(text: string): void;
  setDiagnosticDetail(text: string): void;
  setDiagnosticProof(text: string): void;
  setDiagnosticRemoteTime(value: bigint): void;
  addRemoteDuration(ms: number): void;
  addLocalDuration(ms: number): void;
  recordRequest(): void;
  updateTiming(): void;
  renderShielded(snapshot: ActivitySnapshot): void;
  finishDiagnostics(text: string): void;
  failDiagnostics(text: string): void;
}

export interface DashOrchardActivityOptions {
  view: OrchardScanView;
  ShieldedActivityLedger: typeof import("@ckd/dash-network/activity.js").ShieldedActivityLedger;
  /** The pool pages, which the page fetches for the boundary; it connects on the first one. */
  source: Pick<ShieldedPageSource, "fetchPage">;
  streamPages: typeof import("@ckd/dash-network/shielded-stream-policy.js").streamShieldedPages;
  scanEncryptedPage: typeof import("@ckd/dash-network/orchard-scanner.js").scanEncryptedPage;
  emptyConfirmations: number;
  maxPagesPerScan: number;
  pageSize: number;
  cancelled: () => boolean;
  checkCancellation: () => void;
  yieldTurn: () => Promise<void>;
}

/** Scans the pool with one opened viewing capability inside the boundary, and disposes it. */
export async function runDashOrchardActivity(
  options: DashOrchardActivityOptions,
  network: ViewerNetwork,
  capability: OrchardViewingCapability,
): Promise<void> {
  const viewingKey = capability.normalized;
  let lastPaintAt = 0;
  const renderProgress = (
    ledger: ShieldedActivityLedger,
    complete: boolean,
    force: boolean,
  ): void => {
    const now = performance.now();
    if (!force && now - lastPaintAt < PAINT_INTERVAL_MS) return;
    lastPaintAt = now;
    options.view.renderShielded(ledger.snapshot(complete));
  };
  try {
    options.view.setDiagnosticDetail(
      `Validated canonical ${viewingKey.kind} viewing capability locally.`,
    );
    const ledger = new options.ShieldedActivityLedger(viewingKey.kind);
    const source = options.source;
    options.view.setStatus(
      `Connecting to Dash Platform ${network} with trusted proof verification…`,
    );
    // The page connects when it fetches the first pool page: only then is the scan connected.
    let connected = false;
    const outcome = await options.streamPages({
      fetchPage: async (position) => {
        options.view.setStatus(
          `Fetching and verifying pool actions from aligned position ${position}…`,
        );
        const fetchStarted = performance.now();
        const page = await source.fetchPage(position, options.pageSize);
        if (!options.cancelled()) {
          options.view.addRemoteDuration(performance.now() - fetchStarted);
          options.view.recordRequest();
        }
        return page;
      },
      onPage: (page, visit) => {
        options.checkCancellation();
        if (!connected) {
          connected = true;
          options.view.setDiagnosticDetail(
            "Connected through trusted quorum discovery. Fetching proof-verified encrypted notes.",
          );
        }
        options.view.setDiagnosticProof(`${page.proofHeight} · protocol ${page.protocolVersion}`);
        options.view.setDiagnosticRemoteTime(page.timeMs);
        if (page.notes.length > 0) {
          const scanStarted = performance.now();
          const matches = options.scanEncryptedPage(
            viewingKey,
            visit.position,
            page.notes,
            network,
          );
          ledger.applyPage(visit.position, page, matches);
          options.view.addLocalDuration(performance.now() - scanStarted);
        } else {
          // An empty page has nothing to decrypt, but its proof height and protocol are the ones
          // that show the pool complete, so the ledger takes it too (AUD-042-FUN013).
          ledger.applyPage(visit.position, page, []);
          if (visit.emptyConfirmation < options.emptyConfirmations)
            options.view.setStatus(
              `Confirming empty Orchard terminal page ${visit.emptyConfirmation + 1}/${options.emptyConfirmations} at aligned position ${visit.position}…`,
            );
        }
        renderProgress(ledger, false, false);
        options.view.updateTiming();
      },
      isCancelled: options.cancelled,
      yieldTurn: options.yieldTurn,
    });
    options.checkCancellation();
    if (outcome.complete) {
      renderProgress(ledger, true, true);
      options.view.setStatus(
        `Scan complete after ${options.emptyConfirmations} verified empty terminal reads. ${ledger.snapshot(true).scannedNotes} pool actions checked.`,
      );
      options.view.finishDiagnostics(
        `Proof verification and local Orchard recovery completed through aligned position ${outcome.terminalPosition}.`,
      );
    } else {
      renderProgress(ledger, false, true);
      const message =
        outcome.limitReason === "changing-tip"
          ? "The pool kept changing while its last partial page was being reconciled. Results are partial; retry later."
          : `Stopped at the ${options.maxPagesPerScan.toLocaleString()}-page safety ceiling before the pool end was confirmed. Results are partial.`;
      options.view.setStatus(message);
      options.view.failDiagnostics(message);
    }
  } finally {
    capability.dispose();
  }
}
