import { UnsearchableAddressError, type MatcherCoin } from "./matcher-targets.js";
import type { NetworkName } from "@ckd/core/types.js";
import { normalizeBitcoinAddress } from "@ckd/public-data-providers/address-normalization.js";

/** The address profiles of Bitcoin, one per standard script type. */
const BITCOIN_ADDRESS_ADAPTERS = [
  "bitcoin-legacy",
  "bitcoin-nested-segwit",
  "bitcoin-native-segwit",
  "bitcoin-taproot",
] as const;
type BitcoinAddressAdapterId = (typeof BITCOIN_ADDRESS_ADAPTERS)[number];

export interface AddressSearchTarget {
  readonly input: string;
  readonly normalized: string;
  readonly adapterId: BitcoinAddressAdapterId;
  readonly network: NetworkName;
}

/** A refused address list; supplied text is deliberately absent from the diagnostic. */
export class AddressTargetError extends Error {
  readonly code = "address-target.invalid";
  constructor() {
    super("Enter valid Bitcoin addresses for the selected network.");
    this.name = "AddressTargetError";
  }
}

function invalid(): never {
  throw new AddressTargetError();
}

export function detectBitcoinAddressTarget(
  value: string,
  network: NetworkName,
): AddressSearchTarget {
  const input = value.trim();
  if (input.length === 0) return invalid();
  let normalized: string;
  try {
    normalized = normalizeBitcoinAddress(input, network);
  } catch {
    return invalid();
  }
  // A version 0 program of 32 bytes is P2WSH: a script's, which no single key of a phrase derives.
  if (/^(?:bc|tb)1q[ac-hj-np-z02-9]{58}$/iu.test(normalized))
    throw new UnsearchableAddressError(
      "a P2WSH address of a script, such as a multisig wallet, which no single key of a recovery phrase derives.",
    );
  if (network === "mainnet") {
    if (/^1[1-9A-HJ-NP-Za-km-z]{25,34}$/u.test(normalized))
      return { input, normalized, adapterId: "bitcoin-legacy", network };
    if (/^3[1-9A-HJ-NP-Za-km-z]{25,34}$/u.test(normalized))
      return { input, normalized, adapterId: "bitcoin-nested-segwit", network };
    if (/^bc1q[ac-hj-np-z02-9]{38}$/iu.test(normalized))
      return { input, normalized, adapterId: "bitcoin-native-segwit", network };
    if (/^bc1p[ac-hj-np-z02-9]{58}$/iu.test(normalized))
      return { input, normalized, adapterId: "bitcoin-taproot", network };
  } else {
    if (/^(?:m|n)[1-9A-HJ-NP-Za-km-z]{25,34}$/u.test(normalized))
      return { input, normalized, adapterId: "bitcoin-legacy", network };
    if (/^2[1-9A-HJ-NP-Za-km-z]{25,34}$/u.test(normalized))
      return { input, normalized, adapterId: "bitcoin-nested-segwit", network };
    if (/^tb1q[ac-hj-np-z02-9]{38}$/iu.test(normalized))
      return { input, normalized, adapterId: "bitcoin-native-segwit", network };
    if (/^tb1p[ac-hj-np-z02-9]{58}$/iu.test(normalized))
      return { input, normalized, adapterId: "bitcoin-taproot", network };
  }
  return invalid();
}

/** Bitcoin's part of the Wallet Matcher: an address of any of the four standard script types. */
export const BITCOIN_MATCHER: MatcherCoin = {
  recognize(value, network) {
    try {
      const target = detectBitcoinAddressTarget(value, network);
      return {
        input: value,
        normalized: target.normalized,
        network,
        adapterIds: [target.adapterId],
      };
    } catch (error) {
      if (error instanceof UnsearchableAddressError) throw error;
      return null;
    }
  },
  addressAdapters: BITCOIN_ADDRESS_ADAPTERS,
};
