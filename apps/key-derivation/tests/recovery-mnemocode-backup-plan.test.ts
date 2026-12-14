import { describe, expect, it } from "vitest";
import {
  MnemoCodeBackupPlan,
  type BackupChoices,
} from "../src/ui/recovery-mnemocode-backup-plan.js";

const ONE_COPY: BackupChoices = {
  mode: "seedshift",
  form: "colors",
  split: undefined,
  shareForm: "words",
  repair: undefined,
  words: 12,
};

describe("the choices of Encode's backup pipeline", () => {
  it("says what it made: the Seedshift, the form written, any shares and the words", () => {
    expect(new MnemoCodeBackupPlan(ONE_COPY).madeLine).toBe(
      "Backup made · MnemoCode Seedshift · #RRGGBB colors · 12 words",
    );
    const split = { threshold: 2, count: 3 };
    expect(
      new MnemoCodeBackupPlan({ ...ONE_COPY, split, shareForm: "ur", words: undefined }).madeLine,
    ).toBe("Backup made · MnemoCode Seedshift · Compact UR · 2 of 3 shares");
    expect(new MnemoCodeBackupPlan({ ...ONE_COPY, form: "embroidery", split }).madeLine).toBe(
      "Backup made · MnemoCode Seedshift · Embroidery · 2 of 3 shares · 12 words",
    );
  });

  it("reads one copy of codes as a route, zipped, and as the heirs' encoded copy", () => {
    const plan = new MnemoCodeBackupPlan(ONE_COPY);
    expect(plan.summary(["cards (PDF)", "+ heirs sheet"])).toBe(
      "Phrase → MnemoCode Seedshift → #RRGGBB colors → cards (PDF) → + heirs sheet",
    );
    expect(plan.zipped).toBe(true);
    expect(plan.heirsLine).toBe(
      "Fills in by itself: one encoded copy in #RRGGBB colors, MnemoCode Seedshift, 12 words.",
    );
    expect(plan.heirFacts(1)).toEqual({
      backup: { kind: "encoded", format: "colors", words: 12 },
      mode: "seedshift",
      dates: 1,
    });
  });

  it("saves the shares of a split apart and names their set and form", () => {
    const plan = new MnemoCodeBackupPlan({
      ...ONE_COPY,
      form: "unicode",
      split: { threshold: 2, count: 3 },
      shareForm: "unicode",
      repair: 3,
    });
    expect(plan.zipped).toBe(false);
    // Shares take no repair words, as MnemoCode's menu offers them only for one copy.
    expect(plan.repair).toBeUndefined();
    expect(plan.summary([])).toBe(
      "Phrase → MnemoCode Seedshift → Mapped Unicode code points · 2 of 3 shares",
    );
    expect(plan.heirFacts(2, 12)).toEqual({
      backup: { kind: "shares", format: "unicode", threshold: 2, count: 3, codes: 12 },
      mode: "seedshift",
      dates: 2,
    });
  });

  it("describes Embroidery and its share patterns, without Seedshift too", () => {
    const one = new MnemoCodeBackupPlan({ ...ONE_COPY, mode: "direct", form: "embroidery" });
    expect(one.heirsLine).toBe(
      "Fills in by itself: a cross-stitch pattern, No Seedshift, 12 words.",
    );
    expect(one.heirFacts(0).backup).toEqual({ kind: "pattern", words: 12 });
    const shares = new MnemoCodeBackupPlan({
      ...ONE_COPY,
      form: "embroidery",
      split: { threshold: 2, count: 3 },
    });
    expect(shares.summary([])).toBe("Phrase → MnemoCode Seedshift → Embroidery · 2 of 3 shares");
    expect(shares.heirsLine).toBe(
      "Fills in by itself: cross-stitch patterns of Shamir shares, 2 of 3, MnemoCode Seedshift, 12 words.",
    );
    expect(shares.heirFacts(1).backup).toEqual({ kind: "pattern-shares", threshold: 2, count: 3 });
  });

  it("refuses the heirs' facts of one copy while the phrase's length is unknown", () => {
    const plan = new MnemoCodeBackupPlan({ ...ONE_COPY, words: undefined });
    expect(plan.heirsLine).toContain("the words of the phrase above");
    expect(() => plan.heirFacts(1)).toThrow("Type the seed phrase first");
  });
});
