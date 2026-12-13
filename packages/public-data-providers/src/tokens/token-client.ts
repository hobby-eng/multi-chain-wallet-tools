// The vault's side of the Scanner's token.balances operation: its requests built through the
// boundary's request invoker, and its answers checked again before anything uses them
// (assertTokenBalancesView). Only builds with a stablecoin hold this module, so the shared client
// names no token operation.
import type { TokenBalancesView } from "@ckd/network-boundary/data-types.js";
import type { NetworkRequestInvoker } from "@ckd/network-boundary/recovery-protocol.js";
import type { NetworkName } from "@ckd/core/types.js";
import { assertTokenBalancesView, type TokenNetworkFacts } from "./token-facts.js";

/** How the token balances of a scan are read: the Network Worker's operation, or a direct service. */
export interface TokenBalancesReader {
  /** The balances of `addresses` of `facts`'s token, checked against `facts`. */
  balances(
    facts: TokenNetworkFacts,
    network: NetworkName,
    addresses: readonly string[],
    signal?: AbortSignal,
  ): Promise<TokenBalancesView>;
}

/** The token.balances operation through the Network Worker. */
export class TokenBalancesClient implements TokenBalancesReader {
  readonly #invoker: NetworkRequestInvoker;

  constructor(invoker: NetworkRequestInvoker) {
    this.#invoker = invoker;
  }

  async balances(
    facts: TokenNetworkFacts,
    network: NetworkName,
    addresses: readonly string[],
    signal?: AbortSignal,
  ): Promise<TokenBalancesView> {
    // The addresses as asked, which a caller's later change cannot alter.
    const asked = [...addresses];
    const answer = await this.#invoker.invoke(
      {
        operation: "token.balances",
        payload: { network, token: facts.token, coin: facts.network, addresses: [...asked] },
      },
      signal,
    );
    return assertTokenBalancesView(facts, asked, answer);
  }
}
