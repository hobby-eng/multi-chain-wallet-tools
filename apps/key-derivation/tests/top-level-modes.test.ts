import { afterEach, describe, expect, it, vi } from "vitest";
import { installTopLevelModes } from "../src/ui/top-level-modes.js";

class TestClassList {
  readonly values = new Set<string>();
  toggle(name: string, force: boolean): void {
    if (force) this.values.add(name);
    else this.values.delete(name);
  }
}

class TestElement extends EventTarget {
  hidden: boolean;
  readonly dataset: Record<string, string | undefined> = {};
  readonly classList = new TestClassList();
  readonly attributes = new Map<string, string>();
  readonly style = { display: "" };

  constructor(hidden = false) {
    super();
    this.hidden = hidden;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  click(): void {
    this.dispatchEvent(new Event("click"));
  }

  /** Whether the page would draw it: neither its hidden state nor the mode's display hides it. */
  get shown(): boolean {
    return !this.hidden && this.style.display !== "none";
  }
}

/** The page's two modes over the derive form, the main results and the recovery workspace. */
function page(resultsHidden: boolean) {
  vi.stubGlobal("__CKD_HAS_RECOVERY__", true);
  const deriveTab = new TestElement();
  const recoveryTab = new TestElement();
  const form = new TestElement(false);
  const results = new TestElement(resultsHidden);
  const recovery = new TestElement(true);
  const body = new TestElement();
  vi.stubGlobal("document", {
    body,
    querySelector(selector: string) {
      if (selector === "#derive-generate-mode") return deriveTab;
      if (selector === "#recovery-backup-mode") return recoveryTab;
      return null;
    },
    querySelectorAll(selector: string) {
      if (selector === ".derive-only") return [form, results];
      if (selector === ".recovery-only") return [recovery];
      return [];
    },
  });
  return { modes: installTopLevelModes(), deriveTab, form, results, recovery, body };
}

describe("top-level Key Derivation modes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("restores the original Generate panels after Recovery is activated repeatedly", () => {
    const { modes, deriveTab, form, results, recovery, body } = page(true);
    modes.setMode("recovery");
    modes.setMode("recovery");
    expect([form.shown, results.shown, recovery.shown]).toEqual([false, false, true]);
    expect(body.dataset.walletMode).toBe("recovery");
    modes.setMode("derive");

    expect([form.hidden, form.style.display]).toEqual([false, ""]);
    expect([results.hidden, results.style.display]).toEqual([true, ""]);
    expect(recovery.hidden).toBe(true);
    expect(form.dataset.hiddenBeforeRecovery).toBeUndefined();
    expect(deriveTab.attributes.get("aria-selected")).toBe("true");
    expect(body.dataset.walletMode).toBe("derive");
  });

  it("keeps results that arrive in Recover & Back Up out of it, and shows them back in Generate & Derive (R68 M-1)", () => {
    const { modes, results, recovery } = page(true);
    modes.setMode("recovery");
    // The first batch of a derivation started before the switch: KeyDerivationView.showResults.
    results.hidden = false;
    expect([results.shown, recovery.shown]).toEqual([false, true]);
    modes.setMode("derive");
    expect([results.hidden, results.style.display, results.shown]).toEqual([false, "", true]);
    expect(recovery.shown).toBe(false);
  });

  it("leaves results cleared in Recover & Back Up hidden in Generate & Derive (R68 M-1)", () => {
    const { modes, results } = page(false);
    modes.setMode("recovery");
    // A self-test failure or another clear: KeyDerivationView.clearResults.
    results.hidden = true;
    modes.setMode("derive");
    expect([results.hidden, results.shown]).toEqual([true, false]);
  });
});
