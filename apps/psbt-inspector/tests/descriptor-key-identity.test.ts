import { HDKey } from "@scure/bip32";
import { describe, expect, it } from "vitest";
import { bytesToHex } from "@ckd/core/crypto.js";
import { decodeDescriptor } from "../src/descriptor.js";

// Public account keys of the other descriptor tests; the expected child keys come from Scure BIP32
// directly, not from the decoder's derivation.
const XPUB =
  "xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL";
// BIP341's unspendable internal key H.
const NUMS = "50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0";
const ORIGIN_A = "[deadbeef/48h/0h/7h/2h]";
const ORIGIN_B = "[feedface/48h/0h/9h/2h]";

const child = (branch: number, index: number): string =>
  bytesToHex(HDKey.fromExtendedKey(XPUB).deriveChild(branch).deriveChild(index).publicKey!);
const K05 = child(0, 5);
const K15 = child(1, 5);

type Decoded = ReturnType<typeof decodeDescriptor>;

function compiled(decoded: Decoded, label: string): string | undefined {
  return decoded.compiledOutput?.rows.find((row) => row.label === label)?.value;
}

/** Every text the page shows for a decoded descriptor. */
function shownText(decoded: Decoded): string {
  return [
    decoded.summary,
    ...decoded.spendingPaths,
    ...decoded.policyTree,
    ...decoded.pathCards.flatMap((card) => [
      card.availability,
      card.requirement,
      ...(card.keys ?? []),
    ]),
    ...[...decoded.rows, ...(decoded.compiledOutput?.rows ?? [])].map(
      (row) => `${row.label}: ${row.value}`,
    ),
  ].join("\n");
}

// The analysis of a script that holds one key twice, its reason in Bitcoin Core's words.
const REPEATED_KEY_ANALYSIS =
  "not sane: a public key appears more than once · non-malleable satisfactions available · signature required · compatible timelock units · duplicate keys detected";

const repeated = (first: number, second: number, branch: number, key: string) => ({
  label: "Repeated public key",
  value: `Key ${first} and Key ${second} give the same public key at branch / index ${branch} / 5: ${key}`,
});

describe("a multipath multisig is judged by the keys each branch derives (AUD-041-FUN001)", () => {
  const forms = [
    ["multipath key first", `${XPUB}/<0;1>/*`, `${XPUB}/0/*`],
    ["multipath key second", `${XPUB}/0/*`, `${XPUB}/<0;1>/*`],
    ["equal origins", `${ORIGIN_A}${XPUB}/<0;1>/*`, `${ORIGIN_A}${XPUB}/0/*`],
    ["unequal origins", `${ORIGIN_A}${XPUB}/<0;1>/*`, `${ORIGIN_B}${XPUB}/0/*`],
  ] as const;

  it.each(forms)("finds the same child twice on branch 0 with the %s", (_, first, second) => {
    const decoded = decodeDescriptor(`wsh(multi(2,${first},${second}))`, {
      multipathChoice: 0,
      wildcardIndex: 5,
    });
    expect(compiled(decoded, "Witness script")).toBe(`5221${K05}21${K05}52ae`);
    expect(compiled(decoded, "Miniscript analysis")).toBe(REPEATED_KEY_ANALYSIS);
    expect(decoded.rows).toContainEqual(repeated(1, 2, 0, K05));
    expect(shownText(decoded)).not.toMatch(/no duplicate keys/u);
  });

  it.each(forms)("keeps branch 0's repeated key in view on branch 1 with the %s", (_, a, b) => {
    const decoded = decodeDescriptor(`wsh(multi(2,${a},${b}))`, {
      multipathChoice: 1,
      wildcardIndex: 5,
    });
    const keys = a.endsWith("<0;1>/*") ? [K15, K05] : [K05, K15];
    expect(compiled(decoded, "Witness script")).toBe(`5221${keys[0]}21${keys[1]}52ae`);
    // Branch 1's own script holds two keys; branch 0 of the same descriptor holds one twice.
    expect(compiled(decoded, "Miniscript analysis")).toContain("no duplicate keys");
    expect(decoded.rows).toContainEqual(repeated(1, 2, 0, K05));
    expect(decoded.rows.filter((row) => row.label === "Repeated public key")).toHaveLength(1);
  });

  it("gives the multipath form on branch 0 the bytes and the verdict of the explicit duplicate", () => {
    const options = { multipathChoice: 0, wildcardIndex: 5 } as const;
    const multipath = decodeDescriptor(`wsh(multi(2,${XPUB}/<0;1>/*,${XPUB}/0/*))`, options);
    const explicit = decodeDescriptor(`wsh(multi(2,${XPUB}/0/*,${XPUB}/0/*))`, options);
    expect(multipath.compiledOutput?.asm).toBe(explicit.compiledOutput?.asm);
    expect(compiled(multipath, "Address")).toBe(compiled(explicit, "Address"));
    expect(compiled(explicit, "Miniscript analysis")).toContain("duplicate keys detected");
    expect(compiled(multipath, "Miniscript analysis")).toBe(
      compiled(explicit, "Miniscript analysis"),
    );
    expect(shownText(explicit)).not.toMatch(/no duplicate keys/u);
  });

  it("reports nothing repeated where the two keys differ on both branches", () => {
    for (const multipathChoice of [0, 1] as const) {
      const decoded = decodeDescriptor(`wsh(multi(2,${XPUB}/<0;1>/*,${XPUB}/<2;3>/*))`, {
        multipathChoice,
        wildcardIndex: 5,
      });
      expect(compiled(decoded, "Miniscript analysis")).toContain("no duplicate keys");
      expect(decoded.rows.some((row) => row.label === "Repeated public key")).toBe(false);
    }
  });

  it("reads a sortedmulti() with the same child twice from its derived keys", () => {
    const decoded = decodeDescriptor(`wsh(sortedmulti(2,${XPUB}/<0;1>/*,${XPUB}/0/*))`, {
      wildcardIndex: 5,
    });
    expect(compiled(decoded, "Witness script")).toBe(`5221${K05}21${K05}52ae`);
    expect(compiled(decoded, "Miniscript analysis")).toContain("duplicate keys detected");
  });
});

describe("Taproot leaves and MuSig2 participants are judged by their derived keys (AUD-041-FUN001)", () => {
  it("finds the same x-only key twice in a Tapscript leaf on branch 0 only", () => {
    const leaf = `tr(${NUMS},multi_a(2,${XPUB}/<0;1>/*,${XPUB}/0/*))`;
    const zero = decodeDescriptor(leaf, { multipathChoice: 0, wildcardIndex: 5 });
    expect(compiled(zero, "Tapscript analysis 1")).toMatch(
      /^not sane: a public key appears more than once · .* · duplicate keys detected$/u,
    );
    expect(zero.rows).toContainEqual(repeated(2, 3, 0, K05.slice(2)));
    expect(shownText(zero)).not.toMatch(/no duplicate keys/u);
    const one = decodeDescriptor(leaf, { multipathChoice: 1, wildcardIndex: 5 });
    expect(compiled(one, "Tapscript analysis 1")).toContain("no duplicate keys");
    expect(one.rows).toContainEqual(repeated(2, 3, 0, K05.slice(2)));
  });

  it("finds one key under two origins in a Tapscript leaf at every index", () => {
    const decoded = decodeDescriptor(
      `tr(${NUMS},{multi_a(2,${ORIGIN_A}${XPUB}/0/*,${ORIGIN_B}${XPUB}/0/*),pk(${XPUB}/1/*)})`,
      { wildcardIndex: 5 },
    );
    expect(compiled(decoded, "Tapscript analysis 1")).toContain("duplicate keys detected");
    expect(compiled(decoded, "Tapscript analysis 2")).toContain("no duplicate keys");
    expect(decoded.rows).toContainEqual(repeated(2, 3, 0, K05.slice(2)));
  });

  it("counts the distinct keys of a MuSig2 aggregate from the keys its participants derive", () => {
    const decoded = decodeDescriptor(`tr(musig(${XPUB}/<0;1>/*,${XPUB}/0/*))`, {
      multipathChoice: 0,
      wildcardIndex: 5,
    });
    const aggregate = decoded.rows.find((row) => row.label === "MuSig2 aggregate 1")?.value;
    expect(aggregate).toMatch(/^2 participant keys, 1 distinct · 0[23][0-9a-f]{64}$/u);
    expect(decoded.rows).toContainEqual(repeated(1, 2, 0, K05.slice(2)));
    expect(decoded.spendingPaths[0]).toContain("MuSig2 aggregate key of 2 participant keys");
    const distinct = decodeDescriptor(`tr(musig(${XPUB}/<0;1>/*,${XPUB}/0/*))`, {
      multipathChoice: 1,
      wildcardIndex: 5,
    });
    expect(distinct.rows.find((row) => row.label === "MuSig2 aggregate 1")?.value).toMatch(
      /^2 participant keys · 0[23][0-9a-f]{64}$/u,
    );
  });
});
