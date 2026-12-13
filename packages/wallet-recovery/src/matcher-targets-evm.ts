// The Wallet Matcher's reading of a 0x address for the coins whose rows show Ethereum's address form
// (Ethereum Classic, Avalanche's C-Chain, BNB Smart Chain, Polygon): a 0x address whose EIP-55 case
// is valid, compared in lower case, which Ethereum's part reads too. Each such coin is searched on
// its own, so that each finding names the coin, and through a token the networks, it was found for.
import { EthereumAddress } from "@ckd/core/eip55.js";
import { singleKeyMatcher, type SingleKeyRecognition } from "./matcher-targets-single-key.js";
import type { MatcherCoin } from "./matcher-targets.js";

/** The reading of `value` as a 0x address of the adapters `adapterIds`, or null. */
export function evmAddressRecognition(
  value: string,
  adapterIds: readonly string[],
): SingleKeyRecognition | null {
  return EthereumAddress.accepts(value) ? { normalized: value.toLowerCase(), adapterIds } : null;
}

/** The matcher part of a coin whose every row shows a 0x address, mainnet only. */
export function evmAddressMatcher(adapterIds: readonly string[]): MatcherCoin {
  return singleKeyMatcher(adapterIds, (value) => evmAddressRecognition(value, adapterIds));
}
