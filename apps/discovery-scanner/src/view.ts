// The Discovery Scanner page's view: it reads the page's inputs into a snapshot, shows what the
// chosen source and coin offer with the scan's estimate, and draws a run's progress and results.
// Its parts are modules of their own: the page's elements (scanner-fields.ts), the custom path
// controls, the Scan coverage controls, the public-key description and the progress view.
import { ReleasePassport } from "@ckd/ui/release-passport.js";
import { SCANNER_ORCHESTRATION_CONCURRENCY } from "./concurrency-parameters.js";
import { installArrowKeys, markRadio, markTab } from "@ckd/ui/tabs.js";
import { installSynchronizedNumberedInputs } from "@ckd/ui/dom.js";
import { ProviderKeyField } from "@ckd/ui/provider-key-field.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { SELF_TEST_TEXT, announceSelfTestPassed } from "@ckd/ui/passport-self-test.js";
import { FullSelfTestControl, type FullSelfTestPlan } from "@ckd/ui/full-self-test-control.js";
import type { BUILD_INFO } from "@ckd/build-info";
import type { RecoveryExportFormat } from "./export.js";
import type {
  RecoveryFinding,
  RecoveryCoinAdapter,
  RecoveryInputMode,
  RecoveryScanConfig,
  RecoverySourceMode,
  RecoverySectionId,
  RecoveryWalletResult,
} from "./types.js";
import type { DiscoveryFeatureRuntime } from "./feature-selection.js";
import type { CandidateSource } from "./candidate-list-import.js";
import { CandidateListPanel } from "./candidate-list-panel.js";
import { createDiscoveryRenderers } from "./discovery-renderers.js";
import { createDiscoveryResultsView } from "./discovery-results-view.js";
import {
  appendCoinOptions,
  CandidateCoinPicker,
  offerNetworks,
  offerSourceCoins,
} from "./coin-choices.js";
import {
  coinsOn,
  countCandidateLines,
  dashScanEstimate,
  formatLookupEstimate,
  lookupCountText,
  type LookupEstimate,
  needsLargeScanConfirmation,
  seedScanLookupEstimate,
} from "./scan-estimate.js";
import { defined } from "@ckd/core/defined.js";
import {
  passportFields,
  requiredElements,
  runFields,
  seedFields,
  sourceFields,
  type PassportFields,
  type RequiredElement,
  type RunFields,
  type SeedFields,
  type SourceFields,
} from "./scanner-fields.js";
import {
  CustomPathControls,
  type CustomPathInputs,
  type CustomPathSupport,
} from "./custom-path-controls.js";
import { ScanCoverageControls, type CoverageInputs } from "./scan-coverage-controls.js";
import { describeWatchOnlyInput } from "./watch-only-description.js";
import {
  renderLiveFinding,
  renderWalletProgress,
  type WalletProgressView,
} from "./scanner-progress-view.js";

/** The note of Scan coverage's "?" for Dash, whose components each say what they cover. */
const DASH_SCAN_NOTE =
  'The Dash components ticked below, each scanned at least as far as its minimums. The "?" of each component says what it covers; the optional ones stay off until you tick them.';

export { groupRecoveryResultsByCoin } from "./discovery-results-view.js";
export type { WalletProgressView } from "./scanner-progress-view.js";

/**
 * The settings of a seed scan as typed, which recoveryScanConfig parses for the estimate and the
 * scan alike: the network, the account, the custom path and the Scan coverage controls'.
 */
export interface RecoveryScanSettings extends CustomPathInputs, CoverageInputs {
  network: string;
  account: string;
}

export interface RecoveryInputSnapshot extends RecoveryScanSettings {
  coinId: string;
  automaticCandidates?: boolean;
  candidateCoinIds?: string[];
  sourceMode: RecoverySourceMode;
  watchOnlyKeys: string;
  watchOnlyMinimumCount: string;
  singleMnemonic: string;
  singlePassphrase: string;
  batchMnemonics: string;
  batchPassphrases: string;
  /** An opened MnemoCode candidate list, checked in place of the typed phrases in batch mode. */
  candidateList?: CandidateSource;
  batchConcurrency: string;
  requestConcurrency: string;
  clearInputOnStart: boolean;
  /** The person confirmed a scan above the large-scan lookup limit. */
  largeScanConfirmed?: boolean;
  /**
   * The text of each provider key's field, by the id of its coin, read at the start; the scan
   * reads it once into its own checked form, and the snapshot's wipe drops it.
   */
  providerKeyTexts?: Readonly<Record<string, string>>;
}

/** The Discovery Scanner page's view, which the controller drives. */
class ScannerView {
  readonly form: HTMLFormElement;
  readonly startButton: HTMLButtonElement;
  readonly cancelButton: HTMLButtonElement;
  readonly revealButton: HTMLButtonElement;
  readonly exportCsvButton: HTMLButtonElement;
  readonly exportXlsxButton: HTMLButtonElement;
  readonly exportJsonButton: HTMLButtonElement;
  readonly modeButtons: HTMLButtonElement[];
  /** The controls whose changes change the scan estimate. */
  readonly estimateInputs: HTMLElement[];
  readonly #document: Document;
  readonly #buildInfo: typeof BUILD_INFO;
  readonly #features: DiscoveryFeatureRuntime;
  readonly #required: RequiredElement;
  readonly #source: SourceFields;
  readonly #seed: SeedFields;
  readonly #run: RunFields;
  readonly #passport: PassportFields;
  readonly #customPath: CustomPathControls;
  readonly #coverage: ScanCoverageControls;
  readonly #candidatePicker: CandidateCoinPicker;
  /** A MnemoCode candidate list stands in for the typed phrases (seed-discovery builds only). */
  readonly #candidateList: CandidateListPanel | undefined;
  readonly #coinAdapters = new Map<string, RecoveryCoinAdapter>();
  /** The fields of the person's provider keys, by the id of the coin that reads with one. */
  readonly #providerKeyFields = new Map<string, { field: ProviderKeyField; block: HTMLElement }>();
  readonly #findingCard: ReturnType<typeof createDiscoveryRenderers>["findingCard"];
  readonly #resultsView: ReturnType<typeof createDiscoveryResultsView>;
  #profileCoinId: string | null = null;
  #seedCoinId = "";
  #publicCoinId = "";
  #sourceMode: RecoverySourceMode;
  #seedMode: RecoveryInputMode = "single";

  constructor(
    document: Document,
    buildInfo: typeof BUILD_INFO,
    /** Writes a public result value to the clipboard through the shell (requestPublicCopy). */
    writeClipboard: (text: string) => Promise<void>,
    features: DiscoveryFeatureRuntime,
  ) {
    this.#document = document;
    this.#buildInfo = buildInfo;
    this.#features = features;
    const required = requiredElements(document);
    this.#required = required;
    document.body.dataset.seedDiscovery = String(features.seedDiscovery);
    document.body.dataset.watchOnlyDiscovery = String(features.watchOnlyDiscovery);
    document.body.dataset.customPaths = String(features.customPaths);
    this.#source = sourceFields(document, required);
    this.#customPath = new CustomPathControls(document, required, features);
    this.#sourceMode = features.seedDiscovery ? "seed" : "public";
    for (const button of this.#source.sourceButtons) {
      const mode = button.dataset.sourceMode;
      button.hidden =
        (mode === "seed" && !features.seedDiscovery) ||
        (mode === "public" && !features.watchOnlyDiscovery);
    }
    this.#seed = seedFields(document, required, features);
    this.#candidatePicker = new CandidateCoinPicker(
      this.#seed.candidateCoins,
      this.#seed.candidateAllCoins,
      this.#seed.candidateNetworkPrivacy,
      () => this.updateEstimate(),
    );
    defined(this.#seed.automaticCandidates.closest<HTMLElement>(".candidate-choice")).hidden =
      !features.seedDiscovery;
    this.#candidateList =
      features.CandidateListImport === undefined
        ? undefined
        : new CandidateListPanel(features.CandidateListImport, required, () =>
            this.updateEstimate(),
          );
    if (features.seedDiscovery)
      installSynchronizedNumberedInputs([
        { textarea: this.#seed.batchMnemonics, gutter: required("#batch-mnemonic-lines") },
        { textarea: this.#seed.batchPassphrases, gutter: required("#batch-passphrase-lines") },
      ]);
    this.#coverage = new ScanCoverageControls(document, required);
    SCANNER_ORCHESTRATION_CONCURRENCY.populate(this.#seed.batchConcurrencyInput);
    this.#run = runFields(required);
    this.#passport = passportFields(required);
    this.form = this.#source.form;
    this.startButton = this.#run.startButton;
    this.cancelButton = this.#run.cancelButton;
    this.revealButton = this.#seed.revealButton;
    this.exportCsvButton = this.#run.exportCsvButton;
    this.exportXlsxButton = this.#run.exportXlsxButton;
    this.exportJsonButton = this.#run.exportJsonButton;
    this.modeButtons = this.#source.modeButtons;
    this.estimateInputs = this.#estimateInputs();
    const renderers = createDiscoveryRenderers(document, writeClipboard, (message) =>
      this.showError(message),
    );
    this.#findingCard = renderers.findingCard;
    this.#resultsView = createDiscoveryResultsView({
      document,
      resultList: this.#run.resultList,
      resultTabs: this.#run.resultTabs,
      resultsSection: this.#run.resultsSection,
      walletProgressRoot: this.#run.walletProgressRoot,
      progressShell: this.#run.progressShell,
      exportCsvButton: this.#run.exportCsvButton,
      exportJsonButton: this.#run.exportJsonButton,
      exportXlsxButton: this.#run.exportXlsxButton,
      coinOrder: () => [...this.#coinAdapters.keys()],
      renderers,
    });
    this.#installSourceTabs();
  }

  readInputs(): RecoveryInputSnapshot {
    const { coinInput, watchOnlyKeys, watchOnlyMinimum } = this.#source;
    const seed = this.#seed;
    const coinId = coinInput?.value ?? this.#profileCoinId;
    if (coinId === null || coinId.length === 0) throw new Error("Recovery coin registry is empty.");
    const list = this.#standingList();
    return {
      coinId,
      automaticCandidates: this.#candidateMode(),
      candidateCoinIds: this.#candidatePicker.selectedIds(),
      sourceMode: this.#sourceMode,
      watchOnlyKeys: watchOnlyKeys.value,
      watchOnlyMinimumCount: watchOnlyMinimum.value,
      singleMnemonic: seed.singleMnemonic.value,
      singlePassphrase: seed.singlePassphrase.value,
      batchMnemonics: seed.batchMnemonics.value,
      batchPassphrases: seed.batchPassphrases.value,
      ...(list === undefined ? {} : { candidateList: list }),
      batchConcurrency: seed.batchConcurrencyInput.value,
      requestConcurrency: this.#coverage.fields.requestConcurrencyInput.value,
      clearInputOnStart: seed.clearInputOnStart.checked,
      ...this.#scanSettings(),
      largeScanConfirmed: this.#run.largeScanConfirm.checked,
      providerKeyTexts: Object.fromEntries(
        [...this.#providerKeyFields].map(([coinId, { field }]) => [
          coinId,
          field.read((text) => text),
        ]),
      ),
    };
  }

  setMode(mode: RecoveryInputMode): void {
    this.#seedMode = mode;
    this.#seed.singlePanel.hidden = this.#sourceMode !== "seed" || mode !== "single";
    this.#seed.batchPanel.hidden = this.#sourceMode !== "seed" || mode !== "batch";
    for (const button of this.modeButtons) markRadio(button, button.dataset.inputMode === mode);
  }

  setRevealed(value: boolean): void {
    const { singleMnemonic, singlePassphrase, batchMnemonics, batchPassphrases } = this.#seed;
    for (const element of [singleMnemonic, singlePassphrase, batchMnemonics, batchPassphrases]) {
      element.classList.toggle("concealed", !value);
    }
    SecretToggle.present(this.revealButton, value, { subject: "input" });
  }

  clearVisibleSecrets(): void {
    this.#candidateList?.clear();
    this.#seed.singleMnemonic.value = "";
    this.#seed.singlePassphrase.value = "";
    this.#seed.batchMnemonics.value = "";
    this.#seed.batchPassphrases.value = "";
    this.#source.watchOnlyKeys.value = "";
    for (const { field } of this.#providerKeyFields.values()) field.clear();
    this.updateEstimate();
  }

  showError(message: string): void {
    this.#run.errorBox.textContent = message;
    this.#run.errorBox.hidden = false;
  }

  clearError(): void {
    this.#run.errorBox.hidden = true;
    this.#run.errorBox.textContent = "";
  }

  setStatus(message: string): void {
    this.#run.statusBox.textContent = message;
    this.#run.statusBox.hidden = false;
  }

  hideStatus(): void {
    this.#run.statusBox.hidden = true;
  }

  /** Shows what the chosen source and coin offer, and the scan's estimate. */
  updateEstimate(): void {
    const publicInput = this.#sourceMode === "public";
    this.#offerCoinsAndNetworks(publicInput);
    this.#setComponentSettings();
    this.#showProviderKeyFields();
    this.#showSource(publicInput);
    if (publicInput) this.#estimatePublicKeys();
    else if (this.#candidateMode()) this.#estimateCandidates();
    else this.#estimateSeed();
  }

  setRunning(value: boolean, selfTestPassed: boolean, hasCompletedScan: boolean): void {
    const { startButton, cancelButton, clearButton, startButtonLabel } = this.#run;
    this.#document.body.classList.toggle("recovery-is-scanning", value);
    startButton.disabled = value || !selfTestPassed;
    cancelButton.disabled = !value;
    clearButton.disabled = value;
    for (const input of this.form.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input,select,textarea")) {
      input.disabled = value;
    }
    for (const button of [...this.modeButtons, ...this.#source.sourceButtons])
      button.disabled = value;
    this.revealButton.disabled = value;
    // The loop above opened the list's controls too; they wait for the startup self-test.
    this.#candidateList?.setEnabled(!value && selfTestPassed);
    if (value) startButtonLabel.textContent = "Scanning…";
    else if (hasCompletedScan) {
      this.updateEstimate();
      startButtonLabel.textContent = "Run a new scan";
    } else this.updateEstimate();
  }

  showProgress(): void {
    this.#run.progressShell.hidden = false;
  }

  renderWalletProgress(walletProgress: ReadonlyMap<string, WalletProgressView>): void {
    const { walletProgressRoot, progressBar, progressText } = this.#run;
    renderWalletProgress(
      this.#document,
      { root: walletProgressRoot, bar: progressBar, text: progressText },
      walletProgress,
    );
  }

  renderLiveFinding(
    inputId: string,
    section: RecoverySectionId,
    finding: RecoveryFinding,
    findingCount: number,
  ): void {
    const { resultsSection, resultList } = this.#run;
    renderLiveFinding(
      this.#document,
      { resultsSection, resultList, findingCard: this.#findingCard },
      inputId,
      section,
      finding,
      findingCount,
    );
  }

  renderResults(
    results: readonly RecoveryWalletResult[],
    selectedCoinId: string | null,
    exportFormats: ReadonlySet<RecoveryExportFormat>,
    selectCoin: (coinId: string) => void,
  ): void {
    this.#resultsView.render(results, selectedCoinId, exportFormats, selectCoin);
  }

  resetResults(): void {
    this.#resultsView.reset();
  }

  populateCoins(coins: ReadonlyArray<RecoveryCoinAdapter>): void {
    const document = this.#document;
    const { coinInput } = this.#source;
    if (coins.length === 0) throw new Error("Recovery coin registry is empty.");
    defined(this.#seed.automaticCandidates.closest<HTMLElement>(".candidate-choice")).hidden =
      this.#features.seedDiscovery === false || coins.length < 2;
    for (const coin of coins) {
      this.#coinAdapters.set(coin.id, coin);
      const need = coin.providerKey;
      if (need !== undefined)
        this.#providerKeyFields.set(coin.id, {
          field: ProviderKeyField.install(document, need.fieldId, need.notice),
          block: this.#required<HTMLElement>(`#${need.fieldId}-block`),
        });
    }
    this.#candidatePicker.populate(coins);
    if (coinInput === null) {
      if (coins.length !== 1)
        throw new Error(
          "A profile without a coin selector must register exactly one recovery coin.",
        );
      this.#profileCoinId = coins[0]?.id ?? null;
      return;
    }
    appendCoinOptions(coinInput, coins);
    const auto = document.createElement("option");
    auto.value = "auto";
    auto.textContent = "Auto-detect (exact formats only)";
    auto.hidden = true;
    auto.disabled = true;
    coinInput.prepend(auto);
    const defaultCoinId = coins[0]?.id ?? "";
    this.#seedCoinId = defaultCoinId;
    this.#publicCoinId = defaultCoinId;
    coinInput.value = this.#seedCoinId;
  }

  showSelfTestPassed(checks: readonly string[], durationMs: number): void {
    const { passportSelfTest, passportSelfTestSummary, recoveryRuntime } = this.#passport;
    passportSelfTest.className = "self-test-badge passed";
    passportSelfTest.textContent = SELF_TEST_TEXT.badgePassed;
    passportSelfTestSummary.passed(checks.length, durationMs);
    announceSelfTestPassed(this.#document, "startup", checks);
    recoveryRuntime.textContent = this.#features.boundaryDescription;
  }

  /** A failed check of the startup self-test or, with `startup` false, of the full one. */
  showSelfTestFailed(cause: unknown, startup = true): void {
    const { passportSelfTest, passportSelfTestFailure, passportSelfTestSummary, recoveryRuntime } =
      this.#passport;
    passportSelfTest.className = "self-test-badge failed";
    passportSelfTest.textContent = SELF_TEST_TEXT.badgeFailed;
    const check = passportSelfTestFailure.add(cause);
    // The full self-test's failure shows on its own "Full:" line.
    if (startup) passportSelfTestSummary.failed([check]);
    recoveryRuntime.textContent = "Blocked · self-test failure";
    this.#candidateList?.close();
    this.showError(cause instanceof Error ? cause.message : String(cause));
  }

  /** The passport's full self-test, which runs `plan` in this vault. */
  installFullSelfTest(plan: FullSelfTestPlan): FullSelfTestControl {
    return FullSelfTestControl.install(this.#document, "recovery-", plan);
  }

  setBuildInfo(): void {
    new ReleasePassport(this.#document, "recovery-").populate(this.#buildInfo);
  }

  /** The controls whose changes change the scan estimate, in the page's order. */
  #estimateInputs(): HTMLElement[] {
    const { coinInput, watchOnlyKeys, watchOnlyMinimum, networkInput, accountInput } = this.#source;
    return [
      this.#seed.automaticCandidates,
      this.#seed.batchMnemonics,
      watchOnlyKeys,
      watchOnlyMinimum,
      ...(coinInput === null ? [] : [coinInput]),
      ...this.#customPath.estimateInputs,
      networkInput,
      accountInput,
      ...this.#coverage.estimateInputs,
    ];
  }

  /** The source tabs: a click keeps each source's coin and shows the other source. */
  #installSourceTabs(): void {
    const { coinInput, sourceButtons } = this.#source;
    for (const button of sourceButtons) {
      const select = (): void => {
        if (coinInput !== null) {
          if (this.#sourceMode === "seed") this.#seedCoinId = coinInput.value;
          else this.#publicCoinId = coinInput.value;
        }
        this.#sourceMode = button.dataset.sourceMode === "public" ? "public" : "seed";
        if (coinInput !== null)
          coinInput.value = this.#sourceMode === "public" ? this.#publicCoinId : this.#seedCoinId;
        this.updateEstimate();
      };
      button.addEventListener("click", select);
    }
    installArrowKeys(sourceButtons);
    installArrowKeys(this.modeButtons);
  }

  /** Whether a seed scan checks the candidate phrases across several coins. */
  #candidateMode(): boolean {
    return this.#sourceMode === "seed" && this.#seed.automaticCandidates.checked;
  }

  /** The opened list where it stands in for the typed phrases: in batch mode only. */
  #standingList(): CandidateSource | undefined {
    return this.#seedMode === "batch" ? this.#candidateList?.source : undefined;
  }

  /**
   * The seed scan's settings as typed, for the snapshot and the estimate alike: Dash's components
   * where Dash is scanned, and the custom path where the chosen coin offers it.
   */
  #scanSettings(): RecoveryScanSettings {
    const { networkInput, accountInput } = this.#source;
    // A hidden Dash setting is never read, so that one left empty blocks no other coin's scan
    // (AUD-047-UI009).
    const dash = this.#scannedCoinIds().includes("dash");
    return {
      network: networkInput.value,
      account: accountInput.value,
      ...this.#customPath.read(this.#customPathSupport()),
      ...this.#coverage.settings(dash),
    };
  }

  /** The seed scan's settings as its scan parses them; throws on a setting the scan refuses. */
  #parsedSettings(): RecoveryScanConfig {
    const parse = this.#features.recoveryScanConfig;
    if (parse === undefined) throw new Error("Seed discovery is not included in this build.");
    return parse(this.#scanSettings());
  }

  /** What the chosen coin offers for custom paths in this build; none across several coins. */
  #customPathSupport(): CustomPathSupport | undefined {
    const features = this.#features;
    return this.#candidateMode() ||
      !features.customPaths ||
      features.parseCustomAccountRange === undefined ||
      features.describeCustomPath === undefined
      ? undefined
      : this.#coinAdapters.get(this.#chosenCoinId())?.customPath;
  }

  #adapterOf(id: string): RecoveryCoinAdapter {
    const adapter = this.#coinAdapters.get(id);
    if (adapter === undefined) throw new Error(`Unsupported recovery coin: ${id}.`);
    return adapter;
  }

  /** The id of the coin chosen, or the profile's only coin, or Dash. */
  #chosenCoinId(): string {
    return this.#source.coinInput?.value ?? this.#profileCoinId ?? "dash";
  }

  /** The ids of the coins a seed scan checks: the ones ticked across several, or the one chosen. */
  #scannedCoinIds(): string[] {
    return this.#candidateMode() ? this.#candidatePicker.selectedIds() : [this.#chosenCoinId()];
  }

  /** Shows the settings of the coins of a seed scan: custom paths, components, labels. */
  #setComponentSettings(): void {
    const { coinScanHelp, genericCoinScanNote, networkInput } = this.#source;
    const scanned = this.#scannedCoinIds();
    const dash = scanned.includes("dash");
    // The note of the one coin a seed scan checks; a scan across several coins and the public-key
    // scan have none. Dash's note points to the "?" of each of its components.
    coinScanHelp.hidden = this.#candidateMode() || this.#sourceMode === "public";
    if (dash) genericCoinScanNote.textContent = DASH_SCAN_NOTE;
    if (this.#sourceMode === "public") return;
    for (const element of this.#coverage.fields.dashCoverage) element.hidden = !dash;
    this.#customPath.present(this.#customPathSupport(), networkInput.value);
    // A coin with a standard scan form (every coin but Dash) states its own labels and notes.
    if (!dash) {
      const standardScan = this.#coinAdapters.get(scanned[0] ?? "")?.standardScan;
      if (standardScan === undefined) this.#coverage.hideComponents();
      else this.#presentStandardScan(standardScan);
      return;
    }
    this.#source.receiveLabel.textContent = "Core receive minimum";
    this.#source.changeLabel.textContent = "Core change minimum";
    this.#nameNetworks();
    this.#coverage.showComponents();
  }

  /** The labels and note of a coin's standard scan form, without Dash's components. */
  #presentStandardScan(standardScan: NonNullable<RecoveryCoinAdapter["standardScan"]>): void {
    const { receiveField, changeField, receiveLabel, changeLabel, genericCoinScanNote } =
      this.#source;
    this.#coverage.hideComponents();
    receiveField.hidden = standardScan.receiveLabel === undefined;
    changeField.hidden = standardScan.changeLabel === undefined;
    receiveLabel.textContent = standardScan.receiveLabel ?? "";
    changeLabel.textContent = standardScan.changeLabel ?? "";
    genericCoinScanNote.textContent = standardScan.note;
    this.#nameNetworks();
  }

  /** The names of the network choices. */
  #nameNetworks(): void {
    const { networkInput } = this.#source;
    defined(networkInput.options[0]).textContent = "Mainnet";
    defined(networkInput.options[1]).textContent = "Testnet";
  }

  /** Shows a provider key's field while its coin is chosen for a seed scan, and hides it else. */
  #showProviderKeyFields(): void {
    const chosen = this.#sourceMode === "seed" ? this.#scannedCoinIds() : [];
    for (const [coinId, { block }] of this.#providerKeyFields)
      block.hidden = !chosen.includes(coinId);
  }

  /**
   * Shows the confirmation of a scan of `estimate` lookups above the limit, and hides it below;
   * a scan without an estimate yet (`undefined`) shows none.
   */
  #showLargeScan(estimate: LookupEstimate | undefined): void {
    const { largeScanWarning, largeScanLookups, largeScanConfirm } = this.#run;
    const large = estimate !== undefined && needsLargeScanConfirmation(estimate);
    largeScanWarning.hidden = !large;
    if (large) largeScanLookups.textContent = lookupCountText(estimate);
    else largeScanConfirm.checked = false;
  }

  /**
   * Shows the minimum lookups and time of a seed scan of `coins` with the parsed `settings`, and
   * the confirmation above the limit.
   */
  #showLookupEstimate(coins: readonly RecoveryCoinAdapter[], settings: RecoveryScanConfig): string {
    const phrases =
      this.#seedMode === "single"
        ? 1
        : (this.#candidateList?.source?.count ??
          countCandidateLines(this.#seed.batchMnemonics.value));
    const lookupEstimate = seedScanLookupEstimate(
      phrases,
      coins,
      settings,
      this.#coverage.fields.requestConcurrencyInput.value,
    );
    this.#showLargeScan(lookupEstimate);
    return formatLookupEstimate(phrases, lookupEstimate);
  }

  /** Offers the coins of the chosen source, and the networks of the chosen coin. */
  #offerCoinsAndNetworks(publicInput: boolean): void {
    const { coinInput, networkInput } = this.#source;
    this.#seed.candidateOptions.hidden = !this.#candidateMode();
    if (coinInput !== null) {
      const autoOption = coinInput.querySelector<HTMLOptionElement>('option[value="auto"]');
      if (autoOption !== null) {
        autoOption.hidden = !publicInput;
        autoOption.disabled = !publicInput;
      }
      offerSourceCoins(coinInput, this.#coinAdapters, publicInput);
      if (publicInput) this.#publicCoinId = coinInput.value;
      else this.#seedCoinId = coinInput.value;
    }
    // A coin without a testnet here (most EVM networks) offers Mainnet only; a candidate scan
    // reports such a coin as unsupported on Testnet instead.
    offerNetworks(
      networkInput,
      this.#candidateMode() || coinInput?.value === "auto"
        ? undefined
        : this.#coinAdapters.get(coinInput?.value ?? this.#profileCoinId ?? "")?.networks,
    );
  }

  /** Shows the panels and fields of the chosen source. */
  #showSource(publicInput: boolean): void {
    const source = this.#source;
    const seed = this.#seed;
    const { coinInput, accountInput } = source;
    source.publicPanel.hidden = !publicInput;
    seed.seedSourcePanel.hidden = publicInput;
    seed.seedModeTabs.hidden = publicInput;
    seed.singlePanel.hidden = publicInput || this.#seedMode !== "single";
    seed.batchPanel.hidden = publicInput || this.#seedMode !== "batch";
    // Public keys are no secret, and a list's candidates are never shown: nothing to show.
    this.revealButton.hidden = publicInput || this.#standingList() !== undefined;
    for (const button of source.sourceButtons) {
      const active = button.dataset.sourceMode === this.#sourceMode;
      markTab(button, active);
    }
    defined(accountInput.parentElement).hidden = publicInput;
    if (coinInput !== null) defined(coinInput.parentElement).hidden = false;
    source.sourceGrid.style.gridTemplateColumns = publicInput
      ? coinInput === null
        ? "1fr"
        : "1.2fr 1fr"
      : "";
    source.seedCoverage.hidden = publicInput;
    for (const input of [
      seed.singleMnemonic,
      seed.singlePassphrase,
      seed.batchMnemonics,
      seed.batchPassphrases,
      seed.batchConcurrencyInput,
      accountInput,
    ])
      input.disabled = publicInput;
    if (coinInput !== null) {
      coinInput.disabled = this.#candidateMode();
      defined(coinInput.parentElement).hidden = this.#candidateMode();
    }
    defined(seed.batchConcurrencyInput.closest<HTMLElement>(".batch-concurrency-row")).hidden =
      this.#candidateMode();
    this.#coverage.offerSharedSettings();

    defined(source.watchOnlyMinimum.parentElement).hidden = !publicInput;
    source.watchOnlyDetection.textContent =
      "Select a coin, or use Auto-detect for formats that identify exactly one coin.";
  }

  /** The estimate of a public-key scan, and what the field recognizes. */
  #estimatePublicKeys(): void {
    const { estimate, startButtonLabel } = this.#run;
    const { watchOnlyKeys, watchOnlyMinimum, watchOnlyDetection, networkInput } = this.#source;
    startButtonLabel.textContent = "Scan public keys";
    this.#nameNetworks();
    const description = describeWatchOnlyInput(
      this.#features,
      this.#coinAdapters,
      this.#chosenCoinId(),
      watchOnlyKeys.value,
      {
        minimum: watchOnlyMinimum.value,
        network: networkInput.value === "testnet" ? "testnet" : "mainnet",
        requests: this.#coverage.fields.requestConcurrencyInput.value,
      },
    );
    this.#showLargeScan(description.lookups);
    watchOnlyDetection.textContent = description.detection;
    estimate.textContent = description.estimate;
  }

  /** The estimate of a seed scan across the coins chosen. */
  #estimateCandidates(): void {
    const { estimate, startButtonLabel } = this.#run;
    const { coreReceiveInput, coreChangeInput, includeUsedZeroInput } = this.#coverage.fields;
    defined(coreReceiveInput.parentElement).hidden = false;
    defined(coreChangeInput.parentElement).hidden = false;
    this.#required<HTMLElement>('label[for="core-receive-count"]').textContent =
      "Receive minimum per standard family";
    this.#required<HTMLElement>('label[for="core-change-count"]').textContent =
      "Change minimum per standard family (where supported)";
    startButtonLabel.textContent =
      this.#seedMode === "single" ? "Scan selected coins" : "Check seed candidates";
    const selected = this.#candidatePicker.selectedIds();
    const adapters = selected.map((id) => this.#adapterOf(id));
    let lookupText: string;
    let scanned = adapters;
    try {
      const settings = this.#parsedSettings();
      this.#showCoinJoinPaths(selected, settings);
      scanned = coinsOn(adapters, settings.network);
      lookupText = this.#showLookupEstimate(scanned, settings);
    } catch {
      this.#showCoinJoinPaths(selected, undefined);
      this.#showLargeScan(undefined);
      lookupText = "enter valid scan counts";
    }
    const labels = (coins: readonly RecoveryCoinAdapter[]): string =>
      coins.map(({ label }) => label).join(" · ");
    const excluded = adapters.filter((adapter) => !scanned.includes(adapter));
    const coinsText =
      adapters.length === 0
        ? "Select at least one coin"
        : [
            ...(scanned.length === 0 ? [] : [labels(scanned)]),
            ...(excluded.length === 0
              ? []
              : [`not on the selected network, so not scanned: ${labels(excluded)}`]),
          ].join(" · ");
    estimate.textContent = `${coinsText} · ${lookupText} · selected coins in parallel · shared network concurrency${includeUsedZeroInput.checked ? " · zero-balance history enabled" : ""}`;
  }

  /** The estimate of a seed scan of the one coin chosen. */
  #estimateSeed(): void {
    const { estimate, startButtonLabel } = this.#run;
    const coverage = this.#coverage.fields;
    const coinId = this.#chosenCoinId();
    try {
      const settings = this.#parsedSettings();
      this.#showCoinJoinPaths([coinId], settings);
      const lookupText = this.#showLookupEstimate([this.#adapterOf(coinId)], settings);
      const requests = coverage.requestConcurrencyInput.value;
      const standardScan = this.#coinAdapters.get(coinId)?.standardScan;
      if (standardScan !== undefined) {
        estimate.textContent = `${standardScan.estimate(settings, requests)} · ${lookupText}`;
        startButtonLabel.textContent = standardScan.startLabel;
        return;
      }
      startButtonLabel.textContent = "Scan Dash holdings";
      estimate.textContent = `${dashScanEstimate(settings, requests)} · ${lookupText}`;
    } catch {
      this.#showCoinJoinPaths([coinId], undefined);
      this.#showLargeScan(undefined);
      estimate.textContent = "Enter valid scan counts";
    }
  }

  /**
   * The CoinJoin chains beside their settings, as the adapter of the scanned coin that has them
   * (Dash) derives them with the parsed `settings`; a note while a setting is invalid. A build
   * without Dash has neither the adapter nor the settings.
   */
  #showCoinJoinPaths(coinIds: readonly string[], settings: RecoveryScanConfig | undefined): void {
    for (const id of coinIds) {
      const adapter = this.#coinAdapters.get(id);
      if (adapter?.coinJoinPreview === undefined) continue;
      this.#coverage.fields.coinJoinPathPreview.textContent =
        settings === undefined
          ? "enter valid scan settings to see them"
          : adapter.coinJoinPreview(settings.network, settings.account);
    }
  }
}

/** The Discovery Scanner page's view of `document`, with the features of its build. */
export function createDiscoveryScannerView(
  document: Document,
  buildInfo: typeof BUILD_INFO,
  /** Writes a public result value to the clipboard through the shell (requestPublicCopy). */
  writeClipboard: (text: string) => Promise<void>,
  features: DiscoveryFeatureRuntime,
): ScannerView {
  return new ScannerView(document, buildInfo, writeClipboard, features);
}

export type DiscoveryScannerView = ReturnType<typeof createDiscoveryScannerView>;
