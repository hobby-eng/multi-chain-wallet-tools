import { describe, expect, it } from "vitest";
import { buildCustomMiniscriptPolicy } from "../src/custom-miniscript-disabled.js";
import { verifySignedMessage } from "../src/message-verifier-compact.js";
import { analyzeMusigDescriptor } from "../src/musig-descriptor-disabled.js";
import { aggregateMusigParticipants } from "../src/musig-psbt-disabled.js";

// The build swaps these modules in for every build without Bitcoin, the Multi-Chain `--coins dash`
// builds as well as Dash Community (build-psbt-inspector-html.mjs, psbt-inspector-composition.mjs).
describe("the stubs of a build without Bitcoin name no edition (R64 L-1)", () => {
  const G = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

  it("refuses custom Miniscript and MuSig2 as absent from this build", () => {
    expect(() => buildCustomMiniscriptPolicy(`pk(${G})`, "p2wsh", "mainnet")).toThrow(
      new Error(
        "Custom Bitcoin P2WSH and Tapscript Miniscript construction is not included in this build.",
      ),
    );
    expect(() => analyzeMusigDescriptor(`tr(musig(${G}))`, "mainnet", 0)).toThrow(
      new Error("MuSig2 is not included in this build."),
    );
    expect(analyzeMusigDescriptor(`pkh(${G})`, "mainnet", 0)).toBeNull();
    expect(() => aggregateMusigParticipants([])).toThrow(
      new Error("MuSig2 PSBT fields are not included in this build."),
    );
  });

  it("verifies compact message signatures only, without naming an edition or Bitcoin", async () => {
    await expect(
      verifySignedMessage("1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", "m", "", "bitcoin", "mainnet"),
    ).rejects.toThrow(new Error("This build has no verifier for this coin's messages."));
  });
});
