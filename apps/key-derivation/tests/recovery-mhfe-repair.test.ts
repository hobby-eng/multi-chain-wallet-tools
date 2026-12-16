import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import * as registry from "@ckd/coins/registry.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { MHFE_ZERO_12 } from "@ckd/test-support/mhfe-zero-12.js";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { MhfeRepairTab } from "../src/ui/recovery-mhfe-repair.js";
import {
  type FakeElement,
  elementByText,
  findElement,
  installPage,
  settle,
  shownTexts,
  texts,
  withPackageValues,
} from "./fake-mhfe-page.js";

// The Repair tab without repair words searches for the words marked ? itself, as mhfe repair does
// when its card is left empty (MissingWordsSearch, the same search as Decrypt's): what the person
// knows, the tab's own password and settings only for a search that recovers candidates, and the
// container phrase found as the result, never a seed phrase, with Use in Decrypt. Driven through
// the real tab with a synthetic package; public data only (MHFE's zero-12 vector).

const CONTAINER = MHFE_ZERO_12.container;
const M = "mhfe-repair-missing";
/** The zero-12 container with `places` marked ?. */
const markedAt = (...places: number[]): string =>
  CONTAINER.split(" ")
    .map((word, index) => (places.includes(index + 1) ? "?" : word))
    .join(" ");
const MARKED = markedAt(24);
const BUSY = "Decrypt is busy: another long operation is running.";
const KNOWN = [
  "container-address",
  "container-fingerprint",
  "original-address",
  "original-fingerprint",
  "passphrase",
  "nothing",
];

function setup(written: string, card = "", search: { found?: boolean | Error } = {}) {
  const element = installPage({
    [`${M}-known`]: KNOWN.map((known) => [`${M}-known-${known}`, known] as [string, string]),
    [`${M}-passphrase-used`]: ["no", "yes"].map(
      (answer) => [`${M}-passphrase-used-${answer}`, answer] as [string, string],
    ),
  });
  // The search's block sits in the tab's panel, which shows only what the search needs.
  element(`#${M}`).label = element("#mhfe-repair-panel");
  element(`#${M}-coin`).value = "bitcoin";
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  const calls: { name: string; request: Record<string, unknown> }[] = [];
  const missing = written.split(" ").flatMap((word, index) => (word === "?" ? [index + 1] : []));
  engine.repair = (async () => ({
    inspectContainer: async ({ container }: { container: string }) =>
      container.includes("?")
        ? { reading: "marked", wordCount: 24, unreadable: missing }
        : { reading: "container", wordCount: 24, unreadable: [] },
    repairContainer: async (request: Record<string, unknown>) => {
      calls.push({ name: "repairContainer", request });
      if (request.card === "") throw new Error("Type the repair words.");
      return {
        container: CONTAINER,
        containerFingerprint: MHFE_ZERO_12.containerFingerprint,
        unchanged: false,
        containerWords: [24],
        cardWords: [],
        changes: [{ onCard: false, position: 24, read: null, word: "peace" }],
      };
    },
  })) as never;
  const found = search.found ?? true;
  const result = {
    found: found === true,
    container: found === true ? CONTAINER : null,
    containerFingerprint: found === true ? MHFE_ZERO_12.containerFingerprint : null,
    words: found === true ? [{ position: 24, word: "peace" }] : [],
    path: null,
    candidates: 8,
  };
  engine.client = (async () => ({
    searchCandidates: async () => ({
      missing,
      candidates: missing.length === 1 ? 8 : 16384,
      offersWalletSearch: missing.length === 1,
      offersOwnChecks: missing.length === 1,
    }),
    searchDecoy: async (request: Record<string, unknown>) => {
      calls.push({ name: "searchDecoy", request });
      // Fault: MHFE refuses the address, as it refuses one of a coin it does not compare.
      if (found instanceof Error) throw found;
      return result;
    },
    searchWallet: async (request: Record<string, unknown>) => {
      calls.push({ name: "searchWallet", request });
      return result;
    },
    decrypt: async (request: Record<string, unknown>) => {
      calls.push({ name: "decrypt", request });
      throw new Error("The Repair tab recovers no seed phrase.");
    },
  })) as never;
  // A review that needs no answer.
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
  // Decrypt's hand-over, which refuses while a long operation runs, as Decrypt itself does.
  const decode = {
    useContainer: vi.fn(() => {
      if (gate.runningJob !== null) throw new Error(BUSY);
    }),
  };
  new MhfeRepairTab(
    {
      jobs: gate,
      writeClipboard: async () => undefined,
      registry,
      detectTargets: detectMultiChainMatcherTargets,
    } as never,
    engine,
    decode,
  );
  element("#mhfe-repair-container").value = written;
  element("#mhfe-repair-card").value = card;
  const press = async (id: string): Promise<void> => {
    element(id).click();
    await settle();
  };
  const repair = async (): Promise<FakeElement> => {
    await press("#mhfe-repair-container-run");
    return element("#mhfe-repair-container-result");
  };
  /** Chooses an answer as a person does, and lets the block follow it. */
  const choose = (list: string, value: string): void => {
    element(`#${list}`).value = value;
    element(`#${M}`).dispatchEvent(new Event("change"));
  };
  /** An edit of a field of the tab, as the field reports it. */
  const edit = (id: string, value: string): void => {
    element(id).value = value;
    element(id).dispatchEvent(new Event("input"));
  };
  /** A long operation that holds the job gate until `end` is called. */
  const longJob = (): (() => Promise<void>) => {
    let end!: () => void;
    const running = gate.runHeavy(
      "A synthetic long operation",
      () => new Promise<void>((done) => (end = done)),
    );
    return async () => {
      end();
      await running;
    };
  };
  return {
    element,
    calls,
    decode,
    press,
    repair,
    choose,
    edit,
    longJob,
    result: () => element("#mhfe-repair-container-result"),
    status: () => element("#mhfe-repair-status").textContent,
    focus: () => element("#mhfe-repair-panel").dataset.missingSearch,
  };
}

/** The search for word 24 by the container's own fingerprint, typed and started. */
async function searchByFingerprint(page: ReturnType<typeof setup>, fingerprint = "487a156e") {
  await page.repair();
  page.choose(`${M}-known`, "container-fingerprint");
  page.element(`#${M}-reference`).value = fingerprint;
  page.choose(`${M}-passphrase-used`, "no");
  await page.press(`#${M}-run`);
}

describe("the Repair tab without repair words", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens its own search for the words marked ?, and starts nothing before an answer", async () => {
    const page = setup(MARKED);
    await page.repair();
    expect(page.calls).toEqual([]);
    expect(page.element("#mhfe-repair-reading").hidden).toBe(false);
    expect(page.element("#mhfe-repair-reading").textContent).toBe(
      "Word 24 of the container phrase cannot be read.",
    );
    expect(page.element(`#${M}`).hidden).toBe(false);
    expect(page.element(`#${M}-candidates`).textContent).toBe(
      "MHFE tries every word the checksum allows: 8 candidates.",
    );
    for (const known of KNOWN) expect(page.element(`#${M}-known-${known}`).hidden).toBe(false);
    // Before an answer the tab shows nothing of its own work below the search.
    expect(page.focus()).toBe("fast");
    expect(findElement(page.result(), (node) => node.textContent === "Search in Decrypt")).toBe(
      undefined,
    );
  });

  it("offers only the container's own wallet for two missing words", async () => {
    const page = setup(markedAt(5, 16));
    await page.repair();
    for (const known of ["original-address", "original-fingerprint", "passphrase", "nothing"])
      expect(page.element(`#${M}-known-${known}`).hidden).toBe(true);
    for (const known of ["container-address", "container-fingerprint"])
      expect(page.element(`#${M}-known-${known}`).hidden).toBe(false);
  });

  it("shows the container phrase found and each word found, no seed phrase, with Use in Decrypt", async () => {
    const page = setup(MARKED);
    await searchByFingerprint(page);
    expect(page.calls.map(({ name }) => name)).toEqual(["searchDecoy"]);
    expect(page.calls[0]!.request).toMatchObject({
      container: MARKED,
      reference: { fingerprint: "487a156e" },
      passphrase: "",
    });
    const shown = shownTexts(page.result());
    expect(shown).toContain("Found container phrase, 24 words");
    expect(shown).toContain("Found word 24: peace, with the container's own wallet.");
    expect(shown.join(" ")).toContain(MHFE_ZERO_12.containerFingerprint);
    expect(shown.join(" ")).not.toContain(MHFE_ZERO_12.phrase);
    expect(shown.join(" ")).not.toMatch(/seed phrase is|Restore phrase/u);
    // The search has closed and given the tab its whole form back, with nothing said dropped.
    expect(page.status()).toBe("");
    expect(page.element(`#${M}`).hidden).toBe(true);
    expect(page.element("#mhfe-repair-reading").hidden).toBe(true);
    expect(page.focus()).toBeUndefined();
    elementByText(page.result(), "Use in Decrypt").click();
    expect(page.decode.useContainer).toHaveBeenCalledExactlyOnceWith(CONTAINER);
  });

  it("takes its own password, PIM and memory level only for a search that recovers candidates", async () => {
    const page = setup(MARKED);
    await page.repair();
    page.choose(`${M}-known`, "container-address");
    expect(page.element(`#${M}-work`).hidden).toBe(true);
    expect(page.focus()).toBe("fast");
    page.choose(`${M}-known`, "nothing");
    expect(page.element(`#${M}-work`).hidden).toBe(false);
    expect(page.focus()).toBe("slow");
    page.element("#mhfe-repair-password").value = "synthetic password";
    await page.press(`#${M}-run`);
    expect(page.element(`#${M}-time`).textContent).toBe(
      "8 candidates, each a full recovery: about 32 to 56 minutes at these settings.",
    );
    await page.press(`#${M}-run`);
    expect(page.calls).toEqual([
      {
        name: "searchWallet",
        request: expect.objectContaining({
          container: MARKED,
          password: "synthetic password",
          passwordRepair: "asTyped",
          pim: 0,
          reference: { builtInCheck: true },
        }),
      },
    ]);
    expect(shownTexts(page.result())).toContain(
      "Found word 24: peace, by the original seed phrase's own check.",
    );
    // The password the search took is dropped once it has found the container phrase.
    expect(page.element("#mhfe-repair-password").value).toBe("");
    expect(page.status()).toBe("");
  });

  it("drops the search's password and its check word review on an edit of the container phrase", async () => {
    const page = setup(MARKED);
    await page.repair();
    page.choose(`${M}-known`, "nothing");
    page.element("#mhfe-repair-password").value = "synthetic password";
    page.element("#mhfe-repair-password-review").hidden = false;
    page.edit("#mhfe-repair-container", `${MARKED} `);
    expect(page.element("#mhfe-repair-password").value).toBe("");
    expect(page.element("#mhfe-repair-password-review").hidden).toBe(true);
  });

  it("keeps the person in the search after a search that finds nothing, and after a refusal", async () => {
    const page = setup(MARKED, "", { found: false });
    await searchByFingerprint(page);
    expect(page.status()).toMatch(/^No candidate's own wallet has this address or fingerprint\./u);
    expect(page.element(`#${M}`).hidden).toBe(false);
    expect(page.element(`#${M}-known`).value).toBe("container-fingerprint");
    page.element(`#${M}-reference`).value = "not hex";
    await page.press(`#${M}-run`);
    expect(page.status()).toBe(
      "Type the master key fingerprint as eight hex digits, 0 to 9 and a to f.",
    );
    expect(page.element(`#${M}`).hidden).toBe(false);
    expect(page.element(`#${M}-reference`).value).toBe("not hex");
  });

  it("says an address of a coin MHFE does not compare in plain words, naming the fingerprint", async () => {
    const page = setup(MARKED, "", {
      found: new MhfeError("INVALID_ADDRESS", "the address cannot be used for the check"),
    });
    await page.repair();
    page.choose(`${M}-known`, "container-address");
    page.element(`#${M}-coin`).value = "from-address";
    page.element(`#${M}-reference`).value = "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk";
    page.choose(`${M}-passphrase-used`, "no");
    await page.press(`#${M}-run`);
    expect(page.status()).toBe(
      "Solana addresses are not searched here: MHFE's search compares addresses of Bitcoin only. " +
        "The master key fingerprint of the container's own wallet works for any coin: eight hex digits, shown on the container's card when it was made.",
    );
    expect(page.element(`#${M}`).hidden).toBe(false);
  });

  it("keeps the answers when Repair is pressed again with the repair words still empty", async () => {
    const page = setup(MARKED);
    await page.repair();
    page.choose(`${M}-known`, "container-fingerprint");
    page.element(`#${M}-reference`).value = "487a156e";
    await page.repair();
    expect(page.element(`#${M}-known`).value).toBe("container-fingerprint");
    expect(page.element(`#${M}-reference`).value).toBe("487a156e");
  });

  for (const [what, act] of [
    [
      "an edit of the container phrase",
      (page) => page.edit("#mhfe-repair-container", MARKED + " "),
    ],
    ["typed repair words", (page) => page.edit("#mhfe-repair-card", "shaft")],
    ["Clear", () => clearAll(document)],
    ["leaving the page", () => window.dispatchEvent(new Event("pagehide"))],
  ] as const satisfies readonly (readonly [string, (page: ReturnType<typeof setup>) => void])[])
    it(`closes the search and drops its result on ${what}`, async () => {
      const page = setup(MARKED);
      await page.repair();
      page.choose(`${M}-known`, "container-fingerprint");
      page.element(`#${M}-reference`).value = "487a156e";
      act(page);
      await settle();
      expect(page.element(`#${M}`).hidden).toBe(true);
      expect(page.element(`#${M}-reference`).value).toBe("");
      expect(page.element("#mhfe-repair-reading").hidden).toBe(true);
      expect(page.focus()).toBeUndefined();
      // A found container phrase goes the same way.
      await searchByFingerprint(page);
      expect(texts(page.result())).toContain("Found container phrase, 24 words");
      act(page);
      await settle();
      expect(page.result().childElementCount).toBe(0);
    });

  it("refuses Use in Decrypt while a long operation runs, and says Decrypt's refusal", async () => {
    const page = setup(MARKED);
    await searchByFingerprint(page);
    const end = page.longJob();
    elementByText(page.result(), "Use in Decrypt").click();
    expect(texts(page.result())).toContain(BUSY);
    await end();
  });

  it("repairs as before when the repair words are typed, and hands a repair to Decrypt on request", async () => {
    const page = setup(MARKED, MHFE_ZERO_12.repairWords);
    const result = await page.repair();
    expect(page.calls).toEqual([
      { name: "repairContainer", request: { container: MARKED, card: MHFE_ZERO_12.repairWords } },
    ]);
    expect(page.element(`#${M}`).hidden).toBe(true);
    elementByText(result, "Use in Decrypt").click();
    expect(page.decode.useContainer).toHaveBeenCalledExactlyOnceWith(CONTAINER);
    // While a long operation runs, Decrypt refuses and its refusal is said here.
    const end = page.longJob();
    elementByText(result, "Use in Decrypt").click();
    expect(texts(result)).toContain(BUSY);
    await end();
  });

  it("leaves a container phrase that marks no word to the repair, which refuses empty repair words", async () => {
    const page = setup(CONTAINER);
    const result = await page.repair();
    expect(page.calls).toEqual([
      { name: "repairContainer", request: { container: CONTAINER, card: "" } },
    ]);
    expect(page.element(`#${M}`).hidden).toBe(true);
    expect(texts(result).join(" ")).toContain("Type the repair words.");
  });
});
