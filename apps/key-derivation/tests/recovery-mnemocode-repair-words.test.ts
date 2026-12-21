import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { RecoveryTestPage } from "./fake-recovery-page.js";
import {
  appendRepairReport,
  chosenRepairWords,
  recordRepairWords,
  RepairWordsChoice,
  repairWordsWritten,
} from "../src/ui/recovery-mnemocode-repair-words.js";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();
afterEach(() => vi.unstubAllGlobals());

/** The repair-word question of a tab on a synthetic page. */
function question(prefix: string, asking: "add" | "read") {
  const page = new RecoveryTestPage();
  const select = page.add(`mnemocode-${prefix}-repair`, "select");
  const label = page.add(`mnemocode-${prefix}-repair-label`, "label");
  const note = page.add(`mnemocode-${prefix}-repair-note`, "p");
  const choice = new RepairWordsChoice(prefix, asking);
  const options = () => select.querySelectorAll("option");
  return { page, select, label, note, choice, options };
}

describe("the repair-word question", () => {
  it("offers No, 3 and 6 with MnemoCode's notes, asked as Encode or Decode asks it", () => {
    const encode = question("encode", "add");
    expect(encode.label.textContent).toBe("Add repair words?");
    expect(encode.options().map((option) => [option.value, option.textContent])).toEqual([
      ["", "No — the codes alone"],
      ["3", "3 repair words — put right one wrong code and one unreadable, or three unreadable"],
      ["6", "6 repair words — put right up to three wrong codes, or six unreadable"],
    ]);
    const decode = question("decode", "read");
    expect(decode.label.textContent).toBe("Do the codes end with repair words?");
    expect(decode.note.textContent).toMatch(/an MNC2 record says it itself\.$/u);
  });

  it("gives the count chosen where the mode and form take repair words", () => {
    const { select, choice } = question("encode", "add");
    choice.fitTo("seedshift", "english");
    select.value = "6";
    expect(choice.value).toBe(6);
    choice.fitTo("direct", "unicode");
    select.value = "3";
    expect(choice.value).toBe(3);
  });

  it.each([
    ["seedshift-legacy", "english", /Original Seedshift/u],
    ["direct", "colors", /^Colors take no repair words/u],
    ["seedshift", "colors-unicode", /^Colors take no repair words/u],
  ] as const)("offers none with %s and %s, and says why", (mode, format, why) => {
    const { select, note, choice, options } = question("encode", "add");
    choice.fitTo("seedshift", "english");
    select.value = "3";
    choice.fitTo(mode, format);
    expect(select.value).toBe("");
    expect(choice.value).toBeUndefined();
    expect(
      options()
        .filter((option) => option.disabled)
        .map((option) => option.value),
    ).toEqual(["3", "6"]);
    expect(note.textContent).toMatch(why);
  });

  it("is not used for a record, which names its own repair words or has none", () => {
    const { select, note, choice } = question("decode", "read");
    choice.fitTo("seedshift", "auto", recordRepairWords({ repaired: true }));
    expect(select.disabled).toBe(true);
    expect(choice.value).toBeUndefined();
    expect(note.textContent).toBe(
      "The MNC2 record names its repair words: they are read as it says.",
    );
    expect(recordRepairWords({ repaired: false })).toBe("An MNC1 record has no repair words.");
    expect(recordRepairWords(undefined)).toBeUndefined();
    choice.fitTo("seedshift", "auto");
    expect(select.disabled).toBe(false);
  });

  it("reads another tab's choice as the sheet for heirs does", () => {
    const { select } = question("encode", "add");
    select.value = "3";
    const element = select as unknown as HTMLSelectElement;
    expect(chosenRepairWords(element, "seedshift", "indexes")).toBe(3);
    expect(chosenRepairWords(element, "seedshift-legacy", "indexes")).toBeUndefined();
    select.value = "";
    expect(chosenRepairWords(element, "seedshift", "indexes")).toBeUndefined();
  });
});

describe("what repair words put right", () => {
  it("is said below a result, with the written copy to correct where they changed a code", () => {
    const page = new RecoveryTestPage();
    const result = page.add("result");
    appendRepairReport(result as unknown as HTMLElement, {
      replaced: [5],
      filled: [2, 9],
      read: 13,
      all: 15,
      margin: -1,
    });
    expect(result.children.map((child) => (child as { textContent: string }).textContent)).toEqual([
      "Replaced by the repair words: the code at place 5.",
      "Filled in by the repair words: the codes at places 2 and 9.",
      "Read 13 of 15 codes; the margin of correction is spent: check the result another way.",
      "Correct the written copy; then check the wallet that comes back.",
    ]);
    const none = page.add("none");
    appendRepairReport(none as unknown as HTMLElement, undefined);
    expect(none.children).toHaveLength(0);
  });

  it("names the repair words after the codes, and what takes none", () => {
    expect(repairWordsWritten(6)).toMatch(
      /^The last 6 codes are repair words: write them after the codes, in this order\./u,
    );
    expect(repairWordsWritten(3)).toMatch(
      /Shares, cards and cross-stitch patterns take no repair words/u,
    );
  });
});
