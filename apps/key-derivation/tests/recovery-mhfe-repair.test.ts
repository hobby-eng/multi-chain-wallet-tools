import { afterEach, describe, expect, it, vi } from "vitest";

// The test replaces the engine's repair class, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { MHFE_ZERO_12 } from "@ckd/test-support/mhfe-zero-12.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { MhfeRepairTab } from "../src/ui/recovery-mhfe-repair.js";
import {
  type FakeElement,
  elementByText,
  findElement,
  installPage,
  settle,
  texts,
} from "./fake-mhfe-page.js";

// The Repair tab without repair words: as mhfe repair offers a search when its card question is
// left empty, the tab offers Decode's search for the words marked ? (MarkedContainer), and never
// a second search of its own. Driven through the real tab with a synthetic repair class.

const CONTAINER = MHFE_ZERO_12.container;
/** The zero-12 container with word 24 marked ?. */
const MARKED = `${CONTAINER.split(" ").slice(0, 23).join(" ")} ?`;
const BUSY = "Decode is busy: another long operation is running.";

function setup(written: string, card = "") {
  const element = installPage();
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  const repaired: Record<string, unknown>[] = [];
  engine.repair = (async () => ({
    inspectContainer: async ({ container }: { container: string }) =>
      container.includes("?")
        ? { reading: "marked", wordCount: 24, unreadable: [24] }
        : { reading: "container", wordCount: 24, unreadable: [] },
    repairContainer: async (request: Record<string, unknown>) => {
      repaired.push(request);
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
  // Decode's hand-overs, which refuse while a long operation runs, as Decode itself does.
  const refuseWhileBusy = (): void => {
    if (gate.runningJob !== null) throw new Error(BUSY);
  };
  const decode = {
    useContainer: vi.fn(refuseWhileBusy),
    searchMissingWords: vi.fn(refuseWhileBusy),
  };
  new MhfeRepairTab({ jobs: gate, writeClipboard: async () => undefined } as never, engine, decode);
  element("#mhfe-repair-container").value = written;
  element("#mhfe-repair-card").value = card;
  const repair = async (): Promise<FakeElement> => {
    element("#mhfe-repair-container-run").click();
    await settle();
    return element("#mhfe-repair-container-result");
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
  return { element, decode, repaired, repair, longJob };
}

describe("the Repair tab without repair words", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("offers Decode's search for the words marked ?, and starts nothing before the press", async () => {
    const tab = setup(MARKED);
    const result = await tab.repair();
    expect(tab.repaired).toEqual([]);
    expect(texts(result)).toContainEqual(
      expect.stringMatching(
        /^Word 24 of the container phrase cannot be read\. No repair words are typed: without them, MHFE can search for it in Decode,/u,
      ),
    );
    expect(tab.decode.searchMissingWords).not.toHaveBeenCalled();
    elementByText(result, "Search in Decode").click();
    expect(tab.decode.searchMissingWords).toHaveBeenCalledExactlyOnceWith(MARKED);
  });

  it("closes the search while a long operation runs, and says Decode's refusal", async () => {
    const tab = setup(MARKED);
    const result = await tab.repair();
    const search = elementByText(result, "Search in Decode");
    expect(search.disabled).toBe(false);
    expect(search.dataset.heavyJob).toBe("");
    const end = tab.longJob();
    expect(search.disabled).toBe(true);
    // A press that still arrives is refused by Decode, which keeps its field; the tab says why.
    search.click();
    expect(texts(result)).toContain(BUSY);
    await end();
    expect(search.disabled).toBe(false);
    search.click();
    expect(tab.decode.searchMissingWords).toHaveBeenCalledTimes(2);
    const refusal = findElement(result, (element) => element.textContent === BUSY);
    expect(refusal?.hidden).toBe(true);
  });

  it("withdraws the offer when the tab's fields change", async () => {
    const tab = setup(MARKED);
    const result = await tab.repair();
    const search = elementByText(result, "Search in Decode");
    // An edit of the container phrase, as the panel hears it.
    tab.element("#mhfe-repair-container").value = CONTAINER;
    tab.element("#mhfe-repair-panel").dispatchEvent(new Event("input"));
    expect(result.childElementCount).toBe(0);
    // A press on the old offer hands nothing over.
    search.click();
    expect(tab.decode.searchMissingWords).not.toHaveBeenCalled();
  });

  it("repairs as before when the repair words are typed, and hands a repair to Decode on request", async () => {
    const tab = setup(MARKED, MHFE_ZERO_12.repairWords);
    const result = await tab.repair();
    expect(tab.repaired).toEqual([{ container: MARKED, card: MHFE_ZERO_12.repairWords }]);
    expect(findElement(result, (element) => element.textContent === "Search in Decode")).toBe(
      undefined,
    );
    elementByText(result, "Use in Decode").click();
    expect(tab.decode.useContainer).toHaveBeenCalledExactlyOnceWith(CONTAINER);
    // While a long operation runs, Decode refuses and its refusal is said here.
    const end = tab.longJob();
    elementByText(result, "Use in Decode").click();
    expect(texts(result)).toContain(BUSY);
    await end();
  });

  it("leaves a container phrase that marks no word to the repair, which refuses empty repair words", async () => {
    const tab = setup(CONTAINER);
    const result = await tab.repair();
    expect(tab.repaired).toEqual([{ container: CONTAINER, card: "" }]);
    expect(findElement(result, (element) => element.textContent === "Search in Decode")).toBe(
      undefined,
    );
    expect(texts(result).join(" ")).toContain("Type the repair words.");
  });
});
