import { bytesToHex, hexToBytes } from "@ckd/core/crypto.js";
import { materializeDescriptorKey } from "@ckd/core/descriptor-key.js";
import type { PsbtNetwork } from "./psbt.js";

/** A staged recovery's descriptor keys, and the multipath branch and index its address uses. */
export interface StagedDescriptorKeys {
  readonly primary: string;
  readonly recovery: string;
  readonly emergency: string;
  /** The multipath branch and the wildcard index whose keys the address commits to: 0 and 0. */
  readonly multipathChoice?: 0 | 1;
  readonly wildcardIndex?: number;
}

/**
 * Refuses descriptor keys that do not derive, at the address's multipath branch and wildcard index,
 * the keys the address commits to (`keys`: primary, first and second recovery, x-only under
 * Tapscript): the descriptor and the address then describe one wallet (AUD-036-API001).
 */
export function assertStagedDescriptorKeys(
  staged: StagedDescriptorKeys,
  keys: readonly [Uint8Array, Uint8Array, Uint8Array],
  network: PsbtNetwork,
  tapscript: boolean,
): void {
  const { multipathChoice = 0, wildcardIndex = 0 } = staged;
  const named = [
    ["primary", staged.primary, keys[0]],
    ["first recovery", staged.recovery, keys[1]],
    ["second recovery", staged.emergency, keys[2]],
  ] as const;
  for (const [role, value, key] of named) {
    const derived = hexToBytes(
      materializeDescriptorKey(value, network, multipathChoice, wildcardIndex),
    );
    if (bytesToHex(tapscript ? derived.slice(1) : derived) !== bytesToHex(key))
      throw new Error(
        `The ${role} descriptor key does not derive the ${role} key of the address at this branch and index.`,
      );
  }
}
