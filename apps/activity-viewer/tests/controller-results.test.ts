// The Dash controller's results, cancellation and exports (controller-fixture.ts): what a query left
// on the page goes when the network changes (AUD-042-UI009), a Single Orchard scan is offered for
// export only once it ends (AUD-042-API002), a mixed batch opens no source after Cancel
// (AUD-042-API004), and a batch's failed lookups keep the values they were validated as
// (AUD-042-API005).
import { afterEach, describe, expect, it, vi } from "vitest";
import { streamShieldedPages } from "@ckd/dash-network/shielded-stream-policy.js";
import type { NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import {
  createController,
  loopbacks,
  settle,
  started,
  testDependencies,
  testView,
  testWindow,
  type TestControl,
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
  pendingCount: 0,
  omittedCount: 0,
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

/** An empty Orchard pool page, as the page fetches it for the boundary. */
function poolPage() {
  return { notes: [], proofHeight: 100n, coreChainLockedHeight: 0, protocolVersion: 1, timeMs: 0n };
}

/**
 * A controller in the advanced Orchard type whose pool pages `fetchPage` answers. The page paints a
 * scan's progress at most every 500 ms (dash-orchard-activity.ts); its clock here stands far past
 * that, so that the first page shows as a preview.
 */
async function orchardController(fetchPage: () => Promise<ReturnType<typeof poolPage>>) {
  vi.stubGlobal("window", testWindow());
  let clock = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => (clock += 1));
  const { view, controls } = testView();
  const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
  const dependencies = testDependencies(
    key,
    async () => ({ complete: true, terminalPosition: 0n }),
    undefined,
    {
      streamShieldedPages,
      DashEvoShieldedSource: class {
        async connect() {}
        fetchPage = fetchPage;
      },
    },
  );
  vi.mocked(dependencies.createViewerExport).mockReturnValue(TEXT_FILE);
  createController(view, dependencies).start();
  await started(view);
  controls.shieldedMode.click();
  return { view, controls, dependencies, key };
}

/** Expects every export button to find no result to save. */
async function expectNothingToExport(
  view: Awaited<ReturnType<typeof orchardController>>["view"],
  controls: Record<"exportCsvButton" | "exportXlsxButton" | "exportJsonButton", TestControl>,
  dependencies: Awaited<ReturnType<typeof orchardController>>["dependencies"],
): Promise<void> {
  for (const button of [
    controls.exportCsvButton,
    controls.exportXlsxButton,
    controls.exportJsonButton,
  ]) {
    vi.mocked(view.showError).mockClear();
    button.click();
    await settle();
    expect(view.showError).toHaveBeenCalledWith("Run a query before exporting data.");
  }
  expect(dependencies.createViewerExport).not.toHaveBeenCalled();
  expect(dependencies.createViewerWorkbookExport).not.toHaveBeenCalled();
}

describe("a Single Orchard scan's previews", () => {
  it("are not offered for export after Cancel and a late page, until a scan ends", async () => {
    let release: (page: ReturnType<typeof poolPage>) => void = () => {};
    const held = new Promise<ReturnType<typeof poolPage>>((resolve) => {
      release = resolve;
    });
    const fetchPage = vi
      .fn()
      .mockImplementationOnce(async () => poolPage())
      .mockImplementationOnce(() => held);
    const { view, controls, dependencies, key } = await orchardController(fetchPage);
    controls.form.submit();
    await vi.waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
    // The first page shows as a preview, which is not for export.
    await vi.waitFor(() => expect(view.renderShielded).toHaveBeenCalled());
    expect(view.setExportAvailable).not.toHaveBeenCalledWith(true);
    controls.cancelButton.click();
    release(poolPage());
    await vi.waitFor(() => expect(key.hex).toBe(""));
    await vi.waitFor(() => expect(view.setStatus).toHaveBeenCalledWith("Query cancelled."));
    expect(view.setExportAvailable).not.toHaveBeenCalledWith(true);
    await expectNothingToExport(view, controls, dependencies);
    // A scan that ends is offered once, with its last snapshot.
    fetchPage.mockImplementation(async () => poolPage());
    vi.mocked(view.renderShielded).mockClear();
    controls.form.submit();
    await vi.waitFor(() => expect(view.setExportAvailable).toHaveBeenCalledWith(true));
    await vi.waitFor(() =>
      expect(view.setRunning).toHaveBeenLastCalledWith(false, true, "shielded"),
    );
    expect(
      vi.mocked(view.setExportAvailable).mock.calls.filter(([available]) => available),
    ).toHaveLength(1);
    controls.exportJsonButton.click();
    await settle();
    expect(dependencies.createViewerExport).toHaveBeenCalledWith(
      {
        mode: "shielded",
        network: "mainnet",
        snapshot: vi.mocked(view.renderShielded).mock.calls.at(-1)![0],
      },
      "json",
    );
  });

  it("are not offered for export when the scan fails midway", async () => {
    const fetchPage = vi
      .fn()
      .mockImplementationOnce(async () => poolPage())
      .mockImplementationOnce(async () => {
        throw new Error("Synthetic pool page failure.");
      });
    const { view, controls, dependencies } = await orchardController(fetchPage);
    controls.form.submit();
    await vi.waitFor(() =>
      expect(view.showError).toHaveBeenCalledWith(
        expect.stringContaining("Synthetic pool page failure."),
      ),
    );
    expect(view.renderShielded).toHaveBeenCalled();
    expect(view.setExportAvailable).not.toHaveBeenCalledWith(true);
    await expectNothingToExport(view, controls, dependencies);
  });
});

describe("a mixed batch's sources", () => {
  it.each([true, false])(
    "open no Identity connection once Cancel comes during the Platform one (Cancel: %s)",
    async (cancel) => {
      vi.stubGlobal("window", testWindow());
      const { view, controls } = testView();
      let releasePlatform: () => void = () => {};
      const platformConnected = new Promise<void>((resolve) => {
        releasePlatform = resolve;
      });
      const connects = { platform: 0, identity: 0 };
      const dependencies = testDependencies(
        KEY,
        async () => ({ complete: true, terminalPosition: 0n }),
        undefined,
        {
          DashPlatformAddressSource: class {
            async connect(): Promise<void> {
              connects.platform += 1;
              await platformConnected;
            }
            query = vi.fn();
          },
          DashPlatformIdentitySource: class {
            async connect(): Promise<void> {
              connects.identity += 1;
            }
            query = vi.fn();
          },
        },
      );
      // Placeholders that cross the boundary as DPNS names; the page's fake reads each as its type.
      vi.mocked(dependencies.detectViewerInput).mockImplementation((value) => ({
        mode: value.replace("-value.dash", "") as "platform" | "identity",
        value,
        explicit: false,
      }));
      vi.mocked(dependencies.normalizeIdentityLookupInput).mockReturnValue({
        kind: "dpns-name",
        label: "DPNS name",
        dpnsName: "alice.dash",
      });
      createController(view, dependencies).start();
      await started(view);
      controls.batchQueryMode.click();
      await view.fields.settle();
      controls.batchInput.value = "platform-value.dash\nidentity-value.dash";
      controls.form.submit();
      await vi.waitFor(() => expect(connects.platform).toBe(1));
      if (cancel) controls.cancelButton.click();
      releasePlatform();
      await vi.waitFor(() => expect(view.setRunning).toHaveBeenLastCalledWith(false, true, "core"));
      expect(connects.identity).toBe(cancel ? 0 : 1);
      if (!cancel) return;
      expect(vi.mocked(view.setStatus).mock.calls.at(-1)).toEqual(["Query cancelled."]);
      expect(view.renderBatchResults).not.toHaveBeenCalled();
      expect(view.setExportAvailable).not.toHaveBeenCalledWith(true);
    },
  );
});

/** The errors of the batch that the first export saved. */
function exportedErrors(dependencies: ReturnType<typeof testDependencies>): unknown {
  const [state] = vi.mocked(dependencies.createViewerExport).mock.calls[0]!;
  return "batch" in state ? state.errors : [];
}

describe("a batch's failed lookups", () => {
  it("keep the address a Core batch validated, for the exports to name them by", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const dependencies = testDependencies(KEY, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    // Public BIP44 addresses of the "abandon … about" test phrase: line 1 answers, line 2 fails.
    const answered = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
    const failing = "Xsi3dfT53GpKNG7T8qe1t1ez7rxM6xiQis";
    vi.mocked(dependencies.queryCoreAddress).mockImplementation(async (address) => {
      if (address !== answered) throw new Error("Synthetic DashScan failure.");
      return { ...CORE_SNAPSHOT, address };
    });
    vi.mocked(dependencies.createViewerExport).mockReturnValue(TEXT_FILE);
    createController(view, dependencies).start();
    await started(view);
    controls.advancedDetectionMode.click();
    controls.batchQueryMode.click();
    await view.fields.settle();
    controls.batchInput.value = `${answered}\n${failing}`;
    controls.form.submit();
    await vi.waitFor(() => expect(view.renderBatchResults).toHaveBeenCalled());
    controls.exportJsonButton.click();
    await settle();
    expect(exportedErrors(dependencies)).toEqual([
      {
        id: "query-2",
        line: 2,
        label: `2 · ${failing}`,
        message: "Synthetic DashScan failure.",
        mode: "core",
        query: failing,
      },
    ]);
  });

  it("keep the value a mixed batch detected, and none for a line no type takes", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const dependencies = testDependencies(KEY, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.queryCoreAddress).mockImplementation(async (address) => {
      if (address === "xbad.dash") throw new Error("Synthetic DashScan failure.");
      return { ...CORE_SNAPSHOT, address };
    });
    vi.mocked(dependencies.createViewerExport).mockReturnValue(TEXT_FILE);
    createController(view, dependencies).start();
    await started(view);
    controls.batchQueryMode.click();
    await view.fields.settle();
    // Placeholders that cross the boundary as DPNS names, which the page's fake reads as Core; the
    // boundary refuses the third line, which no type takes.
    // A blank and a repeated line count: each label names the line its value was typed on.
    controls.batchInput.value = "\nxgood.dash\nxgood.dash\nxbad.dash\n\n!!!";
    controls.form.submit();
    await vi.waitFor(() => expect(view.renderBatchResults).toHaveBeenCalled());
    controls.exportJsonButton.click();
    await settle();
    const errors = exportedErrors(dependencies) as Record<string, unknown>[];
    expect(errors).toMatchObject([
      { id: "query-2", line: 4, label: "4 · CORE · xbad.dash", mode: "core", query: "xbad.dash" },
      { id: "query-3", line: 6, label: "6 · AUTO · line 6" },
    ]);
    const [options] = vi.mocked(view.renderBatchResults).mock.calls.at(-1)!;
    expect(options.map(({ label }) => label.split(" · ")[0])).toEqual(["2", "4", "6"]);
    expect(errors[1]).not.toHaveProperty("query");
  });
});
