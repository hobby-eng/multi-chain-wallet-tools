// The one-line checks read without white space and hyphens, the forms that a prefix or BIP38's shape
// gives away, and the reach of the joins over lines (key-forms.ts, split-secrets.ts). Public test
// values only: BIP38's published vectors, the guard self-test's StrKey seed and family seed, the
// Deriver self-tests' cardano-addresses golden root_xsk and acct_xsk and Zcash's Sapling key of
// "abandon … about", BIP32's first test vector's xpub, the key 1's WIFs, Hedera's DER key of
// "abandon … about", BIP93's codex32 records, and BIP173's, BIP350's and the coin forms' addresses.
import { describe, expect, it } from "vitest";
import {
  assertPublicBatchLookupInput,
  assertPublicLookupInput,
  exceedsScreenedText,
  PrivateMaterialError,
  SPLIT_KEY_MESSAGE,
} from "../src/public-input-guard.js";

const BIP38 = [
  "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxEbn2Nh2ZoGg",
  "6PYNKZ1EAgYgmQfmNVamxyXVWHzK5s6DGhwP4J5o44cvXdoY7sRzhtpUeo",
] as const;
const STRKEY_SEED = "SBUV3MRWKNS6AYKZ6E6MOUVF2OYMON3MIUASWL3JLY5E3ISDJFELYBRZ";
const FAMILY_SEED = "sp6JS7f14BuwFY8Mw6bTtLKWauoUs";
const ROOT_XSK =
  "root_xsk1nzwq05qw3573slqc2he9g68qz0a3hjkexsc0ck3f3gjesqs33az3aprtwwnz0322ky75navetwzk8ve2mpsvqxdz3v9e2vsfe5gmcxzr2j9pn432xnghzjc6cgvsx5jwllat5qxy7n7tyqmyjesmv83v5cg2v2tz";
const ACCT_XSK =
  "acct_xsk1grmww8c9yftkd6nlmuh7wypx46duh8az7sxyg88fr4k3qpc33azk8gc5ntllturxzee5gj2zd5dy48f0ehp6lqudkwvacxjznz8j0mzd2ad0t2fmmaystgms97k7maz3afvy0ywjxwk7jzt96cyt43tnqsr5dmk0";
const SAPLING =
  "secret-extended-key-main1q00pkhghqqqqpqpjr7aphsx37860r2y85wfgq66meql6jw69ls69aztxjhq8cmnjdhc9v7jnk3utf4g66ddp6cll6fw0vqthr9vnczdjqkxyelkjxgtq2a5g5w6ngqj4rnewvnf3ehh7fzftv4jpkgzrtv4jqjej6zdge4gr0se3lftqty8gvymk3097nzt4mdy34ftxea0yfwg84tgmyjckvpngs4zkwfleqwvd9n870zkjgt5d5s4uxyqcwsh8t298lgl5vf95g9qdtz6vv";
const XPUB =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const DASH_WIF = "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2coW3Y4";
/** The key 1's WIFs: Bitcoin's compressed and uncompressed, the testnets' and Dash's. */
const WIFS = [
  "KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn",
  "5HpHagT65TZzG1PH3CSu63k8DbpvD8s5ip4nEB3kEsreAnchuDf",
  "cMahea7zqjxrtgAbB7LSGbcQUr1uX1ojuat9jZodMN87JcbXMTcA",
  DASH_WIF,
] as const;
const KEY_HEX = "e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35";
const HEDERA_DER =
  "302e020100300506032b657004220420523f9ff611ac02e8e188617750e7e50feabd2ef9ee9b218a5c8ce2693275361d";

/** `value` in lines of `width` characters. */
const wrapped = (value: string, width: number): string =>
  (value.match(new RegExp(`.{1,${width}}`, "gsu")) ?? []).join("\n");
/** `value` in groups of `size` characters joined by `separator`. */
const grouped = (value: string, size: number, separator = "-"): string =>
  (value.match(new RegExp(`.{1,${size}}`, "gsu")) ?? []).join(separator);
/** `value` with the character at `at` changed. */
const typo = (value: string, at: number): string =>
  `${value.slice(0, at)}${value[at] === "a" ? "b" : "a"}${value.slice(at + 1)}`;
/**
 * `value` as a hand copy confuses it: for each pair of `confusions` whose first character it holds,
 * that character's last place given the second, and the whole value in lower case.
 */
const handCopies = (value: string, confusions: readonly string[]): string[] => [
  ...confusions.flatMap(([from = "", to = ""]) => {
    const at = value.lastIndexOf(from);
    return at < 0 ? [] : [`${value.slice(0, at)}${to}${value.slice(at + 1)}`];
  }),
  value.toLowerCase(),
];
/** `value` in `count` parts as even as they come, the longer ones first. */
const parts = (value: string, count: number): string[] => {
  const short = Math.floor(value.length / count);
  const longer = value.length % count;
  let at = 0;
  return Array.from({ length: count }, (_, part) => {
    const size = short + (part < longer ? 1 : 0);
    at += size;
    return value.slice(at - size, at);
  });
};

describe("one-line checks read without white space and hyphens", () => {
  it("refuse a StrKey seed and a family seed in groups, and a StrKey seed in lower case", () => {
    for (const value of [
      grouped(STRKEY_SEED, 8),
      grouped(STRKEY_SEED, 4, " "),
      STRKEY_SEED.toLowerCase(),
      grouped(FAMILY_SEED, 5),
    ])
      expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
  });

  it("refuse a WIF, a BIP38 key and a StrKey seed copied by hand with a character outside their alphabet, or in lower case", () => {
    const copies = [
      // Base58 lacks 0, O, I and l, which a hand copy puts for o, Q, 1 and i.
      ...WIFS.flatMap((wif) => handCopies(wif, ["o0", "QO", "1I", "1l", "iI"])),
      ...BIP38.flatMap((key) => handCopies(key, ["o0", "oO", "1I", "1l", "QO"])),
      // Base32 lacks 0, 1, 8 and 9, which a hand copy puts for O, I and B.
      ...handCopies(STRKEY_SEED, ["O0", "I1", "B8"]),
    ];
    expect(copies).toHaveLength(32);
    for (const value of copies) {
      expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
      expect(() => assertPublicLookupInput(grouped(value, 5)), value).toThrow(PrivateMaterialError);
    }
  });

  it.each([4, 5, 6, 13])(
    "refuse a WIF in groups of %i with a typo or a character lost, in a batch too",
    (size) => {
      for (const value of [
        grouped(typo(DASH_WIF, 20), size),
        grouped(DASH_WIF.slice(0, -1), size),
      ]) {
        expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
        expect(() => assertPublicBatchLookupInput(`bob.dash\n${value}`)).toThrow(
          PrivateMaterialError,
        );
      }
    },
  );
});

describe("BIP38 keys and spending keys with a known prefix", () => {
  it.each(BIP38)("refuses the BIP38 key %s, with a typo, in groups and at every width", (key) => {
    for (const value of [key, typo(key, 20), grouped(key, 8)])
      expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
    for (let width = 8; width < key.length; width += 1)
      expect(() => assertPublicBatchLookupInput(wrapped(key, width)), `${width}`).toThrow(
        PrivateMaterialError,
      );
  });

  it("refuses a Sapling or a Cardano spending key whole, in groups and at every width", () => {
    for (const key of [SAPLING, ROOT_XSK, ACCT_XSK]) {
      for (const value of [key, key.toUpperCase(), grouped(key, 10)])
        expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
      // The first line starts the key, or its prefix runs on over the next lines.
      for (let width = 3; width < key.length; width += 1)
        expect(() => assertPublicBatchLookupInput(wrapped(key, width)), `${width}`).toThrow(
          PrivateMaterialError,
        );
    }
    for (const start of [
      "addr_xsk1qqqq",
      "stake_xsk1qqqq",
      "xsk1qqqq",
      "secret-extended-key-test1q",
    ])
      expect(() => assertPublicLookupInput(start), start).toThrow(PrivateMaterialError);
  });

  it("accepts names and addresses that only resemble those forms", () => {
    for (const value of [
      "6PRVWUbkzzsbcVac2qwfssoUJAN1Xhrg6bNk8J7Nzm5H7kxE",
      "xskater",
      "root-xs",
      "secret-agent",
      "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
    ])
      expect(() => assertPublicLookupInput(value), value).not.toThrow();
  });
});

describe("codex32 records (BIP93)", () => {
  // BIP93's vectors: the records of a 16-, 20- and 24-byte seed (48, 54 and 61 characters), and a
  // share of a 2-of-n split in upper case.
  const RECORDS = [
    "ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw",
    "ms10seedsqqqsyqcyq5rqwzqfpg9scrgwpugpzysn9vaqzzvs20xnl",
    "ms10seedsyqsjygeyy5nzw2pf9g4jctfw9ucrzv3nxs6nvdau84gz0632s0xs",
    "MS12NAMEA320ZYXWVUTSRQPNMLKJHGFEDCAXRPP870HKKQRM",
  ] as const;

  it("refuses a record whatever its case, alone, in groups and as a line of a batch", () => {
    expect(RECORDS.map((record) => record.length)).toEqual([48, 54, 61, 48]);
    for (const record of RECORDS)
      for (const value of [
        record,
        record.toUpperCase(),
        record.toLowerCase(),
        grouped(record, 4),
        grouped(record, 6, " "),
      ]) {
        expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
        expect(() => assertPublicBatchLookupInput(`bob.dash\n${value}`), value).toThrow(
          PrivateMaterialError,
        );
      }
  });

  it("refuses a copy of the 48-character record with one character outside the Bech32 alphabet or lost", () => {
    const [record] = RECORDS;
    const at = (place: number, typed: string): string =>
      `${record.slice(0, place)}${typed}${record.slice(place + 1)}`;
    const copies = [
      // The threshold typed as a letter or 1: o or O for 0, and others.
      ...["o", "O", "l", "I", "b", "1"].map((typed) => at(3, typed)),
      // Each data character typed as b, i, o or 1, the characters the alphabet leaves out.
      ...Array.from({ length: record.length - 4 }, (_, place) =>
        ["b", "i", "o", "1"].map((typed) => at(place + 4, typed)),
      ).flat(),
      // I for l, and the upper-case share with O for 0 and B for 8.
      record.replace("czlw", "czIw"),
      RECORDS[3].replace("A320", "A32O"),
      RECORDS[3].replace("P870", "PB70"),
      // Each data character lost.
      ...Array.from(
        { length: record.length - 4 },
        (_, place) => `${record.slice(0, place + 4)}${record.slice(place + 5)}`,
      ),
    ];
    expect(copies).toHaveLength(6 + 44 * 4 + 3 + 44);
    for (const value of copies) {
      expect(value).not.toBe(record);
      expect(() => assertPublicLookupInput(value), value).toThrow(PrivateMaterialError);
      expect(() => assertPublicBatchLookupInput(`bob.dash\n${value}`), value).toThrow(
        PrivateMaterialError,
      );
    }
  });

  it("passes the public values of the routes, none of which starts with ms1", () => {
    for (const value of [
      "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
      "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4",
      "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0",
      "COSMOS19RL4CM2HMR8AFY4KLDPXZ3FKA4JGUQ0AUQDAL4",
      "inj1npvwllfr9dqr8erajqqr6s0vxnk2ak55re90dz",
      "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs",
      "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX",
      "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY",
      "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3",
      "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
      XPUB,
      // A value written name.dash keeps its dot, so no shape holds: .dash marks a DPNS name, and a
      // record written so crosses as one (SECURITY.md).
      `${RECORDS[0]}.dash`,
    ])
      expect(() => assertPublicLookupInput(value), value).not.toThrow();
  });
});

describe("the joins' reach", () => {
  it("accepts an extended public key wrapped at a WIF's, a BIP38 key's or a keypair's length", () => {
    for (const width of [37, 50, 51, 52, 53, 58, 59, 60, 61, 87])
      expect(() => assertPublicBatchLookupInput(wrapped(XPUB, width)), `${width}`).not.toThrow();
  });

  it("joins lines of hex around single other lines, and a private key in DER at any length, in either order", () => {
    for (const text of [
      `${KEY_HEX.slice(0, 40)}\n# continued\n${KEY_HEX.slice(40)}`,
      wrapped(HEDERA_DER, 40),
      wrapped(HEDERA_DER, 40).split("\n").reverse().join("\n"),
      `${"a5".repeat(20)}\n# 1\n${"a5".repeat(20)}\n# 2\n${"a5".repeat(20)}\n# 3\n${"a5".repeat(4)}`,
    ])
      expect(() => assertPublicBatchLookupInput(text), text).toThrow(SPLIT_KEY_MESSAGE);
  });

  it("names the digits it reads as hex and no lookup type in its refusal", () => {
    expect(SPLIT_KEY_MESSAGE).toContain("hex digits (0-9 and a-f)");
    expect(SPLIT_KEY_MESSAGE).not.toMatch(/DPNS|dash/iu);
  });

  it("refuses a key wrapped at five characters a line, and passes a list of short names", () => {
    const xprv =
      "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi";
    expect(() => assertPublicBatchLookupInput(wrapped(xprv, 5))).toThrow(PrivateMaterialError);
    // Three letters of base58 that are no hex digits, as many lines as a screened text holds.
    const letters = "ghjkmnpqrstuvwxyz";
    const names = Array.from(
      { length: 200 },
      (_, at) => `${letters[at % 17]}${letters[(at >> 4) % 17]}${letters[(at >> 8) % 17]}`,
    );
    expect(() => assertPublicBatchLookupInput(names.join("\n"))).not.toThrow();
  });

  it("joins a base58 key of at most 24 parts, and leaves one of 25 to the lookups' own checks", () => {
    // The bound keeps a long list of short names from costing many decodes (split-secrets.ts).
    expect(() => assertPublicBatchLookupInput(parts(DASH_WIF, 24).join("\n"))).toThrow(
      PrivateMaterialError,
    );
    expect(() => assertPublicBatchLookupInput(parts(DASH_WIF, 25).join("\n"))).not.toThrow();
  });
});

describe("the longest text a tool screens", () => {
  it("holds 200 non-empty lines and 65,536 characters, and no more", () => {
    const lines = (count: number): string => Array.from({ length: count }, () => "a").join("\n\n");
    expect(exceedsScreenedText(lines(200))).toBe(false);
    expect(exceedsScreenedText(lines(201))).toBe(true);
    expect(exceedsScreenedText("a".repeat(65_536))).toBe(false);
    expect(exceedsScreenedText("a".repeat(65_537))).toBe(true);
  });
});
