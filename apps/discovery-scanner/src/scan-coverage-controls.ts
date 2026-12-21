// The Scan coverage controls of the Discovery Scanner page: Dash's components with their minimums,
// the request concurrency, the zero-balance history and the Orchard pool. They give a seed scan its
// coverage settings, which its estimate and its scan parse alike.
import { defined } from "@ckd/core/defined.js";
import { SCANNER_NETWORK_CONCURRENCY } from "./concurrency-parameters.js";
import type { RequiredElement } from "./scanner-fields.js";

/** The Scan coverage settings of a seed scan as typed, as the view's snapshot carries them. */
export interface CoverageInputs {
  scanCore: boolean;
  coreReceiveCount: string;
  coreChangeCount: string;
  scanLegacyCore: boolean;
  legacyCoreCount: string;
  scanCoinJoin: boolean;
  coinJoinExternalCount: string;
  coinJoinInternalCount: string;
  scanIdentityFunding: boolean;
  identityFundingCount: string;
  scanProviderCollateral: boolean;
  providerCollateralCount: string;
  scanPlatformAddresses: boolean;
  platformAddressCount: string;
  scanPlatformIdentities: boolean;
  identityStartIndex: string;
  identityGapLimit: string;
  identityScanLimit: string;
  includeUsedZeroBalance: boolean;
  scanShieldedPool: boolean;
}

/** The count of a minimum that the chosen scan's form hides: none of its addresses. */
const HIDDEN_MINIMUM = "0";

/**
 * The value of a minimum's field, or none while the chosen scan's form hides the field (an EVM
 * network's change minimum, Cardano's both): a value left there takes no part (AUD-042-UI001).
 */
function shownMinimum(input: HTMLInputElement): string {
  return input.parentElement?.hidden === true ? HIDDEN_MINIMUM : input.value;
}

/** A Dash component whose settings show only while it is ticked. */
type DashComponent =
  | "core"
  | "legacyCore"
  | "coinjoin"
  | "identityFunding"
  | "providerCollateral"
  | "platform"
  | "identity";

/** The settings elements of `component`, by the page's data-component-settings name. */
function componentElements(document: Document, name: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`[data-component-settings="${name}"]`)];
}

/** The Scan coverage controls' elements. */
function coverageFields(document: Document, required: RequiredElement) {
  return {
    dashCoverage: [...document.querySelectorAll<HTMLElement>("[data-dash-coverage]")],
    scanCoreInput: required<HTMLInputElement>("#scan-core"),
    scanLegacyCoreInput: required<HTMLInputElement>("#scan-legacy-core"),
    legacyCoreCountInput: required<HTMLInputElement>("#legacy-core-count"),
    scanCoinJoinInput: required<HTMLInputElement>("#scan-coinjoin"),
    coreReceiveInput: required<HTMLInputElement>("#core-receive-count"),
    coreChangeInput: required<HTMLInputElement>("#core-change-count"),
    coinJoinExternalCountInput: required<HTMLInputElement>("#coinjoin-external-count"),
    coinJoinInternalCountInput: required<HTMLInputElement>("#coinjoin-internal-count"),
    coinJoinPathPreview: required<HTMLElement>("#coinjoin-path-preview"),
    scanIdentityFundingInput: required<HTMLInputElement>("#scan-identity-funding"),
    identityFundingCountInput: required<HTMLInputElement>("#identity-funding-count"),
    scanProviderCollateralInput: required<HTMLInputElement>("#scan-provider-collateral"),
    providerCollateralCountInput: required<HTMLInputElement>("#provider-collateral-count"),
    scanPlatformAddressesInput: required<HTMLInputElement>("#scan-platform-addresses"),
    platformCountInput: required<HTMLInputElement>("#platform-address-count"),
    scanPlatformIdentitiesInput: required<HTMLInputElement>("#scan-platform-identities"),
    identityStartInput: required<HTMLInputElement>("#identity-start-index"),
    identityGapInput: required<HTMLInputElement>("#identity-gap-limit"),
    identityLimitInput: required<HTMLInputElement>("#identity-scan-limit"),
    requestConcurrencyInput: required<HTMLSelectElement>("#request-concurrency"),
    includeUsedZeroInput: required<HTMLInputElement>("#include-used-zero-balance"),
    scanShieldedInput: required<HTMLInputElement>("#scan-shielded"),
  };
}

type CoverageFields = ReturnType<typeof coverageFields>;

/** The Scan coverage controls and what they say of a seed scan. */
export class ScanCoverageControls {
  /** The controls, which the page's estimate and snapshot read. */
  readonly fields: CoverageFields;
  readonly #componentSettings: Record<DashComponent, HTMLElement[]>;

  constructor(document: Document, required: RequiredElement) {
    this.fields = coverageFields(document, required);
    SCANNER_NETWORK_CONCURRENCY.populate(this.fields.requestConcurrencyInput);
    this.#componentSettings = {
      core: componentElements(document, "core"),
      legacyCore: componentElements(document, "legacy-core"),
      coinjoin: componentElements(document, "coinjoin"),
      identityFunding: componentElements(document, "identity-funding"),
      providerCollateral: componentElements(document, "provider-collateral"),
      platform: componentElements(document, "platform"),
      identity: componentElements(document, "identity"),
    };
  }

  /** The controls whose changes change the scan estimate, in the page's order. */
  get estimateInputs(): HTMLElement[] {
    const fields = this.fields;
    return [
      fields.scanCoreInput,
      fields.coreReceiveInput,
      fields.coreChangeInput,
      fields.scanLegacyCoreInput,
      fields.legacyCoreCountInput,
      fields.scanCoinJoinInput,
      fields.coinJoinExternalCountInput,
      fields.coinJoinInternalCountInput,
      fields.scanIdentityFundingInput,
      fields.identityFundingCountInput,
      fields.scanProviderCollateralInput,
      fields.providerCollateralCountInput,
      fields.scanPlatformAddressesInput,
      fields.platformCountInput,
      fields.scanPlatformIdentitiesInput,
      fields.identityStartInput,
      fields.identityGapInput,
      fields.identityLimitInput,
      fields.requestConcurrencyInput,
      fields.includeUsedZeroInput,
      fields.scanShieldedInput,
    ];
  }

  /**
   * The coverage settings of a seed scan as typed, which its estimate and its scan parse alike:
   * Dash's components only where Dash is scanned (`dashSelected`), and none of a minimum whose
   * field the chosen scan's form hides.
   */
  settings(dashSelected: boolean): CoverageInputs {
    const fields = this.fields;
    const core = dashSelected ? fields.scanCoreInput.checked : true;
    const identities = dashSelected && fields.scanPlatformIdentitiesInput.checked;
    return {
      scanCore: core,
      coreReceiveCount: shownMinimum(fields.coreReceiveInput),
      coreChangeCount: shownMinimum(fields.coreChangeInput),
      scanLegacyCore: dashSelected && core && fields.scanLegacyCoreInput.checked,
      legacyCoreCount: fields.legacyCoreCountInput.value,
      scanCoinJoin: dashSelected && core && fields.scanCoinJoinInput.checked,
      coinJoinExternalCount: fields.coinJoinExternalCountInput.value,
      coinJoinInternalCount: fields.coinJoinInternalCountInput.value,
      scanIdentityFunding: identities && fields.scanIdentityFundingInput.checked,
      identityFundingCount: fields.identityFundingCountInput.value,
      scanProviderCollateral: dashSelected && core && fields.scanProviderCollateralInput.checked,
      providerCollateralCount: fields.providerCollateralCountInput.value,
      scanPlatformAddresses: dashSelected && fields.scanPlatformAddressesInput.checked,
      platformAddressCount: fields.platformCountInput.value,
      scanPlatformIdentities: identities,
      identityStartIndex: fields.identityStartInput.value,
      identityGapLimit: fields.identityGapInput.value,
      identityScanLimit: fields.identityLimitInput.value,
      includeUsedZeroBalance: fields.includeUsedZeroInput.checked,
      scanShieldedPool: dashSelected && fields.scanShieldedInput.checked,
    };
  }

  /** Hides every Dash component's settings: a coin with a standard scan form has none. */
  hideComponents(): void {
    for (const elements of Object.values(this.#componentSettings)) {
      for (const element of elements) element.hidden = true;
    }
  }

  /** Shows the settings of each Dash component that is ticked, with what it depends on. */
  showComponents(): void {
    const {
      scanCoreInput,
      scanLegacyCoreInput,
      scanCoinJoinInput,
      scanPlatformIdentitiesInput,
      scanIdentityFundingInput,
      scanProviderCollateralInput,
      scanPlatformAddressesInput,
    } = this.fields;
    for (const [component, enabled] of [
      ["core", scanCoreInput.checked],
      ["legacyCore", scanCoreInput.checked && scanLegacyCoreInput.checked],
      ["coinjoin", scanCoreInput.checked && scanCoinJoinInput.checked],
      ["identityFunding", scanPlatformIdentitiesInput.checked && scanIdentityFundingInput.checked],
      ["providerCollateral", scanCoreInput.checked && scanProviderCollateralInput.checked],
      ["platform", scanPlatformAddressesInput.checked],
      ["identity", scanPlatformIdentitiesInput.checked],
    ] as const) {
      for (const element of this.#componentSettings[component]) element.hidden = !enabled;
    }
  }

  /** Shows the request concurrency and the zero-balance history, which every scan offers. */
  offerSharedSettings(): void {
    const { requestConcurrencyInput, includeUsedZeroInput } = this.fields;
    requestConcurrencyInput.disabled = false;
    defined(requestConcurrencyInput.parentElement).hidden = false;
    includeUsedZeroInput.disabled = false;
    defined(includeUsedZeroInput.parentElement).hidden = false;
  }
}
