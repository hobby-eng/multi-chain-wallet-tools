// The global map explains each flag of BIP370's PSBT_GLOBAL_TX_MODIFIABLE on its own, set or clear,
// with the undefined bits apart (AUD-041-DOC001), on BIP370's published vectors.
import { describe, expect, it } from "vitest";
import { pairSummary, parsePsbt } from "../src/psbt.js";
import vectors from "./independent-audit/official-vectors.json";

const INPUTS_SET = "Inputs modifiable (bit 0 set): inputs may be added or removed";
const INPUTS_CLEAR = "Inputs not modifiable (bit 0 clear): no input may be added or removed";
const OUTPUTS_SET = "Outputs modifiable (bit 1 set): outputs may be added or removed";
const OUTPUTS_CLEAR = "Outputs not modifiable (bit 1 clear): no output may be added or removed";
const SINGLE_SET =
  "Has SIGHASH_SINGLE (bit 2 set): a signature binds its input to the output at the same index, so inputs and outputs are added before that pair only in equal numbers";
const SINGLE_CLEAR =
  "No SIGHASH_SINGLE (bit 2 clear): no signature that binds an input to the output at its index is declared";

/** BIP370's test vector whose name ends with `flags`, such as "(bit 0) of … set". */
function vector(flags: string): string {
  const found = vectors.psbt["0370"].filter(({ name }) => name.endsWith(flags));
  expect(found, flags).toHaveLength(1);
  return found[0]!.base64;
}

/** The global map's interpretation of the PSBT's transaction-modifiable flags. */
function interpretation(psbt: string): string | null {
  const parsed = parsePsbt(psbt, "bitcoin");
  const flags = parsed.global.find(({ type }) => type === 0x06n);
  expect(flags).toBeDefined();
  return pairSummary("global", flags!, "bitcoin");
}

const BIT_0 = "with Inputs Modifiable Flag (bit 0) of PSBT_GLOBAL_TX_MODIFIABLE set";

describe("the global map explains each transaction-modifiable flag (AUD-041-DOC001)", () => {
  it.each([
    [BIT_0, [INPUTS_SET, OUTPUTS_CLEAR, SINGLE_CLEAR]],
    [
      "with Outputs Modifiable Flag (bit 1) of PSBT_GLOBAL_TX_MODIFIABLE set",
      [INPUTS_CLEAR, OUTPUTS_SET, SINGLE_CLEAR],
    ],
    [
      "with Has SIGHASH_SINGLE Flag (bit 2) of PSBT_GLOBAL_TX_MODIFIABLE set",
      [INPUTS_CLEAR, OUTPUTS_CLEAR, SINGLE_SET],
    ],
    [
      "with both Inputs Modifiable Flag (bit 0) and Outputs Modifiable Flag (bit 1) of PSBT_GLOBAL_TX_MODIFIABLE set",
      [INPUTS_SET, OUTPUTS_SET, SINGLE_CLEAR],
    ],
    [
      "with both Inputs Modifiable Flag (bit 0) and Has SIGHASH_SINGLE Flag (bit 2) of PSBT_GLOBAL_TX_MODIFIABLE set",
      [INPUTS_SET, OUTPUTS_CLEAR, SINGLE_SET],
    ],
    [
      "with both Outputs Modifiable Flag (bit 1) and Has SIGHASH_SINGLE FLag (bit 2) of PSBT_GLOBAL_TX_MODIFIABLE set",
      [INPUTS_CLEAR, OUTPUTS_SET, SINGLE_SET],
    ],
    ["with all defined PSBT_GLOBAL_TX_MODIFIABLE flags set", [INPUTS_SET, OUTPUTS_SET, SINGLE_SET]],
  ])("reads the vector %s flag by flag", (name, flags) => {
    expect(interpretation(vector(name))).toBe(flags.join(" · "));
  });

  it("names the undefined bits apart from the three flags", () => {
    expect(
      interpretation(vector("with an undefined flag (bit 3) of PSBT_GLOBAL_TX_MODIFIABLE set")),
    ).toBe(
      [
        INPUTS_CLEAR,
        OUTPUTS_CLEAR,
        SINGLE_CLEAR,
        "Undefined bits 0x08: no BIP370 meaning, kept as supplied",
      ].join(" · "),
    );
    const all = vector("with all possible PSBT_GLOBAL_TX_MODIFIABLE flags set");
    expect(interpretation(all)).toBe(
      [
        INPUTS_SET,
        OUTPUTS_SET,
        SINGLE_SET,
        "Undefined bits 0xf8: no BIP370 meaning, kept as supplied",
      ].join(" · "),
    );
    // The global check names the same bits.
    expect(parsePsbt(all, "bitcoin").globalVerification).toContainEqual({
      relationship: "PSBT transaction-modifiable flags",
      status: "not-verified",
      detail: "Undefined flag bits 0xf8 are preserved but have no defined BIP370 meaning.",
    });
  });

  it("reads a zero value as three clear flags", () => {
    // The bit 0 vector with its flags byte, after the key 06 and the length 01, set to zero.
    const bit0 = Buffer.from(vector(BIT_0), "base64").toString("hex");
    expect(bit0.split("0106010101fb")).toHaveLength(2);
    const zero = bit0.replace("0106010101fb", "0106010001fb");
    expect(interpretation(zero)).toBe([INPUTS_CLEAR, OUTPUTS_CLEAR, SINGLE_CLEAR].join(" · "));
  });
});
