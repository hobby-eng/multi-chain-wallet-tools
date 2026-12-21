import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { MnemoCodeHeirSheets, type HeirSheetFacts } from "@ckd/recovery-backup/mnemocode-heirs.js";
import { LAST_WORD_TEXTS } from "@ckd/recovery-backup/mnemocode-facts.js";
import {
  DECODE_WORDS_QUESTION,
  deriverHeirRoute,
  type HeirRouteBuild,
} from "../src/ui/recovery-mnemocode-heir-route.js";

// Synthetic build facts: each edition with the repository whose Releases publish it.
const MULTI_CHAIN: HeirRouteBuild = {
  version: "0.0.0-test",
  edition: "Multi-Chain Edition",
  releaseRepository: "hobby-eng/multi-chain-wallet-tools",
};
const DASH: HeirRouteBuild = {
  version: "0.0.0-test",
  edition: "Dash Community Edition",
  releaseRepository: "hobby-eng/dash-wallet-tools",
};

// Backups that need the program to restore, so that the sheet says where to get it.
const ENCODED: HeirSheetFacts = {
  backup: { kind: "encoded", format: "colors", words: 24 },
  mode: "seedshift",
  dates: 1,
};
const SHARES: HeirSheetFacts = {
  backup: { kind: "shares", format: "words", threshold: 2, count: 3 },
  mode: "direct",
  dates: 0,
};
// A phrase on paper that a wallet program takes as it is: no download step.
const ENGLISH_DIRECT: HeirSheetFacts = {
  backup: { kind: "encoded", format: "english", words: 12 },
  mode: "direct",
  dates: 0,
};

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

// The sheet's words are MnemoCode's and its PDF draws them in a subset font; the Deriver owns the
// route that the sheet prints.
function routeText(build: HeirRouteBuild, facts: HeirSheetFacts) {
  const route = deriverHeirRoute(build);
  const { backup } = facts;
  const steps =
    backup.kind === "encoded"
      ? route.decode(facts.mode, backup.words, backup.repair)
      : backup.kind === "pattern"
        ? route.pattern(facts.mode)
        : backup.kind === "shares"
          ? route.restore(facts.mode, backup.threshold)
          : route.patternShares(facts.mode, backup.threshold);
  const text = { subtitle: route.subtitle, steps: [...route.start, ...steps] };
  return { ...text, all: JSON.stringify(text) };
}

describe("MnemoCode heir sheet route through the Deriver", () => {
  for (const [name, facts] of [
    ["an encoded backup", ENCODED],
    ["Shamir shares", SHARES],
  ] as const) {
    it(`sends heirs of ${name} to the Dash release repository from the Dash edition`, () => {
      const text = routeText(DASH, facts);
      expect(text.steps.join("\n")).toContain("find hobby-eng/dash-wallet-tools on GitHub");
      expect(text.steps.join("\n")).toContain("of the Dash Community Edition from its Releases");
      expect(text.subtitle).toContain("Dash Community Edition");
      expect(text.all).not.toContain("multi-chain-wallet-tools");
    });

    it(`sends heirs of ${name} to the Multi-Chain release repository from that edition`, () => {
      const text = routeText(MULTI_CHAIN, facts);
      expect(text.steps.join("\n")).toContain("find hobby-eng/multi-chain-wallet-tools on GitHub");
      expect(text.steps.join("\n")).toContain("of the Multi-Chain Edition from its Releases");
      expect(text.subtitle).toContain("Multi-Chain Edition");
      expect(text.all).not.toContain("dash-wallet-tools");
    });
  }

  it("leaves the place of the dates to MnemoCode", () => {
    const route = deriverHeirRoute(MULTI_CHAIN);
    expect(route.decode("seedshift", 24, undefined).join("\n")).toContain("{dates}");
    expect(route.restore("direct", 2).join("\n")).toContain("{dates}");
    expect(route.address).toBe(MULTI_CHAIN.releaseRepository);
  });

  it("tells the heir to choose the repair words in Decode, where the backup has them", () => {
    const route = deriverHeirRoute(MULTI_CHAIN);
    const steps = route.decode("seedshift", 12, 6).join("\n");
    expect(steps).toContain(
      'to "How many words does the seed phrase have?" choose "12 words", and to "Do the codes end with repair words?" choose "6 repair words".',
    );
    expect(route.decode("seedshift", 12, undefined).join("\n")).not.toContain("repair words");
  });

  it("names the repair words on MnemoCode's sheet, and refuses a count MnemoCode does not take", () => {
    const sheets = new MnemoCodeHeirSheets(deriverHeirRoute(MULTI_CHAIN));
    const facts = {
      backup: { kind: "encoded", format: "english", words: 12, repair: 3 },
      mode: "seedshift",
      dates: 1,
    } as const;
    for (const size of ["a5", "a6"] as const)
      expect(new TextDecoder().decode(sheets.render(facts, size).bytes.subarray(0, 5))).toBe(
        "%PDF-",
      );
    // A count other than 3 or 6, fed on purpose: MnemoCode refuses it.
    const four = { ...facts, backup: { ...facts.backup, repair: 4 } } as unknown as HeirSheetFacts;
    expect(() => sheets.render(four, "a6")).toThrow(
      expect.objectContaining({ code: "repair.count" }),
    );
  });

  it("is taken by MnemoCode for every kind of backup, in both sizes", () => {
    const sheets = new MnemoCodeHeirSheets(deriverHeirRoute(DASH));
    for (const facts of [ENCODED, SHARES, ENGLISH_DIRECT]) {
      for (const size of ["a5", "a6"] as const) {
        const { fileName, bytes } = sheets.render(facts, size);
        expect(fileName).toBe("mnemocode-heirs.pdf");
        expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
      }
    }
  });

  it("names the Restore answer of each mode and asks for the Original Seedshift's last word", () => {
    const route = deriverHeirRoute(MULTI_CHAIN);
    const page = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
    for (const [mode, answer] of [
      ["direct", "No Seedshift"],
      ["seedshift", "MnemoCode Seedshift"],
      ["seedshift-legacy", "Original Seedshift"],
    ] as const) {
      expect(route.restore(mode, 2).join("\n")).toContain(
        `"Was Seedshift used before it was split?" answer "${answer}"`,
      );
      expect(page).toContain(`value="${mode}"`);
    }
    expect(page.replace(/\s+/gu, " ")).toContain(
      '<label for="mnemocode-restore-mode">Was Seedshift used before it was split?</label>',
    );
    const original = [
      ...route.decode("seedshift-legacy", 12, undefined),
      ...route.restore("seedshift-legacy", 2),
    ];
    for (const step of original.filter((line) => line.startsWith("Type")))
      expect(step).toContain(`"${LAST_WORD_TEXTS.question}"`);
    expect(route.decode("seedshift", 12, undefined).join("\n")).not.toContain(
      LAST_WORD_TEXTS.question,
    );
  });

  it("sends heirs of a pattern to Decode's PDF import, and of share patterns to Restore's files", () => {
    const route = deriverHeirRoute(MULTI_CHAIN);
    const page = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
    expect(route.pattern("seedshift").join("\n")).toContain('"Open a cross-stitch pattern (PDF)"');
    expect(route.patternShares("direct", 2).join("\n")).toContain('"From files or a folder"');
    expect(page).toContain('<span class="legend-label">From files or a folder</span>');
    const original = route.pattern("seedshift-legacy").join("\n");
    expect(original).toContain(LAST_WORD_TEXTS.question);
    const sheets = new MnemoCodeHeirSheets(deriverHeirRoute(DASH));
    for (const facts of [
      { backup: { kind: "pattern", words: 12 }, mode: "seedshift", dates: 1 },
      { backup: { kind: "pattern-shares", threshold: 2, count: 3 }, mode: "direct", dates: 0 },
    ] as const) {
      const { bytes } = sheets.render(facts, "a6");
      expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
    }
  });

  it("tells heirs the word count, by the question the Decode tab asks", () => {
    const steps = routeText(MULTI_CHAIN, ENCODED).steps.join("\n");
    expect(steps).toContain(`"${DECODE_WORDS_QUESTION}" choose "24 words"`);
    const page = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
    expect(page).toContain(`<label for="mnemocode-decode-words">${DECODE_WORDS_QUESTION}</label>`);
  });
});
