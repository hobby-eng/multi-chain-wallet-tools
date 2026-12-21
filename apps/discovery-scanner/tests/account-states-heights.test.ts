// The heights an account coin's batches were read at, as a section's proof names them: the lowest
// and the highest of every batch, whichever came first, and none where no answer named one
// (AUD-042-API007).
import { describe, expect, it } from "vitest";
import type { AccountStatesView } from "@ckd/network-boundary/protocol.js";
import { accountCoin } from "@ckd/public-data-providers/account-coins.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { AccountStates } from "../src/coins/account/states.js";
import { heightsText } from "../src/coins/height-range.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import { mockNetwork } from "./recovery-scan-fixture.js";

// The first addresses of NEAR of the public "abandon … about" phrase, from the Deriver.
const NEAR = [
  "5510e2b44cae6eb807e3e0e45d579dda058c274abcba15e5cb84636f5d1ee412",
  "3df55dd7f325b3017c6a613bdc172d28c72521b1bb6a13bb41d194acef68ce4f",
];

/** The proof's heights of one batch per view of `heights`, each `[height, lowestHeight]`. */
async function proofOf(heights: readonly (readonly [string | null, string?])[]) {
  let batch = 0;
  const network = mockNetwork({
    accountStates: async (coin, _network, addresses): Promise<AccountStatesView> => {
      const [height = null, lowestHeight] = heights[batch] ?? [];
      batch += 1;
      return {
        coin,
        height,
        ...(lowestHeight === undefined ? {} : { lowestHeight }),
        entries: addresses.map((address) => ({
          address,
          exists: false,
          used: false,
          balance: "0",
          sequence: null,
        })),
      };
    },
  });
  const gateway = new RecoveryNetworkGateway(new SecretEgressGuard(), network);
  const states = new AccountStates(gateway, accountCoin("near"), new AbortController().signal);
  for (let read = 0; read < heights.length; read += 1) await states.lookUp(NEAR);
  return heightsText(states.heights, "height");
}

describe("the heights of an account coin's batches", () => {
  it("names both ends of a batch whose addresses were read at several heights", async () => {
    expect(await proofOf([["223910431", "223910429"]])).toBe("heights 223910429–223910431");
  });

  it("names both ends across batches, rising or falling", async () => {
    expect(await proofOf([["223910429"], ["223910431", "223910430"]])).toBe(
      "heights 223910429–223910431",
    );
    expect(await proofOf([["223910431", "223910430"], ["223910429"]])).toBe(
      "heights 223910429–223910431",
    );
  });

  it("names one height where every answer came from it, and none where no answer named one", async () => {
    expect(await proofOf([["223910431"], ["223910431"]])).toBe("height 223910431");
    expect(await proofOf([[null], [null]])).toBeNull();
  });
});
