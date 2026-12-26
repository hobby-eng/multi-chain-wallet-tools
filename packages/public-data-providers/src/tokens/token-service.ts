// The token.balances operation and the token histories: the balances of a stablecoin on one
// network, read by its network's balance reader (tokens/balances/<api>.ts), and an address's
// transfer history of it, read by its history provider (tokens/history/<api>.ts). The rows and
// readers come from the caller (a composed build passes those of its selected tokens and networks),
// so this module names no token, no network and no endpoint.
import type { TokenBalancesView } from "@ckd/network-boundary/data-types.js";
import { HeightRange } from "@ckd/network-boundary/height-range.js";
import { exactNetworkPayload } from "@ckd/network-boundary/request-validation.js";
import type { AccountAnswerChecks } from "../account-coin-facts.js";
import { OriginPaces, pacedTurns, type Pacer, type PacedRead } from "../pacer.js";
import type { PublicDataNetwork, RecoveryHistory } from "../types.js";
import {
  assertTokenBalancesView,
  rescaleAtomic,
  TOKEN_ERRORS,
  tokenAnswerChecks,
  tokenOnNetwork,
  type TokenNetworkFacts,
} from "./token-facts.js";
import {
  MAX_TOKEN_ADDRESS_LENGTH,
  tokenLookupOf,
  type TokenAddressForm,
} from "./token-address-form.js";
import { withheld } from "./history/transfer-totals.js";

export type { TokenAddressForm } from "./token-address-form.js";

/** How long one address's token history may take, all its pages and paced waits together. */
const HISTORY_TOTAL_TIMEOUT_MS = 120_000;

/** What a token reader reads with: the row, its checks, the caller's signal and its endpoint's pace. */
export interface TokenRead extends PacedRead {
  readonly facts: TokenNetworkFacts;
  readonly checks: AccountAnswerChecks;
}

/** One api's balance reader (tokens/balances/<api>.ts): its address form and its read. */
export interface TokenBalanceProvider {
  readonly form: TokenAddressForm;
  /**
   * Whether the network keeps a record of the token at an address (a token account, jetton
   * wallet, trust line, association or storage registration) that marks it used at no balance;
   * false where only a balance shows (an ERC-20 or TRC-20 contract, a bank denomination).
   */
  readonly keepsRecord: boolean;
  /**
   * The one record read, by its name, where an address may own others that hold the token too and
   * are not read (Solana's associated token account); absent where the balance is the address's
   * whole holding.
   */
  readonly recordRead?: string;
  /**
   * The balances of `addresses` (canonical, 1 to the row's batch) from the row's endpoint; a
   * malformed or failed answer fails through the read's checks.
   */
  read(addresses: readonly string[], read: TokenRead): Promise<TokenBalancesView>;
}

/** One api's history reader (tokens/history/<api>.ts). */
export interface TokenHistoryProvider {
  /** The token history of the canonical `address` from the row's history endpoint. */
  read(address: string, read: TokenRead): Promise<RecoveryHistory>;
}

/** One address's balance as a reader found it, at the decimal places it was written with. */
export interface TokenBalanceRead {
  readonly balance: bigint;
  readonly decimals: number;
  readonly used: boolean;
  /** The block, ledger or slot read; null where the provider names none. */
  readonly height: bigint | null;
  /** Where the network numbers its accounts (Hedera), the live ones found, with their balances. */
  readonly accounts?: readonly { readonly id: string; readonly balance: bigint }[];
  /** The deleted accounts found there, where there are any. */
  readonly deletedAccounts?: string[];
  /** Whether `balance` is the network's amount rounded toward zero (the XRP Ledger's dust). */
  readonly rounded?: boolean;
}

/**
 * The view of `reads`, one per address of `addresses`: the balances written at the most decimal
 * places any of them needs (the table's, except on a network of decimal floats), and the latest
 * height read.
 */
export function tokenBalancesView(
  facts: TokenNetworkFacts,
  addresses: readonly string[],
  reads: readonly TokenBalanceRead[],
): TokenBalancesView {
  const decimals = reads.reduce((most, read) => Math.max(most, read.decimals), facts.decimals ?? 0);
  const heights = new HeightRange();
  for (const read of reads) if (read.height !== null) heights.include(read.height);
  const height = heights.heights.highest;
  return {
    token: facts.token,
    coin: facts.network,
    id: facts.id,
    decimals,
    height: height === null ? null : height.toString(),
    entries: addresses.map((address, index) => {
      const read = reads[index];
      if (read === undefined) throw TOKEN_ERRORS.response(tokenOnNetwork(facts), "no balance");
      return {
        address,
        balance: rescaleAtomic(read.balance, read.decimals, decimals).toString(),
        used: read.used || read.balance > 0n,
        ...(read.accounts === undefined
          ? {}
          : {
              accounts: read.accounts.map(({ id, balance }) => ({
                id,
                balance: rescaleAtomic(balance, read.decimals, decimals).toString(),
              })),
            }),
        ...(read.deletedAccounts === undefined ? {} : { deletedAccounts: read.deletedAccounts }),
        ...(read.rounded === true ? { rounded: true as const } : {}),
      };
    }),
  };
}

/**
 * The view of a reader asked one address at a time: `one` runs for each address in order, each in
 * its turn under the endpoint's pace.
 */
export async function readTokenOneByOne(
  addresses: readonly string[],
  read: TokenRead,
  one: (address: string, read: TokenRead) => Promise<TokenBalanceRead>,
): Promise<TokenBalancesView> {
  const reads: TokenBalanceRead[] = [];
  for (const address of addresses) reads.push(await read.paced(() => one(address, read)));
  return tokenBalancesView(read.facts, addresses, reads);
}

/** The longest pace each endpoint origin of `rows` asks, balances and histories together. */
function originPaces(rows: readonly TokenNetworkFacts[]): Map<string, number> {
  const found = new Map<string, number>();
  const note = (endpoint: string, pace: number | undefined): void => {
    if (pace === undefined) return;
    const origin = new URL(endpoint).origin;
    found.set(origin, Math.max(found.get(origin) ?? 0, pace));
  };
  for (const { balance, history } of rows) {
    note(balance.endpoint, balance.pace);
    if (history !== undefined) note(history.endpoint, history.pace);
  }
  return found;
}

/**
 * The tokens of a build on their networks: the token.balances service, and the transfer histories
 * where the build reads them. Every read of one endpoint origin keeps that origin's one pace
 * (OriginPaces, which a build shares with its account coins' readers), since a provider's limit
 * counts every request of the client; a 429 is asked again once (token-fetch.ts).
 */
export class TokenService {
  readonly rows: readonly TokenNetworkFacts[];
  readonly #balances: Readonly<Record<string, TokenBalanceProvider>>;
  readonly #histories: Readonly<Record<string, TokenHistoryProvider>>;
  readonly #pacers: ReadonlyMap<string, Pacer>;

  constructor(
    rows: readonly TokenNetworkFacts[],
    balances: Readonly<Record<string, TokenBalanceProvider>>,
    histories: Readonly<Record<string, TokenHistoryProvider>> = {},
    paces = new OriginPaces(),
  ) {
    for (const row of rows)
      if (balances[row.balance.api] === undefined)
        throw new Error(`No token balance reader ${row.balance.api}.`);
    this.rows = rows;
    this.#balances = balances;
    this.#histories = histories;
    this.#pacers = new Map(
      [...originPaces(rows)].map(([origin, pace]) => [origin, paces.pacer(origin, pace)] as const),
    );
  }

  /** The row of `token` on the network `coin`; refuses one this service was not given. */
  row(token: unknown, coin: unknown): TokenNetworkFacts {
    const row = this.rows.find((facts) => facts.token === token && facts.network === coin);
    if (row === undefined) throw TOKEN_ERRORS.network();
    return row;
  }

  /** The address form of `facts`'s network. */
  form(facts: TokenNetworkFacts): TokenAddressForm {
    const provider = this.#balances[facts.balance.api];
    if (provider === undefined) throw TOKEN_ERRORS.network();
    return provider.form;
  }

  /** The canonical address of `facts`'s network that a typed `value` names, or null. */
  lookup(facts: TokenNetworkFacts, value: string): string | null {
    return tokenLookupOf(this.form(facts), value);
  }

  /** Whether `facts`'s network keeps a record of the token at an address (TokenBalanceProvider). */
  keepsRecord(facts: TokenNetworkFacts): boolean {
    const provider = this.#balances[facts.balance.api];
    if (provider === undefined) throw TOKEN_ERRORS.network();
    return provider.keepsRecord;
  }

  /** The one record read of several an address may own on `facts`'s network, or undefined. */
  recordRead(facts: TokenNetworkFacts): string | undefined {
    return this.#balances[facts.balance.api]?.recordRead;
  }

  /** Whether the service reads the transfer history of `facts`. */
  readsHistory(facts: TokenNetworkFacts): boolean {
    return facts.history !== undefined && this.#histories[facts.history.api] !== undefined;
  }

  /**
   * Validates the untrusted token.balances payload of the network boundary: exactly a token and a
   * network of this build, Mainnet, and 1 to the network's batch of canonical addresses.
   */
  validatePayload(value: unknown): void {
    const body = exactNetworkPayload(value, ["network", "token", "coin", "addresses"]);
    this.#admit(body.token, body.coin, body.network, body.addresses);
  }

  /**
   * The balances of `addresses` of `token` on the network `coin`; refused as validatePayload
   * refuses, and the answer checked (assertTokenBalancesView).
   */
  async balances(
    token: string,
    coin: string,
    network: PublicDataNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<TokenBalancesView> {
    const facts = this.#admit(token, coin, network, addresses);
    const provider = this.#balances[facts.balance.api];
    if (provider === undefined) throw TOKEN_ERRORS.network();
    const asked = [...addresses];
    const view = await provider.read(asked, this.#read(facts, "balance", signal));
    return assertTokenBalancesView(facts, asked, view);
  }

  /**
   * The transfer history of `address` (canonical) of `token` on the network `coin`, within the
   * history's own time limit, past which it fails as timed out; refused before any request where
   * the service reads none.
   */
  async history(
    token: string,
    coin: string,
    network: PublicDataNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<RecoveryHistory> {
    const facts = this.#admit(token, coin, network, [address]);
    const history = facts.history;
    const reader = history === undefined ? undefined : this.#histories[history.api];
    if (history === undefined || reader === undefined)
      throw new Error(`${tokenOnNetwork(facts)} has no history provider.`);
    const deadline = new AbortController();
    const timer = setTimeout(
      () => deadline.abort(new DOMException("Token history timed out.", "TimeoutError")),
      HISTORY_TOTAL_TIMEOUT_MS,
    );
    const limited = AbortSignal.any([...(signal ? [signal] : []), deadline.signal]);
    try {
      return withheld(
        await reader.read(address, this.#read(facts, "history", limited)),
        history.incomplete,
      );
    } catch (cause) {
      // The readers report any abort as a cancellation; one the caller did not ask for is the
      // time limit's.
      if (deadline.signal.aborted && signal?.aborted !== true)
        throw TOKEN_ERRORS.timeout(tokenOnNetwork(facts), HISTORY_TOTAL_TIMEOUT_MS / 1000);
      throw cause;
    } finally {
      clearTimeout(timer);
    }
  }

  /** The `kind` read of `facts`, in the turns of its endpoint origin's pace. */
  #read(
    facts: TokenNetworkFacts,
    kind: "balance" | "history",
    signal: AbortSignal | undefined,
  ): TokenRead {
    const endpoint = kind === "balance" ? facts.balance.endpoint : facts.history?.endpoint;
    const pacer =
      endpoint === undefined ? null : (this.#pacers.get(new URL(endpoint).origin) ?? null);
    return { facts, checks: tokenAnswerChecks(facts), ...pacedTurns(pacer, signal) };
  }

  #admit(token: unknown, coin: unknown, network: unknown, addresses: unknown): TokenNetworkFacts {
    const facts = this.row(token, coin);
    const what = tokenOnNetwork(facts);
    if (network !== "mainnet") throw TOKEN_ERRORS.mainnet(what);
    const { batch } = facts.balance;
    if (!Array.isArray(addresses) || addresses.length < 1 || addresses.length > batch)
      throw TOKEN_ERRORS.batch(what, batch);
    const form = this.form(facts);
    for (const address of addresses)
      if (
        typeof address !== "string" ||
        address.length > MAX_TOKEN_ADDRESS_LENGTH ||
        form.canonical(address) !== address
      )
        throw TOKEN_ERRORS.address(what);
    return facts;
  }
}
