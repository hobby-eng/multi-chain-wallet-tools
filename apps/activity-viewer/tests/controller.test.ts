// The Activity Viewer controller with its fields in a loopback Orchard boundary
// (controller-fixture.ts): startup checks, refusals of private material, and batches.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityStateSelfTest } from "../src/activity-state-self-test.js";
import type { NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import { PrivateMaterialError } from "@ckd/secret-boundary/public-input-guard.js";
import { detectViewerInput } from "../src/detection.js";
import { streamShieldedPages } from "@ckd/dash-network/shielded-stream-policy.js";
import { resultRows } from "@ckd/test-support/full-self-test-page.js";
import {
  boundaryFields,
  createController,
  loopbacks,
  settle,
  started,
  testDependencies,
  testView,
  testWindow,
} from "./controller-fixture.js";

describe("Activity Viewer controller at startup", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const loopback of loopbacks.splice(0)) loopback.close();
  });

  it("keeps queries closed when activity state startup checks fail", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const dependencies = testDependencies({ kind: "full", hex: "ab".repeat(96) }, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.spyOn(ActivityStateSelfTest, "run").mockImplementation(() => {
      throw new Error("Synthetic activity state failure.");
    });
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    expect(view.showSelfTestFailed).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Synthetic activity state failure." }),
      true,
    );
    controls.form.submit();
    await settle();
    expect(dependencies.queryCoreAddress).not.toHaveBeenCalled();
  });

  it("runs the startup checks again as its full self-test, and a failure closes queries", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, passport, controls } = testView();
    // The results table is drawn through the page's document.
    vi.stubGlobal("document", passport.document);
    const vector = { passed: true as const, checks: ["Orchard ZIP-32 vector"], durationMs: 1 };
    const runOrchardRuntimeSelfTest = vi
      .fn()
      .mockReturnValueOnce(vector)
      .mockReturnValueOnce(vector)
      .mockImplementationOnce(() => {
        throw new Error("Dash Orchard WASM does not match the fixed ZIP-32 browser vector.");
      });
    const dependencies = testDependencies(
      { kind: "full", hex: "ab".repeat(96) },
      async () => ({ complete: true, terminalPosition: 0n }),
      async () => {},
      { runOrchardRuntimeSelfTest },
    );
    createController(view, dependencies).start();
    await started(view);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, true, "core");
    // The view opens the full self-test as it opens queries (view.ts).
    view.fullSelfTest.enabled = true;
    const { button, status, result } = passport.elements;

    button.click();
    await vi.waitFor(() => expect(status.textContent).toMatch(/^Every check passed/u));
    expect(resultRows(result).map(([check]) => check)).toEqual([
      "✓ guard fixture",
      ...ActivityStateSelfTest.run().map((check) => `✓ ${check}`),
      "✓ Orchard ZIP-32 vector",
      "✓ Blob Worker execution",
    ]);
    expect(dependencies.runBlobWorkerSelfTest).toHaveBeenCalledTimes(2);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, true, "core");

    button.click();
    await vi.waitFor(() => expect(status.textContent).toMatch(/^Failed: /u));
    expect(status.textContent).toBe(
      "Failed: Dash Orchard WASM does not match the fixed ZIP-32 browser vector",
    );
    expect(view.showSelfTestFailed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        message: "Dash Orchard WASM does not match the fixed ZIP-32 browser vector.",
      }),
      false,
    );
    expect(view.setRunning).toHaveBeenLastCalledWith(false, false, "core");
    controls.form.submit();
    await settle();
    expect(dependencies.queryCoreAddress).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenLastCalledWith(
      expect.stringContaining("self-test has not passed"),
    );
  });

  it.each(["clear", "cancel"] as const)(
    "does not restore a late terminal Orchard result after %s",
    async (action) => {
      vi.stubGlobal("window", testWindow());
      const { view, controls } = testView();
      const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
      const page = () => ({
        notes: [],
        proofHeight: 100n,
        coreChainLockedHeight: 0,
        protocolVersion: 1,
        timeMs: 0n,
      });
      let release!: (value: ReturnType<typeof page>) => void;
      const terminal = new Promise<ReturnType<typeof page>>((resolve) => {
        release = resolve;
      });
      const fetchPage = vi
        .fn()
        .mockImplementationOnce(async () => page())
        .mockImplementationOnce(() => terminal);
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
      createController(view, dependencies).start();
      await started(view);
      controls.shieldedMode.click();
      controls.form.submit();
      await vi.waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
      if (action === "clear") controls.clearButton.click();
      else controls.cancelButton.click();
      vi.mocked(view.renderShielded).mockClear();
      vi.mocked(view.setExportAvailable).mockClear();
      vi.mocked(view.setStatus).mockClear();
      release(page());
      await vi.waitFor(() => expect(key.hex).toBe(""));
      expect(view.renderShielded).not.toHaveBeenCalled();
      expect(view.setExportAvailable).not.toHaveBeenCalledWith(true);
      expect(view.setStatus).not.toHaveBeenCalledWith(expect.stringContaining("Scan complete"));
      if (action === "clear") expect(view.setStatus).not.toHaveBeenCalled();
      else expect(view.setStatus).toHaveBeenCalledWith("Query cancelled.");
    },
  );

  it("rejects a completion from a stream implementation that ignores cancellation", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const dependencies = testDependencies(key, async () => {
      controls.clearButton.click();
      return { complete: true, terminalPosition: 0n };
    });
    createController(view, dependencies).start();
    await started(view);
    controls.shieldedMode.click();
    controls.form.submit();
    await vi.waitFor(() => expect(key.hex).toBe(""));
    expect(view.renderShielded).not.toHaveBeenCalled();
    expect(view.setExportAvailable).not.toHaveBeenCalledWith(true);
  });
});

describe("Activity Viewer controller's startup gate", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const loopback of loopbacks.splice(0)) loopback.close();
  });

  it("leaves the page alone on Clear all while the external lookups own it", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "aa".repeat(96) };
    const controller = createController(
      view,
      testDependencies(key, async () => ({ complete: true, terminalPosition: 0n })),
    );
    controller.start();
    await started(view);
    // What installExternalActivity hands over: here a Bitcoin lookup owns the page, then none.
    let external = true;
    view.clearHandedOver = () => external;
    vi.mocked(view.resetViewer).mockClear();
    controls.clearButton.click();
    expect(view.resetViewer).not.toHaveBeenCalled();
    external = false;
    controls.clearButton.click();
    expect(view.resetViewer).toHaveBeenCalledOnce();
  });

  it("gates queries until startup checks pass and registers listeners only once", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    let releaseSelfTest!: () => void;
    const selfTest = new Promise<void>((resolve) => {
      releaseSelfTest = resolve;
    });
    const key: NormalizedViewingKey = { kind: "full", hex: "aa".repeat(96) };
    const dependencies = testDependencies(key, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.runBlobWorkerSelfTest).mockImplementation(async () => {
      await selfTest;
      return 1;
    });
    const controller = createController(view, dependencies);

    controller.start();
    controller.start();
    await settle();
    controls.form.submit();
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("self-test has not passed"),
    );
    expect(dependencies.runBlobWorkerSelfTest).toHaveBeenCalledOnce();

    releaseSelfTest();
    await started(view);
    controls.shieldedMode.click();
    controls.form.submit();
    await vi.waitFor(() => expect(dependencies.streamShieldedPages).toHaveBeenCalledOnce());
  });

  it.each(["success", "failure", "cancel"] as const)(
    "drops the normalized viewing-key reference after shielded %s",
    async (outcome) => {
      vi.stubGlobal("window", testWindow());
      const { view, controls } = testView();
      const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
      const dependencies = testDependencies(key, async ({ isCancelled }) => {
        if (outcome === "cancel") {
          controls.cancelButton.click();
          // The boundary sees Cancel when its message arrives.
          await vi.waitFor(() => expect(isCancelled()).toBe(true));
          throw new DOMException("cancelled", "AbortError");
        }
        if (outcome === "failure") throw new Error("fixture scan failure");
        return { complete: true, terminalPosition: 0n };
      });
      const controller = createController(view, dependencies);
      controller.start();
      await started(view);
      controls.shieldedMode.click();
      controls.form.submit();

      await vi.waitFor(() => expect(key.hex).toBe(""));
      if (outcome === "failure") {
        expect(view.showError).toHaveBeenCalledWith("fixture scan failure");
      }
      if (outcome === "cancel") {
        expect(view.setStatus).toHaveBeenCalledWith("Query cancelled.");
      }
    },
  );

  it("erases private-key-like Identity input before making a network request", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const dependencies = testDependencies(key, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.normalizeIdentityLookupInput).mockImplementation(() => {
      throw new PrivateMaterialError();
    });
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.identityMode.click();
    await view.fields.settle();
    controls.viewingKeyInput.value = "11".repeat(32);
    controls.form.submit();

    await vi.waitFor(() => expect(view.clearQueryInput).toHaveBeenCalledOnce());
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("No network request was made"),
    );
    expect(dependencies.queryPlatformIdentityHistory).not.toHaveBeenCalled();
  });
});

describe("Activity Viewer controller's batches and their refusals", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const loopback of loopbacks.splice(0)) loopback.close();
  });

  it("keeps successful Core batch results when another input fails", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const dependencies = testDependencies(key, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    view.networkInput.value = "testnet";
    vi.mocked(dependencies.queryCoreAddress).mockImplementation(async (address) => {
      if (address === "xbad.dash") throw new Error("Invalid fixture address.");
      return {
        kind: "core",
        provider: "DashScan",
        address,
        network: "testnet",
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
        indexStatus: "ok",
        indexedHeight: 1,
        indexedTimeMs: 1,
        requests: 2,
      };
    });
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.batchQueryMode.click();
    await view.fields.settle();
    // Placeholders that cross the boundary as DPNS names; the page's fake reads them as Core.
    controls.batchInput.value = "xgood.dash\nxbad.dash";
    controls.form.submit();

    await vi.waitFor(() => expect(view.renderBatchResults).toHaveBeenCalled());
    expect(dependencies.queryCoreAddress).toHaveBeenCalledTimes(2);
    expect(dependencies.queryCoreAddress).toHaveBeenCalledWith(
      "xgood.dash",
      "testnet",
      10,
      expect.any(AbortSignal),
    );
    expect(view.renderCore).toHaveBeenCalledOnce();
    expect(view.renderBatchResults).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: "query-1", status: "complete" }),
        expect.objectContaining({
          id: "query-2",
          status: "failed",
          error: "Invalid fixture address.",
        }),
      ]),
      "query-1",
      expect.any(Function),
    );
  });

  it("leaves the status and the timing empty when Clear stops a Core batch with a line open (R69 L-1)", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const dependencies = testDependencies({ kind: "full", hex: "ab".repeat(96) }, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    // Public BIP44 addresses of the "abandon … about" test phrase: line 1 answers, line 2 waits.
    const answered = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
    vi.mocked(dependencies.queryCoreAddress).mockImplementation((address, network, _, signal) =>
      address === answered
        ? Promise.resolve({
            kind: "core",
            provider: "DashScan",
            address,
            network,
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
            indexStatus: "ok",
            indexedHeight: 1,
            indexedTimeMs: 1,
            requests: 1,
          })
        : new Promise((_resolve, reject) =>
            signal?.addEventListener("abort", () =>
              reject(new DOMException("Synthetic abort.", "AbortError")),
            ),
          ),
    );
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.advancedDetectionMode.click();
    controls.batchQueryMode.click();
    await view.fields.settle();
    controls.batchInput.value = `${answered}\nXsi3dfT53GpKNG7T8qe1t1ez7rxM6xiQis`;
    controls.form.submit();
    await vi.waitFor(() =>
      expect(view.setStatus).toHaveBeenLastCalledWith("Batch 1/2 · Core line 1 finished"),
    );
    expect(dependencies.queryCoreAddress).toHaveBeenCalledTimes(2);
    vi.mocked(view.setStatus).mockClear();
    vi.mocked(view.updateTiming).mockClear();
    vi.mocked(view.setRunning).mockClear();
    controls.clearButton.click();
    await vi.waitFor(() => expect(view.setRunning).toHaveBeenCalledWith(false, true, "core"));
    expect(vi.mocked(view.setStatus).mock.calls).toEqual([]);
    expect(view.updateTiming).not.toHaveBeenCalled();
  });

  it("blocks an entire public batch before networking when any line contains private material", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const dependencies = testDependencies(key, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.normalizeIdentityLookupInput).mockImplementation((value) => {
      if (value === "secret.dash") throw new PrivateMaterialError();
      return { kind: "dpns-name", label: "DPNS name", dpnsName: value };
    });
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.identityMode.click();
    controls.batchQueryMode.click();
    await view.fields.settle();
    controls.batchInput.value = "alice.dash\nsecret.dash";
    controls.form.submit();

    await vi.waitFor(() => expect(view.clearQueryInput).toHaveBeenCalledOnce());
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("No network request was made"),
    );
    expect(dependencies.queryPlatformIdentityHistory).not.toHaveBeenCalled();
  });

  it("reuses one shielded page stream across an Orchard viewing-key batch", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const firstKey: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const secondKey: NormalizedViewingKey = { kind: "incoming", hex: "cd".repeat(64) };
    const dependencies = testDependencies(firstKey, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.normalizeViewingKey)
      .mockReturnValueOnce(firstKey)
      .mockReturnValueOnce(secondKey);
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.shieldedMode.click();
    controls.batchQueryMode.click();
    await view.fields.settle();
    controls.batchInput.value = "first-viewing-key\nsecond-viewing-key";
    controls.form.submit();

    await vi.waitFor(() => expect(view.renderBatchResults).toHaveBeenCalled());
    expect(dependencies.normalizeViewingKey).toHaveBeenCalledTimes(2);
    expect(dependencies.streamShieldedPages).toHaveBeenCalledOnce();
    expect(view.renderShielded).toHaveBeenCalledOnce();
    expect(firstKey.hex).toBe("");
    expect(secondKey.hex).toBe("");
  });
});

describe("Activity Viewer controller with a phrase in a batch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const loopback of loopbacks.splice(0)) loopback.close();
  });

  it("blocks an embedded multiline mnemonic before parsing or networking a public batch", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const dependencies = testDependencies(key, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    const mnemonic = [
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "abandon",
      "about",
      "alice.dash",
    ].join("\n");
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.identityMode.click();
    controls.batchQueryMode.click();
    await view.fields.settle();
    controls.batchInput.value = mnemonic;
    controls.form.submit();

    // The boundary checks the whole batch text and refuses it before the page parses a line.
    await vi.waitFor(() => expect(view.clearQueryInput).toHaveBeenCalledOnce());
    expect(dependencies.normalizeIdentityLookupInput).not.toHaveBeenCalled();
    expect(dependencies.queryPlatformIdentityHistory).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("No network request was made"),
    );
  });

  it.each(["identity", "orchard"])(
    "blocks a multiline mnemonic with a prefixed first word before Auto batch networking: %s",
    async (prefix) => {
      vi.stubGlobal("window", testWindow());
      const { view, controls } = testView();
      const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
      const dependencies = testDependencies(key, async () => ({
        complete: true,
        terminalPosition: 0n,
      }));
      vi.mocked(dependencies.detectViewerInput).mockImplementation(detectViewerInput);
      const mnemonic = [
        `${prefix}:abandon`,
        ...Array.from({ length: 10 }, () => "abandon"),
        "about",
        "alice.dash",
      ].join("\n");
      const controller = createController(view, dependencies);
      controller.start();
      await started(view);
      controls.batchQueryMode.click();
      await view.fields.settle();
      controls.batchInput.value = mnemonic;
      controls.form.submit();

      await vi.waitFor(() => expect(view.clearQueryInput).toHaveBeenCalledOnce());
      expect(dependencies.detectViewerInput).not.toHaveBeenCalled();
      expect(dependencies.queryPlatformIdentityHistory).not.toHaveBeenCalled();
      expect(view.showError).toHaveBeenCalledWith(
        expect.stringContaining("No network request was made"),
      );
    },
  );

  it.each(["canonical validation", "source connection"] as const)(
    "erases normalized Orchard keys after a %s failure",
    async (failureStage) => {
      vi.stubGlobal("window", testWindow());
      const { view, controls } = testView();
      const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
      // The page connects its pool source on the boundary's first page request.
      const dependencies = testDependencies(
        key,
        async () => ({ complete: true, terminalPosition: 0n }),
        async () => {
          if (failureStage === "source connection") throw new Error("fixture connection failure");
        },
        failureStage === "source connection" ? { streamShieldedPages } : {},
      );
      if (failureStage === "canonical validation") {
        vi.mocked(dependencies.assertCanonicalViewingKey).mockImplementation(() => {
          throw new Error("fixture canonical validation failure");
        });
      }
      const controller = createController(view, dependencies);
      controller.start();
      await started(view);
      controls.shieldedMode.click();
      controls.batchQueryMode.click();
      await view.fields.settle();
      controls.batchInput.value = "viewing-key";
      controls.form.submit();

      await vi.waitFor(() => expect(key.hex).toBe(""));
      if (failureStage === "canonical validation")
        expect(dependencies.streamShieldedPages).not.toHaveBeenCalled();
      else
        await vi.waitFor(() =>
          expect(view.showError).toHaveBeenCalledWith(
            expect.stringContaining("fixture connection failure"),
          ),
        );
    },
  );
});

describe("Activity Viewer controller with a mixed batch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const loopback of loopbacks.splice(0)) loopback.close();
  });

  it("auto-detects and executes a mixed batch across all four viewer types", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const key: NormalizedViewingKey = { kind: "full", hex: "ab".repeat(96) };
    const platformQuery = vi.fn(async () => ({
      kind: "platform" as const,
      address: "platform-value",
      network: "testnet" as const,
      exists: true,
      balanceCredits: 1n,
      nonce: 0n,
      proofHeight: 12n,
      coreChainLockedHeight: 10,
      protocolVersion: 13,
      responseTimeMs: 1n,
    }));
    const identityQuery = vi.fn(async () => ({
      kind: "identity" as const,
      network: "testnet" as const,
      inputKind: "dpns-name" as const,
      inputLabel: "DPNS name",
      lookupValue: "alice.dash",
      publicKeyHashHex: null,
      resolvedDpnsName: "alice.dash",
      resolvedDpnsDocumentId: null,
      resolvedRegistrationTransactionHash: null,
      proofs: [{ height: 12n, coreChainLockedHeight: 10, protocolVersion: 13, responseTimeMs: 1n }],
      requests: 1,
      identities: [],
    }));
    const dependencies = testDependencies(
      key,
      async () => ({ complete: true, terminalPosition: 0n }),
      async () => {},
      {
        DashPlatformAddressSource: class {
          async connect(): Promise<void> {}
          query = platformQuery;
        },
        DashPlatformIdentitySource: class {
          async connect(): Promise<void> {}
          query = identityQuery;
        },
      },
    );
    vi.mocked(dependencies.detectViewerInput).mockImplementation((value) => ({
      mode: value.replace("-value.dash", "") as "core" | "platform" | "identity",
      value,
      explicit: false,
    }));
    vi.mocked(dependencies.normalizeIdentityLookupInput).mockReturnValue({
      kind: "dpns-name",
      label: "DPNS name",
      dpnsName: "alice.dash",
    });
    vi.mocked(dependencies.queryCoreAddress).mockResolvedValue({
      kind: "core",
      provider: "DashScan",
      address: "core-value",
      network: "testnet",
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
      indexStatus: "ok",
      indexedHeight: 11,
      indexedTimeMs: 1,
      requests: 2,
    });
    vi.mocked(dependencies.queryPlatformAddressHistory).mockResolvedValue({
      provider: "Dash Platform Explorer",
      address: "platform-value",
      base58Address: null,
      totalTransitions: 0,
      incomingTransitions: 0,
      outgoingTransitions: 0,
      totalIncomingCredits: 0n,
      totalOutgoingCredits: 0n,
      explorerBalanceCredits: 1n,
      explorerNonce: 0,
      transitions: [],
      historyLimit: 10,
      endpoint: "https://example.invalid",
      indexStatus: "synced",
      indexedHeight: 12,
      indexedTimeMs: 1,
      requests: 3,
    });

    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.batchQueryMode.click();
    // The fourth line looks like an FVK: the boundary keeps it and scans it.
    await view.fields.settle();
    // Placeholders that cross the boundary as DPNS names; the page's fake reads each as its type.
    controls.batchInput.value = `core-value.dash\nplatform-value.dash\nidentity-value.dash\n${"ef".repeat(96)}`;
    controls.form.submit();

    await vi.waitFor(() => expect(view.renderBatchResults).toHaveBeenCalled());
    expect(dependencies.queryCoreAddress).toHaveBeenCalledOnce();
    expect(platformQuery).toHaveBeenCalledOnce();
    expect(identityQuery).toHaveBeenCalledOnce();
    expect(dependencies.streamShieldedPages).toHaveBeenCalledOnce();
    expect(view.renderBatchResults).toHaveBeenLastCalledWith(
      [
        expect.objectContaining({ id: "query-1", status: "complete" }),
        expect.objectContaining({ id: "query-2", status: "complete" }),
        expect.objectContaining({ id: "query-3", status: "complete" }),
        expect.objectContaining({ id: "query-4", status: "complete" }),
      ],
      "query-1",
      expect.any(Function),
    );
    expect(key.hex).toBe("");
  });
});

describe("Activity Viewer controller with a failed Orchard key", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const loopback of loopbacks.splice(0)) loopback.close();
  });

  it("redacts a failed Orchard key throughout mixed batch state", async () => {
    vi.stubGlobal("window", testWindow());
    const { view, controls } = testView();
    const viewingKeyValue = "ab".repeat(96);
    const key: NormalizedViewingKey = { kind: "full", hex: viewingKeyValue };
    const dependencies = testDependencies(key, async () => ({
      complete: true,
      terminalPosition: 0n,
    }));
    vi.mocked(dependencies.assertCanonicalViewingKey).mockImplementation(() => {
      throw new Error("fixture canonical validation failure");
    });
    vi.mocked(dependencies.queryCoreAddress).mockResolvedValue({
      kind: "core",
      provider: "DashScan",
      address: "core-value",
      network: "mainnet",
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
      indexStatus: "ok",
      indexedHeight: 11,
      indexedTimeMs: 1,
      requests: 2,
    });
    vi.mocked(dependencies.createViewerExport).mockReturnValue({
      filename: "fixture.json",
      mimeType: "application/json",
      text: "{}",
    });
    vi.mocked(dependencies.createViewerWorkbookExport).mockResolvedValue({
      filename: "fixture.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      blob: new Blob(["fixture"]),
    });
    const controller = createController(view, dependencies);
    controller.start();
    await started(view);
    controls.batchQueryMode.click();
    await view.fields.settle();
    controls.batchInput.value = `core-value.dash\n${viewingKeyValue}`;
    controls.form.submit();

    await vi.waitFor(() => expect(view.renderBatchResults).toHaveBeenCalled());
    controls.exportJsonButton.click();
    expect(view.renderBatchResults).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          id: "query-2",
          label: "2 · ORCHARD · viewing key",
          status: "failed",
        }),
      ]),
      "query-1",
      expect.any(Function),
    );
    expect(dependencies.createViewerExport).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "mixed",
        errors: [
          expect.objectContaining({
            id: "query-2",
            label: "2 · ORCHARD · viewing key",
            mode: "shielded",
          }),
        ],
      }),
      "json",
    );
    controls.exportXlsxButton.click();
    await vi.waitFor(() =>
      expect(dependencies.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), "fixture.xlsx"),
    );
    expect(key.hex).toBe("");
    // The key stayed in the boundary: no message between it and the page carried it.
    const messages = boundaryFields.get(view)!.loopback!.messages;
    expect(
      JSON.stringify(messages, (_key, value: unknown) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
    ).not.toContain(viewingKeyValue);
  });
});
