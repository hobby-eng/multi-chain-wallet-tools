import { afterEach, describe, expect, it, vi } from "vitest";
import { selectedSelfTests } from "../src/feature-selection.js";
import * as bitcoin from "../src/self-test-bitcoin.js";
import * as dash from "../src/self-test-dash.js";
import { expectSame } from "../src/self-test-checks.js";
import { InspectorSelfTest } from "../src/self-test.js";
import { CompleteIdPage } from "../../../test/support/complete-id-page.js";

const { startup, full } = selectedSelfTests();

describe("the Inspector's startup badge", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reports no pass, and opens no workflow, when no check ran (AUD-046-BLD001)", async () => {
    const page = new CompleteIdPage();
    const selfTest = new InspectorSelfTest({ startup: [], full: [] });
    expect(await selfTest.start()).toBe(false);
    expect(page.require("psbt-self-test-status").className).toBe("self-test-badge failed");
  });
});

describe("the Inspector's known-answer checks", () => {
  it("name the PSBT decoders at start and the BIP-322 and BIP38 vectors in the full self-test", () => {
    expect(startup.map((check) => check.name)).toContain("Bitcoin PSBT decoding (BIP174)");
    expect(startup.map((check) => check.name)).toContain("Dash PSBT decoding");
    expect(full.map((check) => check.name)).toEqual([
      "BIP-322 message verification vector",
      "BIP38 decryption and encryption vector",
      "Bitcoin Cash BIP38 decryption and encryption",
      "Dash BIP38 decryption and encryption",
      "Dogecoin BIP38 decryption and encryption",
      "Litecoin BIP38 decryption and encryption",
    ]);
  });

  // One test for each check, in the self-test's order: each BIP38 vector runs scrypt for about a
  // second on a quiet machine, and all of them under one test's timeout failed on a busy one
  // (AUD-038-BLD002). Each now has the default timeout to itself.
  it.each([...startup, ...full].map((check) => [check.name, check] as const))(
    "%s passes its known answer",
    async (_name, check) => {
      await check.run();
    },
  );

  it("include the descriptor check of a Dash-only build", () => {
    expect(() => dash.dashDescriptorDecoder.run()).not.toThrow();
    expect(() => bitcoin.bitcoinDescriptorDecoder.run()).not.toThrow();
  });

  it("fail, naming the check, when an answer differs", () => {
    expect(() => expectSame("BIP174 transaction id", "a", "b")).toThrow(
      "Self-test failed: BIP174 transaction id.",
    );
  });
});
