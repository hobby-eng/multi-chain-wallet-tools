import { buildPolicy } from "../src/policy.js";

/** A custom Miniscript context of the policy builder. */
export type CustomContext = "p2wsh" | "tapscript";

/** The policy builder's custom Miniscript `miniscript` on Bitcoin mainnet in `context`. */
export function customPolicy(
  context: CustomContext,
  miniscript: string,
): ReturnType<typeof buildPolicy> {
  return buildPolicy({
    chain: "bitcoin",
    network: "mainnet",
    required: 1,
    publicKeys: [],
    lockKind: "none",
    lockValue: 0,
    bitcoinWrapper: context === "tapscript" ? "p2tr" : "p2wsh",
    mode: "custom-miniscript",
    customMiniscript: miniscript,
    customContext: context,
  });
}
