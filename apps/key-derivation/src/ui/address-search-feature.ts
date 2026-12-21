// The search for one known address on the main page: it derives the rows of the selected coin and
// derivation type, with the account and branches of the main derivation, over a range of indexes,
// in the derivation worker, and says where the address is or that the range does not hold it.
// Which types can be searched is the library's rule (addressSearchRefusal); which branches are
// searched is the main derivation's own plan (DerivationRequest); the typed address is read as the
// build's Wallet Matcher reads it (searchedAddress).
import { DerivationRequest } from "@ckd/coins/derivation-request.js";
import type { ResultBranchPlan } from "@ckd/coins/derivation-branches.js";
import type { CoinAdapter } from "@ckd/coins/registry.js";
import { MAX_BATCH_SIZE } from "@ckd/core/bip32-limits.js";
import { IntegerInput } from "@ckd/core/validation.js";
import {
  addressSearchRefusal,
  searchedAddress,
  type AddressSearchResult,
} from "@ckd/recovery/address-search.js";
import type { WalletMatcherTargetDetector } from "@ckd/recovery/matcher-types.js";
import {
  LocalSearchAdmission,
  LocalSearchAdmissionError,
} from "@ckd/recovery/local-search-admission.js";
import type {
  DerivationControls,
  DerivationControlValues,
  DerivationFeatureTab,
} from "./inputs.js";
import { requireQueryElement } from "@ckd/ui/dom.js";
import type { KeyDerivationView } from "./view.js";
import type { DerivationWorkerClient } from "../workers/derive-client.js";
import { DerivationCancelledError } from "../workers/derive-client.js";
import { DerivationErrorText } from "./derivation-error-text.js";

/** The rows one worker request derives, in the adapter's batches: progress shows after each. */
const BATCHES_PER_REQUEST = 4;

/** Native page/worker edges of the known-address search. */
export interface AddressSearchRunner {
  createViewElements(document: Document): AddressSearchViewElements;
  start(params: {
    adapter: CoinAdapter;
    featureTab: DerivationFeatureTab;
    controls: DerivationControls;
    fields: AddressSearchViewElements;
    mnemonic: HTMLTextAreaElement;
    passphrase: HTMLInputElement;
    view: KeyDerivationView;
    readControls(adapter: CoinAdapter, controls: DerivationControls): DerivationControlValues;
    /** The seed of the phrase for `adapter`, from its own seed source, such as TON's or Cardano's. */
    seedOf(mnemonic: string, passphrase: string): Uint8Array;
    createWorker(): DerivationWorkerClient;
  }): void;
  invalidate(): void;
}

/** Native controls for the expected address and its bounded index range. */
export interface AddressSearchViewElements {
  panel: HTMLElement;
  button: HTMLButtonElement;
  expectedAddress: HTMLInputElement;
  searchStart: HTMLInputElement;
  searchCount: HTMLInputElement;
  /** Says why the selected derivation type cannot be searched; hidden when it can. */
  unavailable: HTMLElement;
  result: HTMLElement;
}

type SearchParameters = Parameters<AddressSearchRunner["start"]>[0];
interface AddressSearchOperation {
  readonly revision: number;
  readonly abort: AbortController;
  readonly view: KeyDerivationView;
  worker: DerivationWorkerClient | null;
  seed: Uint8Array | null;
}

/** The words of a branch in the result line, as the result tabs name it. */
const BRANCH_NAMES: Readonly<Record<ResultBranchPlan["kind"], string>> = {
  receive: "receive",
  change: "change",
  "coinjoin-external": "CoinJoin external",
  "coinjoin-internal": "CoinJoin internal",
};

/** A search the page refuses before any seed is made; its text never repeats typed text. */
export class AddressSearchInputError extends Error {
  readonly code: "address-search.empty" | "address-search.type";
  constructor(code: AddressSearchInputError["code"], message: string) {
    super(message);
    this.name = "AddressSearchInputError";
    this.code = code;
  }
}

/** The address typed, refused when empty. */
function expectedAddress(fields: AddressSearchViewElements): string {
  const address = fields.expectedAddress.value.trim();
  if (address.length === 0)
    throw new AddressSearchInputError("address-search.empty", "Enter the address to look for.");
  return address;
}

/**
 * The key that holds a found address: its full path, after its role where the address is one of
 * the keys of an index, such as "Owner key at m/9'/5'/3'/2'/0".
 */
function foundKey({ path, role }: AddressSearchResult): string {
  return role === undefined ? path : `${role} at ${path}`;
}

/** Owns the active search, mutable seed, queued jobs and revocable page publication together. */
export class AddressSearch implements AddressSearchRunner, Disposable {
  readonly #detect: WalletMatcherTargetDetector;
  #revision = 0;
  #active: AddressSearchOperation | null = null;
  #lastView: KeyDerivationView | null = null;
  #pageBound = false;

  /** `detect` reads a typed address as the build's Wallet Matcher does, with the build's coins. */
  constructor(detect: WalletMatcherTargetDetector) {
    this.#detect = detect;
  }

  #bindPage(document: Document): void {
    if (this.#pageBound || document.defaultView === undefined || document.defaultView === null)
      return;
    document.defaultView.addEventListener("pagehide", this.invalidate);
    this.#pageBound = true;
  }

  /** Reads only native controls; a missing template element is a host setup error. */
  createViewElements(document: Document): AddressSearchViewElements {
    this.#bindPage(document);
    const required = <T extends Element>(selector: string): T =>
      requireQueryElement<T>(document, selector);
    return {
      panel: required<HTMLElement>("#address-search"),
      button: required<HTMLButtonElement>("#search-address"),
      expectedAddress: required<HTMLInputElement>("#expected-address"),
      searchStart: required<HTMLInputElement>("#search-start"),
      searchCount: required<HTMLInputElement>("#search-count"),
      unavailable: required<HTMLElement>("#address-search-unavailable"),
      result: required<HTMLElement>("#search-result"),
    };
  }

  #release(search: AddressSearchOperation, report: boolean): void {
    const worker = search.worker;
    search.worker = null;
    search.seed?.fill(0);
    search.seed = null;
    try {
      search.abort.abort();
    } finally {
      try {
        worker?.terminate(new DerivationCancelledError("Address-search worker released."));
      } catch {
        if (report)
          queueMicrotask(() => search.view.showError(DerivationErrorText.CLEANUP_FAILURE));
      }
    }
  }

  /** Replaces an older search and admits its public range before obtaining any seed bytes. */
  start = (params: SearchParameters): void => {
    this.invalidate();
    this.#bindPage(params.view.document);
    this.#lastView = params.view;
    const search: AddressSearchOperation = {
      revision: ++this.#revision,
      view: params.view,
      worker: null,
      seed: null,
      abort: new AbortController(),
    };
    this.#active = search;
    void this.#run(params, search);
  };

  async #run(params: SearchParameters, search: AddressSearchOperation): Promise<void> {
    const { view, adapter, fields } = params;
    view.clearMessages();
    view.setSearchRunning(true);
    try {
      const refusal = addressSearchRefusal(adapter);
      if (refusal !== undefined) throw new AddressSearchInputError("address-search.type", refusal);
      const values = params.readControls(adapter, params.controls);
      // The one reading of a typed whole number: an empty field or a fraction that a double would
      // round, such as "1.0000000000000000001", is NaN, which the admission refuses.
      const start = IntegerInput.wholeNumber(fields.searchStart.value);
      const count = IntegerInput.wholeNumber(fields.searchCount.value);
      LocalSearchAdmission.range(start, count, adapter.limits?.startMax);
      const address = searchedAddress(
        this.#detect,
        expectedAddress(fields),
        values.network,
        adapter,
      );
      const plans = new DerivationRequest(adapter, values, params.featureTab).branches;
      search.seed = params.seedOf(params.mnemonic.value, params.passphrase.value);
      search.worker = params.createWorker();
      const found = await this.#search(params, search, values, plans, address, start, count);
      if (search.revision !== this.#revision) return;
      const range = `indexes ${start.toLocaleString()}…${(start + count - 1).toLocaleString()}`;
      const branches = plans.map(({ kind }) => BRANCH_NAMES[kind]).join(" and ");
      view.showSearchResult(
        found === null
          ? `Not found in ${range} of the ${branches} addresses. Check the derivation type, account and passphrase, or widen the range.`
          : `Found at index ${found.match.index.toLocaleString()} of the ${BRANCH_NAMES[found.kind]} addresses: ${foundKey(found.match)}.`,
        found !== null,
      );
    } catch (cause) {
      if (search.revision !== this.#revision) return;
      view.showError(
        cause instanceof LocalSearchAdmissionError || cause instanceof AddressSearchInputError
          ? cause.message
          : "Address search failed.",
      );
    } finally {
      this.#release(search, search.revision === this.#revision);
      if (this.#active === search) {
        this.#active = null;
        view.setSearchRunning(false);
      }
    }
  }

  /** Each branch in turn, a few batches per worker request, with the progress after each. */
  async #search(
    params: SearchParameters,
    search: AddressSearchOperation,
    values: DerivationControlValues,
    plans: readonly ResultBranchPlan[],
    address: string,
    start: number,
    count: number,
  ): Promise<{ kind: ResultBranchPlan["kind"]; match: AddressSearchResult } | null> {
    const step = (params.adapter.batchSize ?? MAX_BATCH_SIZE) * BATCHES_PER_REQUEST;
    const total = count * plans.length;
    let searched = 0;
    for (const plan of plans) {
      for (let offset = 0; offset < count; offset += step) {
        const { seed, worker } = search;
        if (search.revision !== this.#revision || seed === null || worker === null) return null;
        const size = Math.min(step, count - offset);
        const [match] = await worker.searchMany(
          plan.workerAdapterId ?? params.adapter.id,
          {
            seed,
            network: values.network,
            account: values.account,
            branch: plan.branch,
            ...(values.text === undefined ? {} : { text: values.text }),
          },
          // A payment address by the coin's own comparison, and any other address the type names
          // (CoinAdapter.fieldRoles), such as a masternode's owner and voting addresses.
          [
            { id: "payment", address },
            { id: "named", address, fieldKeys: params.adapter.fieldRoles.addresses },
          ],
          start + offset,
          size,
        );
        if (match !== undefined) return { kind: plan.kind, match };
        searched += size;
        if (search.revision === this.#revision)
          params.view.showSearchResult(
            `Searching: ${searched.toLocaleString()} of ${total.toLocaleString()} addresses checked…`,
            false,
          );
      }
    }
    return null;
  }

  /** Stops queued and native work; every old reply is stale even if its worker ignores termination. */
  invalidate = (): void => {
    this.#revision += 1;
    const search = this.#active;
    this.#active = null;
    try {
      if (search !== null) this.#release(search, true);
    } finally {
      if (search !== null) search.view.setSearchRunning(false);
      this.#lastView?.hideSearchResult();
    }
  };
  /** Ends the current search's seed and native lifetime. */
  wipe(): void {
    this.invalidate();
  }
  /** Releases the operation when its host ends. */
  [Symbol.dispose](): void {
    this.wipe();
  }
}
