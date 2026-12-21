import { describe, expect, it } from "vitest";
import { decodeDescriptor } from "../src/descriptor.js";
import { BIP390_XPUBS } from "./psbt-fixtures.js";

const [X, Y] = BIP390_XPUBS;
const PLACES = [
  [0, 3],
  [0, 7],
  [1, 3],
  [1, 7],
] as const;

type Decoded = ReturnType<typeof decodeDescriptor>;
const row = (decoded: Decoded, label: string): string | undefined =>
  decoded.rows.find((entry) => entry.label === label)?.value;
const outputScript = (decoded: Decoded): string | undefined =>
  decoded.compiledOutput?.rows.find((entry) => entry.label === "scriptPubKey")?.value;
const shownText = (decoded: Decoded): string =>
  [...decoded.rows, ...(decoded.compiledOutput?.rows ?? [])]
    .map(({ label, value }) => `${label}: ${value}`)
    .join("\n");

describe("a MuSig2 derivation row names the path the output was derived at (AUD-041-UI006)", () => {
  it.each(PLACES)("names /%i/%i for the aggregate's multipath steps", (branch, index) => {
    const ranged = decodeDescriptor(`tr(musig(${X},${Y})/<0;1>/*)`, {
      multipathChoice: branch,
      wildcardIndex: index,
    });
    // The same output written with the path it resolves to.
    const fixed = decodeDescriptor(`tr(musig(${X},${Y})/${branch}/${index})`);
    expect(outputScript(ranged)).toBe(outputScript(fixed));
    expect(row(ranged, "MuSig2 derivation 1")).toBe(
      `BIP-328 synthetic aggregate xpub derived at /${branch}/${index}`,
    );
    expect(row(fixed, "MuSig2 derivation 1")).toBe(row(ranged, "MuSig2 derivation 1"));
    expect(row(ranged, "MuSig2 derivation template 1")).toBe("/<0;1>/*");
    expect(row(fixed, "MuSig2 derivation template 1")).toBe(`/${branch}/${index}`);
    expect(shownText(ranged)).not.toContain(`/<0;1>/${index}`);
  });

  it.each(PLACES)("names /%i/%i for participants that derive their own keys", (branch, index) => {
    const ranged = decodeDescriptor(`tr(musig(${X}/<0;1>/*,${Y}/<0;1>/*))`, {
      multipathChoice: branch,
      wildcardIndex: index,
    });
    const fixed = decodeDescriptor(`tr(musig(${X}/${branch}/${index},${Y}/${branch}/${index}))`);
    expect(outputScript(ranged)).toBe(outputScript(fixed));
    expect(row(ranged, "MuSig2 derivation 1")).toBe(
      `participant keys derived at /${branch}/${index}, then KeySort + KeyAgg`,
    );
    expect(row(fixed, "MuSig2 derivation 1")).toBe(row(ranged, "MuSig2 derivation 1"));
    expect(row(ranged, "MuSig2 derivation template 1")).toBeUndefined();
  });

  it("names each participant's own path where they differ, and fixed keys as written", () => {
    const mixed = decodeDescriptor(`tr(musig(${X}/0/*,${Y}/<0;1>/*))`, {
      multipathChoice: 1,
      wildcardIndex: 7,
    });
    expect(row(mixed, "MuSig2 derivation 1")).toBe(
      "participant keys derived at /0/7 and /1/7, then KeySort + KeyAgg",
    );
    const written = decodeDescriptor(`tr(musig(${X},${Y}))`, { wildcardIndex: 7 });
    expect(row(written, "MuSig2 derivation 1")).toBe(
      "participant keys as written, then KeySort + KeyAgg",
    );
  });
});
