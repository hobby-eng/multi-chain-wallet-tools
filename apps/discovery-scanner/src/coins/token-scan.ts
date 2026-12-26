// What a network's scan asks of the stablecoins of its network, without their modules: a build
// that selects a token on the network composes the token holdings (token-holdings.ts, tokenScan)
// into the network's adapter; every other build scans through NO_TOKENS, which reads none, so that
// it holds none of the tokens' modules.
import type { TokenNetworkFacts } from "@ckd/public-data-providers/tokens/token-facts.js";
import type { NetworkName } from "@ckd/core/types.js";
import type { AddressSource, HeldAccount } from "../address-book.js";
import type { RecoveryNetworkGateway } from "../network-gateway.js";
import type { RecoveryField, RecoveryMetric } from "../types.js";

/** One token's balance at an address, at the decimal places its answer wrote it with. */
export interface HeldToken {
  readonly facts: TokenNetworkFacts;
  readonly balance: bigint;
  readonly decimals: number;
  readonly used: boolean;
  /** The numbered accounts of the address that have the token, where the network numbers them. */
  readonly accounts: readonly HeldAccount[];
}

/** An address's state of its network's own coin, with its token balances. */
export interface WithTokens<State> {
  readonly own: State;
  readonly tokens: readonly HeldToken[];
}

/** A network's address source with its tokens, for one scan, and what its section says of them. */
export interface TokenSource<State> extends AddressSource<WithTokens<State>> {
  /** Whether the scan reads any token. */
  readonly reads: boolean;
  /** The finding fields of an address's tokens: each held or used token's balance. */
  fields(state: WithTokens<State>): RecoveryField[];
  /** The section metrics of the tokens: each token's located total. */
  metrics(): RecoveryMetric[];
  /** What the section says of its tokens; empty without any. */
  note(): string;
}

/** The tokens of one network as its scans read them. */
export interface TokenScan {
  /** What the coin notes call the tokens a scan leaves out, such as "Tokens other than USDC". */
  readonly outside: string;
  /** The tickers of the tokens read, such as "USDT and USDC"; empty without any. */
  readonly symbols: string;
  /** The source of a scan's addresses: `source` with the tokens read beside it on `network`. */
  holdings<State>(
    source: AddressSource<State>,
    gateway: RecoveryNetworkGateway,
    network: NetworkName,
    signal: AbortSignal,
  ): TokenSource<State>;
  /**
   * The token reads of a scan on `network`, `lookups(perRequest)` for each token's batches; none on
   * a network without the tokens.
   */
  lookups(lookups: (perRequest: number) => number, network: NetworkName): number;
}

/** The scan of a network without tokens: its own source alone. */
export const NO_TOKENS: TokenScan = Object.freeze({
  outside: "Tokens",
  symbols: "",
  holdings: <State>(source: AddressSource<State>): TokenSource<State> => ({
    reads: false,
    lookUp: async (addresses) =>
      (await source.lookUp(addresses)).map((own) => ({ own, tokens: [] })),
    balance: (state) => source.balance(state.own),
    used: (state) => source.used(state.own),
    accounts: (state) => source.accounts?.(state.own) ?? [],
    key: (address) => source.key?.(address) ?? address,
    fields: () => [],
    metrics: () => [],
    note: () => "",
  }),
  lookups: () => 0,
});
