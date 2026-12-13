import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeDecodeTab } from "../src/ui/recovery-mhfe-decode.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { installPage, settle, texts, withPackageValues } from "./fake-mhfe-page.js";

// Decode with one password or several: every PIM is settled before any recovery, so a ticked PIM
// field without a usable PIM is named at once instead of being read as PIM 0, or refused by the
// package only after the passwords before it have run their full work. Driven through the real
// tab with a synthetic package; no Argon2 runs.

/** What the package reads from a synthetic 24-word container. */
const FACTS = {
  container: "synthetic container",
  words: 24,
  suiteId: "MHFE-BIP39-256-EXPERIMENTAL-3",
  phraseLengths: [12, 15, 18, 21, 24],
  builtInCheckLengths: [12, 15, 18, 21],
  confirmationFor: { "0": "walletOrOwner" },
  hiddenWallets: true,
  offersWalletCheck: true,
  containerFingerprint: "00000000",
};

/**
 * `recovery`, when given, is what the first decrypt gives back; without it the recovery stays
 * running.
 */
function setup(recovery?: unknown) {
  const element = installPage();
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  const decrypted: Record<string, unknown>[] = [];
  // A container phrase is read as typed first: one with a word typed ? marks word 24.
  engine.repair = (async () => ({
    inspectContainer: async ({ container }: { container: string }) =>
      container.includes("?")
        ? { reading: "marked", wordCount: 24, unreadable: [24] }
        : { reading: "container", wordCount: 24, unreadable: [] },
  })) as never;
  engine.client = (async () => ({
    readContainer: async () => FACTS,
    searchCandidates: async () => ({
      missing: [24],
      candidates: 8,
      offersWalletSearch: true,
      offersOwnChecks: true,
    }),
    // The first recovery stays running: the test looks at what started.
    decrypt: (request: Record<string, unknown>) => {
      decrypted.push(request);
      return recovery === undefined ? new Promise(() => undefined) : Promise.resolve(recovery);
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
  })) as never;
  const tab = new MhfeDecodeTab(
    { jobs: gate, writeClipboard: async () => undefined } as never,
    engine,
  );
  element("#mhfe-container").value = FACTS.container;
  element("#mhfe-decrypt-password").value = "synthetic password one";
  /** Ticks a password's custom PIM and types `typed` into it; `id` is its field prefix. */
  const pim = (id: string, typed: string): void => {
    element(`#${id}-pim-choice`).value = "other";
    element(`#${id}-pim-choice`).dispatchEvent(new Event("change"));
    element(`#${id}-pim`).value = typed;
  };
  const press = async (): Promise<void> => {
    element("#mhfe-decrypt").click();
    await settle();
  };
  return {
    tab,
    gate,
    element,
    decrypted,
    pim,
    press,
    status: () => element("#mhfe-decrypt-status"),
  };
}

describe("MHFE Decode settles every PIM before any recovery", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refuses an empty PIM of the one password instead of recovering at PIM 0", async () => {
    const tab = setup();
    tab.pim("mhfe-decrypt", "");
    await tab.press();
    expect(tab.decrypted).toEqual([]);
    expect(tab.status().textContent).toBe(
      "Type the PIM as a whole number, or choose one from the list.",
    );
  });

  for (const [typed, message] of [
    ["", "Password 2: Type the PIM as a whole number, or choose one from the list."],
    ["2000", "Password 2: Type a PIM from 0 to 1023, or choose one from the list."],
  ] as const)
    it(`names an added password whose PIM holds "${typed}" before password 1 runs`, async () => {
      const tab = setup();
      tab.element("#mhfe-decrypt-add-password").click();
      tab.element("#mhfe-decrypt-2-password").value = "synthetic password two";
      tab.pim("mhfe-decrypt-2", typed);
      await tab.press();
      expect(tab.decrypted).toEqual([]);
      expect(tab.status().textContent).toBe(message);
    });

  it("recovers with every PIM as typed once each is usable", async () => {
    const tab = setup();
    tab.pim("mhfe-decrypt", "3");
    tab.element("#mhfe-decrypt-add-password").click();
    tab.element("#mhfe-decrypt-2-password").value = "synthetic password two";
    tab.pim("mhfe-decrypt-2", "2");
    await tab.press();
    expect(tab.decrypted).toHaveLength(1);
    expect(tab.decrypted[0]).toMatchObject({ pim: 3, password: "synthetic password one" });
    expect(tab.status().textContent).toBe("Recovering the seed phrase of password 1.");
  });
});

describe("MHFE Decode takes a container phrase from the Repair tab", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const MARKED = "synthetic container with word 24 typed ?";

  it("opens the search for its words marked ? at once, and recovers nothing", async () => {
    const page = setup();
    const opened = vi.fn();
    page
      .element('#mhfe-panel [data-operation-tab][aria-controls="mhfe-restore-panel"]')
      .addEventListener("click", opened);
    page.tab.searchMissingWords(MARKED);
    await settle();
    expect(page.element("#mhfe-container").value).toBe(MARKED);
    expect(opened).toHaveBeenCalledOnce();
    expect(page.element("#mhfe-decrypt-marked-card-field").hidden).toBe(true);
    expect(page.element("#mhfe-decrypt-missing").hidden).toBe(false);
    expect(page.status().textContent).toBe(
      "Some words of the container phrase are marked ?: search for them below.",
    );
    expect(page.decrypted).toEqual([]);
  });

  it("refuses a hand-over while a long operation runs, and leaves its field as it is", async () => {
    const page = setup();
    let end!: () => void;
    const running = page.gate.runHeavy(
      "A synthetic long operation",
      () => new Promise<void>((done) => (end = done)),
    );
    for (const handOver of [
      () => page.tab.searchMissingWords(MARKED),
      () => page.tab.useContainer(MARKED),
    ])
      expect(handOver).toThrow(
        "Decode is busy: another long operation is running. Wait until it ends, or press Cancel there, then press again.",
      );
    expect(page.element("#mhfe-container").value).toBe(FACTS.container);
    end();
    await running;
    page.tab.searchMissingWords(MARKED);
    await settle();
    expect(page.element("#mhfe-container").value).toBe(MARKED);
  });

  it("takes a repaired container phrase into its field without starting", async () => {
    const page = setup();
    page.tab.useContainer("synthetic repaired container");
    await settle();
    expect(page.element("#mhfe-container").value).toBe("synthetic repaired container");
    expect(page.element("#mhfe-decrypt-missing").hidden).toBe(true);
    expect(page.decrypted).toEqual([]);
  });
});

describe("MHFE Decode's verdict on a 24-word reading", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls a reading that passes the 16-bit check recovered, never not verified", async () => {
    const page = setup({
      kind: "phrase",
      candidates: [
        {
          words: 24,
          verified: false,
          status: "readAs24",
          phrase: `${"abandon ".repeat(23)}art`,
          suiteId: "MHFE-BIP39-256-EXPERIMENTAL-3",
          fingerprintWithoutPassphrase: "00000000",
          walletCheck: true,
          statedWords: null,
          otherLengths: [],
        },
      ],
    });
    await page.press();
    expect(page.status().textContent).toMatch(/^Recovery complete/u);
    const text = texts(page.element("#mhfe-decrypt-result") as never).join(" ");
    expect(text).not.toContain("Not verified");
    expect(text).toContain("Recovered · 24 words · it passes the 16-bit check");
    expect(text).toContain("a wrong password passes it only about 1 time in 65,536");
  });
});
