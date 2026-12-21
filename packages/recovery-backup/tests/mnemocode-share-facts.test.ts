import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import { shareCountLine, sharesComplete, typedShareFacts } from "../src/mnemocode-share-facts.js";
import { splitShares } from "../src/mnemocode-shares.js";
import { likelyCodesForm } from "../src/mnemocode-reading.js";
import type { ShareFormat } from "../src/mnemocode-facts.js";

// The public BIP39 test phrase only, split without Seedshift.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

const split = (form: ShareFormat) =>
  splitShares({ phrase: PHRASE, mode: "direct", dates: undefined, threshold: 2, count: 3, form })
    .shares;

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

describe("what typed Shamir shares say of themselves", () => {
  it("counts the members of a set against its threshold, in every form", () => {
    for (const form of ["words", "ur", "indexes", "unicode", "colors", "colors-unicode"] as const) {
      const shares = split(form);
      const one = typedShareFacts(shares[0] ?? "");
      expect(one, form).toMatchObject({ typed: 1, members: 1, threshold: 2, sets: 1, unread: 0 });
      expect(sharesComplete(one)).toBe(false);
      expect(shareCountLine(one)).toBe("1 of the 2 shares needed are here.");
      const two = typedShareFacts(`${shares[0]}\n${shares[2]}`);
      expect(two.members, form).toBe(2);
      expect(sharesComplete(two)).toBe(true);
    }
  });

  it("counts a share typed twice once", () => {
    const [first] = split("words");
    const facts = typedShareFacts(`${first}\n${first}`);
    expect(facts).toMatchObject({ typed: 2, members: 1, threshold: 2 });
    expect(sharesComplete(facts)).toBe(false);
  });

  it("leaves shares marked with ? and text that is no share to the restore", () => {
    const [first, second] = split("words");
    const marked = typedShareFacts(`${first}\n${second?.replace(/^\S+/u, "?")}`);
    expect(marked.marked).toBe(true);
    expect(sharesComplete(marked)).toBe(false);
    expect(shareCountLine(marked)).toContain("searched when you press Restore phrase");
    const other = typedShareFacts(`${first}\nnot a share`);
    expect(other).toMatchObject({ members: 1, unread: 1 });
    expect(sharesComplete(other)).toBe(false);
    expect(typedShareFacts("not a share").threshold).toBeUndefined();
  });

  it("says when the shares belong to different sets", () => {
    const [mine] = split("words");
    const [another] = split("words");
    const facts = typedShareFacts(`${mine}\n${another}`);
    expect(facts.sets).toBe(2);
    expect(sharesComplete(facts)).toBe(false);
    expect(shareCountLine(facts)).toContain("more than one set");
  });
});

describe("the form raw codes most look like", () => {
  it("names the form MnemoCode guesses from the codes alone", () => {
    expect(likelyCodesForm("5BF6 5BF6 5BF6")).toBe("unicode");
    expect(likelyCodesForm("1 1 1 1")).toBe("indexes");
    expect(likelyCodesForm("abandon abandon about")).toBe("english");
  });

  it("says more than one set holds when too many lines are typed", () => {
    const facts = typedShareFacts(Array.from({ length: 17 }, (_, at) => `line ${at}`).join("\n"));
    expect(facts).toMatchObject({ typed: 17, tooMany: true, threshold: undefined });
    expect(shareCountLine(facts)).toBe(
      "17 typed, more than one set holds: Restore phrase reads them as they are.",
    );
  });
});
