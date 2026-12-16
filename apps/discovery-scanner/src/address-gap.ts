import { BIP32_BRANCH_SIZE } from "@ckd/core/bip32-limits.js";

export const ADDRESS_DISCOVERY_GAP = 20;

/** Extends a scan to preserve a full empty gap of `gap` indexes after the last used address. */
export function extendAddressTarget(
  currentTarget: number,
  usedIndex: number,
  maximumCount = BIP32_BRANCH_SIZE,
  gap = ADDRESS_DISCOVERY_GAP,
): { target: number; truncated: boolean } {
  const desired = usedIndex + 1 + gap;
  return {
    target: Math.max(currentTarget, Math.min(maximumCount, desired)),
    truncated: desired > maximumCount,
  };
}

/**
 * The address targets of one scan section: each extended past a used address, remembering whether
 * the end of the index space cut one gap short, which the section then reports.
 */
export class AddressGapTracker {
  #truncated = false;

  /**
   * `target`, extended to keep a full gap of `gap` indexes (a look-ahead of its own, where a scan
   * has one) after the used address at `usedIndex`.
   */
  extend(
    target: number,
    usedIndex: number,
    maximumCount = BIP32_BRANCH_SIZE,
    gap = ADDRESS_DISCOVERY_GAP,
  ): number {
    const extension = extendAddressTarget(target, usedIndex, maximumCount, gap);
    this.#truncated ||= extension.truncated;
    return extension.target;
  }

  get truncated(): boolean {
    return this.#truncated;
  }

  /**
   * The state of a section whose addresses this tracker extended: partial once a gap was cut short,
   * since its addresses after the last used one were not all checked (AUD-035-FUN006).
   */
  get state(): "partial" | "complete" {
    return this.truncated ? "partial" : "complete";
  }

  /** The section's warning when a gap was cut short; undefined otherwise. */
  get warning(): string | undefined {
    return this.#truncated
      ? `A used address or stake key was found too close to the scan profile's maximum or the end of the BIP32 index space to complete its post-use gap (${ADDRESS_DISCOVERY_GAP} addresses) or look-ahead.`
      : undefined;
  }
}
