import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertValidMnemonic as assertBip39Mnemonic } from "@ckd/core/bip39.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { RecoveryConcurrencyLimiter, mapRecoveryTasks } from "../src/concurrency.js";
import { createDiscoveryScannerController } from "../src/controller.js";
import { ALL_DISCOVERY_FEATURES } from "./all-discovery-features.js";
import { scanCandidates } from "../src/candidate-scan.js";
import { customScanPaths } from "../src/coins/custom-path.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryInputSnapshot, DiscoveryScannerView } from "../src/view.js";
import type { RecoveryWalletResult } from "../src/types.js";
import { CANCELLED_SCAN } from "../src/wallet-result.js";
import { BITCOIN_SEED_RECOVERY_ADAPTER } from "../src/coins/bitcoin/seed.js";
import { createEvmSeedRecoveryAdapter } from "../src/coins/evm/seed.js";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { dashSeedLookups, type SeedLookupSettings } from "../src/scan-estimate.js";
import { RECOVERY_EXPORT_LATE_ERROR } from "@ckd/network-boundary/iframe-protocol.js";
import { FullSelfTestControl, type FullSelfTestPlan } from "@ckd/ui/full-self-test-control.js";
import { fullSelfTestPage, resultRows } from "@ckd/test-support/full-self-test-page.js";

vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => {
  const { readFileSync } = await import("node:fs");
  return {
    default: readFileSync(
      new URL(
        "../../../packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
        import.meta.url,
      ),
    ),
  };
});

// Counts each Orchard key's derivation and page check of the real engine in a seed batch, keeps
// each derived key to see it wiped, and lets a test press Cancel at one of them (R66 M-1).
const keyWork = vi.hoisted(() => ({
  derived: 0,
  checked: 0,
  keys: [] as Array<{ hex: string }>,
  onDerive: undefined as (() => void) | undefined,
  onCheck: undefined as (() => void) | undefined,
}));
vi.mock("@ckd/coins/dash/shielded.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ckd/coins/dash/shielded.js")>();
  return {
    ...actual,
    deriveDashShielded: (...args: Parameters<typeof actual.deriveDashShielded>) => {
      keyWork.derived += 1;
      keyWork.onDerive?.();
      return actual.deriveDashShielded(...args);
    },
  };
});
vi.mock("@ckd/dash-network/orchard-scanner.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ckd/dash-network/orchard-scanner.js")>();
  return {
    ...actual,
    assertCanonicalViewingKey: (key: Parameters<typeof actual.assertCanonicalViewingKey>[0]) => {
      keyWork.keys.push(key);
      actual.assertCanonicalViewingKey(key);
    },
    scanEncryptedPage: (...args: Parameters<typeof actual.scanEncryptedPage>) => {
      keyWork.checked += 1;
      keyWork.onCheck?.();
      return actual.scanEncryptedPage(...args);
    },
  };
});

// Ethereum's seed scans, built as every composed build builds them; only its lookup count is used.
const ETHEREUM_SEED_RECOVERY_ADAPTER = createEvmSeedRecoveryAdapter(evmNetwork("ethereum"));

/** Each fake coin counts its lookups as the real adapter does, for the large-scan limit. */
const minimumSeedLookups = (id: string) => (settings: SeedLookupSettings) =>
  id === "bitcoin"
    ? BITCOIN_SEED_RECOVERY_ADAPTER.minimumSeedLookups!(settings)
    : id === "ethereum"
      ? ETHEREUM_SEED_RECOVERY_ADAPTER.minimumSeedLookups!(settings)
      : dashSeedLookups(settings);

class TestControl extends EventTarget {
  disabled = false;
  dataset: Record<string, string> = {};

  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

async function settle(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function snapshot(): RecoveryInputSnapshot {
  return {
    coinId: "dash",
    sourceMode: "seed",
    watchOnlyKeys: "",
    watchOnlyMinimumCount: "100",
    network: "mainnet",
    account: "0",
    singleMnemonic: "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu",
    singlePassphrase: "registered passphrase",
    batchMnemonics: "",
    batchPassphrases: "",
    batchConcurrency: "1",
    requestConcurrency: "1",
    clearInputOnStart: false,
    scanCore: true,
    coreReceiveCount: "1",
    coreChangeCount: "1",
    scanCustomPath: false,
    customPathTemplate: "",
    scanCustomRange: false,
    customPathRangeEnd: "",
    customPathFormat: "",
    customPathCount: "100",
    scanLegacyCore: false,
    legacyCoreCount: "0",
    scanCoinJoin: false,
    coinJoinExternalCount: "0",
    coinJoinInternalCount: "0",
    scanIdentityFunding: false,
    identityFundingCount: "0",
    scanProviderCollateral: false,
    providerCollateralCount: "0",
    scanPlatformAddresses: false,
    platformAddressCount: "0",
    scanPlatformIdentities: false,
    identityStartIndex: "0",
    identityGapLimit: "1",
    identityScanLimit: "1",
    includeUsedZeroBalance: false,
    scanShieldedPool: false,
  };
}

function result(): RecoveryWalletResult {
  return {
    inputId: "seed-1",
    label: "Seed phrase #1",
    coinId: "dash",
    coinLabel: "Dash",
    network: "mainnet",
    startedAt: "2026-09-05T00:00:00.000Z",
    completedAt: "2026-09-05T00:00:01.000Z",
    overview: [],
    sections: [],
    warnings: [],
  };
}

function testView() {
  const startButton = new TestControl();
  const singleMode = new TestControl();
  singleMode.dataset.inputMode = "single";
  const batchMode = new TestControl();
  batchMode.dataset.inputMode = "batch";
  const revealButton = new TestControl();
  const cancelButton = new TestControl();
  const exportCsvButton = new TestControl();
  const exportJsonButton = new TestControl();
  const exportXlsxButton = new TestControl();
  const estimateInput = new TestControl();
  const passport = fullSelfTestPage("recovery-");
  const view = {
    startButton,
    modeButtons: [singleMode, batchMode],
    revealButton,
    cancelButton,
    exportCsvButton,
    exportJsonButton,
    exportXlsxButton,
    estimateInputs: [estimateInput],
    readInputs: vi.fn(snapshot),
    populateCoins: vi.fn(),
    setBuildInfo: vi.fn(),
    resetResults: vi.fn(),
    setMode: vi.fn(),
    setRevealed: vi.fn(),
    clearVisibleSecrets: vi.fn(),
    setRunning: vi.fn(),
    updateEstimate: vi.fn(),
    clearError: vi.fn(),
    showError: vi.fn(),
    hideStatus: vi.fn(),
    setStatus: vi.fn(),
    showProgress: vi.fn(),
    renderWalletProgress: vi.fn(),
    progressSectionLabel: vi.fn(() => "Preparing"),
    renderLiveFinding: vi.fn(),
    renderResults: vi.fn(),
    showSelfTestPassed: vi.fn(),
    showSelfTestFailed: vi.fn(),
    installFullSelfTest: (plan: FullSelfTestPlan) =>
      FullSelfTestControl.install(passport.document, "recovery-", plan),
  } as unknown as DiscoveryScannerView;
  return {
    view,
    passport,
    controls: {
      startButton,
      singleMode,
      batchMode,
      revealButton,
      cancelButton,
      exportCsvButton,
      exportJsonButton,
    },
  };
}

describe("Discovery Scanner controller", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("routes automatic Batch through selected coins and keeps invalid candidates in the public report", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls } = testView();
    const state = {
      ...snapshot(),
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin", "dash"],
      batchMnemonics: "invalid phrase\nvalid candidate",
      batchPassphrases: "\noptional password",
    };
    vi.mocked(view.readInputs).mockImplementation(() => ({ ...state }));
    const calls: string[] = [];
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      mapRecoveryTasks,
      scanCandidates,
      assertValidMnemonic: (text: string) => {
        if (text === "invalid phrase") throw new Error(text);
        return text;
      },
      getRecoveryCoin: (id: string) => ({
        id,
        label: id,
        networks: ["mainnet"],
        minimumSeedLookups: minimumSeedLookups(id),
        scan: async (input: import("../src/types.js").RecoverySeedInput) => {
          calls.push(`${input.id}:${input.mnemonic}:${input.passphrase}`);
          return { ...result(), inputId: input.id, label: input.label, coinId: id, coinLabel: id };
        },
      }),
      listRecoveryCoins: () => [{ id: "bitcoin" }, { id: "dash" }],
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      createRecoveryExport: (_results: RecoveryWalletResult[], format: string) => ({
        filename: `report.${format}`,
        mimeType: "text/csv",
        text: "public report",
      }),
      runRecoverySelfTest: async () => ({ checks: [], durationMs: 1 }),
      describeUnknownError: String,
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
    createDiscoveryScannerController(view, dependencies).start();
    await settle();
    controls.batchMode.click();
    controls.startButton.click();
    await vi.waitFor(() =>
      expect(view.setStatus).toHaveBeenCalledWith(
        expect.stringContaining("Candidate pass finished"),
      ),
    );
    expect(calls).toEqual([
      "candidate-2-bitcoin:valid candidate:optional password",
      "candidate-2-dash:valid candidate:optional password",
    ]);
    const lastRender = vi.mocked(view.renderResults).mock.calls.at(-1)!;
    const reports = lastRender[0];
    expect(lastRender[1]).toBe("bitcoin");
    lastRender[3]("dash");
    expect(vi.mocked(view.renderResults).mock.calls.at(-1)![1]).toBe("dash");
    expect(reports).toHaveLength(3);
    expect(reports[0]!.coinId).toBe("input");
    expect(JSON.stringify(reports)).not.toContain("invalid phrase");
    expect(view.showError).not.toHaveBeenCalled();
  });

  it("blocks a registered mnemonic before export and never calls the shell export broker", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls } = testView();
    const ordering: string[] = [];
    const originalAssertPublic = SecretEgressGuard.prototype.assertPublic;
    vi.spyOn(SecretEgressGuard.prototype, "assertPublic").mockImplementation(function (
      this: SecretEgressGuard,
      value,
      context,
    ) {
      ordering.push(`tripwire:${context}`);
      originalAssertPublic.call(this, value, context);
    });
    const requestRecoveryExport = vi.fn(
      async (_text: string, _format: "csv" | "json" | "xlsx") => "report.csv",
    );
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      assertValidMnemonic: (value: string) => value.trim(),
      createRecoveryExport: vi.fn((_results, format: "csv" | "json") => {
        ordering.push(`create:${format}`);
        return {
          filename: `report.${format}`,
          mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
          text: `public heading,alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu`,
        };
      }),
      describeUnknownError: (cause: unknown) =>
        cause instanceof Error ? cause.message : String(cause),
      getRecoveryCoin: () => ({
        id: "dash",
        label: "Dash",
        networks: ["mainnet", "testnet"] as const,
        minimumSeedLookups: dashSeedLookups,
        scan: vi.fn(async (input, _config, context) => {
          context.sessionSecretGuard?.registerString("BIP39 mnemonic", input.mnemonic);
          return result();
        }),
      }),
      listRecoveryCoins: () => [],
      mapRecoveryTasks,
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      requestRecoveryExport,
      runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];

    const controller = createDiscoveryScannerController(view, dependencies);
    controller.start();
    await settle();
    controls.startButton.click();
    await vi.waitFor(() => {
      expect(view.showError).toHaveBeenCalledWith(
        expect.stringContaining("Blocked recovery CSV report export"),
      );
    });

    expect(ordering).toEqual(["create:csv", "tripwire:recovery CSV report export"]);
    const lastRender = vi.mocked(view.renderResults).mock.calls.at(-1);
    expect(lastRender?.[2]).toEqual(new Set());

    controls.exportCsvButton.click();
    await settle();
    expect(requestRecoveryExport).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenCalledWith(
      "Run and complete a fresh recovery scan before exporting.",
    );
  });

  it("gates startup, resets reveal state on mode changes, and registers listeners once", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls } = testView();
    const selfTest = deferred<{ checks: string[]; durationMs: number }>();
    const scan = vi.fn(async () => result());
    const runRecoverySelfTest = vi.fn(() => selfTest.promise);
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      assertValidMnemonic: (value: string) => value.trim(),
      createRecoveryExport: (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
        filename: `report.${format}`,
        mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
        text: "public report",
      }),
      describeUnknownError: (cause: unknown) =>
        cause instanceof Error ? cause.message : String(cause),
      getRecoveryCoin: () => ({
        id: "dash",
        label: "Dash",
        networks: ["mainnet", "testnet"] as const,
        minimumSeedLookups: dashSeedLookups,
        scan,
      }),
      listRecoveryCoins: () => [],
      mapRecoveryTasks,
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      requestRecoveryExport: vi.fn(async () => "report.csv"),
      runRecoverySelfTest,
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];

    const controller = createDiscoveryScannerController(view, dependencies);
    controller.start();
    controller.start();
    controls.startButton.click();
    expect(scan).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenCalledWith(
      expect.stringContaining("self-test has not passed"),
    );

    controls.revealButton.click();
    controls.batchMode.click();
    expect(view.setMode).toHaveBeenLastCalledWith("batch");
    expect(view.setRevealed).toHaveBeenLastCalledWith(false);

    selfTest.resolve({ checks: ["fixture"], durationMs: 1 });
    await settle();
    controls.singleMode.click();
    controls.startButton.click();
    await vi.waitFor(() => expect(scan).toHaveBeenCalledOnce());
    expect(runRecoverySelfTest).toHaveBeenCalledOnce();
  });

  it("runs the startup checks again as its full self-test, and a failure closes scanning", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, passport, controls } = testView();
    // The results table is drawn through the page's document.
    vi.stubGlobal("document", passport.document);
    const scan = vi.fn(async () => result());
    const rerun = deferred<{ checks: string[]; durationMs: number }>();
    const runRecoverySelfTest = vi
      .fn()
      .mockResolvedValueOnce({ checks: ["BIP39"], durationMs: 1 })
      .mockReturnValueOnce(rerun.promise)
      .mockRejectedValueOnce(new Error("Cryptographic self-test failed: BIP39."));
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      assertValidMnemonic: (value: string) => value.trim(),
      describeUnknownError: (cause: unknown) =>
        cause instanceof Error ? cause.message : String(cause),
      getRecoveryCoin: () => ({
        id: "dash",
        label: "Dash",
        networks: ["mainnet", "testnet"] as const,
        minimumSeedLookups: dashSeedLookups,
        scan,
      }),
      listRecoveryCoins: () => [],
      mapRecoveryTasks,
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      runRecoverySelfTest,
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
    createDiscoveryScannerController(view, dependencies).start();
    await settle();
    const { button, status, summary, result: table } = passport.elements;
    expect(button.disabled).toBe(false);

    button.click();
    await settle();
    expect(summary.textContent).toBe("Full: running…");
    // While it runs, it cannot run twice and no scan starts.
    expect(button.disabled).toBe(true);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, false, false);
    controls.startButton.click();
    expect(scan).not.toHaveBeenCalled();
    rerun.resolve({ checks: ["BIP39"], durationMs: 1 });
    await settle();
    expect(status.textContent).toMatch(/^Every check passed: 2 checks in \d+ ms$/u);
    expect(resultRows(table).map(([check]) => check)).toEqual([
      "✓ BIP39",
      "✓ Isolated Network Worker RPC boundary",
    ]);
    expect(button.disabled).toBe(false);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, true, false);

    // A second run that fails closes scanning, as a failed startup does.
    button.click();
    await settle();
    expect(status.textContent).toBe("Failed: BIP39");
    expect(view.showSelfTestFailed).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Cryptographic self-test failed: BIP39." }),
      false,
    );
    expect(button.disabled).toBe(true);
    expect(view.setRunning).toHaveBeenLastCalledWith(false, false, false);
    controls.startButton.click();
    expect(scan).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenLastCalledWith(
      expect.stringContaining("self-test has not passed"),
    );
  });

  it("cancels and restarts scans while clearing each run input on cancel, failure, and success", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls } = testView();
    const capturedInputs: Array<{ mnemonic: string; passphrase: string }> = [];
    let call = 0;
    const scan = vi.fn(async (input, _config, context) => {
      capturedInputs.push(input);
      call += 1;
      if (call === 1) {
        await new Promise<never>((_resolve, reject) => {
          context.signal.addEventListener("abort", () =>
            reject(new DOMException("cancelled", "AbortError")),
          );
        });
      }
      if (call === 2) throw new Error("fixture scan failure");
      return result();
    });
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      assertValidMnemonic: (value: string) => value.trim(),
      createRecoveryExport: (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
        filename: `report.${format}`,
        mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
        text: "public report",
      }),
      describeUnknownError: (cause: unknown) =>
        cause instanceof Error ? cause.message : String(cause),
      getRecoveryCoin: () => ({
        id: "dash",
        label: "Dash",
        networks: ["mainnet", "testnet"] as const,
        minimumSeedLookups: dashSeedLookups,
        scan,
      }),
      listRecoveryCoins: () => [],
      mapRecoveryTasks,
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      requestRecoveryExport: vi.fn(async () => "report.csv"),
      runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
    createDiscoveryScannerController(view, dependencies).start();
    await settle();

    controls.startButton.click();
    await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(1));
    controls.cancelButton.click();
    await vi.waitFor(() =>
      expect(capturedInputs[0]).toEqual(
        expect.objectContaining({
          mnemonic: "",
          passphrase: "",
        }),
      ),
    );

    controls.startButton.click();
    await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(2));
    await vi.waitFor(() =>
      expect(capturedInputs[1]).toEqual(
        expect.objectContaining({
          mnemonic: "",
          passphrase: "",
        }),
      ),
    );
    expect(view.showError).toHaveBeenCalledWith("fixture scan failure");

    controls.startButton.click();
    await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(3));
    await vi.waitFor(() =>
      expect(capturedInputs[2]).toEqual(
        expect.objectContaining({
          mnemonic: "",
          passphrase: "",
        }),
      ),
    );
    expect(view.setStatus).toHaveBeenCalledWith(
      "Recovery scan complete. Review and export the standard-wallet handoff report.",
    );
  });

  it("says nothing of an export that the broker answers after Clear (AUD-024-API004)", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls } = testView();
    const reply = deferred<string>();
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      assertValidMnemonic: (value: string) => value.trim(),
      createRecoveryExport: (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
        filename: `report.${format}`,
        mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
        text: "public report",
      }),
      describeUnknownError: (cause: unknown) =>
        cause instanceof Error ? cause.message : String(cause),
      getRecoveryCoin: () => ({
        id: "dash",
        label: "Dash",
        networks: ["mainnet", "testnet"] as const,
        minimumSeedLookups: dashSeedLookups,
        scan: vi.fn(async () => result()),
      }),
      listRecoveryCoins: () => [],
      mapRecoveryTasks,
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      requestRecoveryExport: vi.fn(() => reply.promise),
      runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
    const controller = createDiscoveryScannerController(view, dependencies);
    controller.start();
    await settle();
    controls.startButton.click();
    await vi.waitFor(() =>
      expect(view.setStatus).toHaveBeenCalledWith(
        "Recovery scan complete. Review and export the standard-wallet handoff report.",
      ),
    );
    controls.exportCsvButton.click();
    await settle();
    expect(dependencies.requestRecoveryExport).toHaveBeenCalledOnce();
    // Clear all (ClearButtons) runs the controller's wipe.
    controller.clear();
    reply.resolve("report.csv");
    await settle();
    expect(view.setStatus).not.toHaveBeenCalledWith(expect.stringMatching(/^Exported/u));
  });

  for (const cleared of [false, true])
    it(`${cleared ? "says nothing of" : "corrects"} an export reported as not completed that the shell saved after all${cleared ? ", after Clear" : ""}`, async () => {
      vi.stubGlobal("window", { addEventListener: vi.fn() });
      const { view, controls } = testView();
      let savedLate: (filename: string) => void = () => {};
      const dependencies = {
        ...ALL_DISCOVERY_FEATURES,
        RecoveryConcurrencyLimiter,
        SecretEgressGuard,
        assertValidMnemonic: (value: string) => value.trim(),
        createRecoveryExport: (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
          filename: `report.${format}`,
          mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
          text: "public report",
        }),
        describeUnknownError: (cause: unknown) =>
          cause instanceof Error ? cause.message : String(cause),
        getRecoveryCoin: () => ({
          id: "dash",
          label: "Dash",
          networks: ["mainnet", "testnet"] as const,
          minimumSeedLookups: dashSeedLookups,
          scan: vi.fn(async () => result()),
        }),
        listRecoveryCoins: () => [],
        mapRecoveryTasks,
        recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
        // The vault gave up on the shell's answer, which then arrives: the file was saved.
        requestRecoveryExport: vi.fn(
          (_text: string, _format: string, late: (filename: string) => void) => {
            savedLate = late;
            return Promise.reject(new Error(RECOVERY_EXPORT_LATE_ERROR));
          },
        ),
        runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
      } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
      const controller = createDiscoveryScannerController(view, dependencies);
      controller.start();
      await settle();
      controls.startButton.click();
      await vi.waitFor(() =>
        expect(view.setStatus).toHaveBeenCalledWith(
          "Recovery scan complete. Review and export the standard-wallet handoff report.",
        ),
      );
      controls.exportCsvButton.click();
      await vi.waitFor(() =>
        expect(view.showError).toHaveBeenCalledWith(RECOVERY_EXPORT_LATE_ERROR),
      );
      if (cleared) controller.clear();
      vi.mocked(view.clearError).mockClear();
      savedLate("report.csv");
      const correction =
        "Correction: the export completed after all. Exported report.csv. No recovery phrase or private/viewing/spending key is included.";
      if (cleared) {
        expect(view.clearError).not.toHaveBeenCalled();
        expect(view.setStatus).not.toHaveBeenCalledWith(correction);
      } else {
        expect(view.clearError).toHaveBeenCalledOnce();
        expect(view.setStatus).toHaveBeenLastCalledWith(correction);
      }
    });

  for (const mode of ["seed", "public"] as const) {
    for (const outcome of ["resolve", "reject"] as const) {
      it(`ignores a delayed ${outcome} broker reply after a new normal ${mode} scan`, async () => {
        vi.stubGlobal("window", { addEventListener: vi.fn() });
        const { view, controls } = testView();
        let reply!: (value: string) => void;
        let reject!: (cause: Error) => void;
        const broker = new Promise<string>((resolve, fail) => {
          reply = resolve;
          reject = fail;
        });
        const scan = vi.fn(async () => result());
        const adapter = {
          id: "dash",
          label: "Dash",
          networks: ["mainnet", "testnet"] as const,
          minimumSeedLookups: dashSeedLookups,
          scan,
          scanWatchOnly: scan,
        };
        const dependencies = {
          ...ALL_DISCOVERY_FEATURES,
          RecoveryConcurrencyLimiter,
          SecretEgressGuard,
          assertValidMnemonic: (value: string) => value.trim(),
          createRecoveryExport: (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
            filename: `report.${format}`,
            mimeType: format === "csv" ? "text/csv" : "application/json",
            text: "public report",
          }),
          describeUnknownError: (cause: unknown) =>
            cause instanceof Error ? cause.message : String(cause),
          getRecoveryCoin: () => adapter,
          listRecoveryCoins: () => [adapter],
          mapRecoveryTasks,
          resolveWatchOnlyScanTargets: () => [
            {
              adapter,
              input: {
                id: "public-1",
                label: "Public test address",
                value: "synthetic public input",
              },
            },
          ],
          recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
          requestRecoveryExport: vi.fn(() => broker),
          runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
        } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
        createDiscoveryScannerController(view, dependencies).start();
        await settle();
        controls.startButton.click();
        await vi.waitFor(() =>
          expect(view.setStatus).toHaveBeenCalledWith(
            "Recovery scan complete. Review and export the standard-wallet handoff report.",
          ),
        );
        controls.exportCsvButton.click();
        expect(dependencies.requestRecoveryExport).toHaveBeenCalledOnce();
        vi.mocked(view.readInputs).mockImplementation(() => ({ ...snapshot(), sourceMode: mode }));
        controls.startButton.click();
        await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(2));
        await settle();
        const statusCalls = vi.mocked(view.setStatus).mock.calls.length;
        const errorCalls = vi.mocked(view.showError).mock.calls.length;
        if (outcome === "resolve") reply("old-report.csv");
        else reject(new Error("old broker refusal"));
        await settle();
        expect(view.setStatus).toHaveBeenCalledTimes(statusCalls);
        expect(view.showError).toHaveBeenCalledTimes(errorCalls);
        expect(view.setStatus).not.toHaveBeenCalledWith(expect.stringMatching(/^Exported/u));
      });
    }
  }
});

// The selected source determines the scan; hidden field contents never override it.
import {
  assertWatchOnlyBatchInput,
  assertWatchOnlyMinimum,
  parseWatchOnlyLines,
  resolveWatchOnlyTargets,
} from "@ckd/recovery/watch-only.js";
import type {
  RecoveryCoinAdapter,
  RecoveryWatchOnlyInput,
  RecoveryWatchOnlyScanConfig,
  RecoveryScanContext,
} from "../src/types.js";
import { createRecoveryExport } from "../src/export.js";

const PUBLIC_KEY = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
function publicHarness(
  scan?: (
    coin: string,
    input: RecoveryWatchOnlyInput,
    config: RecoveryWatchOnlyScanConfig,
    context: RecoveryScanContext,
  ) => Promise<RecoveryWalletResult>,
) {
  const { view, controls } = testView();
  const scanSeed = vi.fn(async (input, _config: import("../src/types.js").RecoveryScanConfig) => ({
    ...result(),
    inputId: input.id,
    label: input.label,
  }));
  const scanKey = vi.fn(
    async (
      coin: string,
      input: RecoveryWatchOnlyInput,
      config: RecoveryWatchOnlyScanConfig,
      context: RecoveryScanContext,
    ) =>
      scan
        ? scan(coin, input, config, context)
        : {
            ...result(),
            inputId: input.id,
            label: input.label,
            coinId: coin,
            coinLabel: coin,
            network: config.network,
          },
  );
  const adapters: RecoveryCoinAdapter[] = ["bitcoin", "ethereum", "dash"].map((id) => ({
    id,
    label: id,
    networks: ["mainnet", "testnet"],
    minimumSeedLookups: minimumSeedLookups(id),
    scan: scanSeed,
    detectWatchOnly: (value) => ({ coinId: id, kind: "public-key", value }),
    scanWatchOnly: (input, config, context) => scanKey(id, input, config, context),
  }));
  const getRecoveryCoin = (id: string) => adapters.find((adapter) => adapter.id === id)!;
  const assertValidMnemonic = vi.fn((value: string) => value);
  const requestRecoveryExport = vi.fn(
    async (_text: string, _format: "csv" | "json" | "xlsx") => "report.csv",
  );
  const recoveryNetworkApi = vi.fn(
    async () =>
      ({
        ping: async () => "isolated-network-worker-v1" as const,
      }) as RecoveryScanContext["networkApi"],
  );
  vi.mocked(view.readInputs).mockImplementation(() => ({
    ...snapshot(),
    sourceMode: "public",
    watchOnlyKeys: PUBLIC_KEY,
    watchOnlyMinimumCount: "1",
    requestConcurrency: "1",
  }));
  const controller = createDiscoveryScannerController(view, {
    ...ALL_DISCOVERY_FEATURES,
    RecoveryConcurrencyLimiter,
    SecretEgressGuard,
    assertValidMnemonic,
    assertWatchOnlyBatchInput,
    assertWatchOnlyMinimum,
    parseWatchOnlyLines,
    resolveWatchOnlyTargets,
    createRecoveryExport,
    describeUnknownError: (cause) => (cause instanceof Error ? cause.message : String(cause)),
    getRecoveryCoin,
    listRecoveryCoins: () => adapters,
    mapRecoveryTasks,
    customScanPaths,
    recoveryNetworkApi,
    requestRecoveryExport,
    runRecoverySelfTest: async () => ({ passed: true, checks: [], durationMs: 0 }),
  });
  return {
    controller,
    view,
    controls,
    scanSeed,
    scanKey,
    assertValidMnemonic,
    requestRecoveryExport,
    recoveryNetworkApi,
  };
}

describe("public-key source integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // AUD-036-API003: a run that Clear or leaving the page replaced settles without effect.
  describe("a replaced run settling late", () => {
    /** A scan of each key that settles when the test says, with the signal it was given. */
    function delayedScans() {
      const pending: { release: () => void; signal: AbortSignal }[] = [];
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
        });
      return { pending, scan };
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
      h.controls.startButton.click();
      await vi.waitFor(() => expect(scans.pending).toHaveLength(1));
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
      h.recoveryNetworkApi.mockImplementationOnce(
        () => new Promise((resolve) => (open = () => resolve(api))),
      );
      h.controls.startButton.click();
      await vi.waitFor(() => expect(open).toBeDefined());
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
      h.controls.startButton.click();
      await vi.waitFor(() => expect(h.pending).toHaveLength(2));
      h.pending[0]?.release();
      await settle();
      await settle();
      h.controls.cancelButton.click();
      expect(h.pending[1]?.signal.aborted).toBe(true);
      h.pending[1]?.release();
      await vi.waitFor(() => expect(h.view.setStatus).toHaveBeenCalledWith(CANCELLED_SCAN));
    });
  });
  it("scans only the coin selected for public input and ignores the hidden phrase", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await vi.waitFor(() =>
      expect(h.view.setStatus).toHaveBeenCalledWith(
        expect.stringContaining("Public-key scan complete"),
      ),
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
    h.controls.startButton.click();
    await vi.waitFor(() =>
      expect(h.view.setStatus).toHaveBeenCalledWith(
        expect.stringContaining("Public-key scan complete"),
      ),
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
    const h = publicHarness(async (coin, input, config, context) => {
      if (input.id === "watch-2-dash") {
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
    await vi.waitFor(() => expect(h.scanKey).toHaveBeenCalledTimes(2));
    h.controls.cancelButton.click();
    pending.resolve(result());
    await vi.waitFor(() =>
      expect(h.view.setStatus).toHaveBeenCalledWith(expect.stringContaining("Scan cancelled")),
    );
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
    h.controls.startButton.click();
    await vi.waitFor(() => expect(h.scanSeed).toHaveBeenCalledOnce());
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
    h.controls.startButton.click();
    await vi.waitFor(() => expect(h.scanSeed).toHaveBeenCalledTimes(2));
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
    h.controls.startButton.click();
    await vi.waitFor(() => expect(h.scanKey).toHaveBeenCalledTimes(2));
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.scanKey.mock.calls.map(([, input]) => input.id)).toEqual([
      "watch-1-dash",
      "watch-2-dash",
    ]);
  });
  it("refuses a seed scan above the large-scan limit until the warning is confirmed", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    // 30,000 receive addresses in each of four Bitcoin families: 1,200 lookups for one phrase.
    const large = { ...snapshot(), coinId: "bitcoin", coreReceiveCount: "30000" };
    vi.mocked(h.view.readInputs).mockImplementation(() => ({ ...large }));
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await settle();
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(
      expect.stringContaining("at least 1,204 provider lookups"),
    );
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...large,
      largeScanConfirmed: true,
    }));
    h.controls.startButton.click();
    await vi.waitFor(() => expect(h.scanSeed).toHaveBeenCalledOnce());
  });
  it("keeps a candidate coin's found balance on Cancel before its history and marks it stopped", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const { view, controls } = testView();
    const state = {
      ...snapshot(),
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin"],
      batchMnemonics: "valid candidate",
      batchPassphrases: "",
    };
    vi.mocked(view.readInputs).mockImplementation(() => ({ ...state }));
    const dependencies = {
      ...ALL_DISCOVERY_FEATURES,
      RecoveryConcurrencyLimiter,
      SecretEgressGuard,
      mapRecoveryTasks,
      scanCandidates,
      assertValidMnemonic: (text: string) => text,
      getRecoveryCoin: (id: string) => ({
        id,
        label: id,
        networks: ["mainnet"],
        minimumSeedLookups: minimumSeedLookups(id),
        scan: async (input: import("../src/types.js").RecoverySeedInput) => {
          // Discovery has finished when Cancel comes: only the finding's history is left.
          controls.cancelButton.click();
          return {
            ...result(),
            inputId: input.id,
            label: input.label,
            coinId: id,
            coinLabel: id,
            sections: [
              {
                id: "core",
                title: "Addresses",
                description: "",
                state: "complete",
                balanceAvailable: true,
                metrics: [],
                findings: [
                  {
                    id: "funded",
                    title: "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH",
                    subtitle: "",
                    balanceAtomic: 1n,
                    balanceLabel: "0.00000001 BTC",
                    fields: [],
                  },
                ],
                scanned: 1,
                source: "",
                proof: "",
              },
            ],
          };
        },
      }),
      listRecoveryCoins: () => [{ id: "bitcoin" }],
      recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
      createRecoveryExport: (_results: RecoveryWalletResult[], format: string) => ({
        filename: `report.${format}`,
        mimeType: "text/csv",
        text: "public report",
      }),
      runRecoverySelfTest: async () => ({ checks: [], durationMs: 1 }),
      describeUnknownError: String,
    } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
    createDiscoveryScannerController(view, dependencies).start();
    await settle();
    controls.batchMode.click();
    controls.startButton.click();
    await vi.waitFor(() =>
      expect(view.setStatus).toHaveBeenCalledWith(
        expect.stringContaining("Candidate scan stopped"),
      ),
    );
    const reports = vi.mocked(view.renderResults).mock.calls.at(-1)![0];
    const bitcoin = reports.find(({ coinId }) => coinId === "bitcoin");
    expect(bitcoin?.sections[0]?.findings[0]?.balanceAtomic).toBe(1n);
    const progress = vi.mocked(view.renderWalletProgress).mock.calls.at(-1)![0];
    expect(progress.get("candidate-1-bitcoin")).toMatchObject({
      state: "failed",
      stage: "Stopped",
    });
  });

  it("applies the same limit to automatic candidate batches", async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const h = publicHarness();
    const phrase = snapshot().singleMnemonic;
    // 200 phrases x 8 Bitcoin lookups at the default 100 + 100 addresses per family.
    vi.mocked(h.view.readInputs).mockImplementation(() => ({
      ...snapshot(),
      automaticCandidates: true,
      candidateCoinIds: ["bitcoin"],
      coreReceiveCount: "100",
      coreChangeCount: "100",
      batchMnemonics: Array.from({ length: 200 }, () => phrase).join("\n"),
    }));
    h.controller.start();
    await settle();
    h.controls.batchMode.click();
    h.controls.startButton.click();
    await settle();
    expect(h.scanSeed).not.toHaveBeenCalled();
    expect(h.view.showError).toHaveBeenCalledWith(
      expect.stringContaining("at least 1,600 provider lookups"),
    );
  });
});

for (const sourceMode of ["seed", "public"] as const)
  it(`reports a partial ${sourceMode} scan as incomplete and keeps its public report exportable`, async () => {
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    const partial = {
      ...result(),
      sections: [
        {
          id: "shielded" as const,
          title: "Orchard",
          description: "fixture",
          state: "partial" as const,
          balanceAvailable: false,
          metrics: [],
          findings: [],
          scanned: 1n,
          source: "fixture",
          proof: "prefix",
          warning: "Incomplete stream",
        },
      ],
    };
    const h = publicHarness(async () => partial);
    h.scanSeed.mockResolvedValue(partial);
    vi.mocked(h.view.readInputs).mockReturnValue({
      ...snapshot(),
      sourceMode,
      watchOnlyKeys: PUBLIC_KEY,
    });
    h.controller.start();
    await settle();
    h.controls.startButton.click();
    await vi.waitFor(() =>
      expect(h.view.setStatus).toHaveBeenCalledWith(expect.stringMatching(/scan incomplete/iu)),
    );
    h.controls.exportJsonButton.click();
    await settle();
    expect(h.requestRecoveryExport).toHaveBeenCalledOnce();
    const exported = JSON.parse(h.requestRecoveryExport.mock.calls[0]![0]);
    expect(exported.results[0].sections[0].state).toBe("partial");
    expect(exported.results[0].warnings.join(" ")).toMatch(/incomplete/u);
    vi.unstubAllGlobals();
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
    h.controls.startButton.click();
    await vi.waitFor(() =>
      expect(h.view.setStatus).toHaveBeenCalledWith(
        expect.stringContaining("Recovery scan complete"),
      ),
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
    h.controls.startButton.click();
    await vi.waitFor(() => expect(h.scanSeed).toHaveBeenCalledTimes(1));
    expect(h.scanSeed.mock.calls[0]![1].customPathRangeEnd).toBeUndefined();
  });
});

describe("a seed batch's shared Orchard pass", () => {
  beforeEach(() => {
    keyWork.derived = keyWork.checked = 0;
    keyWork.keys = [];
    keyWork.onDerive = keyWork.onCheck = undefined;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ["at its first key derivation", "onDerive", [1, 0]],
    ["at its first page check", "onCheck", [3, 1]],
    ["before it starts", "beforePass", [0, 0]],
  ] as const)(
    "stops at a Cancel %s, before the next phrase's key (R66 M-1)",
    async (_step, hook, work) => {
      vi.stubGlobal("window", { addEventListener: vi.fn() });
      const { view, controls } = testView();
      // Three public BIP39 test vectors, with the Orchard pool alone.
      vi.mocked(view.readInputs).mockImplementation(() => ({
        ...snapshot(),
        batchMnemonics: [
          "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
          "legal winner thank year wave sausage worth useful legal winner thank yellow",
          "letter advice cage absurd amount doctor acoustic avoid letter advice cage above",
        ].join("\n"),
        batchPassphrases: "",
        scanCore: false,
        coreReceiveCount: "0",
        coreChangeCount: "0",
        scanShieldedPool: true,
      }));
      if (hook !== "beforePass") keyWork[hook] = () => controls.cancelButton.click();
      // One synthetic all-zero action at pool position 0, at a steady proof height.
      const networkApi = {
        ping: async () => "isolated-network-worker-v1",
        shieldedPage: async (_network: string, start: string) => ({
          notes:
            start === "0"
              ? [
                  {
                    cmx: new Uint8Array(32),
                    nullifier: new Uint8Array(32).fill(1),
                    cvNet: new Uint8Array(32),
                    encryptedNote: new Uint8Array(216),
                  },
                ]
              : [],
          metadata: { height: "10", coreChainLockedHeight: 1, protocolVersion: 1, timeMs: "1" },
        }),
      } as unknown as RecoveryNetworkApi;
      const dependencies = {
        ...ALL_DISCOVERY_FEATURES,
        RecoveryConcurrencyLimiter,
        SecretEgressGuard,
        mapRecoveryTasks,
        assertValidMnemonic: assertBip39Mnemonic,
        createRecoveryExport: (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
          filename: `report.${format}`,
          mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
          text: "public report",
        }),
        describeUnknownError: (cause: unknown) =>
          cause instanceof Error ? cause.message : String(cause),
        getRecoveryCoin: () => DASH_SEED_RECOVERY_ADAPTER,
        listRecoveryCoins: () => [DASH_SEED_RECOVERY_ADAPTER],
        // The run's own call, after the startup check's, may press Cancel while it starts.
        recoveryNetworkApi: vi.fn(async () => networkApi),
        requestRecoveryExport: vi.fn(async () => "report.csv"),
        runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
      } as unknown as Parameters<typeof createDiscoveryScannerController>[1];
      createDiscoveryScannerController(view, dependencies).start();
      await settle();
      if (hook === "beforePass")
        vi.mocked(dependencies.recoveryNetworkApi).mockImplementationOnce(async () => {
          controls.cancelButton.click();
          return networkApi;
        });
      controls.batchMode.click();
      controls.startButton.click();
      await vi.waitFor(() =>
        expect(view.setStatus).toHaveBeenCalledWith(expect.stringContaining("Scan cancelled")),
      );
      // A pass that no phrase's scan awaits outlives the run by its first turn; it stops there.
      for (let turn = 0; turn < 3; turn += 1) await settle();
      expect([keyWork.derived, keyWork.checked]).toEqual(work);
      expect(keyWork.keys.map((key) => key.hex)).toEqual(Array(work[0]).fill(""));
      expect(view.showError).not.toHaveBeenCalled();
    },
  );
});

describe("one wallet in the Single box on both seed routes (AUD-039-FUN003)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  // The public BIP39 example phrase with its published passphrase, as a person may paste it.
  const phrase = `${"abandon ".repeat(11)}about`;
  const forms = {
    "a leading blank line": `\n${phrase}`,
    "a leading Windows line end": `\r\n${phrase}`,
    "a phrase wrapped over two lines": phrase.replace("abandon about", "abandon\nabout"),
  };
  for (const automaticCandidates of [false, true])
    for (const [form, singleMnemonic] of Object.entries(forms))
      it(`scans ${form} as one wallet with its passphrase ${automaticCandidates ? "across coins" : "on one coin"}`, async () => {
        vi.stubGlobal("window", { addEventListener: vi.fn() });
        const h = publicHarness();
        h.assertValidMnemonic.mockImplementation(assertBip39Mnemonic);
        const seen: string[][] = [];
        h.scanSeed.mockImplementation(
          async (input: import("../src/types.js").RecoverySeedInput) => {
            seen.push([input.mnemonic, input.passphrase]);
            return { ...result(), inputId: input.id, label: input.label };
          },
        );
        vi.mocked(h.view.readInputs).mockImplementation(() => ({
          ...snapshot(),
          coinId: "bitcoin",
          // One phrase needs 604 Bitcoin lookups here; two would pass the large-scan limit.
          coreReceiveCount: "15000",
          singleMnemonic,
          singlePassphrase: "TREZOR",
          ...(automaticCandidates ? { automaticCandidates, candidateCoinIds: ["bitcoin"] } : {}),
        }));
        h.controller.start();
        await settle();
        h.controls.startButton.click();
        await vi.waitFor(() => expect(h.scanSeed).toHaveBeenCalledOnce());
        await settle();
        expect(seen).toEqual([[phrase, "TREZOR"]]);
        expect(h.view.showError).not.toHaveBeenCalled();
      });
});
