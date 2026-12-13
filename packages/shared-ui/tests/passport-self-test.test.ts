import { describe, expect, it } from "vitest";
import {
  PassportSelfTest,
  SelfTestFailureLine,
  durationText,
  failedCheck,
} from "../src/passport-self-test.js";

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
    full.failed(["BIP38"]);
    expect(element.textContent).toBe("Full: failed");
    expect(element.classes.has("failed")).toBe(true);
    full.passed(3, 2500);
    expect(element.textContent).toBe("Full: 3 passed · 2.5 s");
    expect(element.classes.has("failed")).toBe(false);
  });

  it("names the checks of a failed startup line, and says only failed on a labelled one", () => {
    const element = line();
    passport(element).failed(["Solana Ledger · m/44'/501'/i'", "BIP39"]);
    expect(element.textContent).toBe("Failed: Solana Ledger · m/44'/501'/i'; BIP39");
    passport(element, "Full: ").notRun();
    expect(element.textContent).toBe("Full: not run");
    expect(element.classes.size).toBe(0);
  });

  it("collects every failed check on the failure line, each once", () => {
    const element = line();
    const failures = new SelfTestFailureLine(element as unknown as HTMLElement);
    expect(
      failures.add(new Error("Cryptographic self-test failed: Solana Ledger · m/44'/501'/i'.")),
    ).toBe("Solana Ledger · m/44'/501'/i'");
    failures.add(new Error("Recovery self-test failed: SSKR."));
    failures.add(new Error("Recovery self-test failed: SSKR."));
    expect(element.textContent).toBe("Failed: Solana Ledger · m/44'/501'/i'; SSKR");
    expect(element.hidden).toBe(false);
    expect(element.classes.has("failed")).toBe(true);
  });
});

describe("the name of a failed check", () => {
  it.each([
    ["Cryptographic self-test failed: randomness health check.", "randomness health check"],
    ["Self-test failed: BIP-322 simple signature.", "BIP-322 simple signature"],
    [
      "The derivation worker is no longer available.",
      "The derivation worker is no longer available",
    ],
    ["A self-test returned an unsuccessful report.", "A self-test returned an unsuccessful report"],
  ])("of %s is %s", (message, check) => {
    expect(failedCheck(new Error(message))).toBe(check);
    expect(failedCheck(message)).toBe(check);
  });

  it("formats a duration under a second in ms and from a second on in s", () => {
    expect(durationText(450.4)).toBe("450 ms");
    expect(durationText(9049)).toBe("9.0 s");
  });
});
