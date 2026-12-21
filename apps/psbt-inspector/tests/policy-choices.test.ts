import { describe, expect, it } from "vitest";
import {
  buildCustomMiniscriptPolicy,
  type CustomMiniscriptContext,
} from "../src/custom-miniscript.js";
import { InspectorNetworkChoice } from "../src/network-choice.js";
import type { PsbtNetwork } from "../src/psbt.js";

// AUD-036-API002: the exported helpers refuse a value outside their list instead of choosing one.
describe("the helpers' own choices", () => {
  it.each(["not-a-context", "", undefined, null, 1])(
    "refuses the custom Miniscript context %s",
    (context) => {
      expect(() =>
        buildCustomMiniscriptPolicy("older(1)", context as CustomMiniscriptContext, "mainnet"),
      ).toThrow(/context is not one the policy builder offers/u);
    },
  );

  it("builds the two offered contexts as before", () => {
    // G, a public key; a lock alone needs no signature, which Bitcoin Core refuses.
    const key = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
    const policy = `and_v(v:pk(${key}),older(1))`;
    expect(buildCustomMiniscriptPolicy(policy, "p2wsh", "mainnet").descriptor).toMatch(
      /^wsh\(and_v\(/u,
    );
    expect(
      buildCustomMiniscriptPolicy(`and_v(v:pk(${key.slice(2)}),older(1))`, "tapscript", "mainnet")
        .descriptor,
    ).toMatch(/^tr\(/u);
  });

  it.each(["not-a-network", "", undefined, "signet"])("refuses the network %s", (network) => {
    expect(() => InspectorNetworkChoice.cliFlag(network as PsbtNetwork)).toThrow(
      /not one the Inspector offers/u,
    );
  });

  it("gives each offered network its node flag", () => {
    expect(
      (["mainnet", "testnet", "regtest"] as const).map((network) =>
        InspectorNetworkChoice.cliFlag(network),
      ),
    ).toEqual(["", " -testnet", " -regtest"]);
  });
});
