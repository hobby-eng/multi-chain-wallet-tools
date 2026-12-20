// The choices of a policy request that name one of a fixed list, admitted before anything is built.

import { HASHLOCK_KINDS } from "./descriptor-fragments.js";

const POLICY_MODES = [
  "locked-multisig",
  "delayed-recovery",
  "delayed-recovery-multisig",
  "backup-committee",
  "escalating-recovery",
  "decaying-multisig",
  "expanding-multisig",
  "staged-recovery",
  "htlc",
  "custom-miniscript",
] as const;

/** The spending policies the builder makes. */
export type PolicyMode = (typeof POLICY_MODES)[number];

/** The choices of a policy request that admitPolicyChoices checks, whatever their type. */
interface PolicyChoices {
  readonly mode?: unknown;
  readonly keyOrder?: unknown;
  readonly bitcoinWrapper?: unknown;
  readonly customContext?: unknown;
  readonly hashKind?: unknown;
}

/**
 * Refuses every choice outside its list before a key is read. The page's menus offer only listed
 * values, but a program calling buildPolicy would otherwise get another policy than it asked for:
 * an unknown mode built the locked multisig preset and an unknown key order the supplied order
 * (AUD-035-API001). An absent optional choice keeps its documented default; lock kinds are
 * refused by PolicyLock.kind.
 */
export function admitPolicyChoices(request: PolicyChoices): void {
  const choices: readonly [unknown, readonly unknown[], string, boolean][] = [
    [request.mode, POLICY_MODES, "policy mode", true],
    [request.keyOrder, ["supplied", "bip67"], "key order", true],
    [request.bitcoinWrapper, ["p2wsh", "p2sh", "p2tr", "p2tr-musig2"], "wrapper", false],
    [request.customContext, ["p2wsh", "tapscript"], "custom Miniscript context", true],
    [request.hashKind, HASHLOCK_KINDS, "hashlock kind", true],
  ];
  for (const [value, allowed, name, optional] of choices)
    if (!(optional && value === undefined) && !allowed.includes(value))
      throw new Error(`The ${name} is not one the policy builder offers.`);
  // Choices that each exist but contradict one another build another output than the request
  // names (AUD-037-API007). A custom Miniscript is written for one output: P2WSH Miniscript for a
  // native P2WSH output, Tapscript Miniscript for a Taproot one.
  if (request.mode === "custom-miniscript") {
    const output = request.customContext === "tapscript" ? "p2tr" : "p2wsh";
    if (request.bitcoinWrapper !== output)
      throw new Error(
        "The custom Miniscript context and the output form disagree: P2WSH Miniscript builds a native P2WSH output, Tapscript Miniscript a Taproot one.",
      );
  } else if (request.bitcoinWrapper === "p2tr-musig2" && request.keyOrder === "supplied")
    // BIP327 KeySort orders MuSig2's keys before KeyAgg, whatever order they came in.
    throw new Error("MuSig2 sorts its keys itself (BIP327 KeySort): choose the sorted key order.");
}
