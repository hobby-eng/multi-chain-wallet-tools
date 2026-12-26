import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import {
  CANCELLED_SCAN,
  failedReport,
  INCOMPLETE_SCAN,
  resultIncomplete,
  resultUnfinished,
} from "./wallet-result.js";
import { isAbortError } from "@ckd/core/error-handling.js";
import { enrichRecoveryHistory, type RecoveryHistoryOutcome } from "./history.js";
import type {
  RecoveryExportBrokerFormat,
  RevealedOnRequest,
} from "@ckd/network-boundary/protocol.js";
import { openProviderKeys } from "./provider-keys.js";
import { typedCandidates } from "./typed-candidates.js";
import type { RecoveryCoinRegistry } from "./coins/registry.js";
import type { RecoverySelfTestReport } from "./recovery-self-test.js";
import { FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";
import { SELF_TEST_TEXT } from "@ckd/ui/passport-self-test.js";
import type { DiscoveryScannerView, RecoveryInputSnapshot } from "./view.js";
import type {
  RecoveryCoinAdapter,
  RecoveryFinding,
  RecoveryInputMode,
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoverySectionId,
  RecoverySeedInput,
  RecoveryWalletResult,
} from "./types.js";
import {
  SCANNER_NETWORK_CONCURRENCY,
  SCANNER_ORCHESTRATION_CONCURRENCY,
} from "./concurrency-parameters.js";
import { wipeRecoveryInputSnapshot } from "./input-snapshot.js";
import type { WatchOnlyTarget } from "./watch-only-input.js";
import { WalletProgressTracker } from "./wallet-progress.js";
import { assertLargeScanConfirmed, coinsOn } from "./scan-estimate.js";
import { assertLargeWatchOnlyScanConfirmed } from "./watch-only-estimate.js";
import { ValidatedRecoveryExports } from "./validated-exports.js";

interface DiscoveryScannerDependencies {
  RecoveryConcurrencyLimiter: typeof import("./concurrency.js").RecoveryConcurrencyLimiter;
  SecretEgressGuard: typeof import("@ckd/secret-boundary/secret-guard.js").SecretEgressGuard;
  assertValidMnemonic: typeof import("@ckd/core/bip39.js").assertValidMnemonic;
  assertWatchOnlyBatchInput?: typeof import("@ckd/recovery/watch-only.js").assertWatchOnlyBatchInput;
  assertWatchOnlyMinimum?: typeof import("@ckd/recovery/watch-only.js").assertWatchOnlyMinimum;
  parseWatchOnlyLines?: typeof import("@ckd/recovery/watch-only.js").parseWatchOnlyLines;
  resolveWatchOnlyTargets?: typeof import("@ckd/recovery/watch-only.js").resolveWatchOnlyTargets;
  scanCandidates?: typeof import("./candidate-scan.js").scanCandidates;
  createRecoverySeedInputs?: typeof import("./seed-scan-input.js").createRecoverySeedInputs;
  recoveryScanConfig?: typeof import("./seed-scan-input.js").recoveryScanConfig;
  wipeRecoverySeedInputs?: typeof import("./seed-scan-input.js").wipeRecoverySeedInputs;
  resolveWatchOnlyScanTargets?: typeof import("./watch-only-input.js").resolveWatchOnlyScanTargets;
  watchOnlyScanConfig?: typeof import("./watch-only-input.js").watchOnlyScanConfig;
  wipeWatchOnlyTargets?: typeof import("./watch-only-input.js").wipeWatchOnlyTargets;
  customScanPaths?: typeof import("./coins/custom-path.js").customScanPaths;
  createRecoveryExport: typeof import("./export.js").createRecoveryExport;
  describeUnknownError: typeof import("@ckd/core/error-handling.js").describeUnknownError;
  getRecoveryCoin: RecoveryCoinRegistry["getRecoveryCoin"];
  listRecoveryCoins: RecoveryCoinRegistry["listRecoveryCoins"];
  mapRecoveryTasks: typeof import("./concurrency.js").mapRecoveryTasks;
  recoveryNetworkApi: typeof import("@ckd/network-boundary/client.js").recoveryNetworkApi;
  requestRecoveryExport: typeof import("./download-client.js").requestRecoveryExport;
  runRecoverySelfTest: () => Promise<RecoverySelfTestReport>;
}

// oxlint-disable-next-line max-lines-per-function -- one closure holds the page's DOM and state; it is split into modules after 0.2.0
export function createDiscoveryScannerController(
  view: DiscoveryScannerView,
  dependencies: DiscoveryScannerDependencies,
) {
  let started = false;
  let inputMode: RecoveryInputMode = "single";
  let revealed = false;
  let running = false;
  let currentAbort: AbortController | null = null;
  let runGeneration = 0;
  let currentResults: RecoveryWalletResult[] = [];
  let liveFindingCount = 0;
  let selfTestPassed = false;
  let activeResultCoinId: string | null = null;
  let resultTabTouched = false;
  let scanCompleted = false;
  // Each run's own secrets guard: a replaced run adds nothing to later work's (AUD-037-API004).
  let runSecretGuard = new dependencies.SecretEgressGuard();
  const validatedExports = new ValidatedRecoveryExports(dependencies.createRecoveryExport, {
    assertPublic: (text, context) => runSecretGuard.assertPublic(text, context),
    clear: () => runSecretGuard.clear(),
  });
  const walletProgress = new WalletProgressTracker(view);
  const fullSelfTest = view.installFullSelfTest(fullSelfTestParts());

  /**
   * The person's full self-test: the startup checks again, in this vault and through the Network
   * Worker; the Scanner has no slower checks. A failure closes scanning as a startup one does.
   */
  function fullSelfTestParts(): FullSelfTestParts {
    const parts = new FullSelfTestParts();
    parts.add(async () => (await runStartupChecks()).checks.map((name) => ({ name })));
    parts.note(SELF_TEST_TEXT.startupChecksOnly);
    return parts;
  }

  function setRunning(value: boolean): void {
    running = value;
    // A scan waits for the full self-test, and the full self-test for a scan.
    view.setRunning(
      value,
      selfTestPassed && !fullSelfTest.running,
      scanCompleted || currentResults.length > 0,
    );
    fullSelfTest.enabled = selfTestPassed && !value;
  }

  function setRevealed(value: boolean): void {
    revealed = value;
    view.setRevealed(value);
  }

  function setMode(mode: RecoveryInputMode): void {
    inputMode = mode;
    view.setMode(mode);
    view.updateEstimate();
    setRevealed(false);
  }

  function clearVisibleSecrets(): void {
    view.clearVisibleSecrets();
    setRevealed(false);
  }

  const recoveryInputs = (snapshot: RecoveryInputSnapshot) => {
    if (dependencies.createRecoverySeedInputs === undefined)
      throw new Error("Seed discovery is not included in this build.");
    return dependencies.createRecoverySeedInputs(
      snapshot,
      inputMode,
      dependencies.assertValidMnemonic,
    );
  };
  const wipeInputObjects = (inputs: RecoverySeedInput[]) =>
    dependencies.wipeRecoverySeedInputs?.(inputs);
  const wipeInputSnapshot = wipeRecoveryInputSnapshot;

  function renderResults(): void {
    if (!resultTabTouched || !currentResults.some(({ coinId }) => coinId === activeResultCoinId)) {
      activeResultCoinId =
        dependencies
          .listRecoveryCoins()
          .find((coin) => currentResults.some(({ coinId }) => coinId === coin.id))?.id ??
        currentResults[0]?.coinId ??
        null;
    }
    view.renderResults(currentResults, activeResultCoinId, validatedExports.formats(), (coinId) => {
      activeResultCoinId = coinId;
      resultTabTouched = true;
      renderResults();
    });
  }

  function renderLiveFinding(
    inputId: string,
    section: RecoverySectionId,
    finding: RecoveryFinding,
  ): void {
    liveFindingCount += 1;
    view.renderLiveFinding(inputId, section, finding, liveFindingCount);
  }

  /**
   * Clears the last run's results and secrets and opens a new run with its own limiter. `owns`
   * says whether the run is still the current one: a run that Clear, leaving the page or a newer
   * run replaced changes no result, status, export, cancellation or secrets guard when its work
   * settles late, and only wipes its own inputs (AUD-036-API003).
   */
  function openRun(clearInput: boolean, requestConcurrency: number) {
    runGeneration += 1;
    const generation = runGeneration;
    runSecretGuard.clear();
    const secretGuard = new dependencies.SecretEgressGuard();
    runSecretGuard = secretGuard;
    validatedExports.clear();
    if (clearInput) clearVisibleSecrets();
    currentResults = [];
    activeResultCoinId = null;
    resultTabTouched = false;
    scanCompleted = false;
    liveFindingCount = 0;
    renderResults();
    currentAbort = new AbortController();
    return {
      runController: currentAbort,
      networkLimiter: new dependencies.RecoveryConcurrencyLimiter(requestConcurrency),
      owns: (): boolean => generation === runGeneration,
      secretGuard,
    };
  }

  /** The Network Worker's API; none for a run replaced while it opened (AUD-037-API004). */
  async function runNetwork(
    owns: () => boolean,
  ): Promise<RecoveryScanContext["networkApi"] | undefined> {
    const networkApi = await dependencies.recoveryNetworkApi();
    return owns() ? networkApi : undefined;
  }

  /** What every adapter of a run scans with: the run's signal, network and secrets guard. */
  function scanContext(
    signal: AbortSignal,
    networkApi: RecoveryScanContext["networkApi"],
    networkLimiter: NonNullable<RecoveryScanContext["networkLimiter"]>,
    owns: () => boolean,
    secretGuard: NonNullable<RecoveryScanContext["sessionSecretGuard"]>,
  ): RecoveryScanContext {
    return {
      signal,
      networkApi,
      networkLimiter,
      sessionSecretGuard: secretGuard,
      // A replaced run's late progress and findings are not shown (AUD-036-API003).
      onProgress: (progress) => {
        if (owns()) walletProgress.update(progress);
      },
      onFinding: (inputId, section, finding) => {
        if (owns()) renderLiveFinding(inputId, section, finding);
      },
    };
  }

  /** Shows a finished wallet in input order, whichever finished first; `ordered` may have gaps. */
  function showInOrder(
    ordered: Array<RecoveryWalletResult | undefined>,
    index: number,
    result: RecoveryWalletResult,
  ): void {
    ordered[index] = result;
    currentResults = ordered.filter(
      (candidate): candidate is RecoveryWalletResult => candidate !== undefined,
    );
    renderResults();
  }

  /**
   * Shows a wallet's finished report. What it left open is said in its own warnings, never in
   * another wallet's (AUD-047-API002).
   */
  function showReport(
    ordered: Array<RecoveryWalletResult | undefined>,
    index: number,
    result: RecoveryWalletResult,
    history: RecoveryHistoryOutcome,
  ): void {
    if (history === "cancelled") result.warnings.push(CANCELLED_SCAN);
    if (resultIncomplete(result)) result.warnings.push(INCOMPLETE_SCAN);
    showInOrder(ordered, index, result);
    walletProgress.finish(result.inputId, resultUnfinished(result));
  }

  /** Shows a run's reports and stages their exports; false where Cancel ended it, as then said. */
  function showFinishedRun(signal: AbortSignal): boolean {
    if (signal.aborted) walletProgress.cancelPending();
    walletProgress.render();
    stageValidatedExports();
    renderResults();
    if (!signal.aborted) return true;
    scanCompleted = false;
    view.setStatus(CANCELLED_SCAN);
    return false;
  }

  /**
   * Says why a run stopped and keeps the reports it completed exportable, unless the run already
   * tried to stage them.
   */
  function reportStoppedRun(cause: unknown, cancelled: string, staged: boolean): void {
    if (isAbortError(cause)) view.setStatus(cancelled);
    else view.showError(dependencies.describeUnknownError(cause));
    if (currentResults.length === 0 || staged) return;
    try {
      stageValidatedExports();
      renderResults();
    } catch (exportCause) {
      view.showError(
        `Completed reports could not pass the export tripwire: ${dependencies.describeUnknownError(exportCause)}`,
      );
    }
  }

  function stageValidatedExports(): void {
    validatedExports.stage(currentResults);
  }

  /**
   * Exports the results of the run that is shown. The broker's reply belongs to that run: after
   * Clear or a new scan it says nothing on the page of the next one (AUD-024-API004). The
   * download that the broker already issued is the browser's; Clear does not revoke it. An export
   * reported as not completed whose file the shell saved after all is corrected when its late
   * answer arrives.
   */
  async function downloadExport(format: RecoveryExportBrokerFormat): Promise<void> {
    const generation = runGeneration;
    const exported = (filename: string): string =>
      `Exported ${filename}. No recovery phrase or private/viewing/spending key is included.`;
    try {
      const file = validatedExports.get(format === "xlsx" ? "json" : format);
      if (file === undefined)
        throw new Error("Run and complete a fresh recovery scan before exporting.");
      const filename = await dependencies.requestRecoveryExport(file.text, format, (late) => {
        if (generation !== runGeneration) return;
        view.clearError();
        view.setStatus(`Correction: the export completed after all. ${exported(late)}`);
      });
      if (generation !== runGeneration) return;
      view.setStatus(exported(filename));
    } catch (cause) {
      if (generation !== runGeneration) return;
      view.showError(dependencies.describeUnknownError(cause));
    }
  }

  function cancelScan(): void {
    currentAbort?.abort();
    view.cancelButton.disabled = true;
    view.setStatus(
      "Cancellation requested. Waiting for the current network/proof operation to finish…",
    );
  }

  function clearScanner(): void {
    currentAbort?.abort();
    runGeneration += 1;
    clearVisibleSecrets();
    runSecretGuard.clear();
    validatedExports.clear();
    currentResults = [];
    activeResultCoinId = null;
    resultTabTouched = false;
    scanCompleted = false;
    liveFindingCount = 0;
    walletProgress.clear();
    view.resetResults();
    view.hideStatus();
    view.clearError();
    setRunning(false);
  }

  function startCandidateScan(snapshot: RecoveryInputSnapshot): void {
    if (dependencies.recoveryScanConfig === undefined)
      throw new Error("Seed discovery is not included in this build.");
    const adapters = [...new Set(snapshot.candidateCoinIds ?? [])].map((id) =>
      dependencies.getRecoveryCoin(id),
    );
    const config = {
      ...dependencies.recoveryScanConfig(snapshot),
      providerKeys: openProviderKeys(snapshot, adapters),
    };
    if (adapters.length === 0) {
      wipeInputSnapshot(snapshot);
      throw new Error("Select at least one coin for candidate scanning.");
    }
    assertLargeScanConfirmed(snapshot, config, coinsOn(adapters, config.network), inputMode);
    const inputs =
      inputMode === "batch" && snapshot.candidateList !== undefined
        ? snapshot.candidateList.inputs()
        : typedCandidates(snapshot, inputMode);
    wipeInputSnapshot(snapshot);
    if (inputs.length === 0) throw new Error("Enter at least one candidate seed phrase.");
    const { runController, networkLimiter, owns, secretGuard } = openRun(
      snapshot.clearInputOnStart,
      networkConcurrency(snapshot),
    );
    walletProgress.initialize(
      inputs.flatMap((input) =>
        adapters.map((adapter) => ({
          id: `${input.id}-${adapter.id}`,
          label: `${input.label} · ${adapter.label}`,
          coin: adapter,
        })),
      ),
    );
    setRunning(true);
    view.showProgress();
    view.setStatus(
      `Checking ${inputs.length} candidates across ${adapters.length} selected coins in parallel. Only configured coverage is checked.`,
    );
    void (async () => {
      try {
        const networkApi = await runNetwork(owns);
        if (networkApi === undefined) return;
        if (dependencies.scanCandidates === undefined)
          throw new Error("Seed candidate discovery is not included in this build.");
        await dependencies.scanCandidates(
          inputs,
          adapters,
          config,
          scanContext(runController.signal, networkApi, networkLimiter, owns, secretGuard),
          dependencies.assertValidMnemonic,
          (result) => {
            if (!owns()) return;
            currentResults.push(result);
            if (result.coinId === "input") {
              for (const adapter of adapters)
                walletProgress.finish(`${result.inputId}-${adapter.id}`, true);
            } else
              // A coin whose history Cancel stopped keeps its report but did not finish.
              walletProgress.finish(result.inputId, resultUnfinished(result));
            renderResults();
          },
        );
        if (!owns()) return;
        scanCompleted = currentResults.length > 0 && !currentResults.some(resultIncomplete);
        view.setStatus(
          "Candidate pass finished. Review each coin outcome; failed or skipped checks do not establish an empty wallet.",
        );
      } catch {
        if (!owns()) return;
        view.setStatus(
          runController.signal.aborted
            ? "Candidate scan stopped. Completed checks remain available; queued checks were not performed."
            : "Candidate scan could not finish. Remaining checks were not performed.",
        );
      } finally {
        wipeInputObjects(inputs);
        if (owns()) {
          walletProgress.failPending("Not completed", "No conclusion about balance or activity");
          try {
            stageValidatedExports();
            renderResults();
          } catch {
            view.showError("Candidate reports failed the export safety check. Export is disabled.");
          }
          currentAbort = null;
          setRunning(false);
        }
        secretGuard.clear(); // The run's own, owned or not: its work is done.
      }
    })();
  }

  /** How many seeds a run scans at once: one in single mode, as the form asks in batch mode. */
  function seedScanConcurrency(snapshot: RecoveryInputSnapshot): number {
    if (inputMode === "single") return 1;
    return SCANNER_ORCHESTRATION_CONCURRENCY.parse(
      snapshot.batchConcurrency,
      "Batch seed concurrency",
    );
  }

  /** The network requests a run may have in flight at once, as the form asks. */
  function networkConcurrency(snapshot: RecoveryInputSnapshot): number {
    return SCANNER_NETWORK_CONCURRENCY.parse(snapshot.requestConcurrency, "Network concurrency");
  }

  function startScan(): void {
    if (running || fullSelfTest.running) return;
    if (!selfTestPassed) {
      view.showError(
        "Cryptographic startup self-test has not passed. Recovery scans remain disabled.",
      );
      return;
    }
    view.clearError();
    let inputs: RecoverySeedInput[] = [];
    try {
      const snapshot = view.readInputs();
      if (snapshot.sourceMode === "public") {
        startWatchOnlyScan(snapshot);
        return;
      }
      if (snapshot.automaticCandidates) {
        try {
          startCandidateScan(snapshot);
        } finally {
          wipeInputSnapshot(snapshot);
        }
        return;
      }
      let adapter: RecoveryCoinAdapter;
      let settings: RecoveryScanConfig;
      let providerKeys: Map<string, RevealedOnRequest>;
      try {
        adapter = dependencies.getRecoveryCoin(snapshot.coinId);
        if (dependencies.recoveryScanConfig === undefined)
          throw new Error("Seed discovery is not included in this build.");
        // The confirmation counts the lookups of the settings the scan parses (AUD-042-FUN006).
        settings = dependencies.recoveryScanConfig(snapshot);
        assertLargeScanConfirmed(snapshot, settings, [adapter], inputMode);
        providerKeys = openProviderKeys(snapshot, [adapter]);
        inputs = recoveryInputs(snapshot);
      } finally {
        // The controller retains only the individually wipeable input objects;
        // the raw form snapshot must not survive into the asynchronous scan.
        wipeInputSnapshot(snapshot);
      }
      const config = { ...settings, providerKeys };
      if (config.scanCustomPath && dependencies.customScanPaths === undefined)
        throw new Error("Custom paths are not included in this build.");
      dependencies.customScanPaths?.(config); // Validate both endpoints before starting scan queries.
      const seedConcurrency = seedScanConcurrency(snapshot);
      const requestConcurrency = networkConcurrency(snapshot);
      if (!adapter.networks.includes(config.network))
        throw new Error(`${adapter.label} does not support ${config.network}.`);
      const { runController, networkLimiter, owns, secretGuard } = openRun(
        snapshot.clearInputOnStart,
        requestConcurrency,
      );
      setRunning(true);
      view.showProgress();
      walletProgress.initialize(inputs.map(({ id, label }) => ({ id, label, coin: adapter })));
      const run = async (): Promise<void> => {
        let exportStagingAttempted = false;
        try {
          const networkApi = await runNetwork(owns);
          if (networkApi === undefined) return;
          const orderedResults: Array<RecoveryWalletResult | undefined> = [];
          const preparedSections =
            inputs.length > 1 && config.scanShieldedPool && adapter.prepareBatch !== undefined
              ? adapter.prepareBatch(
                  inputs,
                  config,
                  scanContext(runController.signal, networkApi, networkLimiter, owns, secretGuard),
                )
              : undefined;
          // Every phrase's scan awaits the pass and reports its failure; this keeps a pass that a
          // Cancel stops before any scan starts, when none awaits it, from being unhandled (R66 M-1).
          preparedSections?.catch(() => undefined);
          view.setStatus(
            `Scanning ${inputs.length} seed phrase${inputs.length === 1 ? "" : "s"} · up to ${seedConcurrency} seed scan${seedConcurrency === 1 ? "" : "s"} and ${requestConcurrency} network request${requestConcurrency === 1 ? "" : "s"} at once…`,
          );
          await dependencies.mapRecoveryTasks(inputs, seedConcurrency, async (input, index) => {
            try {
              if (runController.signal.aborted) return undefined;
              const result = await adapter.scan(input, config, {
                ...scanContext(runController.signal, networkApi, networkLimiter, owns, secretGuard),
                ...(preparedSections === undefined ? {} : { preparedSections }),
              });
              const historyOutcome = await enrichRecoveryHistory(
                adapter,
                result,
                scanContext(runController.signal, networkApi, networkLimiter, owns, secretGuard),
              );
              if (!owns()) return undefined;
              showReport(orderedResults, index, result, historyOutcome);
              return result;
            } catch (cause) {
              if (owns()) walletProgress.finish(input.id, true);
              runController.abort();
              throw cause;
            } finally {
              input.mnemonic = "";
              input.passphrase = "";
            }
          });
          if (!owns()) return;
          exportStagingAttempted = true;
          if (!showFinishedRun(runController.signal)) return;
          scanCompleted = !currentResults.some(resultIncomplete);
          view.setStatus(
            scanCompleted
              ? "Recovery scan complete. Review and export the standard-wallet handoff report."
              : "Recovery scan incomplete. Available reports remain exportable; review section warnings and unknown balances.",
          );
        } catch (cause) {
          if (!owns()) return;
          walletProgress.failPending("Stopped", "This wallet did not produce a complete report");
          reportStoppedRun(
            cause,
            "Scan cancelled between bounded operations. Completed wallet reports remain exportable; the active wallet is incomplete and was not added.",
            exportStagingAttempted,
          );
        } finally {
          wipeInputObjects(inputs);
          secretGuard.clear(); // The run's own, owned or not: its work is done.
          if (owns()) {
            currentAbort = null;
            setRunning(false);
          }
        }
      };
      void run();
    } catch (cause) {
      wipeInputObjects(inputs);
      runSecretGuard.clear();
      view.showError(dependencies.describeUnknownError(cause));
    }
  }

  function startWatchOnlyScan(snapshot: RecoveryInputSnapshot): void {
    view.clearError();
    let targets: WatchOnlyTarget[] = [];
    try {
      try {
        if (dependencies.resolveWatchOnlyScanTargets === undefined)
          throw new Error("Watch-only discovery is not included in this build.");
        targets = dependencies.resolveWatchOnlyScanTargets(snapshot, dependencies);
      } finally {
        // The raw pasted field must not survive into the asynchronous scan;
        // the resolved public material already lives in `targets`.
        wipeInputSnapshot(snapshot);
      }
      if (dependencies.watchOnlyScanConfig === undefined)
        throw new Error("Watch-only discovery is not included in this build.");
      const config = dependencies.watchOnlyScanConfig(snapshot, dependencies);
      const requestConcurrency = networkConcurrency(snapshot);
      for (const { adapter, network } of targets) {
        if (!adapter.networks.includes(network ?? config.network))
          throw new Error(`${adapter.label} does not support ${config.network}.`);
      }
      assertLargeWatchOnlyScanConfirmed(snapshot, config, targets);
      const { runController, networkLimiter, owns, secretGuard } = openRun(
        snapshot.clearInputOnStart,
        requestConcurrency,
      );
      setRunning(true);
      view.showProgress();
      walletProgress.initialize(
        targets.map(({ input, adapter }) => ({ id: input.id, label: input.label, coin: adapter })),
      );
      const run = async (): Promise<void> => {
        let exportStagingAttempted = false;
        try {
          const networkApi = await runNetwork(owns);
          if (networkApi === undefined) return;
          view.setStatus(
            `Scanning ${targets.length} watch-only key${targets.length === 1 ? "" : "s"} · up to ${requestConcurrency} at once…`,
          );
          const orderedResults: Array<RecoveryWalletResult | undefined> = [];
          await dependencies.mapRecoveryTasks(
            targets,
            requestConcurrency,
            async (target, index) => {
              try {
                if (runController.signal.aborted) return undefined;
                if (target.adapter.scanWatchOnly === undefined) {
                  throw new Error(
                    `${target.adapter.label} does not support watch-only scanning in this build.`,
                  );
                }
                const result = await target.adapter.scanWatchOnly(
                  target.input,
                  { ...config, network: target.network ?? config.network },
                  scanContext(runController.signal, networkApi, networkLimiter, owns, secretGuard),
                );
                const historyOutcome = await enrichRecoveryHistory(
                  target.adapter,
                  result,
                  scanContext(runController.signal, networkApi, networkLimiter, owns, secretGuard),
                );
                if (!owns()) return undefined;
                if (target.ambiguous)
                  result.warnings.unshift(
                    "This key has no unique coin identifier. This report checks one candidate coin; an empty result does not establish which coin created the key.",
                  );
                showReport(orderedResults, index, result, historyOutcome);
                return result;
              } catch (cause) {
                if (owns()) walletProgress.finish(target.input.id, true);
                if (runController.signal.aborted || !owns()) throw cause;
                // The key keeps its place in the report, with the reason its scan gave none.
                const { id, label } = target.adapter;
                const failed = failedReport(
                  target.input,
                  { network: target.network ?? config.network },
                  id,
                  label,
                  dependencies.describeUnknownError(cause),
                );
                showInOrder(orderedResults, index, failed);
                return failed;
              } finally {
                target.input.value = "";
              }
            },
          );
          if (!owns()) return;
          exportStagingAttempted = true;
          if (!showFinishedRun(runController.signal)) return;
          const incomplete = currentResults.filter(resultIncomplete);
          view.setStatus(
            incomplete.length === 0
              ? "Public-key scan complete. Review the results by coin and export the public report."
              : `Public-key scan incomplete: ${incomplete.length} of ${currentResults.length} coin scans incomplete. Each report names what it left open, and all remain exportable.`,
          );
          if (incomplete.length > 0)
            view.showError(
              incomplete
                .map(({ label, sections }) => {
                  const warning = sections.find(({ state }) => state === "failed")?.warning;
                  return `${label}: ${warning ?? "some sections were not fully checked; see the report."}`;
                })
                .join("\n"),
            );
          scanCompleted = incomplete.length === 0;
        } catch (cause) {
          if (!owns()) return;
          walletProgress.failPending(
            "Stopped",
            "This watch-only key did not produce a complete report",
          );
          reportStoppedRun(
            cause,
            "Scan cancelled between bounded operations. Completed reports remain exportable; the active key is incomplete and was not added.",
            exportStagingAttempted,
          );
        } finally {
          dependencies.wipeWatchOnlyTargets?.(targets);
          secretGuard.clear(); // The run's own, owned or not: its work is done.
          if (owns()) {
            currentAbort = null;
            setRunning(false);
          }
        }
      };
      void run();
    } catch (cause) {
      if (isPrivateMaterialError(cause)) clearVisibleSecrets();
      dependencies.wipeWatchOnlyTargets?.(targets);
      runSecretGuard.clear();
      view.showError(dependencies.describeUnknownError(cause));
    }
  }

  /** The startup checks: the vault's self-test and the Network Worker's answer, at once. */
  async function runStartupChecks(): Promise<RecoverySelfTestReport> {
    const [report] = await Promise.all([
      dependencies.runRecoverySelfTest(),
      dependencies.recoveryNetworkApi().then(async (networkApi) => {
        const identity = await networkApi.ping();
        if (identity !== "isolated-network-worker-v1") {
          throw new Error("Recovery Network Worker returned an unexpected identity.");
        }
        return identity;
      }),
    ]);
    return { ...report, checks: [...report.checks, "Isolated Network Worker RPC boundary"] };
  }

  async function initializeRuntime(): Promise<void> {
    try {
      const report = await runStartupChecks();
      selfTestPassed = true;
      view.showSelfTestPassed(report.checks, report.durationMs);
      setRunning(false);
    } catch (cause) {
      selfTestPassed = false;
      view.showSelfTestFailed(cause);
      setRunning(false);
    }
  }

  return {
    start(): void {
      if (started) return;
      started = true;
      view.startButton.addEventListener("click", startScan);
      for (const button of view.modeButtons) {
        button.addEventListener("click", () =>
          setMode(button.dataset.inputMode === "batch" ? "batch" : "single"),
        );
      }
      view.revealButton.addEventListener("click", () => setRevealed(!revealed));
      view.cancelButton.addEventListener("click", cancelScan);
      view.exportCsvButton.addEventListener("click", () => {
        void downloadExport("csv");
      });
      view.exportXlsxButton.addEventListener("click", () => void downloadExport("xlsx"));
      view.exportJsonButton.addEventListener("click", () => {
        void downloadExport("json");
      });
      for (const input of view.estimateInputs) {
        input.addEventListener("input", () => view.updateEstimate());
        input.addEventListener("change", () => view.updateEstimate());
      }
      // Leaving the page clears it as Clear all does, so that a page the browser keeps in its
      // back-forward cache comes back without the phrases and passphrases typed.
      window.addEventListener("pagehide", () => clearScanner());
      fullSelfTest.onRunningChange(() => setRunning(running));
      fullSelfTest.onFailure((cause) => {
        selfTestPassed = false;
        view.showSelfTestFailed(cause, false);
      });
      view.populateCoins(dependencies.listRecoveryCoins());
      view.setBuildInfo();
      view.resetResults();
      setMode("single");
      view.updateEstimate();
      setRunning(false);
      void initializeRuntime();
    },
    /** Clear all: stops the scan and empties the input, the results and the exports. */
    clear: clearScanner,
  };
}
