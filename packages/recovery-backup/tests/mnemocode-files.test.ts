import { beforeAll, describe, expect, it } from "vitest";
import { smoothPicture } from "../../../test/support/synthetic-png.mjs";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import type { MnemoCodeBinding } from "../src/mnemocode-engine.js";
import { cardQrChoice, MnemoCodeCardExporter } from "../src/mnemocode-cards.js";
import {
  admitPick,
  membersFound,
  pickBounds,
  pickBoundsNote,
  readBackupFiles,
  type ChosenBackup,
  type FoundBackup,
  type FoundBackupList,
} from "../src/mnemocode-files.js";
import { encodeMnemoCode } from "../src/mnemocode.js";
import {
  makeStitchPattern,
  makeStitchShares,
  typedStitchShareSet,
} from "../src/mnemocode-stitch.js";
import { MnemoCodeShareJobs } from "../src/mnemocode-shares.js";

// A public BIP39 test phrase, MnemoCode's published date example and synthetic pictures only.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const DATES = "23-09-2026";
const FOREIGN_PDF = new TextEncoder().encode("%PDF-1.7\n%%EOF\n");

let binding: MnemoCodeBinding;
beforeAll(async () => {
  binding = await loadMnemoCode();
});

interface NamedBytes {
  readonly name: string;
  readonly size: number;
  readonly bytes: Uint8Array;
}

const named = (name: string, bytes: Uint8Array): NamedBytes => ({
  name,
  size: bytes.length,
  bytes,
});

/** Reads `files` as a pick of the folder `root`, each file's bytes copied as a browser reads them. */
async function found(files: readonly NamedBytes[], root = "backup"): Promise<FoundBackupList> {
  const list = await readBackupFiles(admitPick(files), async (file) => new Uint8Array(file.bytes), {
    root,
    onProgress: () => undefined,
    stopped: () => false,
  });
  if (list === undefined) throw new Error("The reading stopped.");
  return list;
}

const pattern = (mode: "seedshift" | "direct") =>
  makeStitchPattern(binding, {
    phrase: PHRASE,
    dates: mode === "direct" ? "" : DATES,
    picture: smoothPicture(),
    stitchesAcross: 0,
    mode,
    fabric: "14",
  });

describe("the bounds of a pick", () => {
  const bounds = { files: 3, depth: 1, fileBytes: 10 };

  it("are MnemoCode's, as its command line reads a folder", () => {
    expect(pickBounds(binding)).toEqual({ files: 1024, depth: 6, fileBytes: 64 * 1024 * 1024 });
    expect(pickBoundsNote(pickBounds(binding))).toBe(
      "At most 1,024 of them are read, up to 6 folders down, each file at most 64 MiB.",
    );
  });

  it("reads a folder as the command line does: its files by name, then each folder inside it", () => {
    const pick = admitPick(
      [
        { name: "backup/b/x.png", size: 1 },
        { name: "backup/z.pdf", size: 1 },
        { name: "backup/a/y.png", size: 1 },
        { name: "backup/a.png", size: 1 },
      ],
      { ...bounds, files: 10 },
    );
    expect(pick.read.map((file) => file.name)).toEqual([
      "backup/a.png",
      "backup/z.pdf",
      "backup/a/y.png",
      "backup/b/x.png",
    ]);
  });

  it("leaves aside files too deep and after the most files, with no limit of bytes in all", () => {
    const pick = admitPick(
      [
        { name: "backup/1/2/deep.png", size: 1 },
        { name: "backup/1/inner.png", size: 9 },
        { name: "backup/a.png", size: 10 },
        { name: "backup/b.png", size: 10 },
        { name: "backup/c.png", size: 10 },
      ],
      bounds,
    );
    expect(pick.read.map((file) => file.name)).toEqual([
      "backup/a.png",
      "backup/b.png",
      "backup/c.png",
    ]);
    expect(pick).toMatchObject({ tooDeep: 1, beyondMost: 1, tooLarge: [] });
  });

  it("reads only PDF, PNG and JPEG names, in any case, and counts the others without reading them", () => {
    const pick = admitPick(
      [
        { name: "backup/notes.txt", size: 1 },
        { name: "backup/a.PDF", size: 1 },
        { name: "backup/b.Jpeg", size: 1 },
        { name: "backup/c.jpg", size: 1 },
        { name: "backup/d.png", size: 1 },
        { name: "backup/pdf", size: 1 },
        { name: "backup/e.webp", size: 1 },
      ],
      bounds,
    );
    // Files of other endings do not use up the most files.
    expect(pick.read.map((file) => file.name)).toEqual([
      "backup/a.PDF",
      "backup/b.Jpeg",
      "backup/c.jpg",
    ]);
    expect(pick).toMatchObject({ otherEndings: 3, beyondMost: 1, tooDeep: 0 });
  });

  it("sets aside each file over MnemoCode's limit by name, and skips empty files", () => {
    const pick = admitPick(
      [
        { name: "a.png", size: 10 },
        { name: "b.pdf", size: 11 },
        { name: "c.jpg", size: 0 },
      ],
      bounds,
    );
    expect(pick.read.map((file) => file.name)).toEqual(["a.png"]);
    expect(pick.tooLarge).toEqual(["b.pdf"]);
  });

  it("says what it left aside", async () => {
    using list = (await readBackupFiles(
      admitPick(
        [
          named("backup/1/2/deep.pdf", FOREIGN_PDF),
          named("backup/notes.txt", FOREIGN_PDF),
          named("backup/a.pdf", FOREIGN_PDF),
          named("backup/b.pdf", FOREIGN_PDF),
          named("backup/c.pdf", FOREIGN_PDF),
          named("backup/d.pdf", FOREIGN_PDF),
        ],
        { files: 3, depth: 1, fileBytes: FOREIGN_PDF.length - 1 },
      ),
      async (file) => new Uint8Array(file.bytes),
      { root: "backup", onProgress: () => undefined, stopped: () => false },
    ))!;
    expect(list.entries).toEqual([]);
    expect(list.other).toBe(1);
    expect(list.aside).toEqual([
      "1 file holds nothing MnemoCode reads.",
      "Too large to read: backup/a.pdf, backup/b.pdf, backup/c.pdf.",
      "1 file more than 1 folder down was left aside.",
      "Only the first 3 files were read; 1 more was left aside.",
    ]);
  });
});

describe("the members of a set found", () => {
  const entry = (members: number[], groups: number[], needed?: number): FoundBackup => ({
    label: "",
    note: "",
    trouble: undefined,
    warning: undefined,
    files: [],
    isShares: true,
    members,
    groups,
    needed,
    cards: undefined,
    form: undefined,
  });

  it("are named by number, and by group where they come from several", () => {
    expect(membersFound(entry([1, 3], [1, 1], 2))).toBe("Shares found: 1, 3; 2 needed.");
    expect(membersFound(entry([], [], 2))).toBe("Shares found: none; 2 needed.");
    expect(membersFound(entry([1, 3, 1], [1, 1, 2]))).toBe(
      "Shares found: 1, 3 of group 1; 1 of group 2.",
    );
    expect(membersFound(entry([2], [2]))).toBe("Shares found: 2 of group 2.");
  });
});

describe("backups found in files and folders", () => {
  it("lists the cards, the QR code and the pattern of a backup, and counts a foreign file", async () => {
    const cards = new MnemoCodeCardExporter().render({
      mnemonic: PHRASE,
      mode: "direct",
      dates: undefined,
      format: "colors",
      template: "business-it",
      pageSize: "a6",
      qr: cardQrChoice("none"),
      fileFormat: "pdf",
    });
    const record = encodeMnemoCode(PHRASE, "seedshift", "english", DATES).record;
    using list = await found([
      named("cards/card-designs.pdf", cards.bytes),
      named("qr-code.png", binding.qrPng(record)),
      named("pattern/cross-stitch-pattern.pdf", pattern("seedshift").pdf),
      named("letter.pdf", FOREIGN_PDF),
    ]);
    expect(list.other).toBe(1);
    expect(list.entries).toHaveLength(3);
    const byForm = new Map(list.entries.map((entry, at) => [entry.form, at]));
    // Cards: the word count is asked, since their last cards are decoys.
    const cardsAt = byForm.get("colors") ?? -1;
    expect(list.entries[cardsAt]?.cards).toBeGreaterThan(8);
    expect(list.entries[cardsAt]?.files).toEqual(["cards/card-designs.pdf"]);
    const chosenCards = list.chosen(cardsAt) as Extract<ChosenBackup, { kind: "backup" }>;
    expect(chosenCards.text.split(/\s+/u).length).toBe(list.entries[cardsAt]?.cards);
    // The QR code holds the record, read as English words.
    const qr = list.chosen(byForm.get("english") ?? -1);
    expect(qr).toMatchObject({ kind: "backup", text: record, form: "english", cards: undefined });
    // The pattern gives its legend line, which Decode reads as a legend.
    const legend = list.chosen(byForm.get("legend") ?? -1);
    expect(legend).toMatchObject({ kind: "backup", form: "legend" });
  }, 120_000);

  it("lists a complete set of share patterns, restored from its shares, and an incomplete one", async () => {
    const patterns = makeStitchShares(binding, {
      phrase: PHRASE,
      dates: "",
      picture: smoothPicture(),
      stitchesAcross: 0,
      mode: "direct",
      fabric: "14",
      set: typedStitchShareSet("2", "3"),
    });
    expect(patterns.pdfs).toHaveLength(3);
    expect(patterns.legends).toHaveLength(3);
    // Each share's pattern reports its rows and how far it looks from the picture, as one pattern.
    expect(patterns.rows).toEqual(patterns.legends.map((legend) => legend.split(" ").length));
    expect(patterns.seenDifferences).toHaveLength(3);
    for (const difference of patterns.seenDifferences) expect(difference).toBeGreaterThan(0);
    {
      using complete = await found([
        named("share-1-pattern.pdf", patterns.pdfs[0]!),
        named("share-3-pattern.pdf", patterns.pdfs[2]!),
      ]);
      expect(complete.entries).toHaveLength(1);
      expect(complete.entries[0]).toMatchObject({
        isShares: true,
        members: [1, 3],
        groups: [1, 1],
        needed: 2,
        // A share's own form is no form of a backup's codes.
        form: undefined,
      });
      expect(complete.entries[0]?.trouble).toBeUndefined();
      const chosen = complete.chosen(0) as Extract<ChosenBackup, { kind: "shares" }>;
      expect(chosen.shares.every((share) => share.startsWith("ur:sskr/"))).toBe(true);
      const restored = new MnemoCodeShareJobs(binding).restore(
        { answer: chosen.shares.join("\n"), mode: "direct", dates: undefined, confirmed: false },
        () => undefined,
      );
      expect(restored.kind === "phrases" && restored.phrases.map((row) => row.mnemonic)).toEqual([
        PHRASE,
      ]);
    }
    using incomplete = await found([named("share-2-pattern.pdf", patterns.pdfs[1]!)]);
    expect(incomplete.entries[0]?.trouble).toBeDefined();
    expect(() => incomplete.chosen(0)).toThrow(incomplete.entries[0]?.trouble ?? "");
    // The legend lines typed, as Restore reads them, restore the phrase too.
    const typed = new MnemoCodeShareJobs(binding).restore(
      {
        answer: `${patterns.legends[0]}\n${patterns.legends[1]}`,
        mode: "direct",
        dates: undefined,
        confirmed: false,
      },
      () => undefined,
    );
    expect(typed.kind === "phrases" && typed.phrases.map((row) => row.mnemonic)).toEqual([PHRASE]);
  }, 180_000);

  it("stops between files when asked, and keeps nothing", async () => {
    let read = 0;
    const list = await readBackupFiles(
      admitPick([named("a.pdf", FOREIGN_PDF), named("b.pdf", FOREIGN_PDF)]),
      async (file) => {
        read += 1;
        return new Uint8Array(file.bytes);
      },
      { root: undefined, onProgress: () => undefined, stopped: () => read >= 1 },
    );
    expect(list).toBeUndefined();
    expect(read).toBe(1);
  });

  it("refuses share sets that no restore takes", () => {
    for (const [threshold, count] of [
      ["1", "3"],
      ["3", "2"],
      ["2", "17"],
      ["2.5", "3"],
    ] as const)
      expect(() => typedStitchShareSet(threshold, count)).toThrow(/from 2 to 16 shares/u);
    expect(typedStitchShareSet("16", "16")).toEqual({ threshold: 16, count: 16 });
  });
});
