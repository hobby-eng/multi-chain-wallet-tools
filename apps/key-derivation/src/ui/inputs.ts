import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { DerivationInput, type SharedDerivationParameters } from "@ckd/coins/derivation-input.js";
import { tokenNetworks, type CoinAdapter, type CoinFamily } from "@ckd/coins/registry-base.js";
import { requireQueryElement } from "@ckd/ui/dom.js";

/**
 * Supplemental Deriver workspace; null selects ordinary address derivation. Child seeds are a block
 * of their own beside the derivation, not a workspace (Bip85Feature).
 */
export type DerivationFeatureTab = "silent-payment" | "coinjoin" | null;

export interface CoinMetadataRegistry {
  COIN_FAMILIES: readonly CoinFamily[];
  getAdapterFamilyId(adapter: CoinAdapter): string;
  getCoinFamily(id: string): CoinFamily;
}

export interface DerivationControls {
  coin: HTMLSelectElement;
  protocolTabs: HTMLElement;
  legacyMobileField: HTMLElement;
  includeLegacyMobile: HTMLInputElement;
  network: HTMLSelectElement;
  networkField: HTMLElement;
  accountField: HTMLElement;
  accountLabel: HTMLLabelElement;
  account: HTMLInputElement;
  branchField: HTMLElement;
  branchLabel: HTMLLabelElement;
  branchInput: HTMLInputElement;
  branchSelect: HTMLSelectElement;
  changeField: HTMLElement;
  changeHelp: HTMLElement;
  includeChange: HTMLInputElement;
  coinJoinField: HTMLElement;
  includeCoinJoin: HTMLInputElement;
  coinJoinHelp: HTMLElement;
  startLabel: HTMLLabelElement;
  start: HTMLInputElement;
  countLabel: HTMLLabelElement;
  count: HTMLInputElement;
  preview: HTMLElement;
  /** Holds a protocol's text inputs; a host without it does not offer such protocols. */
  textControls?: HTMLElement;
  /** A token entry's Network picker and fee note, in a build with tokens (TokenEntry). */
  tokenNetwork?: TokenNetworkControls;
}

/** The Network picker of a token's entries, which stands in the place of the mainnet choice. */
export interface TokenNetworkControls {
  field: HTMLElement;
  select: HTMLSelectElement;
  feeRow: HTMLElement;
  feeNote: HTMLElement;
}

/**
 * The Network picker of the token entries in `document`, its ids prefixed by `idPrefix` ("" for the
 * original wallet, "bip85-wallet-" for the child wallet), or none in a build without tokens, whose
 * template has no picker; a picker with a missing part is refused.
 */
export function tokenNetworkControls(
  document: Document,
  idPrefix: string,
): { tokenNetwork?: TokenNetworkControls } {
  const select = document.querySelector<HTMLSelectElement>(`#${idPrefix}token-network`);
  if (select === null) return {};
  const required = <T extends Element>(id: string): T =>
    requireQueryElement<T>(document, `#${idPrefix}${id}`, "Application template");
  return {
    tokenNetwork: {
      field: required<HTMLElement>("token-network-field"),
      select,
      feeRow: required<HTMLElement>("token-fee-row"),
      feeNote: required<HTMLElement>("token-fee-note"),
    },
  };
}

import type { DerivationParameters as DerivationControlValues } from "@ckd/coins/derivation-request.js";

export type { DerivationControlValues };

export type SharedDerivationControlValues = SharedDerivationParameters;

/** Compatibility entry for shared library admission of remembered settings. */
export const applySharedDerivationControls = DerivationInput.shared.bind(DerivationInput);

/** Native control rendering and translation; all numeric/profile rules belong to DerivationInput. */
export class DerivationControlsView {
  static #setNumeric(input: HTMLInputElement, value: number, max = MAX_BIP32_INDEX, min = 0): void {
    input.value = String(value);
    input.min = String(min);
    input.max = String(max);
    input.step = "1";
  }

  static populateCoinSelect(select: HTMLSelectElement, registry: CoinMetadataRegistry): void {
    select.replaceChildren();
    for (const family of registry.COIN_FAMILIES) {
      const option = document.createElement("option");
      option.value = family.id;
      option.textContent = family.label;
      select.append(option);
    }
    // Firefox can restore an earlier select value while opening a local HTML
    // file. The build's ordered registry defines the deterministic default.
    select.selectedIndex = 0;
    select.value = registry.COIN_FAMILIES[0]?.id ?? "";
  }

  static #renderProtocolTabs(
    adapter: CoinAdapter,
    controls: DerivationControls,
    registry: CoinMetadataRegistry,
  ): void {
    const featureTabs = [
      ...controls.protocolTabs.querySelectorAll<HTMLButtonElement>("[data-feature-tab]"),
    ];
    controls.protocolTabs.replaceChildren();
    const family = registry.getCoinFamily(registry.getAdapterFamilyId(adapter));
    const showHidden = controls.includeLegacyMobile.checked;
    for (const variant of family.adapters.filter(
      (candidate) =>
        (!candidate.hiddenByDefault || showHidden || candidate.id === adapter.id) &&
        (candidate.textControls === undefined || controls.textControls !== undefined) &&
        // A token's tabs are those of the chosen network's coin.
        candidate.token?.network === adapter.token?.network,
    )) {
      const button = document.createElement("button");
      const selected = variant.id === adapter.id;
      button.type = "button";
      button.className = `protocol-tab primary-mode-tab${selected ? " active" : ""}`;
      button.dataset.adapterId = variant.id;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(selected));
      button.tabIndex = selected ? 0 : -1;
      // The name, then its standard below in small type, as the feature tabs show theirs.
      const [name = "", standard] = variant.variantLabel.split("\n");
      button.append(Object.assign(document.createElement("span"), { textContent: name }));
      if (standard !== undefined)
        button.append(Object.assign(document.createElement("small"), { textContent: standard }));
      controls.protocolTabs.append(button);
    }
    controls.protocolTabs.append(...featureTabs);
  }

  /** An optional feature tab (Silent Payments, CoinJoin) is shown only while its checkbox is ticked. */
  static syncFeatureTabVisibility(checkbox: HTMLInputElement, tab: HTMLButtonElement): void {
    tab.hidden = checkbox.disabled || !checkbox.checked;
  }

  /**
   * Offers an optional feature's option, or hides it with its "?" (its row, else its label) and
   * disables it while keeping its tick; the feature's tab follows. The original wallet and the
   * child wallet both use it.
   */
  static offerFeatureOption(
    checkbox: HTMLInputElement,
    tab: HTMLButtonElement,
    offered: boolean,
  ): void {
    const option =
      checkbox.closest<HTMLElement>(".field-heading-row") ?? checkbox.closest<HTMLElement>("label");
    if (option !== null) option.hidden = !offered;
    checkbox.disabled = !offered;
    DerivationControlsView.syncFeatureTabVisibility(checkbox, tab);
  }

  /**
   * Marks the selected entry of a "Derivation type" tab list: the tab of the active feature, or the
   * adapter tab when no feature is active. The original and the derived child wallet both use it.
   */
  static markSelectedProtocolTab(
    protocolTabs: HTMLElement,
    adapterId: string,
    feature: string | null,
  ): void {
    for (const button of protocolTabs.querySelectorAll<HTMLButtonElement>(".protocol-tab")) {
      const selected =
        feature === null
          ? button.dataset.adapterId === adapterId
          : button.dataset.featureTab === feature;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-checked", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
  }

  /**
   * Disables the number fields of the standard derivation that are not shown: those the variant
   * does not use, and all of them while a feature panel such as Silent Payments takes the standard
   * derivation's place (`standardShown` false). A disabled field takes no part in the form's
   * validation, so a value left in a hidden one cannot stop the page's submit without a message
   * (AUD-040-UI003); shown again, each field follows the variant.
   */
  static disableHiddenNumberFields(
    adapter: CoinAdapter,
    controls: DerivationControls,
    standardShown = true,
  ): void {
    const branch = adapter.branchControl;
    controls.account.disabled = !standardShown || adapter.accountControl === false;
    controls.branchInput.disabled =
      !standardShown || branch === undefined || branch.options !== undefined;
    for (const field of [controls.start, controls.count])
      field.disabled = !standardShown || adapter.rangeControl === false;
  }

  static configureControls(
    adapter: CoinAdapter,
    controls: DerivationControls,
    registry: CoinMetadataRegistry,
    remembered?: DerivationControlValues,
  ): void {
    const defaults = adapter.defaults;
    const limits = DerivationInput.limits(adapter);
    const values: DerivationControlValues = remembered ?? {
      ...defaults,
      includeChange: false,
      includeCoinJoin: false,
    };
    controls.coin.value = registry.getAdapterFamilyId(adapter);
    const family = registry.getCoinFamily(registry.getAdapterFamilyId(adapter));
    controls.legacyMobileField.hidden = !family.adapters.some(
      ({ id }) => id === "dash-legacy-mobile",
    );
    if (adapter.id === "dash-legacy-mobile") controls.includeLegacyMobile.checked = true;
    DerivationControlsView.#renderProtocolTabs(adapter, controls, registry);
    controls.network.replaceChildren();
    for (const network of ["mainnet", "testnet"] as const) {
      const option = document.createElement("option");
      option.value = network;
      option.textContent = network === "mainnet" ? "Mainnet" : "Testnet";
      controls.network.append(option);
    }
    controls.network.value = values.network;
    controls.network.disabled = !adapter.networkControl;
    controls.networkField.classList.toggle("control-disabled", !adapter.networkControl);
    DerivationControlsView.#renderTokenNetwork(adapter, family, controls);
    controls.accountField.hidden = adapter.accountControl === false;
    controls.accountLabel.textContent = adapter.controlLabels?.account ?? "Account";
    controls.startLabel.textContent = adapter.controlLabels?.start ?? "Start index";
    controls.countLabel.textContent = adapter.controlLabels?.count ?? "Number of results";
    // A protocol of one key has no range: its start index and number of results are not shown.
    for (const label of [controls.startLabel, controls.countLabel])
      if (label.parentElement !== null) label.parentElement.hidden = adapter.rangeControl === false;
    DerivationControlsView.#setNumeric(controls.account, values.account, limits.account);
    DerivationControlsView.#setNumeric(controls.start, values.start, limits.start);
    DerivationControlsView.#setNumeric(
      controls.count,
      values.count,
      limits.start + 1,
      limits.minimumCount,
    );

    const branch = adapter.branchControl;
    controls.branchField.hidden = branch === undefined;
    // A variant without a list of branches keeps none of another's, as the page opens.
    if (branch?.options === undefined) controls.branchSelect.replaceChildren();
    if (branch !== undefined) {
      controls.branchLabel.textContent = branch.label;
      if (branch.options === undefined) {
        controls.branchSelect.hidden = true;
        controls.branchInput.hidden = false;
        controls.branchLabel.htmlFor = controls.branchInput.id;
        DerivationControlsView.#setNumeric(controls.branchInput, values.branch, branch.max);
      } else {
        controls.branchInput.hidden = true;
        controls.branchSelect.hidden = false;
        controls.branchLabel.htmlFor = controls.branchSelect.id;
        controls.branchSelect.replaceChildren();
        for (const item of branch.options) {
          const option = document.createElement("option");
          option.value = String(item.value);
          option.textContent = item.label;
          controls.branchSelect.append(option);
        }
        controls.branchSelect.value = String(values.branch);
      }
    }
    DerivationControlsView.disableHiddenNumberFields(adapter, controls);
    controls.changeField.hidden = adapter.addressBranches === undefined;
    controls.changeHelp.textContent =
      adapter.addressBranches?.help ??
      "Uses the standard internal branch /1 and shows it in a separate result tab.";
    controls.includeChange.checked = adapter.addressBranches !== undefined && values.includeChange;
    controls.coinJoinField.hidden = adapter.coinJoin === undefined;
    controls.includeCoinJoin.checked = adapter.coinJoin !== undefined && values.includeCoinJoin;
    DerivationControlsView.#renderTextControls(adapter, controls, values.text);
    DerivationControlsView.updatePathPreview(adapter, controls);
  }

  /**
   * A token entry's networks in the Network picker, which then takes the place of the mainnet
   * choice (every token network is a mainnet), and the fee note of the chosen network.
   */
  static #renderTokenNetwork(
    adapter: CoinAdapter,
    family: CoinFamily,
    controls: DerivationControls,
  ): void {
    const token = adapter.token;
    controls.networkField.hidden = token !== undefined;
    const picker = controls.tokenNetwork;
    if (picker === undefined) return;
    picker.field.hidden = token === undefined;
    picker.feeRow.hidden = token === undefined;
    picker.select.replaceChildren();
    // A copy that another company mints says so first, then which coin pays the fees.
    picker.feeNote.textContent =
      token === undefined
        ? ""
        : [token.issuerNote, token.feeNote].filter((note) => note !== undefined).join(" ");
    if (token === undefined) return;
    for (const { network, name } of tokenNetworks(family)) {
      const option = document.createElement("option");
      option.value = network;
      option.textContent = name;
      picker.select.append(option);
    }
    picker.select.value = token.network;
  }

  /** One labelled text input per text control of the protocol, with its remembered value. */
  static #renderTextControls(
    adapter: CoinAdapter,
    controls: DerivationControls,
    values: Readonly<Record<string, string>> | undefined,
  ): void {
    const host = controls.textControls;
    if (host === undefined) return;
    host.replaceChildren();
    host.hidden = adapter.textControls === undefined;
    const document = host.ownerDocument;
    for (const control of adapter.textControls ?? []) {
      const field = document.createElement("div");
      field.className = "protocol-text-control";
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.id = `protocol-text-${control.key}`;
      input.type = "text";
      input.dataset.textKey = control.key;
      input.placeholder = control.placeholder;
      input.maxLength = control.maxLength;
      input.autocomplete = "off";
      input.spellcheck = false;
      input.value = values?.[control.key] ?? "";
      label.htmlFor = input.id;
      label.textContent = control.label;
      field.append(label, input);
      host.append(field);
    }
  }

  static #readTextControls(controls: DerivationControls): Record<string, string> {
    const text: Record<string, string> = {};
    for (const input of controls.textControls?.querySelectorAll<HTMLInputElement>(
      "input[data-text-key]",
    ) ?? []) {
      const key = input.dataset.textKey;
      if (key !== undefined) text[key] = input.value;
    }
    return text;
  }

  /** Translate native controls only; the library admits every derivation setting. */
  static readControls(adapter: CoinAdapter, controls: DerivationControls): DerivationControlValues {
    return DerivationInput.fromFields(adapter, {
      network: controls.network.value,
      account: controls.account.value,
      branch:
        adapter.branchControl?.options === undefined
          ? controls.branchInput.value
          : controls.branchSelect.value,
      start: controls.start.value,
      count: controls.count.value,
      includeChange: controls.includeChange.checked,
      includeCoinJoin: controls.includeCoinJoin.checked,
      text: DerivationControlsView.#readTextControls(controls),
    });
  }

  static updatePathPreview(adapter: CoinAdapter, controls: DerivationControls): void {
    try {
      const values = DerivationControlsView.readControls(adapter, controls);
      const { includeChange, ...input } = values;
      const receivePath = adapter.pathPreview(input);
      if (includeChange && adapter.addressBranches !== undefined) {
        const changePath = adapter.pathPreview({
          ...input,
          branch: adapter.addressBranches.change,
        });
        controls.preview.textContent = `Receive: ${receivePath} · Change: ${changePath}`;
      } else {
        controls.preview.textContent = receivePath;
      }
      if (adapter.coinJoin !== undefined) {
        const { external, internal } = adapter.coinJoin.pathPreview(input);
        // The whole sentence, so that the invalid-input text below replaces it rather than
        // ending it.
        const paths = controls.coinJoinHelp.ownerDocument.createElement("code");
        paths.textContent = `${external} · ${internal}`;
        controls.coinJoinHelp.replaceChildren(
          "Dash mobile wallets keep coins mixed with CoinJoin on these paths: ",
          paths,
        );
      }
    } catch {
      DerivationControlsView.refusePathPreview(adapter, controls);
    }
  }

  /**
   * Shows `text` in place of the path preview, and the CoinJoin paths' own refusal in place of
   * theirs, for controls that derive nothing. The child wallet passes the refusal of its own row
   * limit (AUD-043-UI003).
   */
  static refusePathPreview(
    adapter: CoinAdapter,
    controls: DerivationControls,
    text = "Enter valid integer controls to preview the path.",
  ): void {
    controls.preview.textContent = text;
    if (adapter.coinJoin !== undefined) {
      controls.coinJoinHelp.textContent =
        "Enter valid integer controls to preview the Dash Mobile CoinJoin · DIP9 paths.";
    }
  }
}

/** Compatibility entry for existing native control callers. */
export const populateCoinSelect =
  DerivationControlsView.populateCoinSelect.bind(DerivationControlsView);

/** Compatibility entry for existing native control callers. */
export const syncFeatureTabVisibility =
  DerivationControlsView.syncFeatureTabVisibility.bind(DerivationControlsView);

/** Compatibility entry for existing native control callers. */
export const offerFeatureOption =
  DerivationControlsView.offerFeatureOption.bind(DerivationControlsView);

/**
 * Whether a wallet offers Silent Payments: the build has them and the chosen variant's coin has
 * them (BIP352's are Bitcoin's). The original wallet and the child wallet both ask it.
 */
export function silentPaymentsOffered(adapter: CoinAdapter | null, built: boolean): boolean {
  return built && adapter?.silentPayments === true;
}

/** Compatibility entry for existing native control callers. */
export const markSelectedProtocolTab =
  DerivationControlsView.markSelectedProtocolTab.bind(DerivationControlsView);

/** Compatibility entry for existing native control callers. */
export const configureControls =
  DerivationControlsView.configureControls.bind(DerivationControlsView);

/** Entry for the workspace tabs, which hide the standard derivation behind a feature panel. */
export const disableHiddenNumberFields =
  DerivationControlsView.disableHiddenNumberFields.bind(DerivationControlsView);

/** Compatibility entry for existing native control callers. */
export const readControls = DerivationControlsView.readControls.bind(DerivationControlsView);

/** Compatibility entry for existing native control callers. */
export const updatePathPreview =
  DerivationControlsView.updatePathPreview.bind(DerivationControlsView);
