// What the Discovery Scanner controller tests share: a fake view whose controls a test clicks, the
// controller's dependencies with fake coins, and the events a test waits for. A wait ends with the
// view call it waits for, never at a polling deadline that a busy machine can pass while the run
// still works (AUD-038-BLD002); only the test's own timeout bounds it.
import "./recovery-scan-fixture.js";
import { vi } from "vitest";
import { RecoveryConcurrencyLimiter, mapRecoveryTasks } from "../src/concurrency.js";
import { createDiscoveryScannerController } from "../src/controller.js";
import { ALL_DISCOVERY_FEATURES } from "./all-discovery-features.js";
import { customScanPaths } from "../src/coins/custom-path.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryInputSnapshot, DiscoveryScannerView } from "../src/view.js";
import type {
  RecoveryCoinAdapter,
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoveryWalletResult,
  RecoveryWatchOnlyInput,
  RecoveryWatchOnlyScanConfig,
} from "../src/types.js";
import { BITCOIN_SEED_RECOVERY_ADAPTER } from "../src/coins/bitcoin/seed.js";
import { createEvmSeedRecoveryAdapter } from "../src/coins/evm/seed.js";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { dashSeedLookups, type SeedLookupSettings } from "../src/scan-estimate.js";
import { FullSelfTestControl, type FullSelfTestPlan } from "@ckd/ui/full-self-test-control.js";
import { fullSelfTestPage } from "@ckd/test-support/full-self-test-page.js";
import {
  assertWatchOnlyBatchInput,
  assertWatchOnlyMinimum,
  parseWatchOnlyLines,
  resolveWatchOnlyTargets,
} from "@ckd/recovery/watch-only.js";
import { createRecoveryExport } from "../src/export.js";

/** What createDiscoveryScannerController takes besides its view. */
export type ControllerDependencies = Parameters<typeof createDiscoveryScannerController>[1];

// Ethereum's seed scans, built as every composed build builds them; only its lookup count is used.
const ETHEREUM_SEED_RECOVERY_ADAPTER = createEvmSeedRecoveryAdapter(evmNetwork("ethereum"));

/** Each fake coin counts its lookups as the real adapter does, for the large-scan limit. */
export const minimumSeedLookups = (id: string) => (settings: SeedLookupSettings) =>
  id === "bitcoin"
    ? BITCOIN_SEED_RECOVERY_ADAPTER.minimumSeedLookups!(settings)
    : id === "ethereum"
      ? ETHEREUM_SEED_RECOVERY_ADAPTER.minimumSeedLookups!(settings)
      : dashSeedLookups(settings);

/** A public key of the watch-only tests: secp256k1's generator point, compressed. */
export const PUBLIC_KEY = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

/** The status of a seed scan that completed. */
export const SCAN_COMPLETE =
  "Recovery scan complete. Review and export the standard-wallet handoff report.";

class TestControl extends EventTarget {
  disabled = false;
  dataset: Record<string, string> = {};

  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

/** A promise with its resolve, for a test that decides when an answer arrives. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

/** One turn of the event loop: every microtask queued so far has run. */
export async function settle(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/** The view's inputs of a single Dash seed scan of the Core receive and change branches. */
export function snapshot(): RecoveryInputSnapshot {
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

/** An empty Dash report of the first seed. */
export function result(): RecoveryWalletResult {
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

/**
 * A fake view, its controls and the events of its calls. `nextCall` and `runEnd` are asked for
 * before the click that makes the call; `runEnd` is the controller marking its run finished, which
 * it does after the run's status, error and wipes.
 */
export function testView() {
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
  const calls = new EventTarget();
  /** A mock that announces each call to the view's waits. */
  const announced = (name: string) =>
    vi.fn((...args: unknown[]) => {
      calls.dispatchEvent(new CustomEvent(name, { detail: args }));
    });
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
    setRunning: announced("setRunning"),
    updateEstimate: vi.fn(),
    clearError: vi.fn(),
    showError: announced("showError"),
    hideStatus: vi.fn(),
    setStatus: announced("setStatus"),
    showProgress: vi.fn(),
    renderWalletProgress: vi.fn(),
    renderLiveFinding: vi.fn(),
    renderResults: vi.fn(),
    showSelfTestPassed: vi.fn(),
    showSelfTestFailed: vi.fn(),
    installFullSelfTest: (plan: FullSelfTestPlan) =>
      FullSelfTestControl.install(passport.document, "recovery-", plan),
  } as unknown as DiscoveryScannerView;
  /** The next call of the view's `name` whose arguments `matches`. */
  const nextCall = (
    name: "setRunning" | "showError" | "setStatus",
    matches: (...args: unknown[]) => boolean = () => true,
  ): Promise<unknown[]> =>
    new Promise((resolve) => {
      const listener = (event: Event): void => {
        const args = (event as CustomEvent<unknown[]>).detail;
        if (!matches(...args)) return;
        calls.removeEventListener(name, listener);
        resolve(args);
      };
      calls.addEventListener(name, listener);
    });
  return {
    view,
    passport,
    nextCall,
    runEnd: () => nextCall("setRunning", (running) => running === false).then(() => {}),
    controls: {
      startButton,
      singleMode,
      batchMode,
      revealButton,
      cancelButton,
      exportCsvButton,
      exportJsonButton,
      exportXlsxButton,
    },
  };
}

/** A Dash coin of the fake registry, which scans a seed with `scan`. */
export function dashCoin(scan: unknown) {
  return {
    id: "dash",
    label: "Dash",
    networks: ["mainnet", "testnet"] as const,
    minimumSeedLookups: dashSeedLookups,
    scan,
  };
}

/** A public report of `format` for whatever results the export gets. */
export const publicReport = (_results: RecoveryWalletResult[], format: "csv" | "json") => ({
  filename: `report.${format}`,
  mimeType: format === "csv" ? ("text/csv" as const) : ("application/json" as const),
  text: "public report",
});

/**
 * The controller's dependencies: every discovery feature, the one Dash coin `dashCoin(scan)`, an
 * isolated network that answers ping, an export broker that saves, and a startup self-test that
 * passes; `overrides` replaces any of them.
 */
export function controllerDependencies(
  scan: unknown,
  overrides: Record<string, unknown> = {},
): ControllerDependencies {
  return {
    ...ALL_DISCOVERY_FEATURES,
    RecoveryConcurrencyLimiter,
    SecretEgressGuard,
    mapRecoveryTasks,
    assertValidMnemonic: (value: string) => value.trim(),
    createRecoveryExport: publicReport,
    describeUnknownError: (cause: unknown) =>
      cause instanceof Error ? cause.message : String(cause),
    getRecoveryCoin: () => dashCoin(scan),
    listRecoveryCoins: () => [],
    recoveryNetworkApi: async () => ({ ping: async () => "isolated-network-worker-v1" }),
    requestRecoveryExport: vi.fn(async () => "report.csv"),
    runRecoverySelfTest: async () => ({ checks: ["fixture"], durationMs: 1 }),
    ...overrides,
  } as unknown as ControllerDependencies;
}

/**
 * A controller with three fake coins (Bitcoin, Ethereum, Dash) that scan both a seed and a public
 * key, whose view starts on the public tab with PUBLIC_KEY. `scan` answers the public-key scans.
 */
export function publicHarness(
  scan?: (
    coin: string,
    input: RecoveryWatchOnlyInput,
    config: RecoveryWatchOnlyScanConfig,
    context: RecoveryScanContext,
  ) => Promise<RecoveryWalletResult>,
) {
  const { view, controls, nextCall, runEnd } = testView();
  const scanSeed = vi.fn(async (input, _config: RecoveryScanConfig) => ({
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
    minimumWatchOnlyLookups: () => 1,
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
    adapters,
    nextCall,
    runEnd,
    scanSeed,
    scanKey,
    assertValidMnemonic,
    requestRecoveryExport,
    recoveryNetworkApi,
  };
}
