import type { DerivationResult } from "@ckd/core/types.js";
import type { CoinAdapter, CoinDerivationInput } from "./registry-base.js";

/** The row that an ownership test found: its index and its path. */
export interface OwnedAddressRow {
  readonly index: number;
  readonly path: string;
}

/** A coin variant with its derivation code, as the derivation worker runs it. */
export interface RuntimeCoinAdapter extends CoinAdapter {
  derive(input: CoinDerivationInput): DerivationResult | Promise<DerivationResult>;
  /**
   * For each of `addresses`, the row of the input's account whose payment address it is, found by
   * the account's own keys instead of by deriving rows, so at any index a row can have; null where
   * the account's keys do not own it. The account's keys are derived once for all of them. Only a
   * variant whose keys can tell their own addresses offers it.
   */
  ownedAddresses?(
    input: Omit<CoinDerivationInput, "start" | "count">,
    addresses: readonly string[],
  ): readonly (OwnedAddressRow | null)[];
  /**
   * For each of `addresses` (a target's normalized text), null when it is an address this variant
   * can own, else why not, without the line: the costly checks that the Wallet Matcher leaves to the
   * worker (WalletMatcherTarget.checkedBy), such as a Zcash receiver's point checks.
   */
  checkAddresses?(addresses: readonly string[]): readonly (string | null)[];
}
