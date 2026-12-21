// The selected source decides the Discovery Scanner's scan; hidden field contents never override it.
// Also a run that Clear or leaving the page replaced, and the custom account range.
import {
  deferred,
  PUBLIC_KEY,
  publicHarness,
  result,
  settle,
  snapshot,
} from "./controller-fixture.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  RecoveryScanContext,
  RecoveryWalletResult,
  RecoveryWatchOnlyInput,
  RecoveryWatchOnlyScanConfig,
} from "../src/types.js";
import { CANCELLED_SCAN } from "../src/wallet-result.js";

describe("public-key source integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // AUD-036-API003: a run that Clear or leaving the page replaced settles without effect.
  describe("a replaced run settling late", () => {
    /**
     * A scan of each key that settles when the test says, with the signal it was given, and the
     * start of the next such scan.
     */
    function delayedScans() {
      const pending: { release: () => void; signal: AbortSignal }[] = [];
      const starts = new EventTarget();
      const scan = (
        coin: string,
        input: RecoveryWatchOnlyInput,
        config: RecoveryWatchOnlyScanConfig,
        context: RecoveryScanContext,
      ) =>
        new Promise<RecoveryWalletResult>((resolve) => {
          const report = {
            ...result(),
            inputId: input.id,
            label: input.label,
            coinId: coin,
            coinLabel: coin,
            network: config.network,
          };
          pending.push({ release: () => resolve(report), signal: context.signal });
          starts.dispatchEvent(new Event("scan"));
        });
      const nextScan = () =>
        new Promise<void>((resolve) =>
          starts.addEventListener("scan", () => resolve(), { once: true }),
        );
      return { pending, scan, nextScan };
    }
    async function started() {
      const listeners = new Map<string, () => void>();
      vi.stubGlobal("window", {
        addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
      });
      const scans = delayedScans();
      const h = publicHarness(scans.scan);
      h.controller.start();
      await settle();
      const scanning = scans.nextScan();
      h.controls.startButton.click();
      await scanning;
      expect(scans.pending).toHaveLength(1);
      return { ...h, ...scans, leave: () => listeners.get("pagehide")?.() };
    }

    it("shows no result, status or export after the page was left", async () => {
      const h = await started();
      h.leave();
      vi.mocked(h.view.renderResults).mockClear();
      vi.mocked(h.view.setStatus).mockClear();
      h.pending[0]?.release();
      await settle();
      await settle();
      expect(h.view.renderResults).not.toHaveBeenCalled();
      expect(h.view.setStatus).not.toHaveBeenCalled();
      h.controls.exportJsonButton.click();
      await settle();
      expect(h.requestRecoveryExport).not.toHaveBeenCalled();
    });

    it("starts no scan and says nothing when the page was left while the Network Worker opened (AUD-037-API004)", async () => {
      const listeners = new Map<string, () => void>();
      vi.stubGlobal("window", {
        addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
      });
      const h = publicHarness();
      h.controller.start();
      await settle();
      const api = await h.recoveryNetworkApi();
      let open: (() => void) | undefined;
      const opening = deferred<void>();
      h.recoveryNetworkApi.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            open = () => resolve(api);
            opening.resolve();
          }),
      );
      h.controls.startButton.click();
      await opening.promise;
      expect(open).toBeDefined();
      listeners.get("pagehide")?.();
      vi.mocked(h.view.setStatus).mockClear();
      vi.mocked(h.view.renderResults).mockClear();
      open?.();
      await settle();
      await settle();
      expect(h.scanKey).not.toHaveBeenCalled();
      expect(h.view.setStatus).not.toHaveBeenCalled();
      expect(h.view.renderResults).not.toHaveBeenCalled();
    });

    it("leaves a newer run cancellable when the older one settles", async () => {
      const h = await started();
      h.leave();
      const scanning = h.nextScan();
      h.controls.startButton.click();
      await scanning;
      expect(h.pending).toHaveLength(2);
      h.pending[0]?.release();
      await settle();
      await settle();
      const ended = h.runEnd();
      h.controls.cancelButton.click();
      expect(h.pending[1]?.signal.aborted).toBe(true);
      h.pending[1]?.release();
      await ended;
      expect(h.view.setStatus).toHaveBeenCalledWith(CANCELLED_SCAN);
    });
  });
  it("scans only the coin selected for public input and ignores the hidden phrase", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.view.setStatus).toHaveBeenCalledWith(
      expect.stringContaining("Public-key scan complete"),
    );
    expect(h.scanKey.mock.calls.map(([coin]) => coin)).toEqual(["dash"]);
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.assertValidMnemonic).not.toHaveBeenCalled();
    expect(h.scanKey.mock.calls.every(([, input]) => input.value === "")).toBe(true);
    h.controls.exportJsonButton.click();
    await settle();
    expect(h.requestRecoveryExport).toHaveBeenCalledOnce();
    expect(h.requestRecoveryExport.mock.calls[0]?.[0]).not.toContain(snapshot().singleMnemonic);
  });
  it("requires a coin choice when Auto-detect finds more than one compatible adapter", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      coinId: "auto",
      sourceMode: "public",
      watchOnlyKeys: PUBLIC_KEY,
    });
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await settle();
    expect(h.scanKey).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(expect.stringContaining("Select Coin"));
  });
  it("allows Auto-detect when an explicit format identifies exactly one coin", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      coinId: "auto",
      sourceMode: "public",
      watchOnlyKeys: `dash-core-xpub:${PUBLIC_KEY}`,
    });
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.view.setStatus).toHaveBeenCalledWith(
      expect.stringContaining("Public-key scan complete"),
    );
    expect(h.scanKey.mock.calls.map(([coin]) => coin)).toEqual(["dash"]);
  });
  it("clears the phrases, passphrases and results when the page is left, as Clear all does", async () => {
    const addEventListener = vi.fn();
    vi.stubGlobal("window", { addEventListener });
    const h = publicHarness();
    h.controller.start();
    await settle();
    const pagehide = addEventListener.mock.calls.find(([type]) => type === "pagehide")?.[1] as
      (() => void) | undefined;
    expect(pagehide).toBeDefined();
    vi.mocked(h.view.clearVisibleSecrets).mockClear();
    vi.mocked(h.view.resetResults).mockClear();
    pagehide?.();
    expect(h.view.clearVisibleSecrets).toHaveBeenCalledOnce();
    expect(h.view.resetResults).toHaveBeenCalledOnce();
  });

  it("rejects a mixed public/private batch before invoking a scan and erases the input", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      sourceMode: "public",
      watchOnlyKeys: `${PUBLIC_KEY}\n${"11".repeat(32)}`,
    });
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await settle();
    expect(h.scanKey).not.toHaveBeenCalled();
    expect(h.view.clearVisibleSecrets).toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(expect.stringContaining("Private"));
  });
  it("stops at cancellation and keeps only completed coin reports exportable", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const pending = deferred<RecoveryWalletResult>();
    const secondStarted = deferred<void>();
    const h = publicHarness(async (coin, input, config, context) => {
      if (input.id === "watch-2-dash") {
        secondStarted.resolve();
        await pending.promise;
        if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      }
      return {
        ...result(),
        inputId: input.id,
        coinId: coin,
        label: input.label,
        network: config.network,
      };
    });
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      coinId: "dash",
      sourceMode: "public",
      watchOnlyKeys: `${PUBLIC_KEY}\n${PUBLIC_KEY}`,
      requestConcurrency: "1",
    });
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await secondStarted.promise;
    expect(h.scanKey).toHaveBeenCalledTimes(2);
    const ended = h.runEnd();
    h.controls.cancelButton.click();
    pending.resolve(result());
    await ended;
    expect(h.view.setStatus).toHaveBeenCalledWith(expect.stringContaining("Scan cancelled"));
    expect(h.scanKey).toHaveBeenCalledTimes(2);
    h.controls.exportJsonButton.click();
    await settle();
    expect(h.requestRecoveryExport.mock.calls[0]?.[0]).toContain("watch-1-dash");
    expect(h.requestRecoveryExport.mock.calls[0]?.[0]).not.toContain("watch-2-dash");
  });
});

describe("explicit source selection and both batch modes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it("scans the seed tab even when a public key remains in the hidden tab", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      sourceMode: "seed",
      watchOnlyKeys: PUBLIC_KEY,
    });
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanSeed).toHaveBeenCalledOnce();
    expect(h.scanKey).not.toHaveBeenCalled();
    expect(h.assertValidMnemonic).toHaveBeenCalled();
  });
  it("requires a public key on the public tab even when a seed is present", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      sourceMode: "public",
      watchOnlyKeys: "",
    });
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await settle();
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.scanKey).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(
      expect.stringContaining("Enter at least one public key"),
    );
  });
  it("keeps seed batches and ignores hidden public-key contents", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      sourceMode: "seed",
      watchOnlyKeys: PUBLIC_KEY,
      batchMnemonics: `${snapshot().singleMnemonic}\n${snapshot().singleMnemonic}`,
      batchPassphrases: "\n",
    }));
    h.controller.start();
    await settle();
    h.controls.batchMode.click();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanSeed).toHaveBeenCalledTimes(2);
    expect(h.scanKey).not.toHaveBeenCalled();
  });
  it("scans every public-key batch line independently of the seed single/batch selector", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      sourceMode: "public",
      watchOnlyKeys: `${PUBLIC_KEY}\n${PUBLIC_KEY}`,
    }));
    h.controller.start();
    await settle();
    h.controls.batchMode.click();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanKey).toHaveBeenCalledTimes(2);
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.scanKey.mock.calls.map(([, input]) => input.id)).toEqual([
      "watch-1-dash",
      "watch-2-dash",
    ]);
  });
});

describe("custom account range controller", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it("passes one custom range per seed while leaving the standard Account setting unchanged", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      account: "3",
      scanCustomPath: true,
      scanCustomRange: true,
      customPathTemplate: "m/44'/5'/7'/0/{index}",
      customPathRangeEnd: "m/44'/5'/9'/0/{index}",
      batchMnemonics: "phrase one\nphrase two",
    }));
    h.controller.start();
    await settle();
    h.controls.batchMode.click();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.view.setStatus).toHaveBeenCalledWith(
      expect.stringContaining("Recovery scan complete"),
    );
    expect(h.scanSeed).toHaveBeenCalledTimes(2);
    for (const [, cfg] of h.scanSeed.mock.calls)
      expect(cfg).toMatchObject({
        account: 3,
        customPathTemplate: "m/44'/5'/7'/0/{index}",
        customPathRangeEnd: "m/44'/5'/9'/0/{index}",
      });
  });
  it("rejects a branch mismatch before starting network queries", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      scanCustomPath: true,
      scanCustomRange: true,
      customPathTemplate: "m/44'/5'/0'/0/{index}",
      customPathRangeEnd: "m/44'/5'/1'/1/{index}",
    }));
    h.controller.start();
    await settle();
    h.recoveryNetworkApi.mockClear();
    h.controls.startButton.click();
    expect(h.view.showError).toHaveBeenCalledWith(expect.stringContaining("differ only"));
    expect(h.recoveryNetworkApi).not.toHaveBeenCalled();
  });
  it("ignores a stale Finish path when range mode is off and accepts a fully custom single path", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      scanCustomPath: true,
      scanCustomRange: false,
      customPathTemplate: "m/123'/4/{index}'/8",
      customPathRangeEnd: "bad",
    }));
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanSeed).toHaveBeenCalledTimes(1);
    expect(h.scanSeed.mock.calls[0]![1].customPathRangeEnd).toBeUndefined();
  });
});

// AUD-042-UI001: a setting the chosen scan leaves out keeps its value and takes no part.
describe("settings the chosen scan leaves out", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it("starts a scan over an invalid count left in the unticked custom path, and names it once ticked", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    const dormant = { ...snapshot(), scanCustomPath: false, customPathCount: "" };
    vi.mocked(h.view.readInputs).mockImplementation(() => ({ ...dormant }));
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.scanSeed).toHaveBeenCalledTimes(1);
    expect(h.scanSeed.mock.calls[0]![1]).toMatchObject({ scanCustomPath: false });
    expect(h.view.showError).not.toHaveBeenCalled();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...dormant,
      scanCustomPath: true,
      customPathTemplate: "m/44'/5'/0'/0/{index}",
      customPathFormat: "p2pkh",
    }));
    h.controls.startButton.click();
    expect(h.view.showError).toHaveBeenCalledWith(
      "Custom path address count must be a whole number of at least 1.",
    );
    expect(h.scanSeed).toHaveBeenCalledTimes(1);
  });
  it("starts a Bitcoin scan over cleared counts of Dash components it does not scan", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      coinId: "bitcoin",
      legacyCoreCount: "",
      coinJoinExternalCount: "",
      platformAddressCount: "",
      identityStartIndex: "",
      identityGapLimit: "",
      identityScanLimit: "",
    }));
    h.controller.start();
    await settle();
    const ended = h.runEnd();
    h.controls.startButton.click();
    await ended;
    expect(h.view.showError).not.toHaveBeenCalled();
    expect(h.scanSeed).toHaveBeenCalledTimes(1);
  });
});
