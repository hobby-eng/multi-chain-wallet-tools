import { describe, expect, it } from "vitest";
import { decodeDescriptor } from "../src/descriptor.js";

// Expected values are Bitcoin Core 32.1's: getdescriptorinfo for each checksummed form and
// deriveaddresses for each address, run offline on the descriptors below.
const KEY = "03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
const XPUB_A =
  "xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL";
const XPUB_B =
  "xpub68NZiKmJWnxxS6aaHmn81bvJeTESw724CRDs6HbuccFQN9Ku14VQrADWgqbhhTHBaohPX4CjNLf9fq9MYo6oDaPPLPxSb7gwQN3ih19Zm4Y";
const RANGED = `wsh(sortedmulti(2,${XPUB_A}/*,${XPUB_B}/0/0/*))`;

function row(descriptor: ReturnType<typeof decodeDescriptor>, label: string): string | undefined {
  return descriptor.compiledOutput?.rows.find((entry) => entry.label === label)?.value;
}

describe("a decoded descriptor names its checksummed form and the descriptor of the shown output", () => {
  it("keeps a nested SegWit descriptor's sh() in both forms", () => {
    const nestedKey = decodeDescriptor(`sh(wpkh(${KEY}))`);
    expect(row(nestedKey, "Checksummed descriptor")).toBe(`sh(wpkh(${KEY}))#0aua3a8r`);
    expect(row(nestedKey, "Descriptor of this output")).toBe(`sh(wpkh(${KEY}))#0aua3a8r`);
    const nestedScript = decodeDescriptor(`sh(wsh(pk(${KEY})))`);
    expect(row(nestedScript, "Checksummed descriptor")).toBe(`sh(wsh(pk(${KEY})))#3kkw724y`);
    expect(row(nestedScript, "Descriptor of this output")).toBe(`sh(wsh(pk(${KEY})))#3kkw724y`);
    expect(row(nestedScript, "Address")).toBe("3CA749Vy7xH3A1i9zshDKoFHAXvokTLZ1b");
  });

  it("keeps the ranged keys and sortedmulti() of the descriptor as written, and gives the output's own keys apart", () => {
    const decoded = decodeDescriptor(RANGED, { wildcardIndex: 1 });
    expect(row(decoded, "Checksummed descriptor")).toBe(`${RANGED}#87lt25es`);
    expect(row(decoded, "Descriptor of this output")).toBe(
      "wsh(multi(2,0264fd4d1f5dea8ded94c61e9641309349b62f27fbffe807291f664e286bfbe647,03f4ece6dfccfa37b211eb3d0af4d0c61dba9ef698622dc17eecdf764beeb005a6))#z7zdtg0q",
    );
    expect(row(decoded, "Address")).toBe(
      "bc1qwwv347h8wnth9pxdw40y9mvqn85vuf5gm52j3jm8yj42hk43g0asc7qtgk",
    );
  });

  it("names every step of each ranged key's suffix in the spending text (AUD-039-UI001)", () => {
    const decoded = decodeDescriptor(`${RANGED}#87lt25es`, { wildcardIndex: 1 });
    const keys =
      "xpub6ERA…ZvRcEL, fingerprint not supplied, derivation /*; xpub68NZ…19Zm4Y, fingerprint not supplied, derivation /0/0/*";
    expect(decoded.spendingPaths[0]).toContain(`2-of-2 signatures (${keys})`);
    expect(decoded.pathCards[0]?.requirement).toBe(`2-of-2 signatures (${keys})`);
    expect(decoded.rows).toContainEqual({ label: "Key 1 · descriptor suffix", value: "/*" });
    expect(decoded.rows).toContainEqual({ label: "Key 2 · descriptor suffix", value: "/0/0/*" });
    expect(row(decoded, "Address")).toBe(
      "bc1qwwv347h8wnth9pxdw40y9mvqn85vuf5gm52j3jm8yj42hk43g0asc7qtgk",
    );
  });

  it("keeps a key origin in the checksummed form", () => {
    const decoded = decodeDescriptor(`pkh([deadbeef/1/2'/3/4']${KEY})`);
    expect(row(decoded, "Checksummed descriptor")).toBe(`pkh([deadbeef/1/2'/3/4']${KEY})#v0p5w8jl`);
    expect(decoded.compiledOutput?.rows.some(({ label }) => /Normalized/u.test(label))).toBe(false);
  });
});

describe("a lock of one block or of block height one is read as a number, never as Miniscript's 1", () => {
  it("describes older(1) as a one-block relative lock in every policy view", () => {
    const decoded = decodeDescriptor(`wsh(and_v(v:pk(${KEY}),older(1)))`);
    const text = [...decoded.spendingPaths, ...decoded.policyTree, decoded.summary].join("\n");
    expect(text).not.toMatch(/NaN/u);
    expect(decoded.spendingPaths[0]).toContain("relative timelock 1 = 1 blocks");
    expect(decoded.pathCards[0]?.locks).toEqual(["relative 1 = 1 blocks"]);
    expect(
      decoded.rows.find(({ label }) => label === "Timelock 1 · approximate duration")?.value,
    ).toBe("~10 minutes (assuming ~10-minute blocks)");
  });

  it("describes after(1) as block height one", () => {
    const decoded = decodeDescriptor(`wsh(and_v(v:pk(${KEY}),after(1)))`);
    expect([...decoded.spendingPaths, ...decoded.policyTree].join("\n")).not.toMatch(
      /NaN|invalid/u,
    );
    expect(decoded.spendingPaths[0]).toContain("after block height 1");
  });
});
