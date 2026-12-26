import type { CoinAdapter } from "@ckd/coins/registry.js";
import {
  disableHiddenNumberFields,
  markSelectedProtocolTab,
  offerFeatureOption,
  readControls,
  silentPaymentsOffered,
  syncFeatureTabVisibility,
  type DerivationFeatureTab,
} from "./inputs.js";
import type { KeyDerivationView } from "./view.js";

interface DerivationWorkspaceTabsOptions {
  view: KeyDerivationView;
  adapter(): CoinAdapter;
  hasResults(): boolean;
  silentPaymentAvailable: boolean;
  activate(feature: Exclude<DerivationFeatureTab, null>): void;
  schedule(): void;
  placeDisclosure(): void;
}

/** Owns supplemental tab selection and presentation; adapter path facts come from the library. */
export class DerivationWorkspaceTabs {
  readonly #options: DerivationWorkspaceTabsOptions;
  readonly #silent;
  readonly #coinJoin;
  readonly #derivationPanel;
  readonly #mainResults;
  #active: DerivationFeatureTab = null;

  constructor(options: DerivationWorkspaceTabsOptions) {
    this.#options = options;
    const document = options.view.document;
    // Optional build modules and test/embedding hosts need not provide every panel.
    const query = <T extends Element>(selector: string): T | null =>
      document.querySelector?.<T>(selector) ?? null;
    this.#silent = {
      checkbox: query<HTMLInputElement>("#include-silent-payment"),
      tab: query<HTMLButtonElement>("#silent-payment-tab"),
      panel: query<HTMLElement>("#silent-payment-panel"),
    };
    this.#coinJoin = {
      checkbox: options.view.controls.includeCoinJoin,
      tab: query<HTMLButtonElement>("#coinjoin-tab"),
    };
    this.#derivationPanel = query<HTMLElement>("#derivation-panel");
    this.#mainResults = query<HTMLElement>("#results");
    for (const [feature, controls] of [
      ["silent-payment", this.#silent],
      ["coinjoin", this.#coinJoin],
    ] as const) {
      controls.checkbox?.addEventListener("change", () => this.#sync(feature, controls));
      controls.tab?.addEventListener("click", () => {
        if (feature === "silent-payment" && !this.#silentPaymentOffered()) return;
        if (feature === "coinjoin" && options.adapter().coinJoin === undefined) return;
        options.activate(feature);
      });
    }
  }

  /** The selected workspace is public UI state and contains no wallet material. */
  get active(): DerivationFeatureTab {
    return this.#active;
  }

  /**
   * Whether the Silent Payments panel is open: it hides the main results and their Derive button,
   * which also confirms a large request, so nothing derives them then (R67 M-1).
   */
  get supplemental(): boolean {
    return this.#active === "silent-payment";
  }

  /** Present a selected workspace after the host has revoked the preceding operation. */
  select(next: DerivationFeatureTab): void {
    this.#active = next;
    this.#derivationPanel?.classList.toggle("feature-tab-active", this.supplemental);
    if (this.#silent.panel !== null) this.#silent.panel.hidden = next !== "silent-payment";
    this.#presentFields();
    const { view } = this.#options;
    // The main status and error lines sit outside the main derivation's controls that the open
    // panel hides, and spoke of the main results, such as a large request to confirm with their
    // hidden Derive button: they are cleared for the panel's own messages (R68 L-3).
    if (this.supplemental) view.clearMessages();
    this.#markSelected();
    this.presentResults();
    this.#options.placeDisclosure();
    this.updatePathPreview();
  }

  /** Focus a workspace's tab, as KeyDerivationView.focusProtocolButton does a protocol's (R66 L-2). */
  focus(feature: Exclude<DerivationFeatureTab, null>): void {
    const tabs = { "silent-payment": this.#silent, coinjoin: this.#coinJoin };
    tabs[feature].tab?.focus();
  }

  /** Streaming results stay hidden while a supplemental operation owns the visible panel. */
  presentResults(): void {
    if (this.#mainResults !== null)
      this.#mainResults.hidden = !this.#options.hasResults() || this.supplemental;
  }

  /** Refresh the library's path preview; temporarily incomplete edits wait for normal admission. */
  updatePathPreview(): void {
    const { view } = this.#options;
    const adapter = this.#options.adapter();
    view.updatePathPreview(adapter);
    if (this.#active !== "coinjoin" || adapter.coinJoin === undefined) return;
    try {
      const paths = adapter.coinJoin.pathPreview(readControls(adapter, view.controls));
      view.controls.preview.textContent = `${paths.external}  ·  ${paths.internal}`;
    } catch {
      // Normal form submission reports the invalid partially edited input.
    }
  }

  /**
   * Refresh the tabs that depend on the chosen variant: Silent Payments and CoinJoin. The variant's
   * controls were drawn again before, with its own tab checked and its own paths previewed: a
   * workspace that stays open takes both back, since it is what Derive derives (AUD-045-UI001).
   */
  sync(): void {
    this.#sync("silent-payment", this.#silent);
    this.#sync("coinjoin", this.#coinJoin);
    this.#presentFields();
    if (this.#active === null) return;
    this.#markSelected();
    this.updatePathPreview();
  }

  #markSelected(): void {
    const tabs = this.#options.view.controls.protocolTabs;
    markSelectedProtocolTab(tabs, this.#options.adapter().id, this.#active);
  }

  /**
   * Disables the fields that the open workspace hides and enables those it shows: the Silent
   * Payments panel's while it is closed, and the standard derivation's number fields while it is
   * open. A value left in a hidden field would otherwise stop the page's submit with a message
   * nobody sees (AUD-040-UI003).
   */
  #presentFields(): void {
    const open = this.supplemental;
    for (const field of this.#silent.panel?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input, select, textarea") ?? [])
      field.disabled = !open;
    disableHiddenNumberFields(this.#options.adapter(), this.#options.view.controls, !open);
  }

  /** Clear optional workspace choices on Generate & Derive's Clear, Clear all and page exit. */
  reset(): void {
    if (this.#silent.checkbox !== null) this.#silent.checkbox.checked = false;
    this.#sync("silent-payment", this.#silent);
    this.select(null);
  }

  #silentPaymentOffered(): boolean {
    return silentPaymentsOffered(this.#options.adapter(), this.#options.silentPaymentAvailable);
  }

  #sync(
    feature: Exclude<DerivationFeatureTab, null>,
    controls: { checkbox: HTMLInputElement | null; tab: HTMLButtonElement | null },
  ): void {
    const { checkbox, tab } = controls;
    if (checkbox === null || tab === null) return;
    if (feature === "silent-payment") {
      // Under a coin without Silent Payments the option and its "?" are hidden, and its tick is kept
      // for Bitcoin's return, as the page keeps a coin's own options (adapter-settings.ts).
      if (!this.#options.silentPaymentAvailable) checkbox.checked = false;
      offerFeatureOption(checkbox, tab, this.#silentPaymentOffered());
    } else syncFeatureTabVisibility(checkbox, tab);
    if ((!checkbox.checked || checkbox.disabled) && this.#active === feature) {
      this.select(null);
      this.#options.schedule();
    }
  }
}
