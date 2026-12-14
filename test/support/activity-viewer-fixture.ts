import { createActivityViewerView } from "../../apps/activity-viewer/src/view.js";
import type { OrchardBoundaryFields } from "../../apps/activity-viewer/src/orchard-boundary-client.js";
import { CompleteIdPage } from "./complete-id-page.js";

/**
 * Empty boundary fields for suites that drive the view's renderers directly: nothing is typed,
 * prepared or scanned.
 */
function emptyBoundaryFields(): OrchardBoundaryFields {
  const none = (): void => {};
  return {
    lookupText: async () => "",
    singleSummary: () => null,
    batchSummary: () => ({ lines: 0, orchard: false }),
    setPlaceholders: none,
    setDisabled: none,
    setQueryMode: none,
    setLabel: none,
    setConcealed: none,
    setTheme: none,
    selectCoin: none,
    selectDashType: none,
    clear: none,
    cancel: none,
    release: none,
    onInput: none,
    onSubmit: none,
    refresh: none,
    settle: async () => {},
    selfTest: async () => ({ passed: true, checks: [], message: "" }),
    rerunSelfTest: async () => ({ passed: true, checks: [], message: "" }),
    prepare: async () => ({ prepared: [], refused: [], single: null, batch: [] }),
    scanSingle: async () => {},
    scanBatch: async () => ({ complete: true, snapshots: [] }),
  };
}

/** Real Activity view and renderers on the shared passive native DOM boundary. */
export class ActivityViewerFixture {
  readonly page = new CompleteIdPage();
  readonly view = createActivityViewerView(
    this.page.asDocument(),
    {
      version: "0.1.5",
      releaseDate: "2026-09-01",
      fingerprint: "synthetic",
      checksumFile: "SHA256SUMS",
      profile: "multi-chain",
      edition: "Multi-Chain Edition",
      releaseRepository: "hobby-eng/multi-chain-wallet-tools",
    },
    emptyBoundaryFields(),
  );
}
