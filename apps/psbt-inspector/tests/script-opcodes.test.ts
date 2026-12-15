import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { decodeScript } from "../src/script.js";
import type { PsbtChain } from "../src/inspector-coin.js";

// Each node's own name of every single-byte opcode (decodescript, see the fixture's "source").
const FIXTURE = JSON.parse(
  readFileSync(new URL("upstream/node-opcode-names.json", import.meta.url), "utf8"),
) as { names: Record<PsbtChain, Record<string, string>> };

/** The node's ASM token as the page writes it: OP_N for small numbers, OP_UNKNOWN_0x.. for gaps. */
function pageName(node: string, hex: string): string {
  if (node === "-1") return "OP_1NEGATE";
  if (/^\d+$/u.test(node)) return `OP_${node}`;
  return node === "OP_UNKNOWN" ? `OP_UNKNOWN_0x${hex}` : node;
}

describe("every opcode is named as the selected coin's node names it", () => {
  for (const [chain, names] of Object.entries(FIXTURE.names) as [
    PsbtChain,
    Record<string, string>,
  ][])
    it(`names the opcodes 0x4f to 0xff as ${chain}'s node does`, () => {
      for (const [hex, node] of Object.entries(names)) {
        const [operation] = decodeScript(hex, chain, "mainnet", "script-pubkey").operations;
        expect(`${hex} ${operation?.name}`).toBe(`${hex} ${pageName(node, hex)}`);
        // A named opcode is explained; only an undefined byte says so.
        if (node !== "OP_UNKNOWN")
          expect(operation?.meaning).not.toMatch(/not interpreted|undefined/u);
      }
    });

  it("says that Dogecoin's OP_CHECKSEQUENCEVERIFY does nothing, as BIP112 is not active there", () => {
    const [dogecoin] = decodeScript("b2", "dogecoin", "mainnet", "script-pubkey").operations;
    expect(dogecoin?.meaning).toMatch(/OP_NOP3 on Dogecoin/u);
    const [bitcoin] = decodeScript("b2", "bitcoin", "mainnet", "script-pubkey").operations;
    expect(bitcoin?.meaning).toBe("enforce the input relative sequence lock");
  });

  it("says where BIP342 makes an opcode OP_SUCCESS, on coins with Tapscript only", () => {
    // BIP342: OP_SUCCESSx for x in 80, 98, 126-129, 131-134, 137-138, 141-142, 149-153, 187-254.
    const success = [
      80, 98, 126, 127, 128, 129, 131, 132, 133, 134, 137, 138, 141, 142, 149, 150, 151, 152, 153,
    ];
    for (const chain of ["bitcoin", "litecoin"] as const)
      for (let opcode = 0x4f; opcode < 0xbb; opcode += 1) {
        const hex = opcode.toString(16).padStart(2, "0");
        const [operation] = decodeScript(hex, chain, "mainnet", "script-pubkey").operations;
        const note = `in Tapscript it is OP_SUCCESS${opcode} (BIP342)`;
        if (success.includes(opcode)) expect(`${hex} ${operation?.meaning}`).toContain(note);
        else expect(`${hex} ${operation?.meaning}`).not.toContain("OP_SUCCESS");
      }
    for (const chain of ["bitcoin-cash", "dash", "dogecoin"] as const)
      for (const opcode of success) {
        const hex = opcode.toString(16).padStart(2, "0");
        const [operation] = decodeScript(hex, chain, "mainnet", "script-pubkey").operations;
        expect(`${chain} ${hex} ${operation?.meaning}`).not.toContain("Tapscript");
      }
  });

  it("reads a bare multisig with an uncompressed key as multisig", () => {
    const key = "03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
    const uncompressed =
      "04a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd5b8dec5235a0fa8722476c7709c02559e3aa73aa03918ba2d492eea75abea235";
    const decoded = decodeScript(`5121${key}41${uncompressed}52ae`, "dash", "mainnet", "spending");
    expect(decoded.inferredPolicy).toBe("1-of-2 multisig");
  });
});
