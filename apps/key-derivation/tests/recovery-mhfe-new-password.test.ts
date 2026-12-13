import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEncodeTab } from "../src/ui/recovery-mhfe-encode.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { installPage, settle, withPackageValues } from "./fake-mhfe-page.js";

// A new container password made by MHFE, as mhfe offers it where one is set (made_password.rs):
// made when the person presses Generate, put into the password field itself, read-only and
// concealed, used without a second field, and named in the result by how it was made, never by its
// words. Driven through the real Encode tab with a synthetic package.

// The public BIP39 test phrase.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
// A synthetic password as MhfePasswords.make() would give it: five words.
const MADE = "synthetic made password five words";
type Kind = "own" | "words" | "checkWord" | "characters";

function setup() {
  const element = installPage();
  // The person's explicit choice of no repair words: an absent choice is refused, never read as 0.
  element("#mhfe-repair-count").value = "0";
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  const made: Record<string, unknown>[] = [];
  const encrypted: Record<string, unknown>[] = [];
  engine.client = (async () => ({
    // The 24-word container the package offers for a 12-word phrase.
    readPhrase: async (phrase: string) => ({
      phrase,
      words: 12,
      otherLengths: [],
      containers: [{ sameLength: false, words: 24, wrongWordPassesOneIn: 256, otherLengths: [] }],
    }),
    encrypt: async (request: Record<string, unknown>) => {
      encrypted.push(request);
      return {
        container: "synthetic container",
        containerFingerprint: "00000000",
        suiteId: "MHFE-BIP39-256-EXPERIMENTAL-3",
        otherLengths: [],
        repairWords: null,
        repairProfile: null,
        keep: [{ item: "containerWords", words: 24 }, { item: "password" }],
      };
    },
  })) as never;
  engine.passwords = (async () => ({
    review: async () => ({
      profile: "MHFE-PASSWORD-CHECK-1",
      reading: "notThisShape",
      correction: null,
      correctionText: null,
      offersCorrection: false,
      repairsFirst: false,
      repairs: [],
    }),
    strength: async () => ({ weak: false }),
    make: async (options: Record<string, unknown>) => {
      made.push(options);
      return { password: MADE, bits: 64.625, weak: false, checkWord: false };
    },
  })) as never;
  const copied: string[] = [];
  const writeClipboard = async (text: string) => {
    copied.push(text);
  };
  element("#mhfe-source").value = PHRASE;
  new MhfeEncodeTab({ jobs: gate, writeClipboard, linkedValue: () => null } as never, engine);
  const choose = async (kind: Kind): Promise<void> => {
    element("#mhfe-encrypt-password-kind").value = kind;
    element("#mhfe-encrypt-password-kind").dispatchEvent(new Event("change"));
    // The fake page does not bubble: the panel hears the change as a page's would.
    element("#mhfe-create-panel").dispatchEvent(new Event("change"));
    await settle();
  };
  const generate = async (): Promise<void> => {
    element("#mhfe-encrypt-generate").click();
    await settle();
  };
  /** Types the password back into the second field, as from the person's written copy. */
  const typeBack = (copy = MADE): void => {
    element("#mhfe-encrypt-password-confirm").value = copy;
  };
  const encrypt = async (): Promise<void> => {
    element("#mhfe-encrypt").click();
    await settle();
  };
  /** Opens MHFE's fields, as its panel check does, so that every memory level is offered. */
  const open = async (): Promise<void> => {
    engine.passed();
    await settle();
  };
  /** Chooses a memory level, as a person does in its list. */
  const level = async (chosen: number): Promise<void> => {
    element("#mhfe-encrypt-memory-level").value = String(chosen);
    for (const target of ["#mhfe-encrypt-memory-level", "#mhfe-create-panel"])
      element(target).dispatchEvent(new Event("change"));
    await settle();
  };
  return {
    element,
    engine,
    made,
    encrypted,
    copied,
    choose,
    generate,
    typeBack,
    encrypt,
    open,
    level,
  };
}

/** The command line shown: its parts, an option with its value each, joined by spaces. */
function commandShown(page: ReturnType<typeof setup>): string {
  return page
    .element("#mhfe-encrypt-command-text")
    .children.map((part) => (typeof part === "string" ? part : part.textContent))
    .join("");
}

describe("a container password made by MHFE in Encode", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("makes five dice words on Generate and puts them, concealed, into the password field", async () => {
    const page = setup();
    await page.choose("words");
    // A made kind has one read-only field and Generate; nothing is made before Generate.
    expect(page.made).toEqual([]);
    expect(page.element("#mhfe-encrypt-password").readOnly).toBe(true);
    expect(page.element('label[for="mhfe-encrypt-password-confirm"]').textContent).toBe(
      "Type the generated password back",
    );
    expect(page.element("#mhfe-encrypt-copy-help").hidden).toBe(false);
    expect(page.element("#mhfe-encrypt-generate").hidden).toBe(false);
    await page.generate();
    expect(page.made).toEqual([{ kind: "words" }]);
    expect(page.element("#mhfe-encrypt-password").value).toBe(MADE);
    expect(page.element("#mhfe-encrypt-password").type).toBe("password");
    expect(page.element("#mhfe-encrypt-made-summary").textContent).toBe(
      "Generated: 5 words from the EFF list, about 64.6 bits.",
    );
    expect(page.element("#mhfe-encrypt-made-summary").hidden).toBe(false);
    expect(page.element("#mhfe-encrypt-made-once").hidden).toBe(false);
    // Generate again makes a new one in its place.
    await page.generate();
    expect(page.made).toHaveLength(2);
  });

  it("asks each kind of mhfe password", async () => {
    const page = setup();
    await page.choose("checkWord");
    await page.generate();
    await page.choose("characters");
    await page.generate();
    expect(page.made).toEqual([{ kind: "checkWord" }, { kind: "characters" }]);
  });

  it("encrypts nothing with a made kind before Generate", async () => {
    const page = setup();
    await page.choose("words");
    await page.encrypt();
    expect(page.encrypted).toEqual([]);
    expect(page.element("#mhfe-encrypt-status").textContent).toBe(
      "Press Generate to make the password first.",
    );
  });

  it("refuses a missing or wrong copy, empties a wrong one and encrypts nothing", async () => {
    const page = setup();
    await page.choose("words");
    await page.generate();
    await page.encrypt();
    expect(page.element("#mhfe-encrypt-status").textContent).toBe(
      "Type the generated password back from your written copy.",
    );
    page.typeBack("synthetic made words fiv");
    await page.encrypt();
    expect(page.encrypted).toEqual([]);
    expect(page.element("#mhfe-encrypt-status").textContent).toBe(
      "That is not the password generated: correct your copy from what you wrote down.",
    );
    expect(page.element("#mhfe-encrypt-password-confirm").value).toBe("");
  });

  it("lets a made password neither leave its field nor be pasted as the copy", async () => {
    const page = setup();
    const allowed = (selector: string, type: string): boolean =>
      page.element(selector).dispatchEvent(new Event(type, { cancelable: true }));
    // One's own password is the person's to copy and paste.
    expect(allowed("#mhfe-encrypt-password-confirm", "paste")).toBe(true);
    await page.choose("words");
    await page.generate();
    for (const type of ["copy", "cut", "dragstart"])
      expect(allowed("#mhfe-encrypt-password", type)).toBe(false);
    for (const type of ["paste", "drop"])
      expect(allowed("#mhfe-encrypt-password-confirm", type)).toBe(false);
    await page.choose("own");
    expect(allowed("#mhfe-encrypt-password", "copy")).toBe(true);
    expect(allowed("#mhfe-encrypt-password-confirm", "paste")).toBe(true);
  });

  it("encrypts with an exact copy and names how it was made, not its words", async () => {
    const page = setup();
    await page.choose("words");
    await page.generate();
    page.typeBack();
    await page.encrypt();
    expect(page.encrypted).toHaveLength(1);
    expect(page.encrypted[0]).toMatchObject({ password: MADE, passwordRepeat: MADE });
  });

  it("drops a password made, and both fields, when the kind changes", async () => {
    const page = setup();
    await page.choose("words");
    await page.generate();
    page.typeBack();
    await page.choose("own");
    expect(page.element("#mhfe-encrypt-password").value).toBe("");
    expect(page.element("#mhfe-encrypt-password-confirm").value).toBe("");
    expect(page.element("#mhfe-encrypt-password").readOnly).toBe(false);
    expect(page.element("#mhfe-encrypt-copy-help").hidden).toBe(true);
    expect(page.element("#mhfe-encrypt-generate").hidden).toBe(true);
    expect(page.element("#mhfe-encrypt-made-summary").hidden).toBe(true);
  });

  it("keeps the person's own password, typed twice", async () => {
    const page = setup();
    page.element("#mhfe-encrypt-password").value = "synthetic own password";
    page.element("#mhfe-encrypt-password-confirm").value = "synthetic own password";
    await page.encrypt();
    expect(page.made).toEqual([]);
    expect(page.encrypted[0]).toMatchObject({
      password: "synthetic own password",
      passwordRepeat: "synthetic own password",
    });
  });
});

describe("no password made in Encode at a memory level the browser cannot run", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Says that no password made is held or shown. */
  function noneShown(page: ReturnType<typeof setup>): void {
    expect(page.element("#mhfe-encrypt-password").value).toBe("");
    expect(page.element("#mhfe-encrypt-made-summary").hidden).toBe(true);
  }

  it("makes none when the kind is chosen at a higher level, and Generate is off", async () => {
    const page = setup();
    await page.open();
    await page.level(2);
    await page.choose("checkWord");
    expect(page.element("#mhfe-encrypt-generate").disabled).toBe(true);
    await page.generate();
    expect(page.made).toEqual([]);
    noneShown(page);
    expect(commandShown(page)).toBe(
      "mhfe encrypt --pim 0 --mem 2 --same-length --new-password check-word --repair-words 0",
    );
    expect(page.element("#mhfe-encrypt-command-made").hidden).toBe(false);
  });

  it("drops a password made at level 0 above it, and makes another back at 0 only on Generate", async () => {
    const page = setup();
    await page.open();
    await page.choose("words");
    await page.generate();
    expect(page.made).toHaveLength(1);
    await page.level(2);
    noneShown(page);
    await page.encrypt();
    expect(page.encrypted).toEqual([]);
    await page.level(0);
    expect(page.made).toHaveLength(1);
    noneShown(page);
    await page.generate();
    expect(page.made).toHaveLength(2);
    page.typeBack();
    await page.encrypt();
    expect(page.encrypted).toHaveLength(1);
    expect(page.encrypted[0]).toMatchObject({ password: MADE, pim: 0, memoryLevel: 0 });
  });

  it("drops a password still being made when the level rises", async () => {
    const page = setup();
    await page.open();
    const passwords = await page.engine.passwords();
    let arrive!: () => void;
    const late = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    page.engine.passwords = (async () => ({
      // The double keeps the own fields; the page calls only `make`, which it replaces.
      // oxlint-disable-next-line typescript/no-misused-spread
      ...passwords,
      make: async (options: Record<string, unknown>) => {
        page.made.push(options);
        await late;
        return { password: MADE, bits: 64.625, weak: false, checkWord: false };
      },
    })) as never;
    await page.choose("words");
    await page.generate();
    await page.level(2);
    arrive();
    await settle();
    noneShown(page);
    await page.level(0);
    expect(page.made).toHaveLength(1);
    noneShown(page);
  });

  it("never puts a password made at level 0 into the command or the clipboard", async () => {
    const page = setup();
    await page.open();
    await page.choose("words");
    await page.generate();
    page.element("#mhfe-encrypt-pim-choice").value = "other";
    page.element("#mhfe-encrypt-pim").value = "3";
    page.element("#mhfe-create-panel").dispatchEvent(new Event("input"));
    const line = "mhfe encrypt --pim 3 --mem 0 --same-length --new-password words --repair-words 0";
    expect(commandShown(page)).toBe(line);
    page.element("#mhfe-encrypt-command-copy").click();
    await settle();
    expect(page.copied).toEqual([line]);
    expect(page.element("#mhfe-encrypt-password").value).toBe(MADE);
    for (const shown of [commandShown(page), ...page.copied]) expect(shown).not.toContain(MADE);
  });
});
