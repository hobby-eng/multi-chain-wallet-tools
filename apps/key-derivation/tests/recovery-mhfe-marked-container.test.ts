import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import * as registry from "@ckd/coins/registry.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { MHFE_ZERO_12 } from "@ckd/test-support/mhfe-zero-12.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { PimField } from "../src/ui/recovery-mhfe-fields.js";
import { MarkedContainer } from "../src/ui/recovery-mhfe-marked-container.js";
import { searchTimeText } from "../src/ui/recovery-mhfe-missing-words.js";
import { MhfeRun } from "../src/ui/recovery-mhfe-run.js";
import { timeRange } from "../src/ui/recovery-mhfe-status.js";
import {
  type FakeElement,
  installPage,
  settle,
  shownTexts,
  texts,
  withPackageValues,
} from "./fake-mhfe-page.js";

// A container phrase with words typed as ?, read as mhfe reads it: the repair words at once, or a
// search without them (MHFE 0.6.0), which keeps the person until a container phrase is found or
// the container field is edited. Driven through the real classes with a synthetic package and the
// Wallet Matcher's real target detection; the package's own answers are checked by
// tooling/verify-mhfe-vector.mjs.

// mhfe's zero-12 container.
const CONTAINER = MHFE_ZERO_12.container;
const markedAt = (...places: number[]): string =>
  CONTAINER.split(" ")
    .map((word, index) => (places.includes(index + 1) ? "?" : word))
    .join(" ");

const M = "mhfe-decrypt-missing";
// Public zero-12 container at a nonstandard path, independently computed with @scure/bip32.
const CUSTOM_PATH = "m/123'/4/9'/8";
const CONTAINER_ADDRESS = "bc1qpph2gpw6eyuhl0gm6w5hcml80rvy3th3l0l9qu";
/**
 * Addresses of coins the Deriver has and MHFE's search does not compare, from public vectors: the
 * first Hedera Ed25519 alias and Solana address of "abandon … about"
 * (packages/wallet-recovery/tests/single-key-matcher.test.ts).
 */
const HEDERA_ALIAS =
  "0.0.302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf";
const SOLANA = "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk";
const KNOWN = [
  "container-address",
  "container-fingerprint",
  "original-address",
  "original-fingerprint",
  "passphrase",
  "nothing",
];
const ANSWERS: Readonly<Record<string, [string, string][]>> = {
  [`${M}-known`]: KNOWN.map((known) => [`${M}-known-${known}`, known] as [string, string]),
  [`${M}-passphrase-used`]: ["no", "yes"].map(
    (answer) => [`${M}-passphrase-used-${answer}`, answer] as [string, string],
  ),
};

/** The first button under `element` whose text is `label`. */
function button(element: FakeElement | string, label: string): FakeElement | undefined {
  if (typeof element === "string") return undefined;
  if (element.textContent === label && element.children.length === 0) return element;
  for (const child of element.children) {
    const found = button(child, label);
    if (found !== undefined) return found;
  }
  return undefined;
}

function setup(
  written: string,
  found: boolean | Error = true,
  pendingSearch?: Promise<void>,
  guard?: () => void,
) {
  const element = installPage(ANSWERS);
  // The block sits in the tab's panel, which shows only what the open search needs.
  element(`#${M}`).label = element("#mhfe-restore-panel");
  // The fake list keeps no first option chosen, as a page's list does once it is filled.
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
      return {
        container: CONTAINER,
        containerFingerprint: "487a156e",
        unchanged: false,
        containerWords: missing,
        cardWords: [],
        changes: missing.map((position) => ({ onCard: false, position, read: null, word: "x" })),
      };
    },
  })) as never;
  const result = {
    found: found === true,
    container: found === true ? CONTAINER : null,
    containerFingerprint: found === true ? "487a156e" : null,
    words: found === true ? [{ position: 24, word: "peace" }] : [],
    path: null,
    candidates: 8,
  };
  engine.client = (async () => ({
    // The package's values as parameters() gives them.
    parameters: async () => ({ decoyScanGap: 20, rounds: 12 }),
    // Which searches apply is the library's answer: the owner's wallet for one missing word.
    searchCandidates: async () => ({
      missing,
      candidates: missing.length === 1 ? 8 : 16384,
      offersWalletSearch: missing.length === 1,
      offersOwnChecks: missing.length === 1,
    }),
    searchDecoy: async (request: Record<string, unknown>) => {
      calls.push({ name: "searchDecoy", request });
      await pendingSearch;
      // Fault: MHFE refuses the address, as it refuses one of a coin it does not compare.
      if (found instanceof Error) throw found;
      return result;
    },
    searchWallet: async (request: Record<string, unknown>) => {
      calls.push({ name: "searchWallet", request });
      await pendingSearch;
      return {
        ...result,
        found: true,
        container: CONTAINER,
        words: [{ position: 24, word: "peace" }],
      };
    },
  })) as never;
  element("#mhfe-container").value = written;
  const resume = vi.fn();
  const marked = new MarkedContainer(
    {
      jobs: gate,
      writeClipboard: async () => undefined,
      registry,
      detectTargets: detectMultiChainMatcherTargets,
    } as never,
    engine,
    {
      prefix: "decrypt",
      field: {
        textarea: element("#mhfe-container"),
        get value() {
          return element("#mhfe-container").value;
        },
      } as never,
      status: element("#mhfe-decrypt-status") as never,
      recovery: {
        pim: { settled: () => 0 },
        settings: async () => ({
          password: "synthetic password",
          passwordRepair: "asTyped",
          pim: 0,
        }),
      },
      ...(guard === undefined ? {} : { guard }),
      resume,
    },
  );
  const ready = (): Promise<boolean> => marked.ready(new MhfeRun(() => undefined));
  const press = async (id: string): Promise<void> => {
    element(id).click();
    await settle();
  };
  const result$ = () => element("#mhfe-decrypt-marked-result");
  const status = () => element("#mhfe-decrypt-marked-status").textContent;
  /** The panel's focus while the search is open (data-missing-search), undefined after. */
  const focus = () => element("#mhfe-restore-panel").dataset.missingSearch;
  return { element, calls, resume, ready, press, result: result$, status, focus };
}

/** Chooses an answer of a list as a person does, and lets the block follow it. */
function choose(page: ReturnType<typeof setup>, list: string, value: string): void {
  page.element(`#${list}`).value = value;
  page.element(`#${list}`).dispatchEvent(new Event("change"));
  page.element(`#${M}`).dispatchEvent(new Event("change"));
}

describe("a container phrase with words marked ?", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("goes on with a valid container and stops at a marked one", async () => {
    expect(await setup(CONTAINER).ready()).toBe(true);
    const page = setup(markedAt(3, 17));
    expect(await page.ready()).toBe(false);
    expect(page.element("#mhfe-decrypt-marked").hidden).toBe(false);
    expect(page.element("#mhfe-decrypt-marked-reading").textContent).toBe(
      "Words 3 and 17 of the container phrase cannot be read. Type its repair words to repair them.",
    );
    expect(page.element("#mhfe-decrypt-marked-card-field").hidden).toBe(false);
    expect(page.element("#mhfe-decrypt-marked-no-card").hidden).toBe(false);
    // The repair words are asked in the tab's own form: no search is open yet.
    expect(page.focus()).toBeUndefined();
  });

  it("repairs it with the repair words and uses it only after Use it, the one answer", async () => {
    const page = setup(markedAt(3, 17));
    await page.ready();
    page.element("#mhfe-decrypt-marked-card").value = "shaft pupil patient jewel";
    await page.press("#mhfe-decrypt-marked-repair");
    expect(page.calls[0]).toEqual({
      name: "repairContainer",
      request: { container: markedAt(3, 17), card: "shaft pupil patient jewel" },
    });
    expect(texts(page.result())).toContain("Repaired words 3 and 17 of the container phrase.");
    expect(button(page.result(), "Type the container phrase again")).toBeUndefined();
    expect(page.element("#mhfe-container").value).toBe(markedAt(3, 17));
    button(page.result(), "Use it")?.click();
    expect(page.element("#mhfe-container").value).toBe(CONTAINER);
    expect(page.resume).toHaveBeenCalledOnce();
  });
});

describe("a search for words marked ? without the repair words", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says only which words cannot be read once No repair words is pressed", async () => {
    const page = setup(markedAt(24));
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    expect(page.element("#mhfe-decrypt-marked-reading").textContent).toBe(
      "Word 24 of the container phrase cannot be read.",
    );
    expect(page.element("#mhfe-decrypt-marked-card-field").hidden).toBe(true);
    expect(page.element(`#${M}`).hidden).toBe(false);
    // Nothing is searched before the person says what they know.
    expect(page.calls).toEqual([]);
  });

  it("finds word 24 by the container's own fingerprint, with no passphrase, and says by what", async () => {
    const page = setup(markedAt(24));
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    expect(page.element(`#${M}-candidates`).textContent).toBe(
      "MHFE tries every word the checksum allows: 8 candidates.",
    );
    choose(page, `${M}-known`, "container-fingerprint");
    expect(page.element(`#${M}-reference-field`).hidden).toBe(false);
    // The container phrase's own wallet, named so, with where its fingerprint is found.
    expect(page.element(`#${M}-reference-label`).textContent).toBe(
      "Master key fingerprint of the container phrase's own wallet (eight hex digits)",
    );
    expect(page.element(`#${M}-reference`).placeholder).toBe(
      "From the container's card; it goes with no passphrase",
    );
    expect(page.element(`#${M}-passphrase-question-text`).textContent).toBe(
      "Is a BIP39 passphrase used with the container phrase?",
    );
    page.element(`#${M}-reference`).value = "487A156E";
    choose(page, `${M}-passphrase-used`, "no");
    await page.press(`#${M}-run`);
    expect(page.calls.map((call) => call.name)).toEqual(["searchDecoy"]);
    expect(page.calls[0]!.request).toMatchObject({
      container: markedAt(24),
      reference: { fingerprint: "487a156e" },
      passphrase: "",
    });
    expect(page.calls[0]!.request).not.toHaveProperty("scanGap");
    expect(shownTexts(page.result())).toContain(
      "Found word 24: peace, with the container's own wallet.",
    );
    // The search has closed, and the tab still shows only the search's part until Use it.
    expect(page.element(`#${M}`).hidden).toBe(true);
    expect(page.focus()).toBe("fast");
    expect(button(page.result(), "Type the container phrase again")).toBeUndefined();
    button(page.result(), "Use it")?.click();
    expect(page.element("#mhfe-container").value).toBe(CONTAINER);
    expect(page.focus()).toBeUndefined();
    expect(page.resume).toHaveBeenCalledWith(
      "the container's own wallet: master key fingerprint 487a156e",
    );
  });

  it("compares the container's own wallet with exactly the passphrase given", async () => {
    const page = setup(markedAt(24));
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    choose(page, `${M}-known`, "container-fingerprint");
    page.element(`#${M}-reference`).value = "487a156e";
    choose(page, `${M}-passphrase-used`, "yes");
    expect(page.element(`#${M}-passphrase-field`).hidden).toBe(false);
    expect(page.element(`#${M}-passphrase-label`).textContent).toBe(
      "BIP39 passphrase of the container phrase",
    );
    page.element(`#${M}-passphrase`).value = "TREZOR";
    await page.press(`#${M}-run`);
    expect(page.calls[0]!.request).toMatchObject({ passphrase: "TREZOR" });
  });

  it("offers only the container's own wallet for two missing words, and asks how many addresses", async () => {
    const page = setup(markedAt(5, 16), false);
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    for (const known of ["original-address", "original-fingerprint", "passphrase", "nothing"])
      expect(page.element(`#${M}-known-${known}`).hidden).toBe(true);
    for (const known of ["container-address", "container-fingerprint"])
      expect(page.element(`#${M}-known-${known}`).hidden).toBe(false);
    expect(page.element(`#${M}-limits`).textContent).toBe(
      "Two words are missing: only a fingerprint or an address of the container's own wallet finds them, without the password.",
    );
    choose(page, `${M}-known`, "container-address");
    expect(page.element(`#${M}-reference-label`).textContent).toBe(
      "Address of the container phrase's own wallet",
    );
    expect(page.element(`#${M}-reference`).placeholder).toBe(
      "One you derived from the container phrase earlier",
    );
    page.element(`#${M}-reference`).value = "3FWJwUxDaXoGrxZQHT4EHBDZCZw7iHUaRn";
    page.element(`#${M}-reference`).dispatchEvent(new Event("input"));
    expect(page.element(`#${M}-coin-field`).hidden).toBe(false);
    expect(page.element(`#${M}-gap-field`).hidden).toBe(false);
    // 50 addresses of each chain until another number is typed.
    expect(page.element(`#${M}-gap`).value).toBe("50");
    page.element(`#${M}-gap`).value = "60";
    choose(page, `${M}-passphrase-used`, "no");
    await page.press(`#${M}-run`);
    expect(page.calls[0]).toMatchObject({
      name: "searchDecoy",
      request: {
        reference: { address: "3FWJwUxDaXoGrxZQHT4EHBDZCZw7iHUaRn", coin: "bitcoin" },
        scanGap: 60,
      },
    });
    expect(page.status()).toMatch(
      /^No candidate's own wallet has this address or fingerprint\. It must be one of the container phrase's own wallet; its fingerprint is on the container's card/u,
    );
  });

  for (const [typed, refusal] of [
    ["", "Type a whole number of addresses from 1 to 2,147,483,648."],
    ["0", "Type a whole number of addresses from 1 to 2,147,483,648."],
    ["2147483649", "Type a whole number of addresses from 1 to 2,147,483,648."],
    ["2.5", "Type a whole number of addresses from 1 to 2,147,483,648."],
  ] as const)
    it(`refuses ${typed === "" ? "no number" : typed} of addresses, naming mhfe's range`, async () => {
      const page = setup(markedAt(5, 16));
      await page.ready();
      await page.press("#mhfe-decrypt-marked-no-card");
      choose(page, `${M}-known`, "container-address");
      page.element(`#${M}-reference`).value = CONTAINER_ADDRESS;
      choose(page, `${M}-passphrase-used`, "no");
      page.element(`#${M}-gap`).value = typed;
      await page.press(`#${M}-run`);
      expect(page.status()).toBe(refusal);
      expect(page.calls).toEqual([]);
    });

  it("says the time of a search with your wallet, and Not now withdraws it, keeping the answers", async () => {
    const page = setup(markedAt(24));
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    choose(page, `${M}-known`, "original-fingerprint");
    expect(page.element(`#${M}-passphrase-question-text`).textContent).toBe(
      "Is a BIP39 passphrase used with the original seed phrase?",
    );
    page.element(`#${M}-reference`).value = "73c5da0a";
    choose(page, `${M}-passphrase-used`, "no");
    await page.press(`#${M}-run`);
    expect(page.calls).toEqual([]);
    expect(page.element(`#${M}-time`).textContent).toBe(
      "8 candidates, each a full recovery: about 32 to 56 minutes at these settings.",
    );
    await page.press(`#${M}-not-now`);
    expect(page.element(`#${M}-run`).textContent).toBe("Search");
    expect(page.element(`#${M}-time`).hidden).toBe(true);
    await page.press(`#${M}-run`);
    await page.press(`#${M}-run`);
    expect(page.calls[0]).toMatchObject({
      name: "searchWallet",
      request: {
        password: "synthetic password",
        reference: { fingerprint: "73c5da0a" },
        passphrase: "",
      },
    });
    expect(shownTexts(page.result())).toContain("Found word 24: peace, with your wallet.");
  });

  it("shows only what the chosen search needs of the tab's form", async () => {
    const page = setup(markedAt(24));
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    expect(page.focus()).toBe("fast");
    for (const [known, focus] of [
      ["container-address", "fast"],
      ["container-fingerprint", "fast"],
      ["original-address", "slow"],
      ["original-fingerprint", "slow"],
      ["passphrase", "slow"],
      ["nothing", "slow"],
    ] as const) {
      choose(page, `${M}-known`, known);
      expect([known, page.focus()]).toEqual([known, focus]);
    }
    // Only an edit of the container field leaves the search, and the whole form returns.
    page.element("#mhfe-container").dispatchEvent(new Event("input"));
    expect(page.focus()).toBeUndefined();
    expect(page.element("#mhfe-decrypt-marked").hidden).toBe(true);
  });
});

describe("a search that is refused, finds nothing or is cancelled stays open", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The search open with the container's own wallet chosen, the fingerprint answer, and `typed`. */
  async function opened(typed: string, found: boolean | Error = true, pending?: Promise<void>) {
    const page = setup(markedAt(24), found, pending);
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    choose(page, `${M}-known`, "container-fingerprint");
    page.element(`#${M}-reference`).value = typed;
    choose(page, `${M}-passphrase-used`, "no");
    return page;
  }

  /** The person's answers are all still there, in the search, and the card is not asked again. */
  function stillSearching(page: Awaited<ReturnType<typeof opened>>, typed: string): void {
    expect(page.element(`#${M}`).hidden).toBe(false);
    expect(page.element("#mhfe-decrypt-marked-card-field").hidden).toBe(true);
    expect(page.element(`#${M}-known`).value).toBe("container-fingerprint");
    expect(page.element(`#${M}-passphrase-used`).value).toBe("no");
    expect(page.element(`#${M}-reference`).value).toBe(typed);
    expect(page.focus()).toBe("fast");
  }

  for (const [typed, refusal] of [
    ["", "Type the master key fingerprint of the wallet."],
    [CONTAINER_ADDRESS, "Type the master key fingerprint as eight hex digits, 0 to 9 and a to f."],
  ] as const)
    it(`refuses ${typed === "" ? "an empty field" : "an address"} for the fingerprint answer, naming the form`, async () => {
      const page = await opened(typed);
      await page.press(`#${M}-run`);
      expect(page.status()).toBe(refusal);
      expect(page.calls).toEqual([]);
      stillSearching(page, typed);
    });

  it("refuses a fingerprint for the address answer, naming the form", async () => {
    const page = await opened("487a156e");
    choose(page, `${M}-known`, "container-address");
    await page.press(`#${M}-run`);
    expect(page.status()).toBe(
      "This is a master key fingerprint, not an address: type an address, or choose the fingerprint answer.",
    );
    expect(page.calls).toEqual([]);
    expect(page.element(`#${M}`).hidden).toBe(false);
  });

  it("refuses a missing answer without leaving the search", async () => {
    const page = await opened("487a156e");
    choose(page, `${M}-passphrase-used`, "");
    await page.press(`#${M}-run`);
    expect(page.status()).toBe("Say whether a BIP39 passphrase is used with the container phrase.");
    expect(page.element(`#${M}`).hidden).toBe(false);
  });

  it("stays after a search that finds nothing, saying what to change", async () => {
    const page = await opened("487a156e", false);
    await page.press(`#${M}-run`);
    expect(page.status()).toMatch(/^No candidate's own wallet has this address or fingerprint\./u);
    stillSearching(page, "487a156e");
  });

  it("stays after Cancel", async () => {
    const page = await opened("487a156e", true, new Promise(() => undefined));
    page.element(`#${M}-run`).click();
    await settle();
    page.element(`#${M}-stop`).click();
    await settle();
    expect(texts(page.result()).join(" ")).not.toContain("Found word");
    stillSearching(page, "487a156e");
  });

  it("shows the search's progress with its time elapsed, estimating before a measure", async () => {
    let finish!: () => void;
    const page = await opened("487a156e", true, new Promise((resolve) => (finish = resolve)));
    page.element(`#${M}-run`).click();
    await settle();
    expect(page.status()).toBe("Compared 0 of 8 · 0 s elapsed · estimating…");
    const { onProgress } = page.calls[0]!.request as {
      onProgress: (progress: object) => void;
    };
    onProgress({ stage: "search", candidate: 4, candidates: 8 });
    expect(page.status()).toBe("Compared 4 of 8 · 0 s elapsed · estimating…");
    finish();
    await settle();
  });
});

describe("an address that MHFE's own comparison does not read", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** MHFE's own reason for an address it does not read, as its error text gives it. */
  const REFUSED = new MhfeError(
    "INVALID_ADDRESS",
    "the address cannot be used for the check: its checksum or format is wrong, or it is no address of a coin the check knows",
  );

  /** The search for the container's own wallet by `address`, which MHFE refuses. */
  async function refused(address: string) {
    const page = setup(markedAt(24), REFUSED);
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    choose(page, `${M}-known`, "container-address");
    page.element(`#${M}-reference`).value = address;
    page.element(`#${M}-coin`).value = "from-address";
    choose(page, `${M}-passphrase-used`, "no");
    await page.press(`#${M}-run`);
    return page;
  }

  for (const [coin, address] of [
    ["Hedera", HEDERA_ALIAS],
    ["Solana", SOLANA],
  ] as const)
    it(`names ${coin} as a coin it does not search, MHFE's coins and the fingerprint`, async () => {
      const page = await refused(address);
      expect(page.status()).toBe(
        `${coin} addresses are not searched here: MHFE's search compares addresses of Bitcoin only. ` +
          "The master key fingerprint of the container's own wallet works for any coin: eight hex digits, shown on the container's card when it was made.",
      );
      expect(page.element(`#${M}`).hidden).toBe(false);
    });

  it("keeps MHFE's own reason, a wrong checksum or form, for an address no coin reads", async () => {
    const page = await refused("bc1qpph2gpw6eyuhl0gm6w5hcml80rvy3th3l0l9qx");
    expect(page.status()).toMatch(
      /^the address cannot be used for the check: its checksum or format is wrong, or it is no address of a coin the check knows\.?$/iu,
    );
    expect(page.element(`#${M}`).hidden).toBe(false);
  });
});

describe("what a search for words marked ? passes on", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const known of ["container-address", "original-address"] as const) {
    it(`forwards an exact address path to the ${known === "container-address" ? "decoy" : "original wallet"} search`, async () => {
      const page = setup(markedAt(24));
      await page.ready();
      await page.press("#mhfe-decrypt-marked-no-card");
      choose(page, `${M}-known`, known);
      page.element(`#${M}-reference`).value = CONTAINER_ADDRESS;
      page.element(`#${M}-coin`).value = "bitcoin";
      page.element(`#${M}-reference`).dispatchEvent(new Event("input"));
      page.element(`#${M}-use-path`).checked = true;
      page.element(`#${M}-path`).value = ` ${CUSTOM_PATH} `;
      page.element(`#${M}-use-path`).dispatchEvent(new Event("change"));
      choose(page, `${M}-passphrase-used`, "no");
      await page.press(`#${M}-run`);
      if (known === "original-address") await page.press(`#${M}-run`);
      expect(page.calls[0]).toMatchObject({
        name: known === "container-address" ? "searchDecoy" : "searchWallet",
        request: {
          reference: { address: CONTAINER_ADDRESS, coin: "bitcoin", path: CUSTOM_PATH },
          passphrase: "",
        },
      });
      expect(page.calls[0]!.request).not.toHaveProperty("scanGap");
    });
  }

  for (const control of ["path", "use-path"] as const) {
    it(`drops a running search result after the ${control} choice changes`, async () => {
      let finish!: () => void;
      const page = setup(markedAt(24), true, new Promise((resolve) => (finish = resolve)));
      await page.ready();
      await page.press("#mhfe-decrypt-marked-no-card");
      choose(page, `${M}-known`, "container-address");
      page.element(`#${M}-reference`).value = CONTAINER_ADDRESS;
      page.element(`#${M}-coin`).value = "bitcoin";
      page.element(`#${M}-reference`).dispatchEvent(new Event("input"));
      page.element(`#${M}-path`).value = CUSTOM_PATH;
      page.element(`#${M}-use-path`).checked = true;
      page.element(`#${M}-use-path`).dispatchEvent(new Event("change"));
      choose(page, `${M}-passphrase-used`, "no");
      await page.press(`#${M}-run`);
      expect(page.calls).toHaveLength(1);
      const input = page.element(`#${M}-${control}`);
      if (control === "path") input.value = "m/123'/4/9'/7";
      else input.checked = false;
      const event = control === "path" ? "input" : "change";
      input.dispatchEvent(new Event(event));
      // FakeElement does not bubble events: deliver the same edit to the owning block.
      page.element(`#${M}`).dispatchEvent(new Event(event));
      page.element("#mhfe-restore-panel").dispatchEvent(new Event(event));
      finish();
      await settle();
      expect(texts(page.result()).join(" ")).not.toContain("Found word");
      expect(page.status()).toContain("The fields changed while the operation ran");
    });
  }

  for (const [known, passphrase, reference] of [
    ["passphrase", "TREZOR", { walletCheck: true }],
    ["passphrase", "", { builtInCheck: true }],
    ["nothing", "", { builtInCheck: true }],
  ] as const)
    it(`searches with the original seed phrase's own checks (${known}, passphrase ${passphrase === "" ? "empty" : "given"})`, async () => {
      const page = setup(markedAt(24));
      await page.ready();
      await page.press("#mhfe-decrypt-marked-no-card");
      choose(page, `${M}-known`, known);
      expect(page.element(`#${M}-reference-field`).hidden).toBe(true);
      if (known === "passphrase") {
        expect(page.element(`#${M}-passphrase-label`).textContent).toBe(
          "BIP39 passphrase of the original seed phrase",
        );
        page.element(`#${M}-passphrase`).value = passphrase;
      }
      await page.press(`#${M}-run`);
      await page.press(`#${M}-run`);
      expect(page.calls[0]).toMatchObject({
        name: "searchWallet",
        request: {
          container: markedAt(24),
          reference,
          ...("builtInCheck" in reference ? {} : { passphrase }),
        },
      });
      if ("builtInCheck" in reference)
        expect(page.calls[0]!.request).not.toHaveProperty("passphrase");
      expect(shownTexts(page.result())).toContain(
        "Found word 24: peace, by the original seed phrase's own check.",
      );
    });
});

describe("the time of a search with the owner's wallet", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses one readable unit, as mhfe does", () => {
    expect(timeRange(60, 120)).toBe("1 to 2 minutes");
    expect(timeRange(3 * 3600, 6 * 3600)).toBe("3 to 6 hours");
    expect(timeRange(4 * 86400, 8 * 86400)).toBe("4 to 8 days");
  });

  it("multiplies one recovery by the candidates and PIM + 1", () => {
    expect(searchTimeText(8, 0, [60, 120])).toBe(
      "8 candidates, each a full recovery: about 8 to 16 minutes at these settings.",
    );
    expect(searchTimeText(8, 1, [60, 120])).toBe(
      "8 candidates, each a full recovery: about 16 to 32 minutes at these settings.",
    );
    expect(searchTimeText(8, 0, [240, 420])).toBe(
      "8 candidates, each a full recovery: about 32 to 56 minutes at these settings.",
    );
  });

  it("settles a PIM before any work, refusing another value that is no usable PIM", () => {
    const page = installPage();
    const pim = new PimField("check");
    page("#mhfe-check-pim-choice").value = "other";
    for (const [typed, badInput] of [
      ["", false],
      ["", true],
      ["1.5", false],
    ] as const) {
      page("#mhfe-check-pim").value = typed;
      page("#mhfe-check-pim").validity.badInput = badInput;
      expect(pim.value()).not.toBe(0);
      expect(() => pim.settled(1023)).toThrow(
        expect.objectContaining({
          code: "wallet.mhfe-pim.not-typed",
          message: "Type the PIM as a whole number, or choose one from the list.",
        }),
      );
      expect(PimField.refused(pickRefusal(() => pim.settled(1023)))).toBe(true);
    }
    page("#mhfe-check-pim").validity.badInput = false;
    for (const typed of ["1024", "-1"]) {
      page("#mhfe-check-pim").value = typed;
      expect(() => pim.settled(1023, "Password 2: ")).toThrow(
        expect.objectContaining({
          code: "wallet.mhfe-pim.range",
          message: "Password 2: Type a PIM from 0 to 1023, or choose one from the list.",
        }),
      );
    }
    page("#mhfe-check-pim").value = "2";
    expect(pim.settled(1023)).toBe(2);
    page("#mhfe-check-pim-choice").value = "0";
    expect(pim.settled(1023)).toBe(0);
    // A value of the list needs no typing, and the package's highest still limits it.
    page("#mhfe-check-pim-choice").value = "500";
    expect(pim.settled(1023)).toBe(500);
    expect(() => pim.settled(100)).toThrow(
      expect.objectContaining({ code: "wallet.mhfe-pim.range" }),
    );
    expect(PimField.refused(new Error("Type the PIM as a whole number."))).toBe(false);
  });
});

/** The error `refuse` throws. */
function pickRefusal(refuse: () => unknown): unknown {
  try {
    refuse();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("a tab's guard of its settings, such as a memory level the browser cannot run", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** A guard as a tab's memory level gives it: closed once the level is set above 0. */
  const LEVEL = "A browser runs memory level 0 only: recover at level 2 with the mhfe command.";
  function guarded() {
    let closed = false;
    const page = setup(markedAt(24), true, undefined, () => {
      if (closed) throw new Error(LEVEL);
    });
    return { ...page, close: () => (closed = true) };
  }

  it("refuses before the container phrase is read", async () => {
    const page = guarded();
    page.close();
    await expect(page.ready()).rejects.toThrow(LEVEL);
    expect(page.element("#mhfe-decrypt-marked").hidden).toBe(true);
  });

  it("refuses a search that recovers candidates, and not one with the container's own wallet", async () => {
    const page = guarded();
    await page.ready();
    await page.press("#mhfe-decrypt-marked-no-card");
    page.close();
    choose(page, `${M}-known`, "original-fingerprint");
    page.element(`#${M}-reference`).value = "73c5da0a";
    choose(page, `${M}-passphrase-used`, "no");
    await page.press(`#${M}-run`);
    expect(page.status()).toBe(LEVEL);
    expect(page.calls).toEqual([]);
    choose(page, `${M}-known`, "container-fingerprint");
    page.element(`#${M}-reference`).value = "487a156e";
    await page.press(`#${M}-run`);
    expect(page.calls[0]).toMatchObject({ name: "searchDecoy" });
  });
});
