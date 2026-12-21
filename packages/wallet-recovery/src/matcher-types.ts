import type { NetworkName } from "@ckd/core/types.js";

/**
 * The receiver of a unified address that a target stands for, as the page names it: only the
 * coin's own target module spells these, so an edition without that coin ships none of them.
 */
export type MatcherReceiver = "Orchard" | "Sapling" | "transparent";

/** A receiver of a unified address line that an earlier line already holds. */
export interface SharedReceiver {
  readonly receiver: MatcherReceiver;
  readonly normalized: string;
}

export interface WalletMatcherTarget {
  readonly id: string;
  /** The input line that the target comes from, counted from 1, which findings and refusals name. */
  readonly line: number;
  /** When present, the receiver of the line's unified address that the target stands for. */
  readonly receiver?: MatcherReceiver;
  /**
   * The receivers of the line's unified address that an earlier line already holds, on the line's
   * first target: they are searched as that line's targets, and a finding of their address counts
   * for this line too, so that one not found is named for this line as well.
   */
  readonly sharedReceivers?: readonly SharedReceiver[];
  readonly input: string;
  readonly normalized: string;
  readonly network: NetworkName;
  readonly adapterIds: readonly string[];
  /**
   * The adapters of the coin that read the address, when a search of every profile has widened
   * adapterIds beyond them; the selected coin is checked against these.
   */
  readonly coinAdapterIds?: readonly string[];
  /** When present, compare these derived public fields instead of a payment address. */
  readonly fieldKeys?: readonly string[];
  /**
   * When present, the only branches whose rows can show the address, such as Cardano's roles: the
   * receive ones always, the change ones only when change addresses are searched. Such a target
   * keeps its own adapters in a search of every coin.
   */
  readonly branches?: TargetBranches;
  /**
   * When present, the address is tested by ownership alone (address-search.ts
   * ResultTarget.ownership), at any index that each searched account's rows can have, and no row is
   * derived for it. Such a target keeps its own adapters in a search of every coin.
   */
  readonly ownership?: true;
  /**
   * When present, the adapter whose worker makes the address's costly checks
   * (RuntimeCoinAdapter.checkAddresses, such as a Zcash receiver's point checks): the plan has them
   * made in the worker before any seed is made, and refuses the search, naming the line, for an
   * address they refuse.
   */
  readonly checkedBy?: string;
}

/** The branches of a target's rows: receive ones, and change ones searched only on request. */
export interface TargetBranches {
  readonly receive: readonly number[];
  readonly change: readonly number[];
}

/**
 * Reads the Wallet Matcher's typed target as the targets of the coin variants that could own it on
 * `network`; with `forceAllProfiles`, of every variant of its coin.
 */
export type WalletMatcherTargetDetector = (
  input: string,
  network: NetworkName,
  forceAllProfiles: boolean,
) => WalletMatcherTarget[];
