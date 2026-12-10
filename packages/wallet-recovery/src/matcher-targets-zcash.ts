import { ZCASH_ADDRESS, ZCASH_SHIELDED_PROFILE } from "@ckd/coins/zcash/profiles.js";
import { orchardAddressText } from "@ckd/coins/zcash/orchard-address.js";
import { readSaplingAddress, saplingAddressText } from "@ckd/coins/zcash/sapling-address.js";
import { zcashTransparentAddress } from "@ckd/coins/zcash/transparent.js";
import { decodeUnified, type DecodedUnified } from "@ckd/coins/zcash/unified.js";
import { base58Hash } from "@ckd/core/crypto.js";
import {
  UnsearchableAddressError,
  type MatcherCoin,
  type RecognizedTarget,
} from "./matcher-targets.js";

/**
 * Zcash's part of the Wallet Matcher, mainnet only. A transparent t1… address is searched under the
 * transparent variant. A Sapling address (zs1…) is searched under the shielded variant by the
 * ownership test of each searched account's keys (WalletMatcherTarget.ownership), which finds it at
 * any diversifier index up to 2^31 − 1, the rows' own bound. A unified address (u1…, ZIP-316
 * Revision 0) gives a target per receiver, each searched on its own: its Orchard receiver as the
 * unified address of that receiver alone and its Sapling receiver as its zs1 text, both by
 * ownership, and its transparent P2PKH receiver as its t1 text among the receive addresses of the
 * index range. A P2SH receiver gives none, since no phrase derives a script, and items of unknown
 * typecodes none, since ZIP-316 has a consumer ignore them. A unified address that ZIP-316 makes a
 * consumer refuse is refused with the decoder's reason, and a zs1 text whose bytes are no Sapling
 * address as malformed. The shielded receivers' point checks are left to the worker
 * (WalletMatcherTarget.checkedBy), where the Orchard module is. Testnet texts are not recognized.
 */
const TRANSPARENT = ["zcash"];
const SHIELDED = [ZCASH_SHIELDED_PROFILE.adapterId];
/** The HRP of a unified address on mainnet, and the decoder's codes of a text that is none. */
const UNIFIED_PREFIX = "u1";
const NOT_UNIFIED: readonly string[] = ["zcash.unified.bech32m", "zcash.unified.prefix"];
/** A unified address's transparent receiver: searched among the receive rows of the range. */
const RECEIVE_ONLY = Object.freeze({ receive: Object.freeze([0]), change: Object.freeze([]) });

/** The refusal of a zs1 text whose bytes are no Sapling address. */
const MALFORMED =
  "a malformed Sapling address: its bytes are no diversifier and transmission key of an address.";

/** The target of a shielded receiver whose text is `normalized`, its checks left to the worker. */
function shieldedTarget(
  value: string,
  normalized: string,
  receiver?: "Orchard" | "Sapling",
): RecognizedTarget {
  return {
    input: value,
    network: "mainnet",
    normalized,
    adapterIds: SHIELDED,
    ownership: true,
    checkedBy: ZCASH_SHIELDED_PROFILE.adapterId,
    ...(receiver === undefined ? {} : { receiver }),
  };
}

/** The unified address `value` decoded, or null when it is no mainnet unified address. */
function decodedUnified(value: string): DecodedUnified | null {
  try {
    return decodeUnified("address", value, "deferred");
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (typeof code === "string" && NOT_UNIFIED.includes(code)) return null;
    // The decoder's own refusals say which rule of ZIP-316 the text breaks, and quote none of it.
    if (typeof code !== "string" || !code.startsWith("zcash.unified.")) throw error;
    throw new UnsearchableAddressError(error instanceof Error ? error.message : code);
  }
}

/**
 * The targets of the unified address `value`, one per receiver searched. Revision 0 always holds a
 * Sapling or an Orchard receiver, so there is at least one.
 */
function unifiedTargets(value: string): readonly RecognizedTarget[] | null {
  const decoded = decodedUnified(value);
  if (decoded === null) return null;
  try {
    const { orchard, sapling, p2pkh } = decoded;
    return [
      ...(orchard === undefined
        ? []
        : [shieldedTarget(value, orchardAddressText(orchard), "Orchard")]),
      ...(sapling === undefined
        ? []
        : [shieldedTarget(value, saplingAddressText(sapling), "Sapling")]),
      ...(p2pkh === undefined
        ? []
        : [
            {
              input: value,
              network: "mainnet" as const,
              normalized: zcashTransparentAddress(p2pkh),
              adapterIds: TRANSPARENT,
              branches: RECEIVE_ONLY,
              receiver: "transparent" as const,
            },
          ]),
    ];
  } finally {
    decoded.wipe();
  }
}

export const ZCASH_MATCHER: MatcherCoin = {
  recognize: (value, network) => {
    if (network !== "mainnet") return null;
    if (base58Hash(value, ZCASH_ADDRESS.t1) !== null)
      return { input: value, network, normalized: value, adapterIds: TRANSPARENT };
    const sapling = readSaplingAddress(value, "deferred");
    if (sapling === "malformed") throw new UnsearchableAddressError(MALFORMED);
    if (sapling instanceof Uint8Array) {
      try {
        return shieldedTarget(value, saplingAddressText(sapling));
      } finally {
        sapling.fill(0);
      }
    }
    return value.toLowerCase().startsWith(UNIFIED_PREFIX) ? unifiedTargets(value) : null;
  },
  addressAdapters: TRANSPARENT,
};
