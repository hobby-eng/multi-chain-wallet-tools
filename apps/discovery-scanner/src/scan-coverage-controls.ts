// The Scan coverage controls of the Discovery Scanner page: Dash's components with their minimums,
// the request concurrency, the zero-balance history and the Orchard pool. They say which provider
// lookups a seed scan needs and what the Dash estimate counts.
import { defined } from "@ckd/core/defined.js";
import { SCANNER_NETWORK_CONCURRENCY } from "./concurrency-parameters.js";
import { dashScanEstimate, type SeedLookupSettings } from "./scan-estimate.js";
import type { RequiredElement } from "./scanner-fields.js";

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
   * The settings that decide how many provider lookups a seed scan needs, which its snapshot
   * carries too; Dash's components count only where Dash is scanned (`dashSelected`).
   */
  lookupSettings(dashSelected: boolean): SeedLookupSettings {
    const {
      requestConcurrencyInput,
      scanCoreInput,
      coreReceiveInput,
      coreChangeInput,
      scanLegacyCoreInput,
      legacyCoreCountInput,
      scanCoinJoinInput,
      coinJoinExternalCountInput,
      coinJoinInternalCountInput,
      scanPlatformIdentitiesInput,
      scanIdentityFundingInput,
      scanProviderCollateralInput,
      providerCollateralCountInput,
      scanPlatformAddressesInput,
      platformCountInput,
      identityLimitInput,
      includeUsedZeroInput,
      scanShieldedInput,
    } = this.fields;
    return {
      requestConcurrency: requestConcurrencyInput.value,
      scanCore: dashSelected ? scanCoreInput.checked : true,
      coreReceiveCount: coreReceiveInput.value,
      coreChangeCount: coreChangeInput.value,
      scanLegacyCore: dashSelected && scanCoreInput.checked && scanLegacyCoreInput.checked,
      legacyCoreCount: legacyCoreCountInput.value,
      scanCoinJoin: dashSelected && scanCoreInput.checked && scanCoinJoinInput.checked,
      coinJoinExternalCount: coinJoinExternalCountInput.value,
      coinJoinInternalCount: coinJoinInternalCountInput.value,
      scanIdentityFunding:
        dashSelected && scanPlatformIdentitiesInput.checked && scanIdentityFundingInput.checked,
      scanProviderCollateral:
        dashSelected && scanCoreInput.checked && scanProviderCollateralInput.checked,
      providerCollateralCount: providerCollateralCountInput.value,
      scanPlatformAddresses: dashSelected && scanPlatformAddressesInput.checked,
      platformAddressCount: platformCountInput.value,
      scanPlatformIdentities: dashSelected && scanPlatformIdentitiesInput.checked,
      identityScanLimit: identityLimitInput.value,
      includeUsedZeroBalance: includeUsedZeroInput.checked,
      scanShieldedPool: dashSelected && scanShieldedInput.checked,
    };
  }

  /** The Identity counts of a seed scan's snapshot. */
  identityCounts(): {
    identityFundingCount: string;
    identityStartIndex: string;
    identityGapLimit: string;
  } {
    const { identityFundingCountInput, identityStartInput, identityGapInput } = this.fields;
    return {
      identityFundingCount: identityFundingCountInput.value,
      identityStartIndex: identityStartInput.value,
      identityGapLimit: identityGapInput.value,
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

  /** The Dash scan's estimate, with the custom path ticked or not (`customPath`). */
  dashEstimate(customPath: boolean): string {
    const fields = this.fields;
    return dashScanEstimate({
      scanCore: fields.scanCoreInput.checked,
      receiveCount: fields.coreReceiveInput.value,
      changeCount: fields.coreChangeInput.value,
      customPath,
      scanLegacyCore: fields.scanLegacyCoreInput.checked,
      legacyCoreCount: fields.legacyCoreCountInput.value,
      scanCoinJoin: fields.scanCoinJoinInput.checked,
      coinJoinExternalCount: fields.coinJoinExternalCountInput.value,
      coinJoinInternalCount: fields.coinJoinInternalCountInput.value,
      scanIdentityFunding: fields.scanIdentityFundingInput.checked,
      scanProviderCollateral: fields.scanProviderCollateralInput.checked,
      providerCollateralCount: fields.providerCollateralCountInput.value,
      scanPlatformAddresses: fields.scanPlatformAddressesInput.checked,
      platformCount: fields.platformCountInput.value,
      scanPlatformIdentities: fields.scanPlatformIdentitiesInput.checked,
      identityLimit: fields.identityLimitInput.value,
      requestConcurrency: fields.requestConcurrencyInput.value,
      includeUsedZero: fields.includeUsedZeroInput.checked,
      scanShielded: fields.scanShieldedInput.checked,
    });
  }
}
