// The custom path controls of the Discovery Scanner page: the path template or a range of accounts,
// the parts of the path a person edits one by one, and its address format and count.
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { defined } from "@ckd/core/defined.js";
import type { DiscoveryFeatureRuntime } from "./feature-selection.js";
import type { RequiredElement } from "./scanner-fields.js";
import type { RecoveryCoinAdapter } from "./types.js";

/** What a coin offers for custom paths. */
type CustomPathSupport = NonNullable<RecoveryCoinAdapter["customPath"]>;

/** The custom path fields of a seed scan, as the view's snapshot carries them. */
export interface CustomPathInputs {
  scanCustomPath: boolean;
  customPathTemplate: string;
  scanCustomRange: boolean;
  customPathRangeEnd: string;
  customPathFormat: string;
  customPathCount: string;
}

/** The custom path controls' elements. */
function customPathFields(required: RequiredElement) {
  return {
    customPathOptions: required<HTMLElement>("#custom-path-options"),
    customPathField: required<HTMLElement>("#custom-path-field"),
    scanCustomPathInput: required<HTMLInputElement>("#scan-custom-path"),
    customPathTemplateInput: required<HTMLInputElement>("#custom-path-template"),
    customRangeInput: required<HTMLInputElement>("#custom-path-range"),
    customRangeEndInput: required<HTMLInputElement>("#custom-path-range-end"),
    customRangeFinish: required<HTMLElement>("#custom-range-finish"),
    customPathLabel: required<HTMLLabelElement>('label[for="custom-path-template"]'),
    customRangeSummary: required<HTMLElement>("#custom-range-summary"),
    pathParts: required<HTMLElement>("#custom-path-parts"),
    pathPurpose: required<HTMLOutputElement>("#custom-part-purpose"),
    pathCoin: required<HTMLOutputElement>("#custom-part-coin"),
    pathAccount: required<HTMLInputElement>("#custom-part-account"),
    pathEndAccount: required<HTMLInputElement>("#custom-part-finish-account"),
    pathBranch: required<HTMLInputElement>("#custom-part-branch"),
    customPathFormatInput: required<HTMLSelectElement>("#custom-path-format"),
    customPathCountInput: required<HTMLInputElement>("#custom-path-count"),
    customPathDescription: required<HTMLElement>("#custom-path-description"),
  };
}

type CustomPathFields = ReturnType<typeof customPathFields>;

/** The custom path controls, which show what the chosen coin offers and read what was typed. */
export class CustomPathControls {
  readonly #document: Document;
  readonly #required: RequiredElement;
  readonly #features: DiscoveryFeatureRuntime;
  readonly #fields: CustomPathFields;
  /** The defaults last written, which a new default replaces unless the person changed them. */
  #previousDefaultPath: string | undefined;
  #previousDefaultFinish: string | undefined;

  constructor(document: Document, required: RequiredElement, features: DiscoveryFeatureRuntime) {
    this.#document = document;
    this.#required = required;
    this.#features = features;
    this.#fields = customPathFields(required);
    this.#installPartEditors();
    this.#fields.customPathOptions.dataset.featureEnabled = String(features.customPaths);
  }

  /** The controls whose changes change the scan estimate, in the page's order. */
  get estimateInputs(): HTMLElement[] {
    const fields = this.#fields;
    return [
      fields.scanCustomPathInput,
      fields.customPathTemplateInput,
      fields.customRangeInput,
      fields.customRangeEndInput,
      fields.pathAccount,
      fields.pathEndAccount,
      fields.pathBranch,
      fields.customPathFormatInput,
      fields.customPathCountInput,
    ];
  }

  /** Whether the custom path is ticked. */
  get selected(): boolean {
    return this.#fields.scanCustomPathInput.checked;
  }

  /** Whether the range of accounts is ticked. */
  get rangeSelected(): boolean {
    return this.#fields.customRangeInput.checked;
  }

  /** What was typed; a scan across several coins (`candidateMode`) has no custom path. */
  read(candidateMode: boolean): CustomPathInputs {
    const fields = this.#fields;
    return {
      scanCustomPath: !candidateMode && fields.scanCustomPathInput.checked,
      customPathTemplate: fields.customPathTemplateInput.value,
      scanCustomRange: fields.customRangeInput.checked,
      customPathRangeEnd: fields.customRangeEndInput.value,
      customPathFormat: fields.customPathFormatInput.value,
      customPathCount: fields.customPathCountInput.value,
    };
  }

  /**
   * Shows the controls for `customPath`, the chosen coin's support, or hides them without one;
   * `network` is the network chosen, whose default path the template starts from.
   */
  present(customPath: CustomPathSupport | undefined, network: string): void {
    const {
      customPathOptions,
      customPathField,
      scanCustomPathInput,
      customPathTemplateInput,
      customRangeInput,
      customRangeEndInput,
      customRangeFinish,
      customPathLabel,
      customPathFormatInput,
      customPathCountInput,
    } = this.#fields;
    customPathOptions.hidden = customPath === undefined;
    customPathField.hidden = customPath === undefined || !scanCustomPathInput.checked;
    for (const input of [customPathTemplateInput, customPathFormatInput, customPathCountInput]) {
      input.disabled = customPath === undefined || !scanCustomPathInput.checked;
    }
    customRangeInput.disabled = customPath === undefined || !scanCustomPathInput.checked;
    customRangeFinish.hidden = !customRangeInput.checked;
    customRangeEndInput.disabled = customRangeInput.disabled || !customRangeInput.checked;
    customPathField.classList.toggle("range-active", customRangeInput.checked);
    customPathLabel.textContent = customRangeInput.checked ? "Start path" : "Custom path template";
    this.#required<HTMLLabelElement>('label[for="custom-part-account"]').textContent =
      customRangeInput.checked ? "Start account · hardened" : "Account · hardened";
    if (customPath !== undefined) this.#presentSupport(customPath, network);
  }

  /** The person's edits of the account and branch parts, written into the paths. */
  #installPartEditors(): void {
    const {
      customPathTemplateInput,
      customRangeEndInput,
      pathAccount,
      pathEndAccount,
      pathBranch,
    } = this.#fields;
    const features = this.#features;
    pathAccount.addEventListener("input", () => {
      if (features.editCustomPath === undefined) return;
      customPathTemplateInput.value = features.editCustomPath(
        customPathTemplateInput.value,
        "account",
        pathAccount.value,
      );
    });
    pathEndAccount.addEventListener("input", () => {
      if (features.editCustomPath === undefined) return;
      customRangeEndInput.value = features.editCustomPath(
        customRangeEndInput.value,
        "account",
        pathEndAccount.value,
      );
    });
    pathBranch.addEventListener("input", () => {
      if (features.editCustomPath === undefined) return;
      customPathTemplateInput.value = features.editCustomPath(
        customPathTemplateInput.value,
        "branch",
        pathBranch.value,
      );
      customRangeEndInput.value = features.editCustomPath(
        customRangeEndInput.value,
        "branch",
        pathBranch.value,
      );
    });
  }

  /** The defaults, the range's summary, the parts and the formats of a coin with custom paths. */
  #presentSupport(customPath: CustomPathSupport, network: string): void {
    const {
      customPathTemplateInput,
      customRangeInput,
      customRangeEndInput,
      customRangeSummary,
      customPathDescription,
      customPathFormatInput,
    } = this.#fields;
    const parseCustomRange = this.#features.parseCustomAccountRange;
    const describeSelectedCustomPath = this.#features.describeCustomPath;
    if (parseCustomRange === undefined || describeSelectedCustomPath === undefined) {
      throw new Error("Custom-path UI was enabled without its feature runtime.");
    }
    const defaultPath =
      customPath.defaultTemplate?.(network === "testnet" ? "testnet" : "mainnet") ??
      customPath.placeholder;
    if (
      this.#previousDefaultPath === undefined ||
      customPathTemplateInput.value === this.#previousDefaultPath
    )
      customPathTemplateInput.value = defaultPath;
    this.#previousDefaultPath = defaultPath;
    const parts = customPathTemplateInput.value.trim().split("/");
    const accountMatch = /^(0|[1-9][0-9]*)'$/u.exec(parts[3] ?? "");
    if (accountMatch !== null && Number(accountMatch[1]) < MAX_BIP32_INDEX)
      parts[3] = `${Number(accountMatch[1]) + 1}'`;
    const finish = parts.join("/");
    if (
      this.#previousDefaultFinish === undefined ||
      customRangeEndInput.value === this.#previousDefaultFinish
    )
      customRangeEndInput.value = finish;
    this.#previousDefaultFinish = finish;
    customRangeSummary.textContent = "";
    if (customRangeInput.checked) {
      try {
        const range = parseCustomRange(customPathTemplateInput.value, customRangeEndInput.value);
        customRangeSummary.textContent = `Custom accounts ${range.first}–${range.last} (inclusive) · ${range.last - range.first + 1} paths · address minimum + 20 per account, extended after activity. Standard scans run once using the Account setting above.`;
      } catch (cause) {
        customRangeSummary.textContent =
          cause instanceof Error ? cause.message : "Check the Start and Finish paths.";
      }
    }
    this.#presentParts(describeSelectedCustomPath);
    customPathDescription.textContent = customPath.description;
    customPathTemplateInput.placeholder = customPath.placeholder;
    const selectedFormat = customPathFormatInput.value;
    customPathFormatInput.replaceChildren(
      ...customPath.formats.map((format) => {
        const option = this.#document.createElement("option");
        option.value = format.id;
        option.textContent = format.label;
        return option;
      }),
    );
    customPathFormatInput.value = customPath.formats.some(({ id }) => id === selectedFormat)
      ? selectedFormat
      : (customPath.formats[0]?.id ?? "");
  }

  /** The parts of the start and finish paths, where a person is not editing them. */
  #presentParts(
    describeSelectedCustomPath: NonNullable<DiscoveryFeatureRuntime["describeCustomPath"]>,
  ): void {
    const {
      customPathTemplateInput,
      customRangeInput,
      customRangeEndInput,
      pathParts,
      pathPurpose,
      pathCoin,
      pathAccount,
      pathEndAccount,
      pathBranch,
    } = this.#fields;
    const document = this.#document;
    const description = describeSelectedCustomPath(customPathTemplateInput.value);
    pathParts.hidden = description === null;
    if (description !== null) {
      pathPurpose.value = `${description.purpose}'`;
      pathCoin.value = `${description.coin}'`;
      if (document.activeElement !== pathAccount) pathAccount.value = String(description.account);
      if (document.activeElement !== pathBranch) pathBranch.value = String(description.branch);
      const end = describeSelectedCustomPath(customRangeEndInput.value);
      if (document.activeElement !== pathEndAccount)
        pathEndAccount.value = end === null ? "" : String(end.account);
    }
    defined(pathEndAccount.parentElement).hidden = !customRangeInput.checked;
    for (const input of [pathAccount, pathBranch]) input.disabled = customRangeInput.disabled;
    pathEndAccount.disabled = customRangeEndInput.disabled;
  }
}
