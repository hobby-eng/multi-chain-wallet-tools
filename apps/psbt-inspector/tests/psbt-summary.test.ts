// The summary lines that read only a decoded PSBT's maps. A PSBT whose outputs carry BIP32 key
// origins, as Bitcoin Core's valid[37] vector does, is not one without any (AUD-041, informational).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePsbt } from "../src/psbt.js";
import { PsbtSummary } from "../src/psbt-summary.js";

const vectors = JSON.parse(
  readFileSync(new URL("./upstream/bitcoin-core-rpc-psbt.json", import.meta.url), "utf8"),
) as { valid: string[] };
const valid = (index: number) => parsePsbt(vectors.valid[index] ?? "", "bitcoin");

describe("the signer metadata line", () => {
  it("counts outputs that carry key origins when no input does", () => {
    const parsed = valid(37);
    expect(PsbtSummary.signerMetadata(parsed)).toBe(
      `BIP32 key origins supplied for 0/${parsed.inputs.length} inputs and 2/${parsed.outputs.length} outputs`,
    );
  });

  it("says none only where neither inputs nor outputs carry one", () => {
    const parsed = valid(0);
    expect(PsbtSummary.signerMetadata(parsed)).toBe(
      "No BIP32 key origins supplied; an external signer may still recognize its keys independently",
    );
  });

  it("keeps the input count alone where no output carries one", () => {
    const counts = vectors.valid.map((_, index) => {
      const parsed = valid(index);
      return { parsed, line: PsbtSummary.signerMetadata(parsed) };
    });
    const inputOnly = counts.find(
      ({ line }) =>
        line.endsWith("inputs") && !line.startsWith("BIP32 key origins supplied for 0/"),
    );
    expect(inputOnly?.line).toMatch(/^BIP32 key origins supplied for [1-9]\d*\/\d+ inputs$/u);
  });
});
