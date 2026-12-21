import { afterEach, describe, expect, it, vi } from "vitest";

// The hints below the backup field need a browser; recovery-mnemocode-word-hints.test.ts checks them.
vi.mock("../src/ui/recovery-mnemocode-word-hints.js", () => ({
  attachMnemoCodeWordHints: () => undefined,
}));

import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import {
  EncodedBackupCheck,
  ShareBackupCheck,
} from "@ckd/recovery-backup/mnemocode-backup-check.js";
import { splitShares } from "@ckd/recovery-backup/mnemocode-shares.js";
import { BackupCheckSection } from "../src/ui/recovery-mnemocode-backup-check.js";

// The public BIP39 test phrase and MnemoCode's published date example.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const DATES = "23-09-2026";
const PREFIX = "p";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();
afterEach(() => vi.unstubAllGlobals());

/** Just enough of an element for the section: its fields, attributes and the children it shows. */
class FakeElement extends EventTarget {
  hidden = false;
  value = "";
  textContent = "";
  className = "";
  children: FakeElement[] = [];
  readonly dataset: Record<string, string> = {};
  readonly classList = { toggle: (): boolean => true };
  readonly #attributes = new Map<string, string>();

  getAttribute(name: string): string | null {
    return this.#attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.#attributes.set(name, value);
  }

  closest(): null {
    return null;
  }

  querySelectorAll(): FakeElement[] {
    return [];
  }

  /** No element of this page holds a concealed output the page owns. */
  matches(): boolean {
    return false;
  }

  replaceChildren(...children: FakeElement[]): void {
    this.children = children;
  }

  append(...children: FakeElement[]): void {
    this.children.push(...children);
  }
}

/** A section on a fake page, with the fields a person types into and the result it shows. */
function page() {
  const ids = ["section", "backup", "dates-field", "dates", "result", "repair-note"].map(
    (field) => `#${PREFIX}-check-${field}`,
  );
  const elements = new Map<string, FakeElement>(
    [...ids, `#toggle-${PREFIX}-check-backup`, `#${PREFIX}-check`].map((selector) => [
      selector,
      new FakeElement(),
    ]),
  );
  const element = (selector: string): FakeElement => elements.get(selector)!;
  // An EventTarget, as the page's document is: secret controls listen to its visibility.
  const pageDocument = Object.assign(new EventTarget(), {
    body: new FakeElement(),
    defaultView: new EventTarget(),
    querySelector: (selector: string) => elements.get(selector) ?? null,
    querySelectorAll: (selector: string) => (elements.has(selector) ? [element(selector)] : []),
    createElement: () => Object.assign(new FakeElement(), { ownerDocument: pageDocument }),
  });
  for (const control of elements.values()) Object.assign(control, { ownerDocument: pageDocument });
  vi.stubGlobal("document", pageDocument);
  const section = new BackupCheckSection(PREFIX, undefined);
  const result = element(`#${PREFIX}-check-result`);
  return {
    section,
    sectionElement: element(`#${PREFIX}-check-section`),
    datesField: element(`#${PREFIX}-check-dates-field`),
    backup: element(`#${PREFIX}-check-backup`),
    dates: element(`#${PREFIX}-check-dates`),
    repairNote: element(`#${PREFIX}-check-repair-note`),
    type(field: FakeElement, value: string): void {
      field.value = value;
      field.dispatchEvent(new Event("input"));
    },
    press(): void {
      element(`#${PREFIX}-check`).dispatchEvent(new Event("click"));
    },
    shown(): { className: string; text: string }[] {
      return result.children.map((child) => ({
        className: child.className,
        text: child.textContent,
      }));
    },
  };
}

describe("Check the written backup in the Deriver", () => {
  it("says that codes written down restore the phrase, and that a miscopied code does not", () => {
    const view = page();
    const encoded = encodeMnemoCode(PHRASE, "seedshift", "english", DATES);
    view.section.offer(
      new EncodedBackupCheck({
        mnemonic: PHRASE,
        format: "english",
        mode: "seedshift",
        dates: DATES,
      }),
    );
    view.type(view.backup, encoded.payload);
    view.type(view.dates, DATES);
    view.press();
    expect(view.shown()[0]).toMatchObject({ className: "success-callout" });
    expect(view.shown()[0]?.text.startsWith("✓ ")).toBe(true);
    const miscopied = encoded.payload.split(" ");
    miscopied[2] = miscopied[2] === "zoo" ? "abandon" : "zoo";
    view.type(view.backup, miscopied.join(" "));
    // An edit drops the verdict of the text before it.
    expect(view.shown()).toEqual([]);
    view.press();
    expect(view.shown()[0]).toMatchObject({ className: "warning-callout" });
  });

  it("asks for the dates only of a backup that has them", () => {
    const view = page();
    view.section.offer(
      new EncodedBackupCheck({
        mnemonic: PHRASE,
        format: "unicode",
        mode: "direct",
        dates: undefined,
      }),
    );
    expect(view.datesField.hidden).toBe(true);
    view.section.offer(
      new EncodedBackupCheck({
        mnemonic: PHRASE,
        format: "english",
        mode: "seedshift",
        dates: DATES,
      }),
    );
    expect(view.datesField.hidden).toBe(false);
  });

  it("checks shares written down against the split they came from", () => {
    const view = page();
    const split = splitShares({
      phrase: PHRASE,
      mode: "direct",
      dates: undefined,
      threshold: 2,
      count: 3,
      form: "words",
    });
    view.section.offer(
      new ShareBackupCheck({ mnemonic: PHRASE, mode: "direct", threshold: 2, dates: undefined }),
    );
    view.type(view.backup, split.shares.join("\n"));
    view.press();
    expect(view.shown()[0]).toMatchObject({ className: "success-callout" });
  });

  it("reads codes written with their repair words through them, and names each place they put right", () => {
    const view = page();
    const encoded = encodeMnemoCode(PHRASE, "seedshift", "english", DATES, 3);
    const written = encoded.repair!.codes.split(" ");
    view.section.offer(
      new EncodedBackupCheck({
        mnemonic: PHRASE,
        format: "english",
        mode: "seedshift",
        dates: DATES,
        repair: 3,
      }),
    );
    expect(view.repairNote.hidden).toBe(false);
    expect(view.repairNote.textContent).toMatch(/^Type the codes with their 3 repair words/u);
    view.type(view.backup, written.join(" "));
    view.type(view.dates, DATES);
    view.press();
    expect(view.shown()[0]).toMatchObject({ className: "success-callout" });
    // A code miswritten within the repair words' reach is put right and named; so is a repair word.
    for (const [place, finding] of [
      [4, "The word at place 5 differs from the result."],
      [13, "The word at place 14 differs from the result."],
    ] as const) {
      const miswritten = [...written];
      miswritten[place] = miswritten[place] === "zoo" ? "abandon" : "zoo";
      view.type(view.backup, miswritten.join(" "));
      view.press();
      expect(view.shown()[0]).toEqual({ className: "warning-callout", text: finding });
    }
    // Without repair words, the same fifteen codes are too many.
    view.section.offer(
      new EncodedBackupCheck({
        mnemonic: PHRASE,
        format: "english",
        mode: "seedshift",
        dates: DATES,
      }),
    );
    expect(view.repairNote.hidden).toBe(true);
    view.type(view.backup, written.join(" "));
    view.type(view.dates, DATES);
    view.press();
    expect(view.shown()[0]?.text).toBe("The backup has 12 words; these are 15.");
  });

  it("clears what was typed and hides the section when the result goes", () => {
    const view = page();
    const check = new EncodedBackupCheck({
      mnemonic: PHRASE,
      format: "english",
      mode: "seedshift",
      dates: DATES,
    });
    view.section.offer(check);
    view.type(view.backup, "public text typed for the earlier result");
    view.section.offer(undefined);
    expect(view.backup.value).toBe("");
    expect(view.sectionElement.hidden).toBe(true);
    // The check wiped what it held: it no longer compares.
    expect(() => check.check({ backup: "", dates: DATES })).toThrow();
  });
});
