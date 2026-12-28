// MHFE's refusal of an address in its own comparison (INVALID_ADDRESS), said in plain words where
// a search for missing words or a check compares with a wallet that only MHFE compares: an address
// of another coin of this page, which the Wallet Matcher's target detection reads, is not compared
// by MHFE, whose coins are named, and the master key fingerprint serves every coin. Any other
// address keeps MHFE's own reason, which says what is wrong with it: a wrong checksum or form, a
// shielded receiver, a script address MHFE does not compare, a coin chosen that is not the
// address's. MHFE is to compare every coin of the Deriver (docs/dev/ROADMAP.md, "MHFE address search
// for every Deriver coin"); until then the page builds no other route.
import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import type { MatcherRouteContext, MhfeMatcherRoute } from "./recovery-mhfe-matcher-route.js";
import { mhfeMatcherRoute } from "./recovery-mhfe-matcher-route-selection.js";
import { mhfeAddressCoins, orList } from "./recovery-mhfe-reference.js";

/**
 * The refusal of an address of a coin MHFE does not compare, ending with which coins it compares
 * and a sentence on the master key fingerprint that serves every coin (`compared`, `fingerprint`).
 */
const ERRORS = new ErrorCatalog("wallet.mhfe-address", {
  coin: (coin: string, compared: string, fingerprint: string) =>
    `${coin} addresses are not searched here: MHFE's search compares addresses of ${compared} only. ${fingerprint}`,
});

export class MhfeAddressRefusal {
  readonly #engine: Pick<MhfeEngine, "walletParameters">;
  /** The Wallet Matcher's target detection, where the build has the Matcher. */
  readonly #matcher: MhfeMatcherRoute | undefined;

  constructor(engine: Pick<MhfeEngine, "walletParameters">, context: MatcherRouteContext) {
    this.#engine = engine;
    this.#matcher = mhfeMatcherRoute === undefined ? undefined : new mhfeMatcherRoute(context);
  }

  /**
   * `cause` in plain words where it is MHFE's refusal of `address`, and `cause` itself otherwise.
   * `fingerprint` is the sentence on the master key fingerprint that serves every coin.
   */
  async explain(cause: unknown, address: string, fingerprint: string): Promise<unknown> {
    if (!(cause instanceof MhfeError && cause.code === "INVALID_ADDRESS")) return cause;
    const reading = this.#matcher?.coinOf(address.trim());
    // An address no coin of the page reads, or several do, keeps MHFE's reason: it says a wrong
    // checksum or form, and names a script form the Matcher does not read either.
    if (reading?.kind !== "coin") return cause;
    const coins = mhfeAddressCoins((await this.#engine.walletParameters()).coins);
    // MHFE's reason for an address of its own coin says what is wrong, such as a shielded Zcash
    // receiver or a coin chosen that is not the address's.
    if (coins.some(({ id }) => id === reading.id)) return cause;
    const compared = orList(coins.map(({ name }) => name));
    return ERRORS.create("coin", [reading.coin, compared, fingerprint]);
  }
}
