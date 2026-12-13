import { afterEach, describe, expect, it, vi } from "vitest";
import type { MhfeParameters } from "@ckd/recovery-mhfe-wasm/core/client.js";
import type { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { MhfePanelParameters } from "../src/ui/recovery-mhfe-parameters.js";
import { FakeElement, installPage, settle } from "./fake-mhfe-page.js";

describe("MHFE controls read the library's parameters", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders changed limits and capacities as the options of each repair select", () => {
    installPage();
    const pim = new FakeElement();
    const withNone = new FakeElement();
    withNone.dataset.mhfeRepairChoices = "";
    withNone.dataset.mhfeAllowNone = "";
    const required = new FakeElement();
    required.dataset.mhfeRepairChoices = "";
    const pimTime = new FakeElement();
    const panel = {
      querySelectorAll: (selector: string) =>
        selector === 'input[id$="-pim"]'
          ? [pim]
          : selector === "[data-mhfe-repair-choices]"
            ? [withNone, required]
            : selector === "[data-mhfe-pim-time]"
              ? [pimTime]
              : [],
    };
    const owner = new MhfePanelParameters(
      panel as unknown as HTMLElement,
      { whenPassed: () => undefined, recoverySeconds: [60, 120] } as unknown as MhfeEngine,
    );
    owner.apply({
      maxPim: 7,
      repairWordCounts: [6, 2],
      recommendedRepairWords: 6,
      repairCapacities: [
        { count: 2, unreadable: 1, wrong: 0 },
        { count: 6, unreadable: 5, wrong: 2 },
      ],
    } as MhfeParameters);
    expect((pim as unknown as HTMLInputElement).max).toBe("7");
    // 60 to 120 seconds at PIM 0, times PIM + 1 = 8: 8 to 16 minutes.
    expect(pimTime.textContent).toBe(
      "At PIM 7, the highest, a recovery in this page takes about 8 to 16 minutes.",
    );
    const options = (select: FakeElement) => select.children as FakeElement[];
    expect(options(withNone).map((option) => [option.value, option.textContent])).toEqual([
      ["0", "No repair words"],
      ["2", "2 words · 1 unreadable, 0 wrong"],
      ["6", "6 words · 5 unreadable, 2 wrong"],
    ]);
    // A new container starts without repair words; making them starts at the recommended count.
    expect(withNone.value).toBe("0");
    expect(options(required).map((option) => option.value)).toEqual(["2", "6"]);
    expect(required.value).toBe("6");
  });

  it("leaves no admissible repair choices when the package cannot supply its parameters", async () => {
    installPage();
    const select = new FakeElement();
    let passed!: () => void;
    new MhfePanelParameters(
      { querySelectorAll: () => [select] } as unknown as HTMLElement,
      {
        whenPassed: (listener: () => void) => {
          passed = listener;
        },
        coreParameters: async () => {
          throw new Error("synthetic metadata failure");
        },
      } as unknown as MhfeEngine,
    );
    passed();
    await settle();
    const [only] = select.children as FakeElement[];
    expect(select.children).toHaveLength(1);
    expect(only?.value).toBe("");
    expect(only?.textContent).toContain("parameters could not be loaded");
  });
});
