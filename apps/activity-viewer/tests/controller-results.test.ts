// The Dash controller's results, cancellation and exports (controller-fixture.ts): what a query left
// on the page goes when the network changes (AUD-042-UI009).
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import {
  createController,
  loopbacks,
  settle,
  started,
  testDependencies,
  testView,
  testWindow,
} from "./controller-fixture.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const loopback of loopbacks.splice(0)) loopback.close();
});

const KEY: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
/** A synthetic Core lookup's snapshot, as DashScan's reader returns one. */
const CORE_SNAPSHOT = {
  kind: "core" as const,
  provider: "DashScan",
  address: "core-value",
  network: "mainnet" as const,
  balanceDuffs: 1n,
  unconfirmedDuffs: 0n,
  totalReceivedDuffs: 1n,
  totalSentDuffs: 0n,
  transactionCount: 0,
  transactions: [],
  historyLimit: 10,
  endpoint: "https://example.invalid",
  indexStatus: "ok" as const,
  indexedHeight: 11,
  indexedTimeMs: 1,
  requests: 2,
};
const TEXT_FILE = { filename: "fixture.json", mimeType: "application/json", text: "{}" };

describe("a Dash result after the network changes", () => {
  it("is retired with its export and diagnostics both ways, and the field keeps its text", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const dependencies = testDependencies(KEY, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.queryCoreAddress).mockResolvedValue(CORE_SNAPSHOT);
    vi.mocked(dependencies.createViewerExport).mockReturnValue(TEXT_FILE);
    createController(view, dependencies).start();
    await started(view);
    await view.fields.settle();
    controls.viewingKeyInput.value = "core-value.dash";
    controls.form.submit();
    await vi.waitFor(() => expect(view.renderCore).toHaveBeenCalled());
    await vi.waitFor(() => expect(view.setRunning).toHaveBeenLastCalledWith(false, true, "core"));
    controls.exportJsonButton.click();
    await settle();
    expect(dependencies.createViewerExport).toHaveBeenCalledOnce();
    for (const next of ["testnet", "mainnet"]) {
      vi.mocked(view.clearResults).mockClear();
      vi.mocked(view.showError).mockClear();
      vi.mocked(dependencies.createViewerExport).mockClear();
      view.networkInput.value = next;
      view.networkInput.dispatchEvent(new Event("change"));
      await settle();
      expect(view.clearResults).toHaveBeenCalledOnce();
      expect(view.setExportAvailable).toHaveBeenLastCalledWith(false);
      expect(view.resetViewer).not.toHaveBeenCalled();
      expect(controls.viewingKeyInput.value).toBe("core-value.dash");
      controls.exportJsonButton.click();
      await settle();
      expect(dependencies.createViewerExport).not.toHaveBeenCalled();
      expect(view.showError).toHaveBeenCalledWith("Run a query before exporting data.");
    }
  });
});
