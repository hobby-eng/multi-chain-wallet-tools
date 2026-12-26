// @help viewer-input-stablecoins
// The public-address activity of a stablecoin (USDT, USDC): one typed address is read on every
// network of the token whose address form takes it (an 0x address on each EVM network, and as the
// same account on Injective and Hedera; a T… address on Tron; and so on), each network a result of
// its own with its balance and, where a provider without a key serves it, its transfer history.
// Tokens are matched by their identifier on each network, never by their symbol.
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import { associatedTokenAccount } from "@ckd/coins/solana/token-account.js";
import { issuerNotice } from "@ckd/coins/stablecoins/issuer.js";
import { balanceOnlyHistory } from "@ckd/network-boundary/recovery-history.js";
import {
  rescaleAtomic,
  TOKEN_ERRORS,
  tokenAmountUnit,
  tokenOnNetwork,
  type TokenNetworkFacts,
} from "@ckd/public-data-providers/tokens/token-facts.js";
import type { TokenService } from "@ckd/public-data-providers/tokens/token-service.js";
import type { PublicDataNetwork, RecoveryHistory } from "@ckd/public-data-providers/types.js";
import {
  unreadResult,
  type AddressResult,
  type ExternalActivityAdapter,
} from "./external-activity.js";
import { tokenLookupForm } from "./token-lookup-form.js";

/** A stablecoin as its Coin menu entry names it. */
export interface TokenEntry {
  readonly id: string;
  readonly label: string;
  readonly symbol: string;
}

/** The known answer of Solana's associated token account: a public exchange wallet's USDC account. */
const ASSOCIATED_ACCOUNT_VECTOR = {
  owner: "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9",
  mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  account: "FzbcyEZ9m8xjtergWgWDq7mfPoHEbboBF791B6cTpzbq",
} as const;
const ASSOCIATED_ACCOUNT_CHECK = "Solana associated token account";

/** The startup known answers of what the token's lookups derive: Solana's token account. */
function tokenSelfTest(rows: readonly TokenNetworkFacts[]): readonly string[] {
  if (!rows.some(({ balance }) => balance.api === "solana-spl")) return [];
  const { owner, mint, account } = ASSOCIATED_ACCOUNT_VECTOR;
  if (associatedTokenAccount(owner, mint) !== account)
    throw new Error(`Self-test failed: ${ASSOCIATED_ACCOUNT_CHECK}.`);
  return [ASSOCIATED_ACCOUNT_CHECK];
}

/** `history`'s amounts written at `decimals` places (at least its own). */
function historyAt(history: RecoveryHistory, decimals: number): RecoveryHistory {
  const at = (value: string | null): string | null =>
    value === null ? null : rescaleAtomic(BigInt(value), history.decimals, decimals).toString();
  return {
    ...history,
    decimals,
    totalReceivedAtomic: at(history.totalReceivedAtomic),
    totalSentAtomic: at(history.totalSentAtomic),
    totalFeesAtomic: at(history.totalFeesAtomic),
  };
}

/** The history of a network whose token history no provider without a key serves. */
function balanceOnly(facts: TokenNetworkFacts, decimals: number): RecoveryHistory {
  return {
    ...balanceOnlyHistory(
      tokenAmountUnit(facts, decimals),
      tokenOnNetwork(facts),
      facts.balance.endpoint,
      "balance",
    ),
    note: `${tokenOnNetwork(facts)}: balance only. No provider without a key serves this network's token history, so received and sent totals and dates are unknown.`,
  };
}

/** What a failure says, for a note. */
const causeText = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

/** The history of a network whose history provider failed: unavailable, never empty. */
function failedHistory(
  facts: TokenNetworkFacts,
  decimals: number,
  cause: unknown,
): RecoveryHistory {
  return {
    ...balanceOnly(facts, decimals),
    status: "unavailable",
    source: facts.history?.operator ?? "",
    note: `${tokenOnNetwork(facts)}: the history provider failed (${causeText(cause)}); received and sent totals and dates are unknown.`,
  };
}

/** What a result names as the token on its network: its standard, identifier and code. */
function tokenDetail(facts: TokenNetworkFacts): readonly [string, string] {
  return [
    "Token",
    `${facts.standard} · ${facts.idLabel} ${facts.id}${facts.code === undefined ? "" : ` · code ${facts.code}`}`,
  ];
}

/**
 * What a result says of a copy that another company mints on the network (Binance-Peg USDT on BNB
 * Smart Chain): none where the token's issuer mints it there.
 */
function issuerDetails(facts: TokenNetworkFacts): (readonly [string, string])[] {
  const notice = issuerNotice(facts.tokenIssuer, facts.issuer);
  return notice === undefined ? [] : [["Issuer", notice]];
}

/**
 * `history` with the notice of a copy that another company mints after its own note, so that the
 * summary, which adds the networks and lists their notes, says that its total holds the copy.
 */
function withIssuerNotice(facts: TokenNetworkFacts, history: RecoveryHistory): RecoveryHistory {
  const notice = issuerNotice(facts.tokenIssuer, facts.issuer, tokenOnNetwork(facts));
  return notice === undefined ? history : { ...history, note: `${history.note} ${notice}`.trim() };
}

/** What a result says of the token's fees, paid in the network's own coin. */
function feeDetail(facts: TokenNetworkFacts): readonly [string, string] {
  return [
    "Network fees",
    `Moving ${facts.symbol} on ${facts.name} pays fees in ${facts.feeCoin}, which this lookup does not read.`,
  ];
}

/**
 * What a result says of the address's record of the token, where its network keeps one; where only
 * one record of several is read (Solana), it says so and claims nothing of the others.
 */
function recordDetail(
  facts: TokenNetworkFacts,
  service: TokenService,
  used: boolean,
): readonly [string, string] {
  const read = service.recordRead(facts);
  if (read !== undefined)
    return [
      `${read.charAt(0).toUpperCase()}${read.slice(1)}`,
      `${used ? "Opened for the token" : "None"}; other accounts of the address are not read`,
    ];
  if (used) return ["Token account", "Held, or opened for the token"];
  return [
    "Token account",
    service.keepsRecord(facts)
      ? "None on the network"
      : "No balance now; this network keeps no token account",
  ];
}

/**
 * `history` with what its balance is, before its own note, where that is not the address's exact
 * whole holding: one record of several (Solana), or an amount rounded toward zero (the XRP Ledger).
 * The balance has no note of its own, and the exports carry this one.
 */
function withBalanceNote(
  facts: TokenNetworkFacts,
  service: TokenService,
  rounded: { readonly toZero: boolean } | null,
  history: RecoveryHistory,
): RecoveryHistory {
  const read = service.recordRead(facts);
  const notes = [
    ...(read === undefined
      ? []
      : [
          `${tokenOnNetwork(facts)}: the balance is that of the address's ${read}; its other token accounts are not read.`,
        ]),
    ...(rounded === null
      ? []
      : [
          `${tokenOnNetwork(facts)}: the balance is rounded toward zero at 10^-${AtomicAmount.maximumDecimals} ${facts.symbol}${rounded.toZero ? "; it is above zero, though too small to write" : ""}.`,
        ]),
  ];
  return notes.length === 0
    ? history
    : { ...history, note: [...notes, history.note].join(" ").trim() };
}

/** What a result names as its token: the network, by its picker's name, the identifier, the fee coin. */
function resultToken(facts: TokenNetworkFacts): NonNullable<AddressResult["token"]> {
  return {
    network: facts.network,
    networkName: facts.displayName ?? facts.name,
    id: facts.id,
    feeCoin: facts.feeCoin,
  };
}

/**
 * The result of `address` on the network `facts` whose balance read failed: balance and history
 * unknown, never zero, so that no total counts the network.
 */
function failedNetwork(facts: TokenNetworkFacts, address: string, cause: unknown): AddressResult {
  const decimals = facts.decimals ?? 0;
  return {
    ...unreadResult(
      facts.network,
      address,
      withIssuerNotice(facts, {
        ...balanceOnly(facts, decimals),
        status: "unavailable",
        note: `${tokenOnNetwork(facts)}: the balance provider failed (${causeText(cause)}); the balance, received and sent totals, and dates are unknown.`,
      }),
    ),
    decimals,
    token: resultToken(facts),
    details: [tokenDetail(facts), ...issuerDetails(facts), feeDetail(facts)],
  };
}

/** The result of `address` on the network `facts`: its balance, then its history. */
async function readNetwork(
  facts: TokenNetworkFacts,
  address: string,
  service: TokenService,
  network: PublicDataNetwork,
  signal: AbortSignal,
): Promise<AddressResult> {
  const view = await service.balances(facts.token, facts.network, network, [address], signal);
  const [entry] = view.entries;
  if (entry === undefined) throw TOKEN_ERRORS.response(tokenOnNetwork(facts), "no balance");
  let history: RecoveryHistory | null = null;
  if (service.readsHistory(facts))
    try {
      history = await service.history(facts.token, facts.network, network, address, signal);
    } catch (cause) {
      // A cancelled lookup stops; a failed history leaves the balance shown and its history unknown.
      if (signal.aborted) throw cause;
      history = failedHistory(facts, view.decimals, cause);
    }
  const decimals = Math.max(view.decimals, history?.decimals ?? 0);
  return {
    coin: facts.network,
    address: entry.address,
    balanceAtomic: rescaleAtomic(BigInt(entry.balance), view.decimals, decimals),
    // Hedera's live accounts the lookup found, with their balances of the token: the summary counts
    // each once (loadedBalance); the history names those it read (distinctHistories).
    ...(entry.accounts === undefined
      ? {}
      : {
          accounts: entry.accounts.map(({ id, balance }) => ({
            id,
            balance: rescaleAtomic(BigInt(balance), view.decimals, decimals),
          })),
        }),
    ...(entry.deletedAccounts === undefined ? {} : { deletedAccounts: entry.deletedAccounts }),
    decimals,
    nonce: null,
    blockHeight: view.height === null ? null : BigInt(view.height),
    token: resultToken(facts),
    details: [
      tokenDetail(facts),
      ...issuerDetails(facts),
      recordDetail(facts, service, entry.used),
      ...(entry.rounded === true
        ? [
            [
              "Balance rounding",
              entry.balance === "0"
                ? `Above zero, but less than 10^-${AtomicAmount.maximumDecimals} ${facts.symbol}, the least amount written here`
                : `Rounded toward zero at 10^-${AtomicAmount.maximumDecimals} ${facts.symbol}`,
            ] as const,
          ]
        : []),
      feeDetail(facts),
    ],
    history: withBalanceNote(
      facts,
      service,
      entry.rounded === true ? { toZero: entry.balance === "0" } : null,
      withIssuerNotice(
        facts,
        history === null ? balanceOnly(facts, decimals) : historyAt(history, decimals),
      ),
    ),
  };
}

/**
 * The public-address activity of the stablecoin `token` on its networks that `service` reads (the
 * build's token rows): a lookup reads every network whose address form takes the typed value, at
 * once, one result each; Mainnet only.
 */
export function createTokenActivityAdapter(
  token: TokenEntry,
  service: TokenService,
): ExternalActivityAdapter {
  const rows = service.rows.filter((facts) => facts.token === token.id);
  const names = rows.map(({ name }) => name);
  const form = tokenLookupForm(
    token,
    rows.map((facts) => ({ network: facts.network, form: service.form(facts) })),
  );
  const queryAll = async (
    value: string,
    network: PublicDataNetwork,
    signal: AbortSignal,
  ): Promise<AddressResult[]> => {
    // The networks are read at once, each settled on its own: a network whose balance read failed
    // is a result of unknown balance. A cancelled lookup stops them all, so that none outlives it.
    const networks = new AbortController();
    const stop = (): void => networks.abort(signal.reason);
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    try {
      const reads = rows.flatMap((facts) => {
        const address = service.lookup(facts, value);
        if (address === null) return [];
        const read = readNetwork(facts, address, service, network, networks.signal);
        return [
          read.catch((cause: unknown) => {
            if (networks.signal.aborted) throw cause;
            return failedNetwork(facts, address, cause);
          }),
        ];
      });
      if (reads.length === 0) throw new Error(`No ${token.label} network takes this address.`);
      return await Promise.all(reads);
    } catch (cause) {
      networks.abort(cause);
      throw cause;
    } finally {
      signal.removeEventListener("abort", stop);
    }
  };
  return {
    ...form,
    label: token.label,
    asset: token.symbol,
    decimals: rows.reduce((most, { decimals }) => Math.max(most, decimals ?? 0), 0),
    networks: ["mainnet"],
    readsHistory: rows.some((facts) => service.readsHistory(facts)),
    lookupHelp: `Loads the current ${token.symbol} balance, and the transfer history where a provider without a key serves it, on each of its networks (${names.join(", ")}) whose address form the address has. Only public addresses are sent, each to its network's fixed providers.`,
    singlePlaceholder: `Paste one public address of a ${token.label} network`,
    batchPlaceholder: `One public address of a ${token.label} network per line`,
    selfTest: () => tokenSelfTest(rows),
    // The canonical form names one account on each network that takes it.
    dedupeKey: (value) => value,
    queryAll,
    async query(address, network, signal) {
      const results = await queryAll(address, network, signal);
      const [only] = results;
      if (only === undefined || results.length > 1)
        throw new Error(`This ${token.label} address is read on several networks at once.`);
      return only;
    },
  };
}
