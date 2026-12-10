import { nonEmptyLines } from "@ckd/core/text-lines.js";
// The targets of the Wallet Matcher, whatever coins a build has: one target per non-empty line, or
// one per receiver of a line's unified address, read by the first coin that knows it (and by any
// other that reads the same address the same way), none twice. A coin brings only its recognizer and its address profiles, so an edition
// with fewer coins composes the same rule from fewer parts.
import type { NetworkName } from "@ckd/core/types.js";
import type { WalletMatcherTarget } from "./matcher-types.js";

/**
 * The longest target line read: a Zcash unified address with unrecognised items, 509 characters in
 * zcash-test-vectors' unified_address.json, is the longest address here.
 */
const MAX_TARGET_LENGTH = 512;
/**
 * The most target lines read, so that a plan's checks and its searches stay bounded (CORE-50): each
 * line is compared in every structure searched, and some cost a check of their own. The page's
 * address field says it (apps/key-derivation/src/index.html, pinned by matcher-limits.test.ts). The
 * Zcash Orchard WebAssembly keeps a deliberate copy, MAX_RECEIVERS in
 * packages/zcash-orchard-wasm/rust/src/lib.rs, which tooling/verify-zcash-orchard-wasm.test.mjs
 * holds equal to this one: a change here needs that module's canonical rebuild.
 */
export const MAX_MATCHER_TARGETS = 1_000;

/** A target as a coin recognizes it; the matcher numbers it and names its line. */
export type RecognizedTarget = Omit<WalletMatcherTarget, "id" | "line">;

/**
 * A coin's refusal of an address it knows but cannot search, such as a Cardano address of a script:
 * its text says why, and the matcher prefixes the line, "Address N: …".
 */
export class UnsearchableAddressError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "UnsearchableAddressError";
  }
}

/** What a coin brings to the matcher. */
export interface MatcherCoin {
  /**
   * The target that `value` is for this coin, or one per receiver for an address that holds several
   * (a Zcash unified address), or null when the coin does not know it; it throws an
   * UnsearchableAddressError for an address of the coin that no row can show.
   */
  recognize(
    value: string,
    network: NetworkName,
  ): RecognizedTarget | readonly RecognizedTarget[] | null;
  /** Every address profile of the coin, searched for a payment address when all are forced. */
  readonly addressAdapters: readonly string[];
}

/**
 * The first coin's reading of `value`; a later coin that reads the same address the same way (an
 * address both Ethereum and Ethereum Classic use) adds its address profiles to it.
 */
function recognizedByAll(
  coins: readonly MatcherCoin[],
  value: string,
  network: NetworkName,
): readonly RecognizedTarget[] | null {
  const readings = coins.map((coin) => coin.recognize(value, network));
  const receivers = readings.find((reading) => Array.isArray(reading));
  if (receivers !== undefined) return receivers as readonly RecognizedTarget[];
  const [first, ...others] = readings.filter(
    (reading): reading is RecognizedTarget => reading !== null,
  );
  if (first === undefined) return null;
  const same = others.filter(
    (found) =>
      found.normalized === first.normalized &&
      found.fieldKeys === undefined &&
      first.fieldKeys === undefined,
  );
  return same.length === 0
    ? [first]
    : [
        {
          ...first,
          adapterIds: [...new Set([first, ...same].flatMap(({ adapterIds }) => adapterIds))],
        },
      ];
}

/** `run`'s result; a refusal of an address it knows (UnsearchableAddressError) names its line. */
function onLine<T>(place: number, run: () => T): T {
  try {
    return run();
  } catch (cause) {
    if (cause instanceof UnsearchableAddressError)
      throw new Error(`Address ${place}: ${cause.message}`, { cause });
    throw cause;
  }
}

/**
 * The targets of `input` for `coins`. A forced search tries a payment address with every address
 * profile of the build's coins; a target compared by its fields keeps its own. A unified address
 * gives a target per receiver, `address-N-<receiver>`, and only those not seen on an earlier line.
 */
export function detectMatcherTargets(
  input: string,
  network: NetworkName,
  forceAllProfiles: boolean,
  coins: readonly MatcherCoin[],
): WalletMatcherTarget[] {
  const values = nonEmptyLines(input);
  if (values.length === 0) throw new Error("Enter at least one known address.");
  if (values.length > MAX_MATCHER_TARGETS)
    throw new Error(
      `Enter at most ${MAX_MATCHER_TARGETS.toLocaleString("en-US")} known addresses.`,
    );
  const allAdapters = coins.flatMap(({ addressAdapters }) => addressAdapters);
  const seen = new Set<string>();
  return values.flatMap((value, index) => {
    const line = index + 1;
    // Refused before any recognizer decodes it, so that a long paste costs nothing (CORE-50).
    if (value.length > MAX_TARGET_LENGTH)
      throw new Error(`Address ${line} is longer than any supported address.`);
    const recognized = onLine(line, () => recognizedByAll(coins, value, network));
    if (recognized === null)
      throw new Error(`Address ${line} is not recognized for the selected network.`);
    const fresh = recognized.filter(({ normalized }) => !seen.has(normalized));
    if (fresh.length === 0) throw new Error(`Address ${line} duplicates an earlier address.`);
    const shared = recognized.flatMap(({ normalized, receiver }) =>
      receiver !== undefined && seen.has(normalized) ? [{ receiver, normalized }] : [],
    );
    for (const { normalized } of fresh) seen.add(normalized);
    return fresh.map((target, at) => {
      const widened =
        forceAllProfiles &&
        target.fieldKeys === undefined &&
        target.branches === undefined &&
        target.ownership === undefined;
      return {
        ...target,
        id:
          target.receiver === undefined
            ? `address-${line}`
            : `address-${line}-${target.receiver.toLowerCase()}`,
        line,
        adapterIds: widened ? allAdapters : target.adapterIds,
        ...(widened ? { coinAdapterIds: target.adapterIds } : {}),
        ...(at === 0 && shared.length > 0 ? { sharedReceivers: shared } : {}),
      };
    });
  });
}
