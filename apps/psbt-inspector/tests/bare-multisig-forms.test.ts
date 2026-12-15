import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { describeScript } from "../src/psbt-presentation.js";
import type { PsbtChain } from "../src/inspector-coin.js";

// The type each node's decodescript gives these scripts (Bitcoin Core 32.1, Litecoin Core 0.21.5.8,
// Dash Core 24.0.6, Bitcoin Cash Node 29.2.0, Dogecoin Core 1.14.9): "multisig" or anything else.
const KEY = "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f";
const keys = (count: number, push = "21") => `${push}${KEY}`.repeat(count);
const FORMS = {
  // OP_1, 16 keys, OP_16: the template every node reads.
  sixteenKeys: { hex: `51${keys(16)}60ae`, type: "Bare multisig 1-of-16" },
  // OP_1, 17 keys, the count 17 as a one-byte push (Bitcoin Core's GetScriptNumber, up to 20).
  pushedCount: { hex: `51${keys(17)}0111ae`, type: "Bare multisig 1-of-17" },
  // OP_1, a key pushed with OP_PUSHDATA1, OP_1: any push of a key of valid size.
  pushdataKey: { hex: `51${keys(1, "4c21")}51ae`, type: "Bare multisig 1-of-1" },
  // 17-of-17, both counts pushed.
  pushedCounts: { hex: `0111${keys(17)}0111ae`, type: "Bare multisig 17-of-17" },
  // A key pushed with OP_PUSHDATA2, and with OP_PUSHDATA4.
  pushdata2Key: { hex: `514d2100${KEY}51ae`, type: "Bare multisig 1-of-1" },
  pushdata4Key: { hex: `514e21000000${KEY}51ae`, type: "Bare multisig 1-of-1" },
  // The required count 1 as a push is not minimal: no node reads it as multisig.
  pushedRequired: { hex: `0101${keys(1)}51ae`, type: null },
  // 21 keys: above CHECKMULTISIG's 20 on every node.
  tooManyKeys: { hex: `51${keys(21)}0115ae`, type: null },
} as const;
const ANY_PUSH = ["pushdataKey", "pushdata2Key", "pushdata4Key"] as const;
const MULTISIG: Record<PsbtChain, readonly (keyof typeof FORMS)[]> = {
  bitcoin: ["sixteenKeys", "pushedCount", "pushedCounts", ...ANY_PUSH],
  litecoin: ["sixteenKeys", ...ANY_PUSH],
  dash: ["sixteenKeys", "pushedCount", "pushedCounts", ...ANY_PUSH],
  "bitcoin-cash": ["sixteenKeys"],
  dogecoin: ["sixteenKeys", ...ANY_PUSH],
};

describe("a bare multisig is typed as each coin's node types it", () => {
  for (const [chain, multisig] of Object.entries(MULTISIG) as [
    PsbtChain,
    readonly (keyof typeof FORMS)[],
  ][])
    it(`reads as multisig on ${chain} only what its node does`, () => {
      for (const [name, { hex, type }] of Object.entries(FORMS) as [
        keyof typeof FORMS,
        (typeof FORMS)[keyof typeof FORMS],
      ][]) {
        const shown = describeScript(hexToBytes(hex), chain, "mainnet").type;
        if (multisig.includes(name)) expect(`${name} ${shown}`).toBe(`${name} ${type}`);
        else expect(`${name} ${shown}`).toBe(`${name} Non-standard / unrecognized`);
      }
    });
});

describe("a multisig whose counts no signer could meet is no multisig on any coin", () => {
  // Dogecoin Core 1.14.9's decodescript, a template solver of Bitcoin Core 0.14's time, still types
  // 0-of-1 and 2-of-1 as multisig; the page types as multisig only the forms whose required count
  // is 1 to N, as the other four nodes do.
  for (const chain of Object.keys(MULTISIG) as PsbtChain[])
    it(`types 0-of-1 and 2-of-1 as non-standard on ${chain}`, () => {
      for (const hex of [`00${keys(1)}51ae`, `52${keys(1)}51ae`])
        expect(describeScript(hexToBytes(hex), chain, "mainnet").type).toBe(
          "Non-standard / unrecognized",
        );
    });
});
