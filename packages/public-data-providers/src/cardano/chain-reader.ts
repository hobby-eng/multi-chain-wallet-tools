// What the connected tools read of Cardano mainnet: the checked values that the reads of the reader
// of the Blockfrost-compatible API (blockfrost.ts) return, in no provider's own form. The reader is
// the one provider and has no interface: a second provider brings that seam (CORE-13).

/** One native asset of an amount: its unit (policy id and asset name, hex) and its quantity. */
export interface CardanoAsset {
  /** The policy id (56 hex digits) followed by the asset name (0 to 64 hex digits). */
  readonly unit: string;
  /** A non-negative integer as decimal text. */
  readonly quantity: string;
}

/** An amount of ADA and native assets, each unit once, in the order the provider gave them. */
export interface CardanoAmount {
  /** Lovelace as decimal text. */
  readonly lovelace: string;
  readonly assets: readonly CardanoAsset[];
}

/** A stake account (reward address) and what the chain holds for it. */
export interface CardanoStakeAccount {
  /** The canonical stake address (stake1…) that was asked for. */
  readonly stakeAddress: string;
  /** Whether the chain has ever seen it: an output named it or a certificate used it. */
  readonly seen: boolean;
  readonly registered: boolean;
  /** Lovelace at every address naming the stake key plus withdrawable rewards, as the provider sums them. */
  readonly controlled: string;
  /** Rewards not withdrawn yet, in lovelace. */
  readonly withdrawable: string;
  /** The bech32 id of the pool it delegates to, or null. */
  readonly pool: string | null;
  /** The DRep it delegates its vote to (a bech32 id or one of the two predefined DReps), or null. */
  readonly drep: string | null;
}

/** One unspent output at an address that names a stake key. */
export interface CardanoUtxo {
  readonly address: string;
  /** The transaction hash, 64 lower-case hex digits. */
  readonly txHash: string;
  readonly outputIndex: number;
  readonly lovelace: string;
  readonly assets: readonly CardanoAsset[];
}

/**
 * The addresses and unspent outputs under one stake key, each list read page by page up to
 * CARDANO_FACTS.maxPages; a list that may hold more is marked incomplete, never cut silently. The
 * unspent outputs are marked incomplete too when the chain moved during both reads of them: they
 * are then no state of one moment, and may lack entries or hold some that left the list meanwhile.
 * The address list only grows at its end, so no move of the chain can make it so.
 */
export interface CardanoStakeAccountDetail {
  readonly stakeAddress: string;
  /**
   * The latest block's height, as decimal text, read before the unspent outputs: they are the
   * outputs of that block or of a later one.
   */
  readonly height: string;
  /** Every address that ever named the stake key: base addresses of that key and pointer addresses. */
  readonly addresses: readonly string[];
  readonly addressesComplete: boolean;
  readonly utxos: readonly CardanoUtxo[];
  readonly utxosComplete: boolean;
}

/** What an address or a stake account received and sent over its lifetime, and in how many transactions. */
export interface CardanoTotals {
  readonly received: CardanoAmount;
  readonly sent: CardanoAmount;
  readonly transactions: number;
}

/** One address: its balance now, its stake address and its lifetime totals. */
export interface CardanoAddressSummary {
  /** The canonical address that was asked for. */
  readonly address: string;
  /** Whether the chain has ever seen it; an unseen address holds nothing and has no totals. */
  readonly seen: boolean;
  readonly balance: CardanoAmount;
  /**
   * The stake address it names: decoded from a base address and confirmed by the provider, the
   * provider's for a pointer address, null for an enterprise address.
   */
  readonly stakeAddress: string | null;
  /** Whether its payment credential is a script's hash. */
  readonly script: boolean;
  readonly totals: CardanoTotals | null;
}

/** A stake account with the lifetime totals, addresses and native assets of every address naming it. */
export interface CardanoStakeAccountSummary {
  readonly account: CardanoStakeAccount;
  /** Null for an account the chain has not seen. */
  readonly totals: CardanoTotals | null;
  readonly addresses: readonly string[];
  readonly addressesComplete: boolean;
  /**
   * The sums of the native assets held at those addresses now, marked incomplete as the unspent
   * outputs are (CardanoStakeAccountDetail): also when the chain moved during both reads of them.
   */
  readonly assets: readonly CardanoAsset[];
  readonly assetsComplete: boolean;
}

/**
 * How a transaction moved an address's funds: it received outputs only, it spent inputs and sent
 * some elsewhere, every output it made went back to the address, or the address appears only as a
 * referenced or unspent collateral input.
 */
export type CardanoDirection = "received" | "sent" | "self" | "related";

/** One transaction as one address saw it. */
export interface CardanoTransaction {
  readonly hash: string;
  readonly height: number;
  /** The block's time, in seconds since the Unix epoch. */
  readonly time: number;
  /** False for a transaction whose script failed, which took its collateral instead. */
  readonly valid: boolean;
  readonly direction: CardanoDirection;
  /** Lovelace that the address received, and spent, in this transaction. */
  readonly received: string;
  readonly spent: string;
  /** received − spent, in lovelace, as signed decimal text. */
  readonly net: string;
  /** The transaction's fee, where the address funded inputs of it; null otherwise. */
  readonly fee: string | null;
  /** How many native assets the transaction changed the address's holding of. */
  readonly assetsMoved: number;
}

/**
 * The newest transactions of an address, newest first, up to the limit asked for, and how many it
 * has in all. When they are all of them, they add up to the address's totals and balance.
 */
export interface CardanoAddressHistory {
  readonly transactions: readonly CardanoTransaction[];
  readonly total: number;
  /**
   * The block time of the address's first transaction, in seconds; null when it has none, or when
   * `listed` says that the list is not whole.
   */
  readonly firstTime: number | null;
  /**
   * Present where the provider's list ended with another number of transactions than the address's
   * count: how many it held. Which one is missing is unknown, the newest perhaps, so no transaction
   * and no date is given.
   */
  readonly listed?: number;
}
