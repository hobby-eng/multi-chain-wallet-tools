import { ResultMode } from "@ckd/ui/result-mode.js";
import { installRadioGroupKeys } from "@ckd/ui/tabs.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { AccountExportController } from "./account-export-controller.js";
import type { CoinAdapter } from "@ckd/coins/registry.js";
import { CoinFamilyCatalog, tokenNetworkVariant } from "@ckd/coins/registry-base.js";
import { DerivationInput } from "@ckd/coins/derivation-input.js";
import type { DerivationResult, ResultField } from "@ckd/core/types.js";
import { IntegerInput } from "@ckd/core/validation.js";
import { displayedFields, inspectSelectedRows } from "@ckd/export/formatter.js";
import {
  applySharedDerivationControls,
  configureControls,
  DerivationControlsView,
  markSelectedProtocolTab,
  offerFeatureOption,
  populateCoinSelect,
  readControls,
  silentPaymentsOffered,
  tokenNetworkControls,
  updatePathPreview,
  type CoinMetadataRegistry,
  type DerivationControlValues,
  type DerivationControls,
} from "./inputs.js";
import { DerivationStream } from "@ckd/coins/derivation-stream.js";
import { DerivationErrorText } from "./derivation-error-text.js";
import { AdapterSettingsStore } from "./adapter-settings.js";
import { renderResults, updateSecretVisibility } from "./results.js";
import { DerivationResults } from "@ckd/ui/derivation-results.js";
import { Bip85ChildDerivation } from "./bip85-child-derivation.js";
import { AutomaticDerivationScheduler } from "./automatic-derivation.js";
import { SELF_TEST_NOT_PASSED } from "./crypto-self-test-gate.js";
import { ResultWindow } from "@ckd/ui/result-window.js";
import { clearRenderedSecrets } from "./secrets.js";
import { FieldEdits } from "./field-edits.js";
import { WatchOnlySave } from "./watch-only-save.js";

/**
 * Element ID prefix of the child workspace. A deliberate copy of CHILD_WALLET_ID_PREFIX in
 * tooling/profile-template.mjs, which writes these IDs at build time and imports no page module;
 * tooling/profile-template.test.mjs keeps both equal (AUD-033-ARC003).
 */
export const CHILD_WALLET_ID_PREFIX = "bip85-wallet-";
const CHILD_WALLET_REFRESH_DELAY_MS = 300;

import type { ResultExportContext } from "./result-export-controller.js";
import type { Bip85ChildWalletOptions } from "./bip85-child-wallet-types.js";
import { EmbeddedDerivation, EmbeddedDerivationError } from "@ckd/coins/embedded-derivation.js";
export type { Bip85ChildWalletOptions } from "./bip85-child-wallet-types.js";

/**
 * The child operation's refusal of more rows per branch than it derives, on Derive and in the
 * preview.
 */
const ROW_LIMIT_TEXT = `The embedded child-wallet view is limited to ${EmbeddedDerivation.maximumRows} results per branch.`;

/** Owns the embedded child wallet and its native bindings; derivation stays in the shared owner. */
export class Bip85ChildWallet {
  readonly #options: Bip85ChildWalletOptions;
  /** Native control used by the parent to open this optional workspace. */
  readonly openButton: HTMLButtonElement | null;
  readonly #refresh: AutomaticDerivationScheduler;
  /** A text field's `change` on blur repeats an edit already counted (R65 L-3, FieldEdits). */
  readonly #edits = new FieldEdits();
  #workspace;
  #results;
  #summary;
  #notices;
  #list;
  #branchTabs;
  #error;
  #status;
  #deriveButton;
  #toggleSecrets;
  #selectedCount;
  #exportFormat;
  #selectAll;
  #selectNone;
  #selectInvert;
  #accountExport;
  #accountExportDialog;
  #accountExportDescription;
  #adapter: CoinAdapter | null;
  #controls: DerivationControls | null;
  /** The settings kept from one coin or derivation type to the next, as the original wallet does. */
  readonly #settings: AdapterSettingsStore;
  /**
   * The child's branches with each one's own selection and page, as the original wallet keeps
   * its own (DerivationResults): a row ticked off on Receive stays ticked on Change (AUD-040-FUN002).
   */
  readonly #branches = new DerivationResults();
  #revision;
  #includeSilentPayment;
  #silentPaymentTab;
  #silentPaymentPanel;
  #silentPaymentSecretSlot;
  #secretsToggleHome;
  #childPassphrase;
  #derivation;
  #silentPaymentActive;
  #silentPayment;
  #registry: CoinMetadataRegistry;
  readonly #element = <T extends Element>(selector: string): T | null =>
    this.#options.document.querySelector<T>(selector);
  /** Composes native fields with shared result, export and secret-lifetime owners. */
  constructor(options: Bip85ChildWalletOptions) {
    this.#options = options;
    this.#refresh = new AutomaticDerivationScheduler(
      options.document.defaultView ?? window,
      CHILD_WALLET_REFRESH_DELAY_MS,
    );
    this.#workspace = this.#element<HTMLElement>("#bip85-wallet-workspace");
    this.#results = this.#element<HTMLElement>("#bip85-wallet-results");
    this.#summary = this.#element<HTMLElement>("#bip85-wallet-summary");
    this.#notices = this.#element<HTMLElement>("#bip85-wallet-notices");
    this.#list = this.#element<HTMLElement>("#bip85-wallet-list");
    this.#branchTabs = this.#element<HTMLElement>("#bip85-wallet-branch-tabs");
    this.#error = this.#element<HTMLElement>("#bip85-wallet-error");
    this.#status = this.#element<HTMLElement>("#bip85-wallet-status");
    this.#deriveButton = this.#element<HTMLButtonElement>("#derive-bip85-wallet");
    this.#toggleSecrets = this.#element<HTMLButtonElement>("#bip85-wallet-toggle-secrets");
    this.#selectedCount = this.#element<HTMLElement>("#bip85-wallet-selected-count");
    this.#exportFormat = this.#element<HTMLSelectElement>("#bip85-wallet-export-format");
    this.#selectAll = this.#element<HTMLButtonElement>("#bip85-wallet-select-all");
    this.#selectNone = this.#element<HTMLButtonElement>("#bip85-wallet-select-none");
    this.#selectInvert = this.#element<HTMLButtonElement>("#bip85-wallet-select-invert");
    this.#accountExport = this.#element<HTMLElement>("#bip85-wallet-account-export");
    this.#accountExportDialog = this.#element<HTMLDialogElement>(
      "#bip85-wallet-account-export-dialog",
    );
    this.#accountExportDescription = this.#element<HTMLElement>(
      "#bip85-wallet-account-export-description",
    );
    this.#adapter = null;
    this.#controls = null;
    this.#settings = new AdapterSettingsStore(options.getAdapterFamilyId);
    this.#branches.setMode(ResultMode.of(options.document).mode);
    this.#revision = 0;
    this.#includeSilentPayment = this.#element<HTMLInputElement>(
      `#${CHILD_WALLET_ID_PREFIX}include-silent-payment`,
    );
    this.#silentPaymentTab = this.#element<HTMLButtonElement>(
      `#${CHILD_WALLET_ID_PREFIX}silent-payment-tab`,
    );
    this.#silentPaymentPanel = this.#element<HTMLElement>(
      `#${CHILD_WALLET_ID_PREFIX}silent-payment-panel`,
    );
    this.#silentPaymentSecretSlot = this.#element<HTMLElement>(
      `#${CHILD_WALLET_ID_PREFIX}silent-payment-secret-control-slot`,
    );
    this.#secretsToggleHome = this.#toggleSecrets?.parentElement ?? null;
    this.#childPassphrase = (): string =>
      this.#element<HTMLInputElement>("#bip85-child-passphrase")?.value ?? "";
    this.#derivation = new Bip85ChildDerivation(this.#options, this.#childPassphrase, () => {
      queueMicrotask(() => this.#options.showError(DerivationErrorText.CLEANUP_FAILURE));
    });
    this.#silentPaymentActive = false;
    this.#silentPayment =
      this.#includeSilentPayment === null
        ? undefined
        : this.#options.installSilentPaymentFeature?.({
            document: this.#options.document,
            idPrefix: CHILD_WALLET_ID_PREFIX,
            mnemonic: () => this.#options.mnemonic() ?? "",
            passphrase: this.#childPassphrase,
            mnemonicToSeed: (...args) => this.#options.mnemonicToSeed(...args),
            createWorker: () => this.#options.createWorker(),
            isActive: () => this.#silentPaymentActive && this.#workspace?.hidden === false,
            mnemonicMayBeComplete: () => this.#options.mnemonic() !== null,
            cryptoReady: () => this.#options.cryptoReady(),
          });
    this.#registry = {
      COIN_FAMILIES: this.#options.coinFamilies,
      getAdapterFamilyId: (adapter) => this.#options.getAdapterFamilyId(adapter),
      getCoinFamily: (id) => new CoinFamilyCatalog(this.#options.coinFamilies).get(id),
    };
    this.#bindFeatures();
    this.#bindResults();
    this.#bindAccount();
    this.openButton = this.#element<HTMLButtonElement>("#open-bip85-wallet");
  }
  readonly #createControls = (): DerivationControls | null => {
    const required = <T extends Element>(selector: string): T | null => this.#element<T>(selector);
    const nested = {
      coin: required<HTMLSelectElement>("#bip85-wallet-coin"),
      protocolTabs: required<HTMLElement>("#bip85-wallet-tabs"),
      legacyMobileField: required<HTMLElement>("#bip85-wallet-legacy-field"),
      includeLegacyMobile: required<HTMLInputElement>("#bip85-wallet-legacy-toggle"),
      network: required<HTMLSelectElement>("#bip85-wallet-network"),
      networkField: required<HTMLElement>("#bip85-wallet-network-field"),
      accountField: required<HTMLElement>("#bip85-wallet-account-field"),
      accountLabel: required<HTMLLabelElement>("#bip85-wallet-account-label"),
      account: required<HTMLInputElement>("#bip85-wallet-account"),
      branchField: required<HTMLElement>("#bip85-wallet-branch-field"),
      branchLabel: required<HTMLLabelElement>("#bip85-wallet-branch-label"),
      branchInput: required<HTMLInputElement>("#bip85-wallet-branch-input"),
      branchSelect: required<HTMLSelectElement>("#bip85-wallet-branch-select"),
      changeField: required<HTMLElement>("#bip85-wallet-change-field"),
      changeHelp: required<HTMLElement>("#bip85-wallet-change-help"),
      includeChange: required<HTMLInputElement>("#bip85-wallet-include-change"),
      coinJoinField: required<HTMLElement>("#bip85-wallet-coinjoin-field"),
      includeCoinJoin: required<HTMLInputElement>("#bip85-wallet-include-coinjoin"),
      coinJoinHelp: required<HTMLElement>("#bip85-wallet-coinjoin-help"),
      startLabel: required<HTMLLabelElement>("#bip85-wallet-start-label"),
      start: required<HTMLInputElement>("#bip85-wallet-start"),
      countLabel: required<HTMLLabelElement>("#bip85-wallet-count-label"),
      count: required<HTMLInputElement>("#bip85-wallet-count"),
      preview: required<HTMLElement>("#bip85-wallet-path"),
    };
    if (!this.#completeControls(nested)) return null;
    // A build with tokens (USDT, USDC) gives the child wallet their Network picker too.
    return { ...nested, ...tokenNetworkControls(this.#options.document, "bip85-wallet-") };
  };
  readonly #completeControls = (controls: {
    [Key in keyof DerivationControls]: DerivationControls[Key] | null;
  }): controls is DerivationControls =>
    Object.values(controls).every((element) => element !== null);
  readonly #clearResults = (): void => {
    try {
      this.#options.invalidateExports?.();
    } catch {
      queueMicrotask(() => this.#options.showError(DerivationErrorText.CLEANUP_FAILURE));
    }
    using _features = {
      [Symbol.dispose]: () => {
        try {
          this.#silentPayment?.clear();
        } finally {
          this.#updateActions();
        }
      },
    };
    using _results = {
      [Symbol.dispose]: () => {
        this.#branches.wipe();
        if (this.#results !== null) this.#results.hidden = true;
        if (this.#summary !== null) clearRenderedSecrets(this.#summary);
        this.#notices?.replaceChildren();
        if (this.#list !== null) clearRenderedSecrets(this.#list);
        this.#branchTabs?.replaceChildren();
      },
    };
    this.#refresh.cancel();
    this.#revision += 1;
    // The status line describes the rows: it goes with them, so no "Derived …" line stays beside a
    // later refusal, and no "Deriving …" line outlives a revoked run (R69 L-1).
    if (this.#status !== null) this.#status.hidden = true;
    this.#derivation.wipe();
    if (this.#options.messageSigning?.activeSource() === "bip85")
      this.#options.messageSigning.close();
  };
  readonly #selectSilentPayment = (active: boolean): void => {
    this.#silentPaymentActive = active && this.#silentPayment !== undefined;
    this.#workspace?.classList.toggle("nested-feature-active", this.#silentPaymentActive);
    if (this.#silentPaymentPanel !== null)
      this.#silentPaymentPanel.hidden = !this.#silentPaymentActive;
    if (this.#controls !== null && this.#adapter !== null) {
      markSelectedProtocolTab(
        this.#controls.protocolTabs,
        this.#adapter.id,
        this.#silentPaymentActive ? "silent-payment" : null,
      );
    }
    // Like the original wallet, keep "Show private keys" next to the panel that is in view.
    if (this.#toggleSecrets !== null) {
      if (this.#silentPaymentActive) this.#silentPaymentSecretSlot?.append(this.#toggleSecrets);
      else this.#secretsToggleHome?.prepend(this.#toggleSecrets);
    }
  };
  /**
   * Offers Silent Payments while the child's coin has them, as the original wallet does
   * (derivation-workspace-tabs.ts): under another coin the option is hidden and its tick kept.
   */
  readonly #syncSilentPayment = (): void => {
    const checkbox = this.#includeSilentPayment;
    if (checkbox === null || this.#silentPaymentTab === null) return;
    if (this.#silentPayment === undefined) checkbox.checked = false;
    offerFeatureOption(checkbox, this.#silentPaymentTab, this.#silentPaymentOffered());
    if ((!checkbox.checked || checkbox.disabled) && this.#silentPaymentActive) {
      this.#selectSilentPayment(false);
      this.#scheduleRefresh();
    }
  };
  readonly #field = (
    result: DerivationResult,
    scope: "summary" | "row",
    fieldKey: string,
    rowIndex?: number,
  ): ResultField | undefined => {
    if (scope === "summary")
      return [...result.basicSummary, ...result.summary].find(({ key }) => key === fieldKey);
    const row = result.rows.find(({ index }) => index === rowIndex);
    return row === undefined
      ? undefined
      : displayedFields(row, "advanced").find(({ key }) => key === fieldKey);
  };
  readonly #updateActions = (): void => {
    const { current: result, selected, mode } = this.#branches;
    const adapter = this.#adapter;
    if (this.#selectedCount !== null) this.#selectedCount.textContent = String(selected.size);
    const buttons = this.#results?.querySelectorAll<HTMLButtonElement>(
      "[data-bip85-bulk],[data-bip85-download]",
    );
    for (const button of buttons ?? []) {
      const action = button.dataset.bip85Bulk ?? button.dataset.bip85Download;
      if (result === null || adapter === null || selected.size === 0) {
        button.disabled = true;
        continue;
      }
      try {
        const inspection = inspectSelectedRows(adapter, result, selected, mode, action);
        button.disabled =
          inspection.valueCount === 0 ||
          (inspection.containsSecret && !this.#options.secretsRevealed());
      } catch (cause) {
        button.disabled = true;
        this.#options.showError(DerivationErrorText.of(cause));
      }
    }
    if (this.#selectAll !== null) this.#selectAll.disabled = result === null;
    if (this.#selectNone !== null)
      this.#selectNone.disabled = result === null || selected.size === 0;
    if (this.#selectInvert !== null) this.#selectInvert.disabled = result === null;
    const descriptors = result?.accountDescriptors;
    if (this.#accountExport !== null) this.#accountExport.hidden = descriptors === undefined;
    if (descriptors === undefined && this.#accountExportDialog?.open === true)
      this.#accountExportDialog.close();
    if (this.#accountExportDescription !== null)
      this.#accountExportDescription.textContent =
        result === null || descriptors === undefined
          ? ""
          : `${result.title} · ${result.networkLabel} · account ${descriptors.accountPath}`;
    for (const button of this.#accountExportDialog?.querySelectorAll<HTMLButtonElement>(
      "[data-bip85-descriptor]",
    ) ?? []) {
      AccountExportController.updateButton(
        button,
        button.dataset.bip85Descriptor,
        descriptors !== undefined,
        this.#options.secretsRevealed(),
      );
    }
  };
  readonly #render = (): void => {
    const branches = this.#branches;
    const result = branches.current;
    if (
      result === null ||
      this.#summary === null ||
      this.#notices === null ||
      this.#list === null ||
      this.#results === null
    )
      return;
    renderResults(this.#summary, this.#list, this.#notices, result, {
      mode: branches.mode,
      selected: branches.selected,
      secretsRevealed: this.#options.secretsRevealed(),
      windowStart: branches.windowStart,
      windowSize: ResultWindow.sizeFor(branches.mode),
      onWindowChange: (start) => {
        branches.moveWindow(start);
        this.#render();
      },
      onSelectionChange: (index, isSelected) => {
        branches.select(index, isSelected);
        this.#updateActions();
      },
      canSignMessage: (addressKey) =>
        (this.#options.messageSigning?.offers(result.id, addressKey).length ?? 0) > 0,
      onSignMessage: (index, address, addressKey) => {
        this.#options.messageSigning?.open(
          result,
          branches.active,
          "bip85",
          index,
          address,
          addressKey,
        );
      },
      // The child's own export, never the main result's, and only while this branch is shown.
      onSaveWatchOnly: (rendered) =>
        WatchOnlySave.save(rendered, branches.current, {
          downloadText: (...args) => this.#options.downloadText(...args),
          showStatus: (message) => this.#options.showStatus(message),
          showError: (message) => this.#options.showError(message),
        }),
      encryptedBip38: new Map(),
    });
    updateSecretVisibility(this.#results, this.#options.secretsRevealed());
    this.#results.hidden = false;
    this.#updateActions();
  };
  readonly #renderBranches = (): void => {
    if (this.#branchTabs === null) return;
    const entries = [...this.#branches.states.keys()];
    this.#branchTabs.hidden = entries.length < 2;
    this.#branchTabs.replaceChildren(
      ...entries.map((branch) => {
        const button = this.#options.document.createElement("button");
        button.type = "button";
        button.className = `result-branch-tab${branch === this.#branches.active ? " active" : ""}`;
        button.textContent =
          branch === "receive"
            ? "Receive"
            : branch === "change"
              ? "Change"
              : branch === "coinjoin-external"
                ? "CoinJoin · External"
                : "CoinJoin · Internal";
        // The branch comes back with the rows it had selected and the page it was on.
        button.addEventListener("click", () => {
          this.#branches.activate(branch);
          this.#renderBranches();
          this.#render();
        });
        return button;
      }),
    );
  };
  readonly #scheduleRefresh = (): void => {
    if (this.#silentPaymentActive) {
      this.#silentPayment?.clear();
      this.#silentPayment?.scheduleRefresh();
      return;
    }
    this.#refresh.schedule(
      () => this.#workspace?.hidden === false && this.#options.cryptoReady(),
      () => void this.#deriveAddresses(),
    );
  };
  readonly #configure = (next: CoinAdapter): void => {
    if (this.#controls === null) return;
    this.#rememberSettings(this.#controls);
    this.#adapter = next;
    this.#clearResults();
    const { values, shared } = this.#settings.controlsFor(next);
    configureControls(
      next,
      this.#controls,
      this.#registry,
      applySharedDerivationControls(next, values, shared),
    );
    this.#limitRows(next, this.#controls);
    this.#syncSilentPayment();
    this.#showCoinNotes(this.#options.getAdapterFamilyId(next));
    this.#scheduleRefresh();
  };
  readonly #rememberSettings = (controls: DerivationControls): void => {
    if (this.#adapter === null) return;
    try {
      this.#settings.remember(this.#adapter, this.#admit(this.#adapter, controls));
    } catch {
      // Settings that Derive refuses are not carried to another type.
    }
  };
  /** The child operation's admission of its fields, for its preview and for Derive alike. */
  readonly #admit = (
    adapter: CoinAdapter,
    controls: DerivationControls,
  ): DerivationControlValues => {
    const input = readControls(adapter, controls);
    EmbeddedDerivation.admit(input.count);
    return input;
  };
  /**
   * Holds Number of results to what the child operation derives, after the shared controls set the
   * derivation type's limits (AUD-043-UI003): at most the type's indexes left from the start index
   * and the view's rows. A number past the view's rows shows the operation's refusal in place of
   * the preview.
   */
  readonly #limitRows = (adapter: CoinAdapter, controls: DerivationControls): void => {
    const start = IntegerInput.wholeNumber(controls.start.value);
    const left = DerivationInput.maximumCount(adapter, start);
    controls.count.max = String(EmbeddedDerivation.maximumCount(left));
    try {
      this.#admit(adapter, controls);
    } catch (cause) {
      if (cause instanceof EmbeddedDerivationError)
        DerivationControlsView.refusePathPreview(adapter, controls, ROW_LIMIT_TEXT);
    }
  };
  /** A note of the workspace about one coin (data-coin-family-note) shows while that coin is chosen. */
  readonly #showCoinNotes = (familyId: string): void => {
    const notes = this.#workspace?.querySelectorAll<HTMLElement>("[data-coin-family-note]") ?? [];
    for (const note of notes) note.hidden = note.dataset.coinFamilyNote !== familyId;
  };
  /** The build's first coin with its default derivation type and settings, as the workspace opens. */
  readonly #configureInitial = (): void => {
    if (this.#controls === null) return;
    const initialFamily = this.#options.coinFamilies[0];
    if (initialFamily === undefined) return;
    // The settings shown belong to no type any more, so none are kept.
    this.#adapter = null;
    this.#configure(this.#options.getDefaultCoinAdapter(initialFamily.id));
  };
  readonly #initialize = (): void => {
    if (this.#controls !== null) return;
    this.#controls = this.#createControls();
    if (this.#controls === null) return;
    populateCoinSelect(this.#controls.coin, this.#registry);
    if (this.#options.coinFamilies.length === 0) return;
    this.#configureInitial();
    this.#controls.coin.addEventListener("change", () => {
      if (this.#controls === null) return;
      this.#selectSilentPayment(false);
      this.#configure(this.#options.getDefaultCoinAdapter(this.#controls.coin.value));
    });
    // A token's Network picker opens the token's entry on the chosen network.
    this.#controls.tokenNetwork?.select.addEventListener("change", (event) => {
      if (this.#controls === null || this.#adapter === null) return;
      if (!(event.target instanceof HTMLSelectElement)) return;
      const family = this.#registry.getCoinFamily(this.#controls.coin.value);
      this.#configure(tokenNetworkVariant(family, event.target.value, this.#adapter));
    });
    this.#controls.protocolTabs.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const id = event.target.closest<HTMLButtonElement>("[data-adapter-id]")?.dataset.adapterId;
      if (id === undefined) return;
      const shown = id === this.#adapter?.id;
      // The type already shown is no new selection, as in the original wallet (controller.ts): its
      // branch and selected rows stay (AUD-045-UI003).
      if (shown && !this.#silentPaymentActive) return;
      this.#selectSilentPayment(false);
      if (shown) this.#scheduleRefresh();
      else this.#configure(this.#options.getCoinAdapter(id));
    });
    installRadioGroupKeys(this.#controls.protocolTabs);
    for (const control of [
      this.#controls.network,
      this.#controls.account,
      this.#controls.branchInput,
      this.#controls.branchSelect,
      this.#controls.includeChange,
      this.#controls.includeCoinJoin,
      this.#controls.start,
      this.#controls.count,
    ]) {
      const refresh = (): void => {
        if (this.#adapter === null || this.#controls === null) return;
        this.#clearResults();
        updatePathPreview(this.#adapter, this.#controls);
        this.#limitRows(this.#adapter, this.#controls);
        this.#scheduleRefresh();
      };
      // Some browsers only emit change for selects and checkboxes. Debouncing keeps
      // the input/change pair to one derivation while covering both event models.
      for (const type of ["input", "change"])
        control.addEventListener(type, (event) => {
          if (this.#edits.isNew(event)) refresh();
        });
    }
  };
  readonly #deriveAddresses = async (): Promise<void> => {
    if (this.#adapter === null || this.#controls === null || this.#deriveButton === null) return;
    const requestedAdapter = this.#adapter;
    const requestedControls = this.#controls;
    if (!this.#options.cryptoReady()) {
      if (this.#error !== null) {
        this.#error.textContent = SELF_TEST_NOT_PASSED;
        this.#error.hidden = false;
      }
      return;
    }
    let input: DerivationControlValues;
    try {
      input = this.#admit(requestedAdapter, requestedControls);
    } catch (cause) {
      if (this.#error !== null) {
        this.#error.textContent =
          cause instanceof EmbeddedDerivationError
            ? ROW_LIMIT_TEXT
            : DerivationErrorText.ofControls(cause);
        this.#error.hidden = false;
      }
      return;
    }
    if (this.#options.mnemonic() === null) return;
    this.#clearResults();
    const revision = this.#revision;
    if (this.#error !== null) this.#error.hidden = true;
    if (this.#status !== null) {
      this.#status.textContent = "Deriving child wallet results locally…";
      this.#status.hidden = false;
    }
    this.#deriveButton.disabled = true;
    try {
      const nextResults = await this.#derivation.derive(requestedAdapter, input);
      if (nextResults === undefined) return;
      if (revision !== this.#revision) {
        DerivationStream.discard(nextResults);
        return;
      }
      // Each branch arrives with all of its rows selected and its first page open.
      try {
        for (const [kind, result] of nextResults) this.#branches.accept(kind, result);
      } catch (cause) {
        DerivationStream.discard(nextResults);
        throw cause;
      }
      const first = nextResults.keys().next().value;
      if (first !== undefined) this.#branches.activate(first);
      this.#renderBranches();
      this.#render();
      if (this.#status !== null) {
        this.#status.textContent = `Derived ${input.count.toLocaleString()} result${input.count === 1 ? "" : "s"} per selected branch from the child seed.`;
      }
    } catch (cause) {
      if (revision !== this.#revision) return;
      this.#clearResults();
      if (this.#error !== null) {
        this.#error.textContent = DerivationErrorText.of(cause);
        this.#error.hidden = false;
      }
    } finally {
      if (!this.#derivation.running) this.#deriveButton.disabled = false;
    }
  };
  readonly #deriveActive = async (): Promise<void> => {
    if (this.#silentPaymentActive) {
      this.#silentPayment?.derive();
      return;
    }
    await this.#deriveAddresses();
  };
  readonly #exportContext = (): ResultExportContext | null => {
    const { current: result, selected, mode } = this.#branches;
    if (result === null || this.#adapter === null || this.#exportFormat === null) return null;
    return { adapter: this.#adapter, result, selected, mode, format: this.#exportFormat.value };
  };
  readonly #silentPaymentOffered = (): boolean =>
    silentPaymentsOffered(this.#adapter, this.#silentPayment !== undefined);
  #bindFeatures(): void {
    this.#includeSilentPayment?.addEventListener("change", this.#syncSilentPayment);
    this.#silentPaymentTab?.addEventListener("click", () => {
      if (this.#silentPayment === undefined || !this.#silentPaymentOffered()) return;
      this.#clearResults();
      this.#selectSilentPayment(true);
      this.#silentPayment.derive();
    });
    this.#syncSilentPayment();
    this.#deriveButton?.addEventListener("click", () => void this.#deriveAddresses());
    // The page has one Basic/Advanced mode: this switch and those of the other result areas set it.
    ResultMode.of(this.#options.document).onChange((mode) => {
      this.#branches.setMode(mode);
      this.#render();
    });
  }
  #bindResults(): void {
    this.#results?.addEventListener(
      "click",
      (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest<HTMLButtonElement>("[data-copy-field]");
        const result = this.#branches.current;
        if (button === null || result === null) return;
        event.stopPropagation();
        const scope = button.dataset.copyScope;
        const fieldKey = button.dataset.copyField;
        if ((scope !== "summary" && scope !== "row") || fieldKey === undefined) return;
        const rowIndex =
          button.dataset.copyRow === undefined ? undefined : Number(button.dataset.copyRow);
        const field = this.#field(result, scope, fieldKey, rowIndex);
        if (field !== undefined)
          void this.#options.copyText(button, () => field.value, field.secret);
      },
      true,
    );
    this.#toggleSecrets?.addEventListener("click", () =>
      this.#options.setSecretsRevealed(!this.#options.secretsRevealed()),
    );
    for (const [button, choice] of [
      [this.#selectAll, "all"],
      [this.#selectNone, "none"],
      [this.#selectInvert, "invert"],
    ] as const) {
      button?.addEventListener("click", () => {
        this.#branches.selectRows(choice);
        this.#render();
      });
    }
    this.#exportFormat?.addEventListener("change", this.#updateActions);
    this.#results?.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const bulkButton = event.target.closest<HTMLButtonElement>("[data-bip85-bulk]");
      const downloadButton = event.target.closest<HTMLButtonElement>("[data-bip85-download]");
      const context = this.#exportContext();
      if (context === null) return;
      if (bulkButton?.dataset.bip85Bulk !== undefined) {
        void this.#options.copyBulkFrom(bulkButton, bulkButton.dataset.bip85Bulk, context);
      } else if (downloadButton?.dataset.bip85Download !== undefined) {
        void this.#options.downloadRowsFrom(
          downloadButton,
          downloadButton.dataset.bip85Download,
          context,
          this.#updateActions,
        );
      }
    });
  }
  #bindAccount(): void {
    this.#element<HTMLButtonElement>("#bip85-wallet-open-account-export")?.addEventListener(
      "click",
      () => this.#accountExportDialog?.showModal(),
    );
    this.#element<HTMLButtonElement>("#bip85-wallet-close-account-export")?.addEventListener(
      "click",
      () => this.#accountExportDialog?.close(),
    );
    const accountExport = new AccountExportController({
      document: this.#options.document,
      buttons: {},
      formatSelector: "#bip85-wallet-account-export-format",
      result: () => this.#branches.current,
      secretsRevealed: () => this.#options.secretsRevealed(),
      copyText: (...args) => this.#options.copyText(...args),
      downloadText: (...args) => this.#options.downloadText(...args),
      showError: (message) => this.#options.showError(message),
      showStatus: (message) => this.#options.showStatus(message),
    });
    for (const button of this.#accountExportDialog?.querySelectorAll<HTMLButtonElement>(
      "[data-bip85-descriptor]",
    ) ?? []) {
      accountExport.bind(button, button.dataset.bip85Descriptor);
    }
  }
  /** Metadata of the selected child protocol, without deriving a result. */
  readonly adapter = () => this.#adapter;
  /** The complete native control set, or null when this workspace is absent. */
  readonly controls = () => this.#controls;
  /** Container the parent shows only while the child workspace is selected. */
  get workspace(): HTMLElement | null {
    return this.#workspace;
  }
  /** Revoke pending derivation/exports and release current child results. */
  readonly clear = this.#clearResults;
  /** Lazily populate the child controls using this build's metadata. */
  readonly initialize = this.#initialize;
  /** Delegate the selected address or Silent Payments operation after admission. */
  readonly derive = this.#deriveActive;
  /** Replace the pending edit timer; the shared scheduler rechecks readiness before starting. */
  readonly scheduleRefresh = this.#scheduleRefresh;
  /** Whether this owner currently holds any complete address branches. */
  readonly hasResults = () => this.#branches.size > 0;
  /** Repaint the active branch from its admitted shared result model. */
  readonly render = this.#render;
  /** Apply the parent's disclosure permission to the active child panel. */
  readonly setSecretsVisible = (revealed: boolean) => {
    if (this.#results !== null) updateSecretVisibility(this.#results, revealed);
    this.#silentPayment?.setSecretsVisible(revealed);
    if (this.#toggleSecrets !== null)
      SecretToggle.present(this.#toggleSecrets, revealed, { subject: "private keys" });
    this.#updateActions();
  };
  /** Cancel pending automatic starts in both child panels. */
  readonly cancelScheduledRefresh = () => {
    this.#refresh.cancel();
    this.#silentPayment?.cancelScheduledRefresh();
  };
  /**
   * Return the workspace to what it first opens with: no optional feature, no kept settings, and the
   * build's first coin with its default derivation type (AUD-045-UI002).
   */
  readonly resetFeatures = () => {
    this.#settings.clear();
    if (this.#includeSilentPayment !== null) this.#includeSilentPayment.checked = false;
    this.#selectSilentPayment(false);
    this.#syncSilentPayment();
    this.#silentPayment?.reset();
    this.#configureInitial();
    this.#refresh.cancel();
  };
}
/** Compatibility installer; the class owns the original callback surface. */
export function installBip85ChildWallet(options: Bip85ChildWalletOptions) {
  return new Bip85ChildWallet(options);
}
