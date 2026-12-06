// What crosses of the Deriver's other secret texts when a lookup starts, wrapped over the batch at
// every width under Auto detection and the Identity type: no line passes as a bare DPNS name, and the
// screen erases what it recognises; keys copied by hand with a character outside their alphabet, and
// a prefixed viewing key wrapped over the batch. And the limits of a lookup's text before its
// screen. Public test values only: the guard self-test's StrKey seed and family seed, BIP38's first
// published vector, the Deriver self-tests' cardano-addresses golden root_xsk and Zcash's Sapling key
// of "abandon … about", the private key 1's WIFs, the official wallet fixture's FVK, BIP93's codex32
// records and a Dash address of the guard self-test.
import { afterEach, describe, expect, it } from "vitest";
import {
  boundary,
  closeBoundaries,
  fixture,
  holdsPartOf,
  PUBLIC_DASH_TYPES,
  transcript,
  WIF_COMPRESSED,
  WIF_UNCOMPRESSED,
  wrapped,
} from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

const SECRET_TEXTS = {
  "a StrKey secret seed": "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ",
  "a family seed": "sp6JS7f14BuwFY8Mw6bTtLKWauoUs",
  "a BIP38-encrypted key": "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg",
  "a Cardano root key":
    "root_xsk1nzwq05qw3573slqc2he9g68qz0a3hjkexsc0ck3f3gjesqs33az3aprtwwnz0322ky75navetwzk8ve2mpsvqxdz3v9e2vsfe5gmcxzr2j9pn432xnghzjc6cgvsx5jwllat5qxy7n7tyqmyjesmv83v5cg2v2tz",
  "a Sapling spending key":
    "secret-extended-key-main1q00pkhghqqqqpqpjr7aphsx37860r2y85wfgq66meql6jw69ls69aztxjhq8cmnjdhc9v7jnk3utf4g66ddp6cll6fw0vqthr9vnczdjqkxyelkjxgtq2a5g5w6ngqj4rnewvnf3ehh7fzftv4jpkgzrtv4jqjej6zdge4gr0se3lftqty8gvymk3097nzt4mdy34ftxea0yfwg84tgmyjckvpngs4zkwfleqwvd9n870zkjgt5d5s4uxyqcwsh8t298lgl5vf95g9qdtz6vv",
} as const;

describe("the Deriver's other secret texts at Load", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "let, under the %s type, no part cross when wrapped at every width from 8 or in groups",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const [form, secret] of Object.entries(SECRET_TEXTS)) {
        const pastes = [
          (secret.match(/.{1,8}/gu) ?? []).join("-"),
          ...Array.from({ length: secret.length - 8 }, (_, at) => wrapped(secret, at + 8)),
        ];
        for (const paste of pastes) {
          loop.type("batch", paste);
          const answer = await loop.client.prepare("mainnet", "none", "batch").catch(() => null);
          // Erased by the screen, or each line refused as no lookup of the type.
          if (answer !== null)
            expect(
              answer.batch.every(({ kind }) => kind === "refused"),
              form,
            ).toBe(true);
        }
      }
      const all = transcript(loop.messages);
      for (const secret of Object.values(SECRET_TEXTS))
        expect(holdsPartOf(all, secret.replaceAll("-", ""))).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "erase, under the %s type, each of them in the single field, in groups too",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const secret of Object.values(SECRET_TEXTS))
        for (const value of [secret, (secret.match(/.{1,5}/gu) ?? []).join("-")]) {
          loop.type("single", value);
          await expect(loop.client.prepare("mainnet", "none", "single")).rejects.toMatchObject({
            name: "PrivateMaterialError",
          });
          expect(text.single).toBe("");
        }
    },
  );
});

const BIP38 = "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg";
const STRKEY_SEED = "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ";
/**
 * Keys as a hand copy confuses them, each with the key it copies: a character that base58 lacks (0,
 * O, I, l for o, Q, i, 1) or base32 lacks (0, 1, 8 for O, I, B), or the whole key in lower case.
 */
const HAND_COPIES: readonly (readonly [string, string])[] = [
  [WIF_COMPRESSED.replace("noWn", "n0Wn"), WIF_COMPRESSED],
  [WIF_COMPRESSED.replace("89Qg", "89Og"), WIF_COMPRESSED],
  [WIF_COMPRESSED.replace("rciV", "rcIV"), WIF_COMPRESSED],
  [WIF_COMPRESSED.toLowerCase(), WIF_COMPRESSED],
  [WIF_UNCOMPRESSED.replace("G1PH", "GlPH"), WIF_UNCOMPRESSED],
  [WIF_UNCOMPRESSED.replace("G1PH", "GIPH"), WIF_UNCOMPRESSED],
  [BIP38.replace("ssoU", "ss0U"), BIP38],
  [BIP38.replace("ZoGg", "ZOGg"), BIP38],
  [BIP38.replace("AN1X", "ANIX"), BIP38],
  [BIP38.replace("AN1X", "ANlX"), BIP38],
  [BIP38.toLowerCase(), BIP38],
  [STRKEY_SEED.replace("MOUV", "M0UV"), STRKEY_SEED],
  [STRKEY_SEED.replace("3ISD", "31SD"), STRKEY_SEED],
  [STRKEY_SEED.replace("YBRZ", "Y8RZ"), STRKEY_SEED],
];

describe("keys copied by hand, and a prefixed viewing key wrapped over the batch", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "erase, under the %s type, a key copied by hand in the single field, in groups too",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const [copy, key] of HAND_COPIES) {
        expect(copy).not.toBe(key);
        for (const value of [copy, (copy.match(/.{1,5}/gu) ?? []).join("-")]) {
          loop.type("single", value);
          await expect(loop.client.prepare("mainnet", "none", "single")).rejects.toMatchObject({
            name: "PrivateMaterialError",
          });
          expect(text.single).toBe("");
        }
      }
      const all = transcript(loop.messages);
      for (const [, key] of HAND_COPIES) expect(holdsPartOf(all, key)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "erase, under the %s type, a viewing key wrapped over the batch after its prefix",
    async (dashType) => {
      const fvk = fixture.recipientFullViewingKey!;
      const ivk = "5a".repeat(64);
      for (const paste of [
        wrapped(`orchard-fvk:${fvk}`, 40),
        `orchard-fvk: ${fvk.slice(0, 40)}\n${wrapped(fvk.slice(40), 40)}`,
        `orchard-ivk: ${ivk.slice(0, 40)}\n${wrapped(ivk.slice(40), 40)}`,
      ]) {
        const text = { single: "", batch: "" };
        const loop = boundary(text);
        loop.client.selectDashType(dashType, "mainnet");
        loop.type("batch", paste);
        await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toMatchObject({
          name: "PrivateMaterialError",
        });
        expect(text.batch).toBe("");
        expect(holdsPartOf(transcript(loop.messages), fvk)).toBe(false);
      }
    },
  );
});

/** BIP93's records of a 16-, 20- and 24-byte seed: the whole seed each, 48, 54 and 61 characters. */
const CODEX32_RECORDS = [
  "ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw",
  "ms10seedsqqqsyqcyq5rqwzqfpg9scrgwpugpzysn9vaqzzvs20xnl",
  "ms10seedsyqsjygeyy5nzw2pf9g4jctfw9ucrzv3nxs6nvdau84gz0632s0xs",
] as const;
/** The 48-character record copied by hand: O typed for 0, I for l, and one character lost. */
const CODEX32_COPIES = [
  CODEX32_RECORDS[0].replace("ms10", "ms1O"),
  CODEX32_RECORDS[0].replace("czlw", "czIw"),
  CODEX32_RECORDS[0].replace("4nzv", "4zv"),
] as const;
/** A public value that each route takes, in the single field and in a batch. */
const PUBLIC_CONTROLS = {
  auto: "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5",
  identity: "alice.dash",
} as const;

describe("codex32 records (BIP93) at Load", () => {
  it.each(PUBLIC_DASH_TYPES)(
    "erase, under the %s type, a record, also copied by hand, in the single field and in a batch, in either case and in groups",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      for (const record of [...CODEX32_RECORDS, ...CODEX32_COPIES])
        for (const value of [
          record,
          record.toUpperCase(),
          (record.match(/.{1,4}/gu) ?? []).join("-"),
        ])
          for (const scope of ["single", "batch"] as const) {
            loop.type(scope, value);
            await expect(loop.client.prepare("mainnet", "none", scope)).rejects.toMatchObject({
              name: "PrivateMaterialError",
            });
            expect(text[scope]).toBe("");
          }
      const all = transcript(loop.messages);
      for (const record of CODEX32_RECORDS) expect(holdsPartOf(all, record)).toBe(false);
    },
  );

  it.each(PUBLIC_DASH_TYPES)(
    "let, under the %s type, a public value cross in the single field and in a batch",
    async (dashType) => {
      const text = { single: "", batch: "" };
      const loop = boundary(text);
      loop.client.selectDashType(dashType, "mainnet");
      const value = PUBLIC_CONTROLS[dashType];
      loop.type("single", value);
      expect((await loop.client.prepare("mainnet", "none", "single")).single).toEqual({
        kind: "public",
        value,
      });
      loop.type("batch", value);
      const answer = await loop.client.prepare("mainnet", "none", "batch");
      expect(answer.batch.map(({ kind }) => kind)).toEqual(["public"]);
    },
  );
});

describe("the limits of a lookup's text before its screen", () => {
  it("reads a batch of 200 non-empty lines with repeats and blank lines, or of 65,536 characters", async () => {
    const names = Array.from({ length: 100 }, (_, at) => `user${at}.dash`);
    for (const batch of [[...names, ...names].join("\n\n"), "user0.dash".padEnd(65_536, "\n")]) {
      const text = { single: "", batch };
      const loop = boundary(text);
      loop.client.selectDashType("identity", "mainnet");
      const answer = await loop.client.prepare("mainnet", "none", "batch");
      expect(answer.batch.length).toBeGreaterThan(0);
      expect(answer.batch.every(({ kind }) => kind === "public")).toBe(true);
    }
  });

  it("refuses by its size, before the screen, a longer batch that holds a key, and keeps it", async () => {
    const batch = [...Array.from({ length: 200 }, () => "alice.dash"), WIF_COMPRESSED].join("\n");
    const text = { single: "", batch };
    const loop = boundary(text);
    await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toThrow(
      "A batch takes at most 100 distinct lines, 200 lines in all and 65,536 characters.",
    );
    // The screen never read it: the text stays where it was typed, and no part of the key crossed.
    expect(text.batch).toBe(batch);
    expect(holdsPartOf(transcript(loop.messages), WIF_COMPRESSED)).toBe(false);
  });

  it("refuses a batch of more lines or characters than its screen reads, and lets nothing cross", async () => {
    for (const batch of [
      Array.from({ length: 201 }, () => "alice.dash").join("\n"),
      "a".repeat(65_537),
    ]) {
      const text = { single: "", batch };
      const loop = boundary(text);
      loop.client.selectDashType("identity", "mainnet");
      await expect(loop.client.prepare("mainnet", "none", "batch")).rejects.toThrow(
        "A batch takes at most 100 distinct lines, 200 lines in all and 65,536 characters.",
      );
      // An ordinary refusal: the text stays where it was typed, and no value crossed.
      expect(text.batch).toBe(batch);
      expect(transcript(loop.messages)).not.toContain("alice");
    }
  });

  it("refuses a single value of more characters than its screen reads", async () => {
    const text = { single: "b".repeat(65_537), batch: "" };
    const loop = boundary(text);
    loop.client.selectDashType("identity", "mainnet");
    await expect(loop.client.prepare("mainnet", "none", "single")).rejects.toThrow(
      "A lookup value takes at most 65,536 characters.",
    );
  });
});
