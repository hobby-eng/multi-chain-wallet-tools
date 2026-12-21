// The Discovery Scanner page's elements, which its view looks up once, in groups by the part of the
// page they belong to. Watch-only artifacts physically omit the seed controls: detached inert
// elements stand in for them, which keeps the shared public-results view small without weakening
// the build-time guarantee that BIP39 inputs are absent from the HTML artifact.
import { requireQueryElement } from "@ckd/ui/dom.js";
import { PassportSelfTest, SelfTestFailureLine } from "@ckd/ui/passport-self-test.js";
import type { DiscoveryFeatureRuntime } from "./feature-selection.js";

/** Finds a required element of the page by its selector, or fails naming it. */
export type RequiredElement = <T extends HTMLElement>(selector: string) => T;

/** The required elements of `document`. */
export function requiredElements(document: Document): RequiredElement {
  return <T extends HTMLElement>(selector: string): T =>
    requireQueryElement<T>(document, selector, "Recovery UI");
}

/** The source of a scan: the coin, the network, the account, the tabs and the public-key field. */
export function sourceFields(document: Document, required: RequiredElement) {
  return {
    form: required<HTMLFormElement>("#recovery-form"),
    coinInput: document.querySelector<HTMLSelectElement>("#recovery-coin"),
    networkInput: required<HTMLSelectElement>("#recovery-network"),
    // The "?" beside the Scan coverage heading holds the chosen coin's note.
    coinScanHelp: required<HTMLElement>("#coin-scan-help"),
    genericCoinScanNote: required<HTMLElement>("#generic-coin-scan-note"),
    receiveField: required<HTMLElement>("#recovery-receive-field"),
    receiveLabel: required<HTMLLabelElement>("#recovery-receive-label"),
    changeField: required<HTMLElement>("#recovery-change-field"),
    changeLabel: required<HTMLLabelElement>("#recovery-change-label"),
    accountInput: required<HTMLInputElement>("#recovery-account"),
    sourceGrid: required<HTMLElement>(".recovery-source-grid"),
    sourceButtons: [...document.querySelectorAll<HTMLButtonElement>("[data-source-mode]")],
    modeButtons: [...document.querySelectorAll<HTMLButtonElement>("[data-input-mode]")],
    publicPanel: required<HTMLElement>("#public-input"),
    watchOnlyKeys: required<HTMLTextAreaElement>("#watch-only-keys"),
    watchOnlyMinimum: required<HTMLInputElement>("#watch-only-minimum"),
    watchOnlyDetection: required<HTMLElement>("#watch-only-detection"),
    seedCoverage: required<HTMLElement>("#seed-coverage"),
  };
}

/** The seed controls, or detached stand-ins of the same kinds in a build without seed discovery. */
export function seedFields(
  document: Document,
  required: RequiredElement,
  features: DiscoveryFeatureRuntime,
) {
  const seedElement = <T extends HTMLElement>(
    selector: string,
    tag: keyof HTMLElementTagNameMap,
  ): T => {
    if (features.seedDiscovery) return required<T>(selector);
    return document.createElement(tag) as T;
  };
  const wrappedSeedInput = (selector: string, wrapperClass: string): HTMLInputElement => {
    if (features.seedDiscovery) return required<HTMLInputElement>(selector);
    const wrapper = document.createElement("div");
    wrapper.className = wrapperClass;
    const input = document.createElement("input");
    wrapper.append(input);
    return input;
  };
  return {
    seedSourcePanel: seedElement<HTMLElement>("#seed-source-panel", "div"),
    seedModeTabs: seedElement<HTMLElement>("#seed-mode-tabs", "div"),
    singlePanel: seedElement<HTMLElement>("#single-input", "div"),
    batchPanel: seedElement<HTMLElement>("#batch-input", "div"),
    automaticCandidates: wrappedSeedInput("#automatic-candidates", "candidate-choice"),
    candidateOptions: seedElement<HTMLElement>("#candidate-options", "div"),
    candidateCoins: seedElement<HTMLElement>("#candidate-coins", "div"),
    candidateAllCoins: seedElement<HTMLInputElement>("#candidate-all-coins", "input"),
    candidateNetworkPrivacy: seedElement<HTMLElement>("#candidate-network-privacy", "p"),
    singleMnemonic: seedElement<HTMLTextAreaElement>("#single-mnemonic", "textarea"),
    singlePassphrase: seedElement<HTMLInputElement>("#single-passphrase", "input"),
    batchMnemonics: seedElement<HTMLTextAreaElement>("#batch-mnemonics", "textarea"),
    batchPassphrases: seedElement<HTMLTextAreaElement>("#batch-passphrases", "textarea"),
    batchConcurrencyInput: features.seedDiscovery
      ? required<HTMLSelectElement>("#batch-concurrency")
      : (() => {
          const wrapper = document.createElement("div");
          wrapper.className = "batch-concurrency-row";
          const select = document.createElement("select");
          wrapper.append(select);
          return select;
        })(),
    revealButton: seedElement<HTMLButtonElement>("#reveal-recovery-input", "button"),
    clearInputOnStart: seedElement<HTMLInputElement>("#clear-input-on-start", "input"),
  };
}

/** A scan's run: its estimate and confirmation, its buttons, messages, progress and results. */
export function runFields(required: RequiredElement) {
  return {
    estimate: required<HTMLElement>("#scan-estimate"),
    largeScanWarning: required<HTMLElement>("#large-scan-warning"),
    largeScanLookups: required<HTMLElement>("#large-scan-lookups"),
    largeScanConfirm: required<HTMLInputElement>("#large-scan-confirm"),
    startButton: required<HTMLButtonElement>("#start-recovery-scan"),
    startButtonLabel: required<HTMLElement>("#start-recovery-scan-label"),
    cancelButton: required<HTMLButtonElement>("#cancel-recovery-scan"),
    clearButton: required<HTMLButtonElement>("#clear-recovery"),
    errorBox: required<HTMLElement>("#recovery-error"),
    statusBox: required<HTMLElement>("#recovery-status"),
    progressShell: required<HTMLElement>("#recovery-progress"),
    progressBar: required<HTMLElement>("#recovery-progress-bar"),
    progressText: required<HTMLElement>("#recovery-progress-text"),
    walletProgressRoot: required<HTMLElement>("#recovery-wallet-progress"),
    resultsSection: required<HTMLElement>("#recovery-results"),
    resultList: required<HTMLElement>("#recovery-result-list"),
    resultTabs: required<HTMLElement>("#recovery-result-tabs"),
    exportXlsxButton: required<HTMLButtonElement>("#export-recovery-xlsx"),
    exportCsvButton: required<HTMLButtonElement>("#export-recovery-csv"),
    exportJsonButton: required<HTMLButtonElement>("#export-recovery-json"),
  };
}

/** The release passport's self-test lines and the runtime line beside them. */
export function passportFields(required: RequiredElement) {
  return {
    passportSelfTest: required<HTMLElement>("#recovery-crypto-self-test-status"),
    passportSelfTestFailure: new SelfTestFailureLine(
      required<HTMLElement>("#recovery-crypto-self-test-details"),
    ),
    passportSelfTestSummary: new PassportSelfTest(
      required<HTMLElement>("#recovery-self-test-summary"),
    ),
    recoveryRuntime: required<HTMLElement>("#recovery-runtime"),
  };
}

/** The page's source fields. */
export type SourceFields = ReturnType<typeof sourceFields>;
/** The page's seed controls or their stand-ins. */
export type SeedFields = ReturnType<typeof seedFields>;
/** The page's run elements. */
export type RunFields = ReturnType<typeof runFields>;
/** The page's passport lines. */
export type PassportFields = ReturnType<typeof passportFields>;
