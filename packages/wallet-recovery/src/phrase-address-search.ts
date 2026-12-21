// One recovered phrase compared with one address by the Wallet Matcher's search, for a host that
// holds a phrase only to compare it and never shows it: the MHFE panel's Check and Change password,
// for an address of a coin that MHFE does not compare itself. The address is admitted, with its
// coin and network, before any phrase exists, so that a refusal comes before the long recovery;
// only the costly checks of some addresses (a Zcash receiver's, WalletMatcherTarget.checkedBy)
// wait for the search, which makes them in the worker before any seed.
import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import type { NetworkName } from "@ckd/core/types.js";
import { MatcherScope } from "./matcher-scope.js";
import {
  WalletMatcherPlan,
  type MatcherProgress,
  type MatcherServices,
  type MatcherWorker,
} from "./matcher-plan.js";

/**
 * Where a phrase is searched: accounts 0 to 9 and the first 100 receiving and change addresses of
 * each, the range in which MHFE searches the coins it compares (mhfe docs/CLI.md, "Supported
 * wallet references"), so that every coin of a check is searched alike. A change of MHFE's range
 * comes here too.
 */
export const PHRASE_SEARCH_RANGE = Object.freeze({ accounts: 10, addresses: 100 });

/** The networks an address is read on, mainnet first: a test address reads on testnet only. */
const NETWORKS: readonly NetworkName[] = ["mainnet", "testnet"];

const ERRORS = new ErrorCatalog("wallet.phrase-search", {
  address: (coin: string) => `This page derives no ${coin} address of this form.`,
  unread: () => "No coin of this page reads this address.",
});

/** How a search ended: stopped, the address not found, or found at a path of a variant. */
export type PhraseSearchOutcome =
  | { readonly kind: "stopped" }
  | { readonly kind: "no match" }
  | { readonly kind: "matches"; readonly path: string; readonly variant: string };

/**
 * Searches the wallet of a phrase for one address of one coin, across that coin's variants, in the
 * browser. The constructor refuses an address no variant derives; search() ends stopped, without a
 * match, or with the path and variant that derive the address.
 */
export class PhraseAddressSearch {
  readonly #services: MatcherServices;
  readonly #address: string;
  readonly #coin: string;
  readonly #network: NetworkName;

  /**
   * Admits `address` as an address of the coin `coin` (a coin of the Coin menu, a stablecoin
   * included), or with `coin` undefined of the one coin that reads it. Refuses an address that no
   * variant of the coin derives, or that several coins read without a coin chosen.
   */
  constructor(services: MatcherServices, address: string, coin: string | undefined) {
    this.#services = services;
    this.#address = address.trim();
    const admitted = PhraseAddressSearch.#admit(services, this.#address, coin);
    this.#coin = admitted.coin;
    this.#network = admitted.network;
  }

  static #admit(
    services: MatcherServices,
    address: string,
    chosen: string | undefined,
  ): { coin: string; network: NetworkName } {
    const { registry, detectTargets } = services;
    for (const network of NETWORKS) {
      let coin: string;
      try {
        coin = chosen ?? MatcherScope.coinOf(address, network, detectTargets, registry);
        MatcherScope.targets(address, network, detectTargets, registry, coin, false);
      } catch (cause) {
        // Several coins read it: no other network changes that.
        if (MatcherScope.refusedAsSeveral(cause)) throw cause;
        continue;
      }
      return { coin, network };
    }
    if (chosen === undefined) throw ERRORS.create("unread", []);
    throw ERRORS.create("address", [registry.getCoinFamily(chosen).label]);
  }

  /** Whether `cause` is the constructor's refusal of an address that no coin, or not `coin`, reads. */
  static refused(cause: unknown): boolean {
    return ERRORS.matches(cause, ["address", "unread"]);
  }

  /** The coin searched, as the Coin menu's value names it, such as "solana". */
  get coinId(): string {
    return this.#coin;
  }

  /** The coin searched, as the Coin menu names it. */
  get coin(): string {
    return this.#services.registry.getCoinFamily(this.#coin).label;
  }

  /** What the search covers, said before any work: "Coin: Solana · Search: accounts 0 to 9, …". */
  describe(): string {
    const { accounts, addresses } = PHRASE_SEARCH_RANGE;
    return (
      `Coin: ${this.coin} · Search: accounts 0 to ${accounts - 1}, the first ${addresses} ` +
      "receiving and change addresses of each, by this page once the phrase is recovered"
    );
  }

  /**
   * Compares `phrase` with its BIP39 passphrase `passphrase` with the address, its variants and
   * the range PHRASE_SEARCH_RANGE, through `worker`. The whole range is searched, and the first
   * finding in the order of the variants, accounts and branches answers. The search keeps the
   * phrase as wipeable code units and wipes them and every seed when it ends: after the answer, on
   * `current()` turning false and on an error. A stopped search is its own outcome, never a miss.
   */
  async search(
    phrase: string,
    passphrase: string,
    worker: MatcherWorker,
    current: () => boolean,
    progress: (progress: MatcherProgress) => void,
    yieldTurn: () => Promise<void>,
  ): Promise<PhraseSearchOutcome> {
    const { accounts, addresses } = PHRASE_SEARCH_RANGE;
    using plan = new WalletMatcherPlan(
      {
        source: { kind: "linked", mnemonic: phrase, passphrase },
        targets: this.#address,
        network: this.#network,
        coin: this.#coin,
        allCoins: false,
        change: true,
        accountStart: 0,
        accountEnd: accounts - 1,
        indexStart: 0,
        indexCount: addresses,
      },
      this.#services,
    );
    const outcome = await plan.search(worker, current, progress, yieldTurn);
    if (outcome.kind === "stopped") return outcome;
    const [found] = outcome.findings;
    return found === undefined
      ? { kind: "no match" }
      : { kind: "matches", path: found.path, variant: found.adapter };
  }
}
