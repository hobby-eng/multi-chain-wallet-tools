import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEncodeTab } from "../src/ui/recovery-mhfe-encode.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { installPage, settle, withPackageValues } from "./fake-mhfe-page.js";

// A new container password made on Generate, as mhfe offers it where one is set (made_password.rs):
// words made by MHFE, or random characters of the length and kinds chosen made by the page itself;
// put into the password field itself, read-only and concealed, typed back into the second field,
// and named in the result by how it was made, never by its words. Driven through the real Encrypt
// tab with a synthetic package.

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

describe("a container password made by MHFE in Encrypt", () => {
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
    // One Show shows both fields, and once shown, the next password made is shown too.
    page.element("#toggle-mhfe-encrypt-passwords").click();
    expect(page.element("#mhfe-encrypt-password").type).toBe("text");
    expect(page.element("#mhfe-encrypt-password-confirm").type).toBe("text");
    expect(page.element("#toggle-mhfe-encrypt-passwords").getAttribute("aria-label")).toBe(
      "Hide both password fields",
    );
    await page.generate();
    expect(page.made).toHaveLength(3);
    expect(page.element("#mhfe-encrypt-password").type).toBe("text");
    page.element("#toggle-mhfe-encrypt-passwords").click();
    expect(page.element("#mhfe-encrypt-password").type).toBe("password");
    expect(page.element("#mhfe-encrypt-password-confirm").type).toBe("password");
  });

  it("asks MHFE for words only: random characters are made by the page", async () => {
    const page = setup();
    await page.choose("checkWord");
    await page.generate();
    await page.choose("characters");
    await page.generate();
    expect(page.made).toEqual([{ kind: "checkWord" }]);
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

  it("makes random characters of the length and kinds chosen, shown only for that kind", async () => {
    const page = setup();
    const options = page.element("#mhfe-encrypt-chars");
    expect(options.hidden).toBe(true);
    await page.choose("characters");
    expect(options.hidden).toBe(false);
    expect(page.element("#mhfe-encrypt-chars-length").value).toBe("16");
    await page.generate();
    const made = page.element("#mhfe-encrypt-password").value;
    expect(made).toHaveLength(16);
    for (const kind of [/[a-z]/u, /[A-Z]/u, /[0-9]/u, /[^a-zA-Z0-9]/u]) expect(made).toMatch(kind);
    // Look-alikes are avoided at first.
    expect(made).not.toMatch(/[0O1lI|`"]/u);
    expect(page.element("#mhfe-encrypt-made-summary").textContent).toBe(
      "Generated: 16 characters (a–z, A–Z, 0–9, symbols, no look-alikes), about 102.5 bits.",
    );
    // Digits alone, 2 to 9, need 22 characters for 64 bits: the length moves up, and the password
    // made for the earlier choice is dropped.
    for (const kind of ["lower", "upper", "symbols"]) {
      page.element(`#mhfe-encrypt-chars-${kind}`).checked = false;
      page.element(`#mhfe-encrypt-chars-${kind}`).dispatchEvent(new Event("change"));
    }
    expect(page.element("#mhfe-encrypt-password").value).toBe("");
    expect(page.element("#mhfe-encrypt-made-summary").hidden).toBe(true);
    expect(page.element("#mhfe-encrypt-chars-length").value).toBe("22");
    expect(page.element("#mhfe-encrypt-chars-digits").disabled).toBe(true);
    await page.generate();
    expect(page.element("#mhfe-encrypt-password").value).toMatch(/^[2-9]{22}$/u);
    // With look-alikes allowed, digits alone need 20 characters; 22 is still offered and stays.
    page.element("#mhfe-encrypt-chars-lookalikes").checked = false;
    page.element("#mhfe-encrypt-chars-lookalikes").dispatchEvent(new Event("change"));
    expect(page.element("#mhfe-encrypt-password").value).toBe("");
    expect(page.element("#mhfe-encrypt-chars-length").value).toBe("22");
    expect(page.element("#mhfe-encrypt-chars-length").children[0]).toMatchObject({ value: "20" });
    await page.generate();
    expect(page.element("#mhfe-encrypt-password").value).toMatch(/^[0-9]{22}$/u);
    expect(page.element("#mhfe-encrypt-made-summary").textContent).toBe(
      "Generated: 22 characters (0–9), about 73.1 bits.",
    );
    page.typeBack(page.element("#mhfe-encrypt-password").value);
    await page.encrypt();
    expect(page.encrypted).toHaveLength(1);
    expect(page.made).toEqual([]);
    await page.choose("own");
    expect(options.hidden).toBe(true);
  });

  it("refuses a length the list does not offer and makes nothing", async () => {
    const page = setup();
    await page.choose("characters");
    page.element("#mhfe-encrypt-chars-length").value = "9";
    await page.generate();
    expect(page.element("#mhfe-encrypt-password").value).toBe("");
    expect(page.element("#mhfe-encrypt-status").textContent).toBe(
      "Choose a length from 11 to 64 characters for these characters.",
    );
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

describe("no password made in Encrypt at a memory level the browser cannot run", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Says that no password made is held or shown. */
  function noneShown(page: ReturnType<typeof setup>): void {
    expect(page.element("#mhfe-encrypt-password").value).toBe("");
    expect(page.element("#mhfe-encrypt-made-summary").hidden).toBe(true);
  }

  it("names mhfe's own characters in the command and hides the page's choice of them", async () => {
    const page = setup();
    await page.open();
    await page.choose("characters");
    expect(page.element("#mhfe-encrypt-chars").hidden).toBe(false);
    await page.level(2);
    expect(page.element("#mhfe-encrypt-chars").hidden).toBe(true);
    expect(commandShown(page)).toBe(
      "mhfe encrypt --pim 0 --mem 2 --same-length --new-password chars --repair-words 0",
    );
    expect(page.element("#mhfe-encrypt-command-chars").hidden).toBe(false);
    await page.choose("words");
    expect(page.element("#mhfe-encrypt-command-chars").hidden).toBe(true);
  });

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
