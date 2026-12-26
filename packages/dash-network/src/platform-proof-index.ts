import type { PlatformAddressSnapshot } from "./platform-address-source.js";
import type { PlatformAddressHistorySnapshot } from "./platform-address-history.js";

/**
 * Whether the index's counts of an address's incoming and outgoing transitions agree with the
 * transitions it listed: the same numbers when the whole list was read, and otherwise no fewer than
 * were seen (AUD-048-FUN009).
 */
export function directionCountsAgree(
  index: Pick<
    PlatformAddressHistorySnapshot,
    "transitions" | "totalTransitions" | "incomingTransitions" | "outgoingTransitions"
  >,
): boolean {
  const incoming = index.transitions.filter((transition) => transition.incoming).length;
  const outgoing = index.transitions.length - incoming;
  if (index.transitions.length < index.totalTransitions)
    return incoming <= index.incomingTransitions && outgoing <= index.outgoingTransitions;
  return incoming === index.incomingTransitions && outgoing === index.outgoingTransitions;
}

/** Compares indexed address accounting while retaining DAPI as the current-state authority. */
export class PlatformProofIndexReconciliation {
  readonly #agrees: boolean;

  constructor(
    proof: Pick<PlatformAddressSnapshot, "balanceCredits" | "nonce">,
    index: Pick<PlatformAddressHistorySnapshot, "explorerBalanceCredits" | "explorerNonce">,
  ) {
    // Heights can differ even when values agree; indexed history never replaces proof state.
    this.#agrees =
      proof.balanceCredits === index.explorerBalanceCredits &&
      proof.nonce === BigInt(index.explorerNonce);
  }

  get agrees(): boolean {
    return this.#agrees;
  }

  get status(): "proof_and_index_agree" | "proof_takes_precedence" {
    return this.#agrees ? "proof_and_index_agree" : "proof_takes_precedence";
  }
}
