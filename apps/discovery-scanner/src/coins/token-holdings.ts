// @help scanner-stablecoins
// The stablecoins of a network as part of its scan: each batch of addresses is read from the
// network's own provider (its coin's address source) and then for each token of the network
// through the Network Worker's token.balances operation, every answer checked again. An address
// that holds a token, or still has a token account, trust line, association or storage registration
// of it, is used, so that a wallet that only received tokens extends the post-use gap
// as a funded one does, and an address that holds a token is shown even with no balance of the
// network's own coin. Only Mainnet has tokens here.
import { issuerNotice } from "@ckd/coins/stablecoins/issuer.js";
import type { NetworkRequestInvoker } from "@ckd/network-boundary/recovery-protocol.js";
import type { NetworkName } from "@ckd/core/types.js";
import type { TokenBalancesView, TokenBalanceView } from "@ckd/network-boundary/data-types.js";
import {
  TokenBalancesClient,
  type TokenBalancesReader,
} from "@ckd/public-data-providers/tokens/token-client.js";
import {
  assertTokenBalancesView,
  rescaleAtomic,
  tokenOnNetwork,
  type TokenNetworkFacts,
} from "@ckd/public-data-providers/tokens/token-facts.js";
import type { AddressSource, HeldAccount } from "../address-book.js";
import type { HeldToken, TokenScan, TokenSource, WithTokens } from "./token-scan.js";
import type { RecoveryNetworkGateway } from "../network-gateway.js";
import type { RecoveryField, RecoveryMetric, RecoveryScanContext } from "../types.js";
import { amountFormatter } from "../wallet-result.js";

/** The only network with tokens. */
const TOKEN_NETWORK: NetworkName = "mainnet";

/** The tokens of `tokens` that a scan on `network` reads: none on a testnet, which has none here. */
function tokensOn(
  tokens: readonly TokenNetworkFacts[],
  network: NetworkName,
): readonly TokenNetworkFacts[] {
  return network === TOKEN_NETWORK ? tokens : [];
}

/**
 * How a scan reads token balances through its network API: the vault's client asks the Network
 * Worker through its request invoker; a development service or a test may serve them itself.
 */
export function tokenBalancesReader(api: RecoveryScanContext["networkApi"]): TokenBalancesReader {
  const served = api as Partial<NetworkRequestInvoker> & {
    tokenBalances?: (
      token: string,
      coin: string,
      network: NetworkName,
      addresses: string[],
      signal?: AbortSignal,
    ) => Promise<unknown>;
  };
  if (typeof served.invoke === "function")
    return new TokenBalancesClient(served as NetworkRequestInvoker);
  const direct = served.tokenBalances;
  if (typeof direct === "function")
    return {
      balances: async (facts, network, addresses, signal) =>
        assertTokenBalancesView(
          facts,
          addresses,
          await direct.call(served, facts.token, facts.network, network, [...addresses], signal),
        ),
    };
  throw new Error("This build cannot read token balances.");
}

/** The amount of `facts`'s token at `decimals` places, written in whole units with its ticker. */
function tokenAmount(facts: TokenNetworkFacts, atomic: bigint, decimals: number): string {
  return amountFormatter({ asset: facts.symbol, decimals })(atomic);
}

/** The tokens of one network beside its coin's address source, for one scan. */
class TokenHoldings<State> implements TokenSource<State> {
  readonly #source: AddressSource<State>;
  readonly #tokens: readonly TokenNetworkFacts[];
  readonly #gateway: RecoveryNetworkGateway;
  readonly #signal: AbortSignal;
  readonly #reader: TokenBalancesReader | null;
  /** Each token's located total and the places it is written at, in the tokens' order. */
  readonly #totals: { sum: bigint; decimals: number }[];
  /** Each token's Hedera accounts already in its total, which another address may find again. */
  readonly #counted: Set<string>[];

  /**
   * The tokens `tokens` of the network that `source` reads, read through `gateway` on `network`;
   * none on a testnet, which has no tokens here.
   */
  constructor(
    source: AddressSource<State>,
    tokens: readonly TokenNetworkFacts[],
    gateway: RecoveryNetworkGateway,
    network: NetworkName,
    signal: AbortSignal,
  ) {
    this.#source = source;
    this.#tokens = tokensOn(tokens, network);
    this.#gateway = gateway;
    this.#signal = signal;
    this.#reader = this.#tokens.length === 0 ? null : tokenBalancesReader(gateway.networkApi);
    this.#totals = this.#tokens.map((facts) => ({ sum: 0n, decimals: facts.decimals ?? 0 }));
    this.#counted = this.#tokens.map(() => new Set<string>());
  }

  /** Whether this scan reads any token: none on a testnet. */
  get reads(): boolean {
    return this.#tokens.length > 0;
  }

  async lookUp(addresses: readonly string[]): Promise<WithTokens<State>[]> {
    const own = await this.#source.lookUp(addresses);
    const reader = this.#reader;
    const views: TokenBalancesView[] = [];
    if (reader !== null)
      for (const facts of this.#tokens)
        views.push(
          await this.#gateway.runPublic(
            { network: TOKEN_NETWORK, token: facts.token, coin: facts.network, addresses },
            "token.balances",
            () => reader.balances(facts, TOKEN_NETWORK, addresses, this.#signal),
            this.#signal,
          ),
        );
    // The address book asks each address once, so each address's tokens are counted once here.
    return own.map((state, index) => ({
      own: state,
      tokens: views.map((view, position) => {
        const entry = view.entries[index];
        const facts = this.#tokens[position];
        // The views were checked to hold one entry per address of a token of this scan.
        if (entry === undefined || facts === undefined) throw new Error("A token answer is short.");
        const held = {
          facts,
          balance: BigInt(entry.balance),
          decimals: view.decimals,
          used: entry.used,
          accounts: (entry.accounts ?? []).map(({ id, balance }) => ({
            id,
            funded: BigInt(balance) > 0n,
          })),
        };
        this.#count(position, { ...held, balance: this.#uncounted(position, entry) });
        return held;
      }),
    }));
  }

  /** The network's own balance: the tokens are counted apart (metrics). */
  balance(state: WithTokens<State>): bigint {
    return this.#source.balance(state.own);
  }

  used(state: WithTokens<State>): boolean {
    return this.#source.used(state.own) || state.tokens.some(({ used }) => used);
  }

  holds(state: WithTokens<State>): boolean {
    return state.tokens.some(({ balance }) => balance > 0n);
  }

  /** The numbered accounts of an address: its coin's, and those that only a token names. */
  accounts(state: WithTokens<State>): readonly HeldAccount[] {
    return [
      ...(this.#source.accounts?.(state.own) ?? []),
      ...state.tokens.flatMap(({ accounts }) => accounts),
    ];
  }

  key(address: string): string {
    return this.#source.key?.(address) ?? address;
  }

  /** The finding fields of an address's tokens: each held or used token's balance. */
  fields(state: WithTokens<State>): RecoveryField[] {
    return state.tokens
      .filter(({ balance, used }) => used || balance > 0n)
      .map(({ facts, balance, decimals }) => ({
        label: `${facts.symbol} balance`,
        value: `${tokenAmount(facts, balance, decimals)} (${facts.idLabel} ${facts.id})`,
      }));
  }

  /** The section metrics of the tokens: each token's located total. */
  metrics(): RecoveryMetric[] {
    return this.#tokens.map((facts, position) => {
      const total = this.#totals[position] ?? { sum: 0n, decimals: facts.decimals ?? 0 };
      return {
        label: `${facts.symbol} located`,
        value: tokenAmount(facts, total.sum, total.decimals),
        tone: total.sum > 0n ? "positive" : "neutral",
      };
    });
  }

  /** What the section says of its tokens: what they are, where they were read, what pays fees. */
  note(): string {
    if (this.#tokens.length === 0) return "";
    const names = this.#tokens.map(tokenOnNetwork).join(" and ");
    const fee = this.#tokens[0]?.feeCoin ?? "";
    // A copy that another company mints (Binance-Peg on BNB Smart Chain) says so, token by token.
    const issuers = this.#tokens.flatMap(
      (facts) => issuerNotice(facts.tokenIssuer, facts.issuer, tokenOnNetwork(facts)) ?? [],
    );
    return [
      `${names} balances are read too; an address that holds one, or still has a token account, trust line, association or registration of it, counts as used for the post-use gap. Moving them pays fees in ${fee}, the network's own coin.`,
      ...issuers,
    ].join(" ");
  }

  /**
   * What `entry` adds to its token's total: its balance, or on Hedera the balances of the accounts
   * no address before it found, so that an account two addresses reach counts once, as
   * AccountStates counts the network's own coin.
   */
  #uncounted(position: number, entry: TokenBalanceView): bigint {
    const counted = this.#counted[position];
    if (entry.accounts === undefined || counted === undefined) return BigInt(entry.balance);
    let sum = 0n;
    for (const { id, balance } of entry.accounts) {
      if (counted.has(id)) continue;
      counted.add(id);
      sum += BigInt(balance);
    }
    return sum;
  }

  /** Adds `held` to its token's total, at the most places any of its answers needed. */
  #count(position: number, held: HeldToken): void {
    const total = this.#totals[position];
    if (total === undefined) return;
    const decimals = Math.max(total.decimals, held.decimals);
    total.sum =
      rescaleAtomic(total.sum, total.decimals, decimals) +
      rescaleAtomic(held.balance, held.decimals, decimals);
    total.decimals = decimals;
  }
}

/**
 * The scans of the tokens `tokens` of one network (token rows of a composed build): their address
 * sources, the token reads they add, and what the coin notes call the tokens they leave out.
 */
export function tokenScan(tokens: readonly TokenNetworkFacts[]): TokenScan {
  const symbols = [...new Set(tokens.map(({ symbol }) => symbol))].join(" and ");
  return {
    outside: symbols === "" ? "Tokens" : `Tokens other than ${symbols}`,
    symbols,
    holdings: (source, gateway, network, signal) =>
      new TokenHoldings(source, tokens, gateway, network, signal),
    lookups: (lookups, network) =>
      tokensOn(tokens, network).reduce(
        (sum, { balance }) => sum + lookups(balance.addressesPerRequest),
        0,
      ),
  };
}
