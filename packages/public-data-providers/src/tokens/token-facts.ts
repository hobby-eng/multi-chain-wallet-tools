// What a stablecoin on one network is to the connected tools: its row of the Deriver's token table
// (packages/coin-protocols/src/coins/stablecoins/stablecoins.json) with what reads it, the balance
// provider of its network (the network's own JSON-RPC or account endpoint) and, where a keyless
// one exists, its transfer history provider. No row lives here, so that a composed build holds the
// rows of its selected tokens and networks only (token-rows.ts builds them).
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import { isUint256Decimal } from "@ckd/core/numeric-limits.js";
import type { TokenBalancesView, TokenBalanceView } from "@ckd/network-boundary/data-types.js";
import {
  accountAnswerChecks,
  hasExactKeys,
  isAccountList,
  isDeletedList,
  keysWith,
  type AccountAnswerChecks,
} from "../account-coin-facts.js";

/** How a token's balances are read on its network: the api, its address form and its limits. */
export interface TokenBalanceFacts {
  /** The balance reader: tokens/balances/<api>.ts of this package, such as "evm-erc20". */
  readonly api: string;
  /** The address form a lookup is checked with: "evm", or the account coin api of the network. */
  readonly form: string;
  /** The network's public endpoint the balances are read from: its JSON-RPC or account endpoint. */
  readonly endpoint: string;
  /** The most addresses one token.balances request carries: the network's own batch. */
  readonly batch: number;
  /** The addresses one provider request reads: the batch, or 1 for a reader asked one at a time. */
  readonly addressesPerRequest: number;
  /** The least time in milliseconds between two reads of the endpoint, where its provider asks it. */
  readonly pace?: number;
}

/** Where a token's transfer history is read, where a provider without a key serves it. */
export interface TokenHistoryFacts {
  /** The history reader: tokens/history/<api>.ts of this package, such as "routescan". */
  readonly api: string;
  /** The provider's API root. */
  readonly endpoint: string;
  /** Who runs it, as the results and provider lines name it, such as "Routescan". */
  readonly operator: string;
  /** The least time in milliseconds between two of its requests, where its provider asks it. */
  readonly pace?: number;
  /**
   * Where the provider's history is known to leave out some movements of the token: why. Such a
   * history is never complete, so its sums and dates are withheld.
   */
  readonly incomplete?: string;
}

/** One stablecoin on one network, as the connected tools read it. */
export interface TokenNetworkFacts {
  /** The token's manifest coin id: "usdt" or "usdc". */
  readonly token: string;
  /** Its ticker, such as "USDC". */
  readonly symbol: string;
  /** Its Coin menu entry, such as "USDT (Tether)". */
  readonly label: string;
  /** The network's coin id in the connected tools, such as "base" or "tron". */
  readonly network: string;
  /** The network's name, such as "Base". */
  readonly name: string;
  /**
   * The network's name with who issues the token there, where its issuer does not, such as "BNB
   * Smart Chain · Binance-Peg (bridged by Binance)".
   */
  readonly displayName?: string;
  /** The company that issues the token on the networks it lists itself, such as "Tether". */
  readonly tokenIssuer: string;
  /** Who mints and redeems the token on this network: the token's issuer, or a bridge's. */
  readonly issuer: string;
  /** The token standard, such as "ERC-20". */
  readonly standard: string;
  /** What the identifier is, such as "contract" or "mint". */
  readonly idLabel: string;
  /** The contract, mint, jetton master, contract account, token ID, issuer or bank denomination. */
  readonly id: string;
  /** The currency code that goes with an issuer (Stellar's "USDC", the XRP Ledger's hex code). */
  readonly code?: string;
  /**
   * The program that owns a Solana mint and its token accounts: the classic SPL Token program or
   * Token-2022; the mint's associated token accounts are derived under it.
   */
  readonly tokenProgram?: string;
  /** The token's decimal places; null where amounts are decimal floats (the XRP Ledger). */
  readonly decimals: number | null;
  /** The network's own coin, which pays the fees of a token transfer. */
  readonly feeCoin: string;
  /** The EIP-155 chain id of an EVM network, which its endpoint must report first. */
  readonly chainId?: number;
  readonly balance: TokenBalanceFacts;
  /** Absent where no provider without a key serves the history (Arbitrum, Solana). */
  readonly history?: TokenHistoryFacts;
}

/** The name of the unit that a token's balances count: 10^-decimals of the token. */
export const TOKEN_ATOMIC_UNIT = "base unit";

/** The unit of `facts`'s token amounts at `decimals` places, as histories and exports name it. */
export function tokenAmountUnit(
  facts: Pick<TokenNetworkFacts, "symbol">,
  decimals: number,
): { asset: string; atomicUnit: string; decimals: number } {
  return { asset: facts.symbol, atomicUnit: TOKEN_ATOMIC_UNIT, decimals };
}

/** The stable codes of a refused token request or answer. */
export type TokenErrorCode =
  | "token.network"
  | "token.mainnet"
  | "token.batch"
  | "token.address"
  | "token.response"
  | "token.timeout";

/** A refused token request or a provider answer that cannot be trusted; never read as zero. */
export class TokenError extends Error {
  readonly code: TokenErrorCode;

  constructor(code: TokenErrorCode, message: string) {
    super(message);
    this.name = "TokenError";
    this.code = code;
  }
}

/** What a person reads as the token on its network, such as "USDC on Base". */
export function tokenOnNetwork(facts: Pick<TokenNetworkFacts, "symbol" | "name">): string {
  return `${facts.symbol} on ${facts.name}`;
}

/** The one source of the tokens' refusals, each built from its code; none repeats input. */
export const TOKEN_ERRORS = Object.freeze({
  network: () =>
    new TokenError(
      "token.network",
      "Network Worker rejected a token or network that this build does not include.",
    ),
  mainnet: (what: string) =>
    new TokenError("token.mainnet", `${what} has no testnet in this tool; choose Mainnet.`),
  batch: (what: string, maximum: number) =>
    new TokenError(
      "token.batch",
      `Network Worker requires 1 to ${maximum} addresses per ${what} request.`,
    ),
  address: (what: string) =>
    new TokenError(
      "token.address",
      `Network Worker rejected a value that is not an address of ${what} in its canonical form.`,
    ),
  response: (what: string, problem: string) =>
    new TokenError("token.response", `${what} provider returned ${problem}.`),
  timeout: (what: string, seconds: number) =>
    new TokenError("token.timeout", `${what} history timed out after ${seconds} seconds.`),
});

/** The answer checks of `facts`'s providers, each failing with its coded error. */
export function tokenAnswerChecks(facts: TokenNetworkFacts): AccountAnswerChecks {
  const what = tokenOnNetwork(facts);
  const checks = accountAnswerChecks({ label: what });
  return { ...checks, fail: (problem) => TOKEN_ERRORS.response(what, problem) };
}

const VIEW_KEYS = ["coin", "decimals", "entries", "height", "id", "token"];
const ENTRY_KEYS = ["address", "balance", "used"];
/** The keys of an entry on a network that numbers its accounts (TokenBalanceView.accounts). */
const NUMBERED_ENTRY_KEYS = ["accounts", ...ENTRY_KEYS];

/**
 * Whether `value` is the balance of `address`: a held balance marks the address used. `numbered`
 * and `rounds` say whether the network numbers its accounts and writes decimal floats, whose
 * entries alone may name deleted accounts and a rounded balance.
 */
function isBalanceOf(
  value: unknown,
  address: string,
  { numbered, rounds }: { readonly numbered: boolean; readonly rounds: boolean },
): value is TokenBalanceView {
  const keys = numbered
    ? keysWith(value, NUMBERED_ENTRY_KEYS, ["deletedAccounts"])
    : keysWith(value, ENTRY_KEYS, rounds ? ["rounded"] : []);
  return (
    hasExactKeys(value, keys) &&
    (value.rounded === undefined || (value.rounded === true && value.used === true)) &&
    (!numbered ||
      (isAccountList(value.accounts, String(value.balance)) &&
        (value.deletedAccounts === undefined ||
          isDeletedList(value.deletedAccounts, value.accounts)))) &&
    value.address === address &&
    typeof value.used === "boolean" &&
    isUint256Decimal(value.balance) &&
    (value.used || value.balance === "0")
  );
}

/**
 * Whether `decimals` may scale `facts`'s amounts: the table's decimals, or on a network of decimal
 * floats (the XRP Ledger) any whole number the tools write amounts with.
 */
function admitsDecimals(facts: TokenNetworkFacts, decimals: unknown): decimals is number {
  if (facts.decimals !== null) return decimals === facts.decimals;
  return (
    Number.isSafeInteger(decimals) &&
    Number(decimals) >= 0 &&
    Number(decimals) <= AtomicAmount.maximumDecimals
  );
}

/** The balance reader of a network that numbers its accounts: Hedera's token service. */
export const NUMBERED_TOKEN_API = "hedera-hts";

/**
 * The balances of `addresses` that `view` holds, checked wherever they arrive: the token, network
 * and identifier of `facts`, the table's decimals, one entry per address in order, each naming its
 * address with a non-negative integer balance, a held balance marked used, on Hedera the accounts
 * that sum to it and the deleted ones, on the XRP Ledger whether it was rounded, nothing else.
 * Anything else fails as a provider error, never as an empty balance (CORE-22).
 */
export function assertTokenBalancesView(
  facts: TokenNetworkFacts,
  addresses: readonly string[],
  view: unknown,
): TokenBalancesView {
  const what = tokenOnNetwork(facts);
  if (
    !hasExactKeys(view, VIEW_KEYS) ||
    view.token !== facts.token ||
    view.coin !== facts.network ||
    view.id !== facts.id ||
    !admitsDecimals(facts, view.decimals) ||
    !(view.height === null || isUint256Decimal(view.height)) ||
    !Array.isArray(view.entries) ||
    view.entries.length !== addresses.length
  )
    throw TOKEN_ERRORS.response(what, "an incomplete balance batch");
  const { entries } = view;
  const network = {
    numbered: facts.balance.api === NUMBERED_TOKEN_API,
    rounds: facts.decimals === null,
  };
  if (!addresses.every((address, index) => isBalanceOf(entries[index], address, network)))
    throw TOKEN_ERRORS.response(what, "malformed balance data");
  // The keys and every value were checked above.
  return view as unknown as TokenBalancesView;
}

/**
 * `atomic` amounts at `from` decimal places written at `to` places (at least `from`): exact, since
 * only a power of ten multiplies them.
 */
export function rescaleAtomic(atomic: bigint, from: number, to: number): bigint {
  if (to < from) throw new Error("A token amount cannot be written with fewer decimal places.");
  return atomic * 10n ** BigInt(to - from);
}
