import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's client and password review, so the package's WebAssembly is
// never compiled; the import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { RecoveryJobGate, bindJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEncodeTab } from "../src/ui/recovery-mhfe-encode.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import {
  type FakeElement,
  elementByText,
  findElement,
  installPage,
  settle,
  texts,
  withPackageValues,
} from "./fake-mhfe-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

// The Encrypt tab asks nothing about a BIP39 passphrase, as mhfe encrypt asks nothing (MHFE 0.6.0):
// it leaves walletHasPassphrase out, and the list of what to keep
// that the package returns names any passphrase of the wallet. A phrase linked from Generate &
// Derive with a passphrase is known to have one: then the tab says so. Driven through the real tab
// with a synthetic client; no WebAssembly or Argon2 runs.

// The public BIP39 test phrase.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

/** A synthetic container password, typed twice. */
const PASSWORD = "synthetic password";

/** What the package seals without an answer about the passphrase (mhfe web/client.d.ts). */
const SEALED = {
  container: "synthetic container",
  containerFingerprint: "00000000",
  suiteId: "MHFE-BIP39-256-EXPERIMENTAL-3",
  otherLengths: [],
  repairWords: null,
  repairProfile: null,
  keep: [{ item: "containerWords", words: 24 }, { item: "password" }, { item: "passphraseIfAny" }],
};

/** The containers the package offers for the phrase, each with its own note on the length. */
type Offered = {
  sameLength: boolean;
  words: number;
  wrongWordPassesOneIn: number;
  otherLengths: number[];
};

function setup(
  containers: Offered[] = [
    { sameLength: false, words: 24, wrongWordPassesOneIn: 256, otherLengths: [] },
  ],
  linked: { mnemonic: string; passphrase: string } | null = null,
) {
  const element = installPage();
  const gate = new RecoveryJobGate();
  // The page binds the gate to Encrypt before the panels install, as installRecoveryWorkspace does.
  element("#mhfe-encrypt").dataset.heavyJob = "";
  bindJobGate(gate, [element("#mhfe-encrypt") as never], element("#recovery-busy") as never);
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  const requests: Record<string, unknown>[] = [];
  engine.client = (async () => ({
    // The 24-word container the package offers for a 12-word phrase.
    readPhrase: async (phrase: string) => ({
      phrase,
      words: 12,
      otherLengths: [],
      containers,
    }),
    encrypt: async (request: Record<string, unknown>) => {
      requests.push(request);
      return SEALED;
    },
  })) as never;
  // A synthetic review that needs no answer.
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
  })) as never;
  const copied: string[] = [];
  const writeClipboard = async (text: string) => {
    copied.push(text);
  };
  // The phrase of Generate & Derive with its passphrase, or none: the tab's own field holds it.
  const linkedValue = vi.fn(() => linked);
  // The length of a linked phrase, as LinkedSources gives it without the words.
  const linkedWordCount = () => (linked === null ? null : linked.mnemonic.split(" ").length);
  element("#mhfe-source").value = linked === null ? PHRASE : "";
  new MhfeEncodeTab({ jobs: gate, writeClipboard, linkedValue, linkedWordCount } as never, engine);
  element("#mhfe-encrypt-password").value = PASSWORD;
  element("#mhfe-encrypt-password-confirm").value = PASSWORD;
  element("#mhfe-repair-count").value = "0";
  return { element, requests, engine, gate, copied, linkedValue };
}

/** The command line shown: its parts, an option with its value each, joined by spaces. */
function commandShown(element: ReturnType<typeof installPage>): string {
  return element("#mhfe-encrypt-command-text")
    .children.map((part) => (typeof part === "string" ? part : part.textContent))
    .join("");
}

/** Sets the memory level and the PIM as a person does, and lets the form react. */
function choose(
  element: ReturnType<typeof installPage>,
  settings: { level?: number; pim?: string; sameLength?: boolean },
): void {
  if (settings.level !== undefined) {
    element("#mhfe-encrypt-memory-level").value = String(settings.level);
    element("#mhfe-encrypt-memory-level").dispatchEvent(new Event("change"));
  }
  if (settings.pim !== undefined) {
    element("#mhfe-encrypt-pim-choice").value = "other";
    element("#mhfe-encrypt-pim").value = settings.pim;
  }
  if (settings.sameLength !== undefined)
    element("#mhfe-container-length").value = settings.sameLength ? "same" : "24";
  element("#mhfe-create-panel").dispatchEvent(new Event("change"));
}

describe("MHFE Encrypt's note on the word count, from the container chosen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const sameLength of [false, true])
    it(`says to note the word count only where its container's reading needs it (same length: ${sameLength})`, async () => {
      const tab = setup([
        { sameLength: false, words: 24, wrongWordPassesOneIn: 256, otherLengths: [21] },
        { sameLength: true, words: 12, wrongWordPassesOneIn: 16, otherLengths: [] },
      ]);
      tab.element("#mhfe-container-length").value = sameLength ? "same" : "24";
      tab.element("#mhfe-encrypt").click();
      await settle();
      const status = tab.element("#mhfe-encrypt-status").textContent;
      if (sameLength) expect(status).not.toContain("also passes");
      else expect(status).toContain("by chance it also passes the check of 21 words");
    });
});

describe("MHFE Encrypt without a question about the BIP39 passphrase", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("encrypts at once and leaves walletHasPassphrase out", async () => {
    const tab = setup();
    tab.element("#mhfe-encrypt").click();
    await settle();
    expect(tab.requests).toHaveLength(1);
    expect(tab.requests[0]).not.toHaveProperty("walletHasPassphrase");
    expect(tab.element("#mhfe-encrypt-status").textContent).toMatch(/^Encryption complete/u);
  });

  for (const passphrase of ["TREZOR", ""])
    it(`says the wallet has a BIP39 passphrase only for a phrase linked with one (${passphrase === "" ? "none" : "one"})`, async () => {
      const tab = setup(undefined, { mnemonic: PHRASE, passphrase });
      tab.element("#mhfe-encrypt").click();
      await settle();
      expect(tab.requests).toHaveLength(1);
      expect(tab.requests[0]!.phrase).toBe(PHRASE);
      if (passphrase === "") expect(tab.requests[0]).not.toHaveProperty("walletHasPassphrase");
      else expect(tab.requests[0]!.walletHasPassphrase).toBe(true);
      // The answer goes to MHFE, never the passphrase.
      expect(JSON.stringify(tab.requests[0])).not.toContain("TREZOR");
    });

  it("names any BIP39 passphrase of the wallet in what to keep", async () => {
    const tab = setup();
    tab.element("#mhfe-encrypt").click();
    await settle();
    expect(texts(tab.element("#mhfe-encrypt-result"))).toContain(
      "Keep: the 24 words, the password, and any BIP39 passphrase of the wallet.",
    );
  });

  for (const action of ["cancel", "clear", "source edit"])
    it(`does not seal a late result after ${action} during final metadata`, async () => {
      const tab = setup();
      const parameters = tab.engine.coreParameters.bind(tab.engine);
      let resolve!: (value: Awaited<ReturnType<typeof parameters>>) => void;
      const late = new Promise<Awaited<ReturnType<typeof parameters>>>((done) => {
        resolve = done;
      });
      let calls = 0;
      tab.engine.coreParameters = () => (++calls === 1 ? parameters() : late);
      tab.element("#mhfe-encrypt").click();
      await settle();
      expect(tab.requests).toHaveLength(1);
      expect(calls).toBe(2);
      if (action === "cancel") tab.element("#mhfe-encrypt-stop").onclick!();
      else if (action === "clear") clearAll(document);
      else document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "mhfe" }));
      resolve(await parameters());
      await settle();
      expect(tab.element("#mhfe-encrypt-result").childElementCount).toBe(0);
      expect(tab.element("#mhfe-encrypt-status").textContent).not.toContain("Encryption complete");
      expect(tab.gate.runningJob).toBeNull();
      // Even a retained worker callback cannot put the old container back.
      (tab.requests[0]!.onUnverified as (value: typeof SEALED) => void)(SEALED);
      expect(tab.element("#mhfe-encrypt-result").childElementCount).toBe(0);
    });
});

describe("MHFE Encrypt's memory level and the mhfe command for settings the page does not run", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The tab once MHFE has passed its panel check and its parameters are read. */
  async function opened() {
    const tab = setup();
    tab.engine.passed();
    await settle();
    return tab;
  }

  it("offers every level the package takes, level 0 chosen, and no command at the defaults", async () => {
    const tab = await opened();
    const select = tab.element("#mhfe-encrypt-memory-level");
    expect(select.children.map((option) => (option as typeof select).textContent)).toEqual(
      expect.arrayContaining(["0 · 2 GiB (default)", "1 · 3 GiB", "21 · 3 TiB"]),
    );
    expect(select.childElementCount).toBe(22);
    expect(select.value).toBe("0");
    expect(tab.element("#mhfe-encrypt-command").hidden).toBe(true);
    expect(tab.element("#mhfe-encrypt").disabled).toBe(false);
  });

  it("closes Encrypt above level 0, also after the job gate changes, and opens it at level 0", async () => {
    const tab = await opened();
    choose(tab.element, { level: 2 });
    expect(tab.element("#mhfe-encrypt").disabled).toBe(true);
    tab.gate.setReady(true);
    expect(tab.element("#mhfe-encrypt").disabled).toBe(true);
    choose(tab.element, { level: 0 });
    expect(tab.element("#mhfe-encrypt").disabled).toBe(false);
    expect(tab.element("#mhfe-encrypt-command").hidden).toBe(true);
  });

  it("encrypts with a custom PIM at level 0 and shows the command beside it", async () => {
    const tab = await opened();
    // The page starts with a container as long as the phrase; 24 words are the person's choice.
    choose(tab.element, { pim: "3" });
    expect(tab.element("#mhfe-encrypt").disabled).toBe(false);
    expect(tab.element("#mhfe-encrypt-command").hidden).toBe(false);
    expect(commandShown(tab.element)).toBe(
      "mhfe encrypt --pim 3 --mem 0 --same-length --new-password own --repair-words 0",
    );
    expect(tab.element("#mhfe-encrypt-command-length").hidden).toBe(true);
    choose(tab.element, { sameLength: false });
    expect(commandShown(tab.element)).toBe(
      "mhfe encrypt --pim 3 --mem 0 --new-password own --repair-words 0",
    );
    expect(tab.element("#mhfe-encrypt-command-length").hidden).toBe(false);
    tab.element("#mhfe-encrypt").click();
    await settle();
    expect(tab.requests).toHaveLength(1);
    expect(tab.requests[0]).toMatchObject({ pim: 3, memoryLevel: 0, repairWordCount: 0 });
  });

  it("copies exactly the command shown, and nothing while a setting is refused", async () => {
    const tab = await opened();
    choose(tab.element, { level: 2, pim: "3", sameLength: true });
    const line = "mhfe encrypt --pim 3 --mem 2 --same-length --new-password own --repair-words 0";
    expect(commandShown(tab.element)).toBe(line);
    expect(tab.element("#mhfe-encrypt-command-length").hidden).toBe(true);
    tab.element("#mhfe-encrypt-command-copy").click();
    await settle();
    expect(tab.copied).toEqual([line]);
    expect(tab.element("#mhfe-encrypt-command-status").textContent).toBe("Copied to clipboard.");
    choose(tab.element, { pim: "1024" });
    expect(commandShown(tab.element)).toBe("");
    expect(tab.element("#mhfe-encrypt-command-copy").disabled).toBe(true);
    expect(tab.element("#mhfe-encrypt-command-status").textContent).toBe(
      "Type a PIM from 0 to 1023, or choose one from the list.",
    );
    tab.element("#mhfe-encrypt-command-copy").click();
    await settle();
    expect(tab.copied).toEqual([line]);
    // The typed password never reaches the command, its status or the clipboard.
    choose(tab.element, { pim: "3" });
    expect(commandShown(tab.element)).toBe(line);
    for (const shown of [commandShown(tab.element), ...tab.copied])
      expect(shown).not.toContain(PASSWORD);
    expect(tab.element("#mhfe-encrypt-command-status").textContent).not.toContain(PASSWORD);
  });

  it("keeps Encrypt closed above level 0 while another heavy job runs and after it ends", async () => {
    const tab = await opened();
    choose(tab.element, { level: 2 });
    await tab.gate.runHeavy("other", async () => {
      expect(tab.element("#mhfe-encrypt").disabled).toBe(true);
    });
    expect(tab.element("#mhfe-encrypt").disabled).toBe(true);
    choose(tab.element, { level: 0 });
    expect(tab.element("#mhfe-encrypt").disabled).toBe(false);
  });

  it("never offers or asks for a same-length container of a 24-word phrase", async () => {
    const tab = await opened();
    const length = tab.element("#mhfe-container-length");
    const typed = (phrase: string): void => {
      tab.element("#mhfe-source").value = phrase;
      for (const target of ["#mhfe-source", "#mhfe-create-panel"])
        tab.element(target).dispatchEvent(new Event("input"));
    };
    typed(`${"abandon ".repeat(23)}art`);
    expect(length.value).toBe("24");
    expect(length.disabled).toBe(true);
    choose(tab.element, { pim: "3" });
    expect(commandShown(tab.element)).toBe(
      "mhfe encrypt --pim 3 --mem 0 --new-password own --repair-words 0",
    );
    tab.element("#mhfe-encrypt").click();
    await settle();
    expect(tab.requests[0]).toMatchObject({ sameLength: false });
    // A shorter phrase gets the person's choice back.
    typed(PHRASE);
    expect(length.disabled).toBe(false);
    expect(length.value).toBe("same");
    expect(commandShown(tab.element)).toContain(" --same-length ");
  });

  it("leaves --same-length out for a linked 24-word phrase, whose length the link gives", async () => {
    const tab = setup(undefined, { mnemonic: `${"abandon ".repeat(23)}art`, passphrase: "" });
    tab.engine.passed();
    await settle();
    const length = tab.element("#mhfe-container-length");
    // The link is announced as a change of the panel's source, as LinkedSources.use() does.
    document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "mhfe" }));
    expect(length.value).toBe("24");
    expect(length.disabled).toBe(true);
    choose(tab.element, { pim: "3" });
    expect(commandShown(tab.element)).toBe(
      "mhfe encrypt --pim 3 --mem 0 --new-password own --repair-words 0",
    );
  });

  it("refuses to encrypt above level 0 before the phrase is read, even if Encrypt is pressed", async () => {
    const tab = await opened();
    choose(tab.element, { level: 2 });
    // The fake page delivers a click to a closed button too: the run refuses on its own,
    // whatever the button's state.
    tab.element("#mhfe-encrypt").click();
    await settle();
    expect(tab.requests).toHaveLength(0);
    expect(tab.linkedValue).not.toHaveBeenCalled();
    expect(tab.element("#mhfe-encrypt-status").textContent).toBe(
      "A browser runs memory level 0 only: encrypt at level 2 with the mhfe command.",
    );
  });

  for (const [field, badInput] of [
    ["empty", false],
    ["not a number", true],
  ] as const)
    it(`refuses a ticked PIM field that is ${field}, never encrypting at PIM 0`, async () => {
      const tab = await opened();
      tab.element("#mhfe-encrypt-pim").validity.badInput = badInput;
      choose(tab.element, { pim: "" });
      expect(tab.element("#mhfe-encrypt-command").hidden).toBe(false);
      expect(commandShown(tab.element)).toBe("");
      expect(tab.element("#mhfe-encrypt-command-status").textContent).toBe(
        "Type the PIM as a whole number, or choose one from the list.",
      );
      tab.element("#mhfe-encrypt").click();
      await settle();
      expect(tab.requests).toHaveLength(0);
      expect(tab.linkedValue).not.toHaveBeenCalled();
      expect(tab.element("#mhfe-encrypt-status").textContent).toBe(
        "Type the PIM as a whole number, or choose one from the list.",
      );
    });
});

describe("a new container is copied only once its check has passed, as mhfe hands on only a checked one", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Whether the page stops a copy or cut of `field`'s selection, as a keyboard or menu makes it. */
  function stops(field: FakeElement, type: "copy" | "cut"): boolean {
    const event = new Event(type, { cancelable: true });
    field.dispatchEvent(event);
    return event.defaultPrevented;
  }

  for (const outcome of ["verified", "wrong", "unfinished"] as const)
    it(`keeps Copy and the field's copy closed while the container is not verified (${outcome})`, async () => {
      const tab = setup();
      const client = await tab.engine.client();
      let finish!: (sealed: unknown) => void;
      let fail!: (cause: unknown) => void;
      tab.engine.client = (async () => ({
        // oxlint-disable-next-line typescript/no-misused-spread -- the double keeps the client's own fields; the page calls only the ones it replaces
        ...client,
        encrypt: (request: Record<string, unknown>) => {
          tab.requests.push(request);
          (request.onUnverified as (shown: object) => void)({
            container: SEALED.container,
            containerFingerprint: SEALED.containerFingerprint,
          });
          return new Promise((resolve, reject) => {
            finish = resolve;
            fail = reject;
          });
        },
      })) as never;
      tab.element("#mhfe-encrypt").click();
      await settle();
      const result = tab.element("#mhfe-encrypt-result");
      const copy = elementByText(result, "Copy");
      // AUD-035-SEC001: the concealed field holds no container until Show.
      const field = findElement(result, (element) => element.tagName === "TEXTAREA");
      if (field === undefined) throw new Error("The card is incomplete.");
      expect(field.value).toBe("Hidden");
      expect(texts(result).join(" ")).toMatch(/Copy unlocks once it is verified\./u);
      // A container is never shown as a QR code (mhfe-container-source.test.ts has its menu).
      expect(findElement(result, (element) => element.textContent === "QR")).toBeUndefined();
      // Concealed, nothing leaves the field.
      expect(stops(field, "copy")).toBe(true);
      // Shown, the container can be written down; it cannot be copied.
      elementByText(result, "Show container").click();
      expect(field.value).toBe(SEALED.container);
      expect(copy.disabled).toBe(true);
      copy.click();
      expect(tab.copied).toEqual([]);
      expect(stops(field, "copy")).toBe(true);
      expect(stops(field, "cut")).toBe(true);
      if (outcome === "verified") finish(SEALED);
      else if (outcome === "wrong") fail(new MhfeError("VERIFICATION_FAILED", "synthetic fault"));
      else fail(new Error("synthetic stop"));
      await settle();
      const open = outcome === "verified";
      // Shown again where the end of the work concealed it.
      findElement(result, (element) => element.textContent === "Show container")?.click();
      expect(copy.disabled).toBe(!open);
      expect(stops(field, "copy")).toBe(!open);
      copy.click();
      expect(tab.copied).toEqual(open ? [SEALED.container] : []);
    });
});
