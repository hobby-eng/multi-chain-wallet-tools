// The Wallet Matcher's search in the MHFE panel's Check and Change password. MHFE compares the
// addresses of its own coins inside its WebAssembly, and the phrase never leaves it. For an address
// of any other coin of the Matcher's list, MHFE recovers the phrase and this page searches the
// address as the Matcher does (PhraseAddressSearch), in a derivation worker of its own, in MHFE's
// range. The phrase is never shown: the search keeps it as wipeable code units and wipes them and
// every seed when it ends, and Cancel ends the worker at once. Composed only in builds with the
// Wallet Matcher (recovery-mhfe-matcher-route-selection.ts).
import { WalletMatcherPlan, type MatcherServices } from "@ckd/recovery/matcher-plan.js";
import { MatcherScope } from "@ckd/recovery/matcher-scope.js";
import {
  PhraseAddressSearch,
  type PhraseSearchOutcome,
} from "@ckd/recovery/phrase-address-search.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import { DerivationWorkerClient } from "../workers/derive-client.js";
import { matcherCoinOptions } from "./matcher-coin-options.js";
import type { RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/**
 * Which coin of the Wallet Matcher's list reads an address: one, with its id and its name as the
 * Coin menu has them; several, which only a chosen coin tells apart; or none.
 */
export type MatcherCoinReading =
  | { readonly kind: "coin"; readonly id: string; readonly coin: string }
  | { readonly kind: "several" }
  | { readonly kind: "none" };

/** The services of the Matcher's search that the route uses. */
export type MatcherRouteContext = Pick<
  RecoveryFeatureContext,
  "registry" | "detectTargets" | "mnemonicToSeed" | "phraseSeedReaders"
>;

export class MhfeMatcherRoute {
  readonly #services: MatcherServices;
  /** The worker of the search that runs, which cancel() ends. */
  #worker: DerivationWorkerClient | undefined;

  /** Keeps only the Matcher's services of `context`. */
  constructor(context: MatcherRouteContext) {
    const { registry, detectTargets, mnemonicToSeed, phraseSeedReaders } = context;
    this.#services = {
      registry,
      detectTargets,
      mnemonicToSeed,
      ...(phraseSeedReaders === undefined ? {} : { phraseSeedReaders }),
    };
  }

  /** The coins of the Wallet Matcher's list, in the Coin menu's order. */
  coinOptions(owner: Document): HTMLOptionElement[] {
    return matcherCoinOptions(owner, this.#services.registry.COIN_FAMILIES);
  }

  /**
   * Admits `address` as an address of `coin`, an id of the Coin menu, or with `coin` undefined of
   * the one coin that reads it; refuses it before any work (PhraseAddressSearch).
   */
  admit(address: string, coin: string | undefined): PhraseAddressSearch {
    return new PhraseAddressSearch(this.#services, address, coin);
  }

  /** Which coin of the Matcher's list reads `address`, by the Matcher's target detection. */
  coinOf(address: string): MatcherCoinReading {
    try {
      const { coinId, coin } = this.admit(address, undefined);
      return { kind: "coin", id: coinId, coin };
    } catch (cause) {
      if (MatcherScope.refusedAsSeveral(cause)) return { kind: "several" };
      if (PhraseAddressSearch.refused(cause)) return { kind: "none" };
      throw cause;
    }
  }

  /**
   * Searches `search`'s address for the recovered `phrase` with its BIP39 `passphrase`, in a worker
   * that ends with the search; `progress` receives each status line. A search that `current()`
   * stopped answers "stopped"; one that cancel() ended rejects.
   */
  async search(
    search: PhraseAddressSearch,
    phrase: string,
    passphrase: string,
    current: () => boolean,
    progress: (line: string) => void,
  ): Promise<PhraseSearchOutcome> {
    const worker = new DerivationWorkerClient();
    this.#worker = worker;
    try {
      return await search.search(
        phrase,
        passphrase,
        worker,
        current,
        (report) => progress(WalletMatcherPlan.progressText(report)),
        () => BrowserTurn.yield(),
      );
    } finally {
      worker.terminate();
      if (this.#worker === worker) this.#worker = undefined;
    }
  }

  /** Ends the running search's worker: its request fails, and the search wipes what it holds. */
  cancel(): void {
    this.#worker?.terminate();
  }
}
