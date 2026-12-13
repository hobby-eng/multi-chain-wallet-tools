// The rows of the tokens as the connected tools read them, built from the one token table (the
// Deriver's stablecoins.json), the network tables (evm-networks.json, account-coins.json) and the
// token provider table (token-providers.json): a token's balances come from its network's own
// endpoint, so that no endpoint is written twice, and its history from the provider the token
// provider table names. Pure and without imports, so that the build tooling (tooling/
// stablecoins.mjs) and the development list (token-networks.ts) build the same rows.
import type { TokenNetworkFacts } from "./token-facts.js";

/** A network of a token, as the token table writes it. */
interface TableNetwork {
  readonly network: string;
  readonly name: string;
  readonly displayName?: string;
  readonly issuer: string;
  readonly chainId?: number;
  readonly standard: string;
  readonly idLabel: string;
  readonly id: string;
  readonly code?: string;
  readonly tokenProgram?: string;
  readonly decimals: number | null;
  readonly feeCoin: string;
}

/** A token of the token table. */
interface TableToken {
  readonly label: string;
  readonly symbol: string;
  readonly issuer: string;
  readonly networks: readonly TableNetwork[];
}

/** An EVM network of the EVM network table, as far as its tokens need it. */
interface EvmRow {
  readonly networks: { readonly mainnet: { readonly chainId: number; readonly rpc: string } };
}

/** An account coin of the account coin table, as far as its tokens need it. */
interface AccountRow {
  readonly api: string;
  readonly endpoint: string;
  readonly batch: number;
  readonly addressesPerRequest: number;
  readonly pace?: number;
}

/** A network's row of the token provider table. */
interface ProviderRow {
  readonly balance: string;
  readonly history?: {
    readonly api: string;
    readonly endpoint?: string;
    readonly operator?: string;
    readonly pace?: number;
    readonly incomplete?: string;
  };
}

/** The tables a token's rows are built from. */
export interface TokenTables {
  readonly tokens: Readonly<Record<string, TableToken>>;
  readonly evm: Readonly<Record<string, EvmRow>>;
  readonly accounts: Readonly<Record<string, AccountRow>>;
  readonly providers: Readonly<Record<string, ProviderRow>>;
  /** The most addresses one EVM request carries (RECOVERY_EVM_ACCOUNT_BATCH). */
  readonly evmBatch: number;
}

/** How the network `network` reads balances: its own endpoint, batch and pace. */
function balanceOf(tables: TokenTables, network: TableNetwork, api: string) {
  const evm = tables.evm[network.network];
  if (evm !== undefined) {
    const { chainId, rpc } = evm.networks.mainnet;
    if (chainId !== network.chainId)
      throw new Error(`The token table's chain id of ${network.network} is not its network's.`);
    return {
      api,
      form: "evm",
      endpoint: rpc,
      batch: tables.evmBatch,
      addressesPerRequest: tables.evmBatch,
    };
  }
  const account = tables.accounts[network.network];
  if (account === undefined) throw new Error(`No network table holds ${network.network}.`);
  return {
    api,
    form: account.api,
    endpoint: account.endpoint,
    batch: account.batch,
    addressesPerRequest: account.addressesPerRequest,
    ...(account.pace === undefined ? {} : { pace: account.pace }),
  };
}

/**
 * The history provider of a network: the provider table's, on the network's own endpoint and at
 * its pace where the table names no other endpoint or pace.
 */
function historyOf(
  history: NonNullable<ProviderRow["history"]>,
  balance: { readonly endpoint: string; readonly pace?: number },
) {
  const endpoint = history.endpoint ?? balance.endpoint;
  const pace = history.pace ?? (history.endpoint === undefined ? balance.pace : undefined);
  return {
    api: history.api,
    endpoint,
    operator: history.operator ?? new URL(endpoint).host,
    ...(pace === undefined ? {} : { pace }),
    ...(history.incomplete === undefined ? {} : { incomplete: history.incomplete }),
  };
}

/** The row of `token`'s network `network`, refused when a table lacks it. */
function rowOf(
  tables: TokenTables,
  token: string,
  facts: TableToken,
  network: TableNetwork,
): TokenNetworkFacts {
  const provider = tables.providers[network.network];
  if (provider === undefined) throw new Error(`No token provider of ${network.network}.`);
  const balance = balanceOf(tables, network, provider.balance);
  return {
    token,
    symbol: facts.symbol,
    label: facts.label,
    network: network.network,
    name: network.name,
    ...(network.displayName === undefined ? {} : { displayName: network.displayName }),
    tokenIssuer: facts.issuer,
    issuer: network.issuer,
    standard: network.standard,
    idLabel: network.idLabel,
    id: network.id,
    ...(network.code === undefined ? {} : { code: network.code }),
    ...(network.tokenProgram === undefined ? {} : { tokenProgram: network.tokenProgram }),
    decimals: network.decimals,
    feeCoin: network.feeCoin,
    ...(network.chainId === undefined ? {} : { chainId: network.chainId }),
    balance,
    ...(provider.history === undefined ? {} : { history: historyOf(provider.history, balance) }),
  };
}

/**
 * The rows of every token of `tables` whose network `hasNetwork` admits, each token's networks in
 * the token table's order, the tokens in theirs.
 */
export function tokenNetworkRows(
  tables: TokenTables,
  hasToken: (token: string) => boolean = () => true,
  hasNetwork: (network: string) => boolean = () => true,
): TokenNetworkFacts[] {
  return Object.entries(tables.tokens)
    .filter(([token]) => hasToken(token))
    .flatMap(([token, facts]) =>
      facts.networks
        .filter(({ network }) => hasNetwork(network))
        .map((network) => rowOf(tables, token, facts, network)),
    );
}
