// @help viewer-input-stablecoins
// The public-address activity of a stablecoin (USDT, USDC): one typed address is read on every
// network of the token whose address form takes it (an 0x address on each EVM network, and as the
// same account on Injective and Hedera; a T… address on Tron; and so on), each network a result of
// its own with its balance and, where a provider without a key serves it, its transfer history.
// Tokens are matched by their identifier on each network, never by their symbol.
import { associatedTokenAccount } from "@ckd/coins/solana/token-account.js";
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
import type { AddressResult, ExternalActivityAdapter } from "./external-activity.js";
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
    note: `${tokenOnNetwork(facts)}: the history provider failed (${cause instanceof Error ? cause.message : String(cause)}); received and sent totals and dates are unknown.`,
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
    decimals,
    nonce: null,
    blockHeight: view.height === null ? null : BigInt(view.height),
    token: {
      network: facts.network,
      networkName: facts.name,
      id: facts.id,
      feeCoin: facts.feeCoin,
    },
    details: [
      [
        "Token",
        `${facts.standard} · ${facts.idLabel} ${facts.id}${facts.code === undefined ? "" : ` · code ${facts.code}`}`,
      ],
      ["Token account", entry.used ? "Held, or opened for the token" : "None on the network"],
      [
        "Network fees",
        `Moving ${facts.symbol} on ${facts.name} pays fees in ${facts.feeCoin}, which this lookup does not read.`,
      ],
    ],
    history: history === null ? balanceOnly(facts, decimals) : historyAt(history, decimals),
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
    // The networks are read at once; the first failure stops the others, so that none outlives
    // the lookup it belonged to.
    const networks = new AbortController();
    const stop = (): void => networks.abort(signal.reason);
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    try {
      const reads = rows.flatMap((facts) => {
        const address = service.lookup(facts, value);
        return address === null
          ? []
          : [readNetwork(facts, address, service, network, networks.signal)];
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
