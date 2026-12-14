import { definesField, type PsbtChain, type PsbtMapScope } from "./inspector-coin.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { PsbtPair } from "./psbt-binary.js";

export type { PsbtMapScope } from "./inspector-coin.js";

/**
 * Whether the coin's PSBT format leaves a field type unknown: Dash Core v0, Litecoin Core, Bitcoin
 * Cash Node and libdogecoin pass the fields they do not define through, even when a Bitcoin
 * specification assigns the same type byte.
 */
export function isUnsupportedField(chain: PsbtChain, scope: PsbtMapScope, type: bigint): boolean {
  return !definesField(InspectorNetworkChoice.coin(chain).psbt.fields, scope, type);
}

/** Raw maps retain passthrough bytes; only this view may acquire protocol semantics. */
export class PsbtFieldRegistry {
  constructor(private readonly chain: PsbtChain) {}

  interpreted(map: readonly PsbtPair[], scope: PsbtMapScope): readonly PsbtPair[] {
    return map.filter(({ type }) => !isUnsupportedField(this.chain, scope, type));
  }

  /** Whether the coin's PSBT format defines field `type` of a `scope` map. */
  defines(scope: PsbtMapScope, type: bigint): boolean {
    return !isUnsupportedField(this.chain, scope, type);
  }
}
