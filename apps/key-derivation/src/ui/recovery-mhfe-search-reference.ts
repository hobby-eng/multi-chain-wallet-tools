// The wallet a search for missing words compares with: an address or a master key fingerprint, as
// the person's answer chose it, each refused in the other's form; or, where no answer chose one, as
// `mhfe` reads it (WalletReference::read_address_or_fingerprint in src/bin/mhfe/check.rs), eight
// hex digits a master key fingerprint and anything else an address. An address's coin is read from
// it unless one is chosen;
// for two missing words in the container's own wallet, how many addresses of its first account are
// searched, which the package takes as `scanGap` (mhfe's --scan-gap, src/bin/mhfe/container_search.rs). The
// scope of an address search is stated before any work starts (MhfeWallet.describeAddress with the
// same gap or exact path); a path or gap the library does not take is refused there with its message,
// and an address MHFE does not compare in plain words (MhfeAddressRefusal).
import type { MhfeAddressRefusal } from "./recovery-mhfe-address-refusal.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import {
  AddressCoinChoice,
  AddressPathChoice,
  type WalletReference,
} from "./recovery-mhfe-reference.js";
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { IntegerInput } from "@ckd/core/validation.js";
import { describe } from "./recovery-mhfe-status.js";
import { required } from "./recovery-workspace-shared.js";

/** Eight hex digits: no address of any coin has that form alone. */
const FINGERPRINT = /^[0-9a-f]{8}$/iu;

/** The form of a reference that an answer asks for. */
export type ReferenceForm = "address" | "fingerprint";
/** Whose wallet the reference is of: the container's own, the original seed phrase's, or a wallet. */
export type ReferenceWallet = "container" | "original" | "any";

/** The sentence on the master key fingerprint that serves every coin, by whose wallet it is. */
const FINGERPRINT_SERVES = {
  container:
    "The master key fingerprint of the container's own wallet works for any coin: eight hex digits, shown on the container's card when it was made.",
  original: "The master key fingerprint of your wallet works for any coin.",
  any: "The wallet's master key fingerprint works for any coin.",
} as const satisfies Record<ReferenceWallet, string>;

/**
 * The field's label and placeholder for each wallet and form an answer chose. The container's own
 * wallet is the container phrase's, read as a BIP39 phrase, which a person easily takes for the
 * wallet they encrypted: its label names it, and its placeholder says where its reference is found.
 */
const LABELS = {
  container: {
    address: {
      label: "Address of the container phrase's own wallet",
      placeholder: "One you derived from the container phrase earlier",
    },
    fingerprint: {
      label: "Master key fingerprint of the container phrase's own wallet (eight hex digits)",
      placeholder: "From the container's card; it goes with no passphrase",
    },
  },
  original: {
    address: { label: "Address of your wallet (original seed phrase)", placeholder: "" },
    fingerprint: {
      label: "Master key fingerprint of your wallet (eight hex digits)",
      placeholder: "",
    },
  },
  any: {
    address: { label: "Address", placeholder: "" },
    fingerprint: { label: "Master key fingerprint (eight hex digits)", placeholder: "" },
  },
} as const satisfies Record<
  ReferenceWallet,
  Record<ReferenceForm, { label: string; placeholder: string }>
>;

/** The refusals of the field for each form. */
const FORMS = {
  address: {
    empty: "Type an address of the wallet.",
    wrong:
      "This is a master key fingerprint, not an address: type an address, or choose the fingerprint answer.",
  },
  fingerprint: {
    empty: "Type the master key fingerprint of the wallet.",
    wrong: "Type the master key fingerprint as eight hex digits, 0 to 9 and a to f.",
  },
} as const satisfies Record<ReferenceForm, { empty: string; wrong: string }>;
/**
 * The addresses of each chain searched for two missing words until the person types another number:
 * wider than a wallet's usual gap of 20 (parameters().decoyScanGap, which mhfe searches by
 * default), so that a wallet used a little past that gap is found too.
 */
const DEFAULT_SCAN_GAP = 50;
/**
 * The most addresses of each chain a scan gap may have: mhfe's SearchLimits::MOST (src/wallet.rs),
 * BIP32's 2^31 ordinary indexes. The package does not state it in its parameters.
 */
const MOST_SCAN_GAP = MAX_BIP32_INDEX + 1;
/** The refusal of a number of addresses that mhfe does not take. */
const SCAN_GAP_RANGE = `Type a whole number of addresses from 1 to ${MOST_SCAN_GAP.toLocaleString("en-US")}.`;
/** Pause after the last change before the address search is described. */
const DESCRIBE_DELAY_MS = 400;

export class SearchReference {
  readonly #field: HTMLElement;
  /** The field's label, worded for the form an answer chose; absent where none is chosen. */
  readonly #label: HTMLElement | null;
  readonly #input: HTMLInputElement;
  readonly #coinField: HTMLElement;
  readonly #coin: AddressCoinChoice;
  readonly #path: AddressPathChoice;
  readonly #search: HTMLElement;
  readonly #refusal: MhfeAddressRefusal;
  /**
   * The number of addresses of the first account searched, with its cell, absent where the block
   * asks none.
   */
  readonly #gap: { readonly field: HTMLElement; readonly input: HTMLInputElement } | undefined;
  /** Whether an address takes a scan gap: two missing words in the container's own wallet. */
  #gapAsked = false;
  /** The form an answer chose; undefined to read it from what is typed. */
  #form: ReferenceForm | undefined;
  #wallet: ReferenceWallet = "any";
  #timer: ReturnType<typeof setTimeout> | undefined;
  #revision = 0;

  /**
   * `prefix` names the fields, as in `#mhfe-decrypt-missing-reference`; `refusal` says MHFE's
   * refusal of an address in plain words.
   */
  constructor(engine: MhfeEngine, prefix: string, refusal: MhfeAddressRefusal) {
    this.#refusal = refusal;
    this.#field = required<HTMLElement>(`#${prefix}-reference-field`);
    this.#label = document.querySelector<HTMLElement>(`#${prefix}-reference-label`);
    this.#input = required<HTMLInputElement>(`#${prefix}-reference`);
    this.#coinField = required<HTMLElement>(`#${prefix}-coin-field`);
    const coin = required<HTMLSelectElement>(`#${prefix}-coin`);
    this.#coin = new AddressCoinChoice(engine, coin, required<HTMLElement>(`#${prefix}-coin-note`));
    this.#path = new AddressPathChoice(prefix, required<HTMLElement>(`#${prefix}-path-field`));
    this.#path.show(false);
    this.#search = required<HTMLElement>(`#${prefix}-search`);
    const gapField = document.querySelector<HTMLElement>(`#${prefix}-gap-field`);
    this.#gap =
      gapField === null
        ? undefined
        : { field: gapField, input: required<HTMLInputElement>(`#${prefix}-gap`) };
    // Also the markup's default, to which Clear puts it back (field-defaults.ts).
    if (this.#gap !== undefined)
      this.#gap.input.value = this.#gap.input.defaultValue = String(DEFAULT_SCAN_GAP);
    // A text field's change on leaving it repeats its last input: followed, it would empty the
    // search line under the person's pointer on the way to Search, and move the button away.
    for (const field of [this.#input, this.#gap?.input])
      field?.addEventListener("input", () => this.#sync());
    for (const event of ["input", "change"]) coin.addEventListener(event, () => this.#sync());
    this.#path.onChange(() => this.#sync());
  }

  /**
   * Shows the field for a wallet, `wallet`, of which a refusal names the fingerprint. `gapAsked`
   * asks how many addresses are searched, for two missing words, where the block has that
   * question. `form` takes only an address or only a fingerprint, with the field's label worded for
   * it; without one, the form is read from what is typed.
   */
  show({
    gapAsked = false,
    form,
    wallet = "any",
  }: { gapAsked?: boolean; form?: ReferenceForm; wallet?: ReferenceWallet } = {}): void {
    this.#gapAsked = gapAsked;
    this.#form = form;
    this.#wallet = wallet;
    if (form !== undefined && this.#label !== null) {
      const { label, placeholder } = LABELS[wallet][form];
      this.#label.textContent = label;
      this.#input.placeholder = placeholder;
    }
    this.#field.hidden = false;
    this.#sync();
  }

  hide(): void {
    this.#revision += 1;
    clearTimeout(this.#timer);
    this.#field.hidden = true;
    this.#path.show(false);
    this.#search.textContent = "";
  }

  /** Empties the field, for another search, and gives the number of addresses its default. */
  reset(): void {
    this.#input.value = "";
    if (this.#gap !== undefined) this.#gap.input.value = String(DEFAULT_SCAN_GAP);
    this.#path.reset();
    this.#sync();
  }

  /** Whether the field takes an address: as the answer chose, or as typed where none chose. */
  get isAddress(): boolean {
    if (this.#form !== undefined) return this.#form === "address";
    const typed = this.#input.value.trim();
    return typed !== "" && !FINGERPRINT.test(typed);
  }

  /**
   * The address with its coin, or the fingerprint. Throws while nothing is typed, and for a text
   * in the other form than the answer chose, naming the form it takes.
   */
  reference(): WalletReference {
    const typed = this.#input.value.trim();
    const form = this.#form;
    if (typed === "")
      throw new Error(
        form === undefined
          ? "Type an address or a master key fingerprint of the wallet."
          : FORMS[form].empty,
      );
    const fingerprint = FINGERPRINT.test(typed);
    if (form !== undefined && fingerprint !== (form === "fingerprint"))
      throw new Error(FORMS[form].wrong);
    if (fingerprint) return { fingerprint: typed.toLowerCase() };
    if (this.#coin.value === "") throw new Error("Choose the coin of the address.");
    return { address: typed, ...this.#coin.option(), ...this.#path.options() };
  }

  /**
   * `cause` in plain words where it is MHFE's refusal of the address typed (MhfeAddressRefusal), and
   * `cause` itself otherwise.
   */
  explain(cause: unknown): Promise<unknown> {
    return this.#refusal.explain(cause, this.#input.value, FINGERPRINT_SERVES[this.#wallet]);
  }

  /** What was compared, for the list of a check's matches: "address …" or "master key fingerprint …". */
  shown(): string {
    const typed = this.#input.value.trim();
    return this.isAddress ? `address ${typed}` : `master key fingerprint ${typed.toLowerCase()}`;
  }

  /**
   * The scan gap of an address of the container's own wallet with two missing words: the number
   * of addresses typed, DEFAULT_SCAN_GAP until another is. Undefined where none is asked (a
   * fingerprint, an exact path or one missing word), where the package's default applies. Refuses
   * a number that is not whole or outside mhfe's range, naming the range.
   */
  scanGap(): number | undefined {
    if (!this.#gapAsked || !this.isAddress || this.#path.chosen || this.#gap === undefined)
      return undefined;
    const { input } = this.#gap;
    const gap = IntegerInput.wholeNumber(input.value);
    if (input.validity.badInput || !Number.isSafeInteger(gap)) throw new Error(SCAN_GAP_RANGE);
    if (gap < 1 || gap > MOST_SCAN_GAP) throw new Error(SCAN_GAP_RANGE);
    return gap;
  }

  #sync(): void {
    const revision = ++this.#revision;
    const address = this.isAddress;
    this.#coinField.hidden = !address;
    this.#path.show(address && !this.#field.hidden);
    if (this.#gap !== undefined)
      this.#gap.field.hidden = !(this.#gapAsked && address && !this.#path.chosen);
    // Until the list is loaded no coin is chosen; a load that failed is tried at the next change.
    if (address && this.#coin.value === "") void this.#loadCoins();
    clearTimeout(this.#timer);
    this.#search.textContent = "";
    this.#timer = setTimeout(() => void this.#describe(revision), DESCRIBE_DELAY_MS);
  }

  async #loadCoins(): Promise<void> {
    try {
      await this.#coin.load();
      this.#sync();
    } catch (cause) {
      this.#search.textContent = describe(cause, "The coins could not be loaded.");
    }
  }

  /** The standard address scope or only one exact path, before work; nothing for a fingerprint. */
  async #describe(revision: number): Promise<void> {
    if (revision !== this.#revision || this.#field.hidden) return;
    if (!this.isAddress || this.#input.value.trim() === "" || this.#coin.value === "") {
      this.#search.textContent = "";
      return;
    }
    await this.#coin.describe(
      () => {
        const gap = this.scanGap();
        const { address, coin, path } = this.reference();
        if (address === undefined) return undefined;
        return {
          address,
          ...(coin === undefined ? {} : { coin }),
          ...(path === undefined ? {} : { path }),
          // 0 asks for the usual search.
          scanGap: gap ?? 0,
        };
      },
      (text) => {
        if (revision === this.#revision) this.#search.textContent = text;
      },
      (cause) => this.explain(cause),
    );
  }
}
