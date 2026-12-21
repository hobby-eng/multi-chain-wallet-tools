// The SSKR panel's shares through MnemoCode's WebAssembly: Blockchain Commons' published vectors,
// the refusals, and the shares of the SSKR module the page used before (sskr 0.12.0 in the page's
// own WebAssembly, version 0.1.9), recorded for one fixed public seed, which MnemoCode gives byte for
// byte from the same randomness. Public vectors, BIP39's public test entropy and a synthetic seed
// only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { hexToBytes } from "@noble/hashes/utils.js";
import { entropyToEnglishMnemonic } from "@ckd/core/bip39.js";
import { mnemocode } from "../src/mnemocode-engine.js";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import { restoreSskrShares, splitSskrShares } from "../src/sskr.js";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();
afterEach(() => {
  vi.restoreAllMocks();
});

// Official BCR-2020-011 vector: https://github.com/BlockchainCommons/Research/blob/master/papers/bcr-2020-011-sskr.md
const officialPhrase = entropyToEnglishMnemonic(hexToBytes("7daa851251002874e1a1995f0897e6b1"));
const officialUrShares = [
  "ur:sskr/gogrrsbyadaefmnlbnctaaecvoqdfnjpbzecstfgaxtifpsskbfw",
  "ur:sskr/gogrrsbyadadbnluotnykpaootdaweatrotlmsttrobsghbnurrh",
  "ur:sskr/gogrrsbyadaohtrygabavahphnlrlpmkghwyiojkjtkpmdkncfjp",
  "ur:sskr/gogrrsbybgaefywsfefhiymofseyihfremkivwsogrespmclwepd",
  "ur:sskr/gogrrsbybgadjlzocwbnskpyfdhehtiobwjzladnswkgtscfhfvt",
  "ur:sskr/gogrrsbybgaootkoehgoztzcreloknrfvawyinssrksnmedtfmks",
  "ur:sskr/gogrrsbybgaxloidjliyhessrtvwfevtsazmbndsenmywmbylpdy",
  "ur:sskr/gogrrsbybgaaiaeenbuyksetonswsstduoprvwrphkbytlfzlyca",
];
const officialBytewordsShares = [
  "tuna next keep gyro gear runs body acid able film nail barn cost aqua epic veto quad fern jump buzz epic slot frog apex taxi grim fern twin leaf",
  "tuna next keep gyro gear runs body acid also heat ruby gala beta visa help horn liar limp monk gush waxy into junk jolt keep lion leaf ruby purr",
  "tuna next keep gyro gear runs body brag able foxy webs free fish inky memo figs easy inch fair exam kiwi view solo gear eyes ruin tuna gala iris",
  "tuna next keep gyro gear runs body brag also omit keno each gyro zest zinc race logo kiln roof visa waxy iron sets rock swan leaf tent navy redo",
  "tuna next keep gyro gear runs body brag aqua idea edge numb ugly keys exit open skew sets tied undo purr view ramp hawk body skew redo data unit",
];

/** BIP39's public test phrase of 16 zero bytes. */
const ZERO_PHRASE = `${"abandon ".repeat(11)}about`;
/** A synthetic seed, the bytes 1 to 32: what the randomness of a split gives in the test. */
const SEED = Uint8Array.from({ length: 32 }, (_, index) => index + 1);

/**
 * The SSKR module 0.1.9's shares of ZERO_PHRASE's entropy (and of the entropy 00..1f), made with
 * SEED as its random seed before the module was removed.
 */
const CAPSULE_SHARES = [
  {
    groupThreshold: 1,
    groups: [{ threshold: 2, count: 3 }],
    format: "ur",
    phrase: ZERO_PHRASE,
    shares: [
      "ur:sskr/gopainaeadaespzscyemwyluvedllbgsfypddndnadfdrsdrlowz",
      "ur:sskr/gopainaeadadwmmscfbzdesnzsenztntkpiofwfwcawlntlpdwhf",
      "ur:sskr/gopainaeadaomncxcejkkkattpcaidykdsdpytytesbygerkidsb",
    ],
  },
  {
    groupThreshold: 1,
    groups: [{ threshold: 2, count: 3 }],
    format: "words",
    phrase: ZERO_PHRASE,
    shares: [
      "tuna next keep gyro puma iron able acid able soap zaps city exam waxy luau vibe dull lamb gems foxy paid down down acid fund plus tied draw easy",
      "tuna next keep gyro puma iron able acid acid warm miss chef buzz dice swan zaps even zest next keep into flew flew cola wall main kiwi logo mint",
      "tuna next keep gyro puma iron able acid also main crux code junk kick aunt trip cola iced yank days drop yurt yurt eyes body hawk flux skew bald",
    ],
  },
  {
    groupThreshold: 2,
    groups: [
      { threshold: 2, count: 3 },
      { threshold: 3, count: 5 },
      { threshold: 1, count: 1 },
    ],
    format: "ur",
    phrase: ZERO_PHRASE,
    shares: [
      "ur:sskr/gopainbgadaelysoghkbchvteeztsscnnesrwmdimybssfvwoecp",
      "ur:sskr/gopainbgadadfnndrysrhyspdwrtwkkgfxwmderloncylbftjnmy",
      "ur:sskr/gopainbgadaovtjnntctlppfaalroxmufnmukoceuydamomkidjs",
      "ur:sskr/gopainbgbgaecnihvyaxbsimvdkegtsobdehatftotcytpzentlo",
      "ur:sskr/gopainbgbgadskhkpejkqdjtotsrsguttpdsjluelbftuyurhtpy",
      "ur:sskr/gopainbgbgaozmdphfpmzmhsrthhfdvdfnbbfyhnmkimmdjsskam",
      "ur:sskr/gopainbgbgaxcfbycsutfxihlrvltkwfwsaxdwlrfygemtgdaoda",
      "ur:sskr/gopainbgbgaapsecetiomnjocneoatlgkghgzonslsfthyrnwyfe",
      "ur:sskr/gopainbgcxaemncxcejkkkattpcaidykdsdpytytesbygrihseds",
    ],
  },
  {
    groupThreshold: 1,
    groups: [{ threshold: 3, count: 5 }],
    format: "ur",
    phrase: entropyToEnglishMnemonic(Uint8Array.from({ length: 32 }, (_, index) => index)),
    shares: [
      "ur:sskr/hddapainaeaoaeswfgckcflsttehtkininceoyosotztbwgwbbmklavsrkdnhlcnihvyaxbsimvdkefnrlkszo",
      "ur:sskr/hddapainaeaoadamadmswksgcafnytiyhtrepffhiogsmddklkdwvltbayztlsrosngdftfwbemkfxhloecmla",
      "ur:sskr/hddapainaeaoaodtrpvosnvtplktjlwpprskbggartwllubknszeprrspavlfdehghgsgdcfmwgwcasecwhlwe",
      "ur:sskr/hddapainaeaoaxwlwnjecxptidknhkvllyjzaxttaahkbthsaagettlyaoeemtpkztzcinghwydycpnbbaeomt",
      "ur:sskr/hddapainaeaoaasphyaazepswztbldcpamsrplhklokpeyrsonaecfwdisgwldzowkutcldaonwssadsurlaot",
    ],
  },
] as const;

describe("Blockchain Commons SSKR backup through MnemoCode", () => {
  it("restores the official grouped vector through two distinct quorums and tagged Bytewords", () => {
    for (const quorum of [
      [0, 2, 3, 5, 7],
      [0, 1, 4, 5, 6],
    ])
      expect(restoreSskrShares(quorum.map((index) => officialUrShares[index]!)).phrase).toBe(
        officialPhrase,
      );
    expect(restoreSskrShares(officialBytewordsShares).phrase).toBe(officialPhrase);
    // Shares of one set in both forms are read together: the Bytewords shares are UR shares 0, 2,
    // 3, 5 and 7 written in full words; two of group 1 and three of group 2 are given.
    expect(
      restoreSskrShares([
        ...officialBytewordsShares.slice(0, 2),
        ...[3, 5, 7].map((index) => officialUrShares[index]!),
      ]).phrase,
    ).toBe(officialPhrase);
  });

  it("refuses incomplete groups, duplicate members and a damaged transport checksum", () => {
    for (const [indexes, code] of [
      [[0, 1], "sskr.transport.not-enough-sskr-shares-meet-recorded-threshold"],
      [[0, 1, 3, 4], "sskr.transport.not-enough-sskr-shares-meet-recorded-threshold"],
      [[0, 0, 3, 5, 7], "sskr.transport.member-given-twice"],
    ] as const)
      expect(() => restoreSskrShares(indexes.map((index) => officialUrShares[index]!))).toThrow(
        expect.objectContaining({ code }),
      );
    const damaged = `${officialUrShares[0]!.slice(0, -2)}aa`;
    expect(() => restoreSskrShares([damaged, ...officialUrShares.slice(1)])).toThrow(
      expect.objectContaining({ code: "sskr.transport.sskr-transport-checksum-does-not-match" }),
    );
  });

  it("refuses text over MnemoCode's input bound before MnemoCode parses it", () => {
    const restore = vi.spyOn(mnemocode().RestoredShares, "restore");
    const tooLarge = expect.objectContaining({
      code: "wallet.mnemocode-input.too-large",
      message: "SSKR input exceeds the 65536 UTF-16 code-unit safety limit.",
    });
    expect(() => restoreSskrShares([`ur:sskr/${"a".repeat(1024 * 1024)}`])).toThrow(tooLarge);
    // At the bound: two lines and their line break, one code unit over it and exactly at it.
    const line = "a".repeat(32_768);
    expect(() => restoreSskrShares([line, line])).toThrow(tooLarge);
    expect(restore).not.toHaveBeenCalled();
    expect(() => restoreSskrShares([line.slice(1), line])).toThrow(
      expect.objectContaining({ code: expect.stringMatching(/^sskr\.transport\./u) }),
    );
    expect(restore).toHaveBeenCalledOnce();
  });

  it("restores the largest share set within the input bound", () => {
    const phrase = entropyToEnglishMnemonic(hexToBytes("ff".repeat(32)));
    const groups = Array.from({ length: 16 }, () => ({ threshold: 16, count: 16 }));
    const shares = splitSskrShares(phrase, 16, groups, "words");
    expect(shares.join("\n")).toHaveLength(58_879);
    expect(restoreSskrShares(shares).phrase).toBe(phrase);
  });

  it("gives the shares of the SSKR module it replaces, byte for byte, from the same randomness", () => {
    // MnemoCode draws one 32-byte seed for a split from the browser's randomness.
    const draws: number[] = [];
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(
      <T extends ArrayBufferView | null>(array: T): T => {
        const bytes = array as unknown as Uint8Array;
        draws.push(bytes.length);
        bytes.set(SEED.subarray(0, bytes.length));
        return array;
      },
    );
    for (const { groupThreshold, groups, format, phrase, shares } of CAPSULE_SHARES) {
      draws.length = 0;
      expect(splitSskrShares(phrase, groupThreshold, groups, format)).toEqual(shares);
      expect(draws).toEqual([32]);
      expect(restoreSskrShares(shares).phrase).toBe(phrase);
    }
  });

  it("refuses a member threshold of 1 for a group of several shares, which the SSKR module allowed", () => {
    expect(() => splitSskrShares(ZERO_PHRASE, 1, [{ threshold: 1, count: 2 }], "ur")).toThrow(
      expect.objectContaining({ code: "sskr.split.groups" }),
    );
    // A group of one share under a group threshold of 1 restores without a digest check.
    const [alone] = splitSskrShares(ZERO_PHRASE, 1, [{ threshold: 1, count: 1 }], "ur");
    const restored = restoreSskrShares([alone!]);
    expect(restored.phrase).toBe(ZERO_PHRASE);
  });

  it("refuses what the page's group policy refuses before MnemoCode reads the phrase", () => {
    expect(() => splitSskrShares(ZERO_PHRASE, 2, [{ threshold: 2, count: 3 }], "ur")).toThrow(
      "SSKR groups required must be an integer from 1 through the number of groups.",
    );
    expect(() => splitSskrShares(ZERO_PHRASE, 1, [{ threshold: 4, count: 3 }], "ur")).toThrow(
      "SSKR group 1 must use an integer threshold/count from 1 to 16.",
    );
    // "toString" and the others are found on Object.prototype by a plain lookup (AUD-019-API002).
    for (const format of ["future", "toString", "indexes"])
      expect(() =>
        splitSskrShares(ZERO_PHRASE, 1, [{ threshold: 2, count: 3 }], format as never),
      ).toThrow("Choose a share form.");
    expect(() => splitSskrShares("abandon zoo", 1, [{ threshold: 2, count: 3 }], "ur")).toThrow(
      expect.objectContaining({ code: "core.words.enter-english-bip39-words" }),
    );
  });
});
