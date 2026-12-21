import { materializeDescriptorKey } from "@ckd/core/descriptor-key.js";
import type { PsbtNetwork } from "./psbt-types.js";

/** A public key that two or more of a descriptor's key expressions give at one branch and index. */
export interface RepeatedPublicKey {
  /** The multipath branch the expressions are derived on. */
  readonly branch: 0 | 1;
  /** The 1-based places of the expressions in the list they were given in. */
  readonly keys: readonly number[];
  /** The key they give, in the form the descriptor's scripts compare: x-only under Taproot. */
  readonly publicKey: string;
}

/**
 * The public key that a descriptor key expression gives at `branch` and `index`: a plain key as
 * written, in lower case, an x-only one included; an xpub derived along its steps. Throws where the
 * expression does not derive (materializeDescriptorKey).
 */
export function derivedPublicKey(
  expression: string,
  network: PsbtNetwork,
  branch: 0 | 1,
  index: number,
): string {
  const bare = expression.replace(/^\[[^\]]+\]/u, "");
  return /^[0-9a-fA-F]{64}$/u.test(bare)
    ? bare.toLowerCase()
    : materializeDescriptorKey(expression, network, branch, index);
}

/**
 * The public keys that two or more of `expressions` give on each of `branches` at `index`, read
 * from the derived keys and never from how the expressions are written: `X/<0;1>/*` and `[a]X/0/*`
 * give one key on branch 0, whatever their origins. Under Taproot (`xOnly`) a key is compared as
 * the x-only key that its scripts and its output key hold.
 */
export function repeatedPublicKeys(
  expressions: readonly string[],
  network: PsbtNetwork,
  branches: readonly (0 | 1)[],
  index: number,
  xOnly: boolean,
): RepeatedPublicKey[] {
  return branches.flatMap((branch) => {
    const places = new Map<string, number[]>();
    expressions.forEach((expression, place) => {
      const derived = derivedPublicKey(expression, network, branch, index);
      const key = xOnly && derived.length === 66 ? derived.slice(2) : derived;
      places.set(key, [...(places.get(key) ?? []), place + 1]);
    });
    return [...places]
      .filter(([, keys]) => keys.length > 1)
      .map(([publicKey, keys]) => ({ branch, keys, publicKey }));
  });
}
