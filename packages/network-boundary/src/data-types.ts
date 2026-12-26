import type { NetworkName } from "@ckd/core/types.js";

export type RecoveryNetwork = NetworkName;
/**
 * An address's activity summary in one asset: totals in the asset's atomic unit as decimal text,
 * dates, and counts. A field the provider did not give is null, and `status` says whether the
 * summary is complete, partial, unavailable or unsupported, so unknown never reads as zero.
 */
export interface RecoveryHistory {
  asset: string;
  atomicUnit: string;
  decimals: number;
  status: "complete" | "partial" | "unavailable" | "unsupported";
  source: string;
  scope: string;
  note: string;
  totalReceivedAtomic: string | null;
  totalSentAtomic: string | null;
  totalFeesAtomic: string | null;
  firstSeen: string | null;
  lastSeen: string | null;
  firstReceived: string | null;
  lastReceived: string | null;
  firstSpent: string | null;
  lastSpent: string | null;
  transactionCount: number | null;
  pendingTransactionCount: number | null;
  /**
   * Where the network numbers its accounts apart from the address (a Hedera token's history): the
   * accounts whose transactions were read, found when the history was, so that a total counts the
   * same transactions once whatever the balance read found; absent elsewhere.
   */
  accountIds?: readonly string[];
}
/**
 * A UTXO address's balance in atomic units (satoshis, duffs) as decimal text, pending transactions
 * included, and its transaction count.
 */
export interface UtxoAddressView {
  address: string;
  balance: string;
  transactionCount: number;
}
/**
 * An EVM account's native balance in the chain's smallest unit (wei) and its nonce, both as decimal
 * text.
 */
export interface EvmAccountView {
  address: string;
  balance: string;
  nonce: string;
}
/** The EVM accounts of one batch, in the order asked, read at `blockNumber` (decimal text). */
export interface EvmAccountBatchView {
  /** The EIP-155 chain id that the endpoint reported, in decimal; the provider checked it. */
  chainId: string;
  entries: EvmAccountView[];
  blockNumber: string;
}
/** One address of an account coin as its network holds it now. */
export interface AccountStateView {
  address: string;
  /** Whether the network holds the account: funded, activated or created on chain. */
  exists: boolean;
  /** Whether the address was ever used as far as the provider shows: it exists or has a transaction. */
  used: boolean;
  /** The native balance in atomic units, as decimal text; "0" for an account that does not exist. */
  balance: string;
  /** The account's sequence number as decimal text, where the coin has one; null otherwise. */
  sequence: string | null;
  /**
   * Where the network numbers its accounts apart from the address (Hedera's 0.0.N): the accounts
   * the address finds, in ascending order of their numbers, each with its balance in atomic units
   * (`balance` is their sum), so that a total counts an account that two addresses find once;
   * absent on other coins.
   */
  accounts?: NumberedAccountView[];
  /**
   * The deleted accounts the address finds, in ascending order of their numbers, so that a live and
   * a deleted read of one account are seen to disagree; absent where it finds none.
   */
  deletedAccounts?: string[];
}
/** An account a network numbers (Hedera's 0.0.N) and its balance in atomic units, as decimal text. */
export interface NumberedAccountView {
  id: string;
  balance: string;
}
/** The current state of a batch of addresses of one account coin. */
export interface AccountStatesView {
  /** The account coin's id, such as "solana". */
  coin: string;
  /**
   * The ledger, slot or block the provider read, as decimal text; null where it reports none.
   * Where it read the addresses one at a time at several heights, the highest of them.
   */
  height: string | null;
  /** The lowest of those heights, where there were several (AUD-042-API007); absent otherwise. */
  lowestHeight?: string;
  /** One entry per requested address, in the request's order. */
  entries: AccountStateView[];
}
/** One address's balance of a token on one network (token.balances). */
export interface TokenBalanceView {
  address: string;
  /** The balance in the token's atomic units at the view's decimals, as decimal text. */
  balance: string;
  /**
   * Whether the network shows the address used the token: it holds some, or still has a token
   * account, trust line, association or storage registration of it. A network that keeps no such
   * record (ERC-20, TRC-20, a bank balance) shows only a balance held now.
   */
  used: boolean;
  /**
   * On a network that numbers its accounts (Hedera's 0.0.N), the live accounts the address finds,
   * in ascending order, each with its balance of the token, zero where it holds none (`balance` is
   * their sum), so that a total counts an account two addresses find once, its history too; absent
   * on other networks.
   */
  accounts?: NumberedAccountView[];
  /** The deleted accounts the address finds, as an account state lists them. */
  deletedAccounts?: string[];
  /**
   * Present where the network's amount is finer than the places the tools write (the XRP Ledger)
   * and `balance` is rounded toward zero, to zero perhaps.
   */
  rounded?: true;
}
/** The balances of one token on one network for a batch of addresses. */
export interface TokenBalancesView {
  /** The token's id, such as "usdc". */
  token: string;
  /** The network's coin id, such as "base". */
  coin: string;
  /** The token's identifier on the network, as the token table names it. */
  id: string;
  /**
   * The decimal places of the balances: the token table's, or on a network of decimal floats (the
   * XRP Ledger) the places its amounts need.
   */
  decimals: number;
  /** The block, ledger or slot the provider read, as decimal text; null where it reports none. */
  height: string | null;
  /** One entry per requested address, in the request's order. */
  entries: TokenBalanceView[];
}
/** The most UTXO addresses one balance request asks for. */
export const RECOVERY_UTXO_ADDRESS_BATCH = 100;
/** The most EVM accounts one balance request asks for. */
export const RECOVERY_EVM_ACCOUNT_BATCH = 100;
/** The most stake addresses one cardano.stake-accounts request asks for. */
export const RECOVERY_CARDANO_STAKE_BATCH = 10;
/** One native asset of a Cardano amount: its unit (policy id and name, hex) and its quantity. */
export interface CardanoAssetView {
  readonly unit: string;
  readonly quantity: string;
}
/** A Cardano stake account (cardano.stake-accounts), one per stake address asked, in order. */
export interface CardanoStakeAccountView {
  readonly stakeAddress: string;
  /** Whether the chain has ever seen it; an unseen account holds nothing. */
  readonly seen: boolean;
  readonly registered: boolean;
  /** Lovelace at every address naming the stake key plus withdrawable rewards, as decimal text. */
  readonly controlled: string;
  readonly withdrawable: string;
  readonly pool: string | null;
  readonly drep: string | null;
}
/** One unspent output at an address that names a stake key. */
export interface CardanoUtxoView {
  readonly address: string;
  readonly txHash: string;
  readonly outputIndex: number;
  readonly lovelace: string;
  readonly assets: readonly CardanoAssetView[];
}
/**
 * The addresses and unspent outputs under one stake key (cardano.stake-account-detail), each list
 * marked incomplete when it may hold more than was read; the height of the latest block read
 * before its unspent outputs, as decimal text: they are the outputs of that block or a later one.
 * In a complete address list, every output's address is listed.
 */
export interface CardanoStakeAccountDetailView {
  readonly stakeAddress: string;
  readonly height: string;
  readonly addresses: readonly string[];
  readonly addressesComplete: boolean;
  readonly utxos: readonly CardanoUtxoView[];
  readonly utxosComplete: boolean;
}
