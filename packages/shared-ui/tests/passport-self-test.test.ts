import { describe, expect, it } from "vitest";
import { PassportSelfTest } from "../src/passport-self-test.js";

/** The few features of a cell's line that the passport uses. */
function line() {
  const classes = new Set<string>();
  return {
    textContent: "",
    hidden: true,
    classes,
    classList: {
      add: (name: string): void => void classes.add(name),
      remove: (name: string): void => void classes.delete(name),
    },
  };
}

const passport = (element: ReturnType<typeof line>, label?: string) =>
  new PassportSelfTest(element as unknown as HTMLElement, label);

describe("the Self-test cell of a release passport", () => {
  it.each([
    [191, 1737, "191 passed · 1.7 s"],
    [12, 84.4, "12 passed · 84 ms"],
    [1500, 999, "1,500 passed · 999 ms"],
    [7, undefined, "7 passed"],
  ])("shows %i checks in %s ms as %s", (count, milliseconds, text) => {
    const element = line();
    passport(element).passed(count, milliseconds);
    expect(element.textContent).toBe(text);
    expect(element.hidden).toBe(false);
  });

  it("marks a failure in the bad colour and clears the mark on a later pass", () => {
    const element = line();
    const full = passport(element, "Full: ");
    full.failed();
    expect(element.textContent).toBe("Full: failed");
    expect(element.classes.has("failed")).toBe(true);
    full.passed(3, 2500);
    expect(element.textContent).toBe("Full: 3 passed · 2.5 s");
    expect(element.classes.has("failed")).toBe(false);
  });

  it("opens the folded notes that hold the cause of a failure", () => {
    const details = {
      open: false,
      setAttribute: (name: string) => (details.open = name === "open"),
    };
    PassportSelfTest.reveal({ closest: () => details } as unknown as Element);
    expect(details.open).toBe(true);
    expect(() =>
      PassportSelfTest.reveal({ closest: () => null } as unknown as Element),
    ).not.toThrow();
  });
});
