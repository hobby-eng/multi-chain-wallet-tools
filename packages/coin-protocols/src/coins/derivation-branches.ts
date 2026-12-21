import type { CoinAdapter } from "./registry-base.js";

/** Display identities of the receive/change and optional CoinJoin derivation branches. */
export type ResultBranch = "receive" | "change" | "coinjoin-external" | "coinjoin-internal";

/** A branch number and its worker adapter, when the selected protocol delegates that branch. */
export interface ResultBranchPlan {
  readonly kind: ResultBranch;
  readonly branch: number;
  readonly workerAdapterId?: string;
}

/** The words for the addresses of each kind of branch, as the result tabs name them. */
const BRANCH_NAMES: Readonly<Record<ResultBranch, string>> = {
  receive: "receive",
  change: "change",
  "coinjoin-external": "CoinJoin external",
  "coinjoin-internal": "CoinJoin internal",
};

/** The word for the addresses of the branch chosen on a type without a receive role. */
const SELECTED_BRANCH_NAME = "selected";

/**
 * The word for the addresses of `plan` in a sentence, such as "change" in "Found at index 3 of the
 * change addresses". A plan's kind only picks its result tab: a type without a receive and change
 * pair shows its one branch in the receive tab, whatever that branch is. That branch takes the word
 * that the type's branch choice gives it, such as Cardano's "stake", or else "selected", since a
 * type that names no role, such as Ethereum with its address branch, has no receive addresses.
 */
export function branchName(
  adapter: Pick<CoinAdapter, "addressBranches" | "branchControl">,
  plan: ResultBranchPlan,
): string {
  if (plan.kind !== "receive" || adapter.addressBranches !== undefined)
    return BRANCH_NAMES[plan.kind];
  const option = adapter.branchControl?.options?.find(({ value }) => value === plan.branch);
  return option?.branchName ?? SELECTED_BRANCH_NAME;
}

/**
 * Owns the metadata-based branch plan shared by derivation, signing and private-key encryption.
 * @help concept-receive-and-change
 */
export class DerivationBranches {
  readonly #plans: readonly ResultBranchPlan[];

  /**
   * Snapshot the selected branch and optional change/CoinJoin branches. Protocols without an
   * address-branch pair preserve `selectedBranch`; branch numbers are derivation-path indexes.
   */
  constructor(
    adapter: Pick<CoinAdapter, "addressBranches" | "coinJoin" | "token">,
    selectedBranch: number,
    includeChange: boolean,
    includeCoinJoin = false,
  ) {
    // A token's entry derives, searches and signs with its host coin's variant.
    const host = adapter.token?.hostAdapterId;
    const delegated = host === undefined ? {} : { workerAdapterId: host };
    const plans: ResultBranchPlan[] =
      includeChange && adapter.addressBranches !== undefined
        ? [
            { kind: "receive", branch: adapter.addressBranches.receive, ...delegated },
            { kind: "change", branch: adapter.addressBranches.change, ...delegated },
          ]
        : // The receive tab shows the one branch; branchName names its addresses.
          [{ kind: "receive", branch: selectedBranch, ...delegated }];
    if (includeCoinJoin && adapter.coinJoin !== undefined) {
      const { branches, workerAdapterId } = adapter.coinJoin;
      plans.push(
        { kind: "coinjoin-external", branch: branches.external, workerAdapterId },
        { kind: "coinjoin-internal", branch: branches.internal, workerAdapterId },
      );
    }
    this.#plans = Object.freeze(plans.map((plan) => Object.freeze(plan)));
  }

  /** Ordered, immutable captured branches; reading them needs no wallet secret. */
  get plans(): readonly ResultBranchPlan[] {
    return this.#plans;
  }

  /** Branches of the separate CoinJoin workspace, retaining the delegated worker adapter. */
  get coinJoin(): readonly ResultBranchPlan[] {
    return this.#plans.filter(
      ({ kind }) => kind === "coinjoin-external" || kind === "coinjoin-internal",
    );
  }
}
