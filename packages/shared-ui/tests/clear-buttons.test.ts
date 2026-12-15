import { afterEach, describe, expect, it, vi } from "vitest";
import { ClearButtons } from "../src/clear-buttons.js";
import { CLEAR_SCOPE_ATTRIBUTE, WipeError, WipeRegistry } from "../src/wipe-registry.js";
import {
  RecoveryTestPage,
  type RecoveryTestElement,
} from "../../../apps/key-derivation/tests/fake-recovery-page.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A page with Clear all, its status line, and two tabs of one field and one Clear each. */
function page() {
  const page = new RecoveryTestPage();
  // The synthetic fields are text fields; no list exists on this page.
  vi.stubGlobal("HTMLTextAreaElement", page.body.constructor);
  vi.stubGlobal("HTMLSelectElement", class {});
  const clearAll = page.add("clear-all", "button");
  const status = page.add("clear-status", "p");
  const tab = (id: string, name: string) => {
    const root = page.add(id, "section");
    root.setAttribute(CLEAR_SCOPE_ATTRIBUTE, name);
    root.setAttribute("role", "tabpanel");
    const clear = page.add(`${id}-clear`, "button", root);
    clear.dataset.clearTab = "";
    const field = page.add(`${id}-field`, "textarea", root);
    Object.assign(field, { defaultValue: "", validity: { badInput: false } });
    field.value = "abandon abandon abandon";
    return { root, clear, field };
  };
  const first = tab("first", "First");
  const second = tab("second", "Second");
  const listeners: EventListener[] = [];
  vi.spyOn(first.clear, "addEventListener").mockImplementation((type, listener) => {
    if (type === "click" && typeof listener === "function") listeners.push(listener);
  });
  ClearButtons.install(page as unknown as Document);
  const wipes = WipeRegistry.of(page as unknown as Document);
  return { page, clearAll, status, first, second, wipes, firstClick: listeners };
}

function inputIn(field: RecoveryTestElement): void {
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("the Clear buttons of a page with tabs", () => {
  it("name their tab for assistive technology", () => {
    const view = page();
    expect(view.second.clear.getAttribute("aria-label")).toBe("Clear tab: the Second tab");
  });

  it("put a tab's fields back before its parts are wiped, and leave the other tab alone", () => {
    const view = page();
    const seen: string[] = [];
    view.wipes.register(view.second.field, () =>
      seen.push(`part of Second: ${view.second.field.value}`),
    );
    view.wipes.register(view.first.field, () => seen.push("part of First"));
    view.second.clear.click();
    expect(view.second.field.value).toBe("");
    expect(view.first.field.value).toBe("abandon abandon abandon");
    expect(seen).toEqual(["part of Second: "]);
    expect(view.status.textContent).toBe("Cleared the Second tab.");
  });

  it("clear every tab and the parts outside them on Clear all", () => {
    const view = page();
    const outside = vi.fn();
    view.wipes.register(view.page as unknown as Document, outside);
    view.clearAll.click();
    expect([view.first.field.value, view.second.field.value]).toEqual(["", ""]);
    expect(outside).toHaveBeenCalledOnce();
    expect(view.status.textContent).toBe("Cleared every tab.");
  });

  it("say that part of the page stayed when a wipe fails, and pass the failure on", () => {
    const view = page();
    const after = vi.fn();
    // Fault: a part's own cleanup throws, as a terminated worker's refusal can.
    view.wipes.register(view.first.field, () => {
      throw new Error("Synthetic wipe fault");
    });
    view.wipes.register(view.first.field, after);
    const [click] = view.firstClick;
    expect(() => click!.call(view.first.clear, new Event("click"))).toThrow(WipeError);
    expect(after).toHaveBeenCalledOnce();
    expect(view.first.field.value).toBe("");
    expect(view.status.textContent).toBe(
      "Part of the page could not be cleared. Reload the page to clear it.",
    );
  });

  it("drop their report on the next edit and on another tab", () => {
    const view = page();
    view.second.clear.click();
    inputIn(view.first.field);
    expect(view.status.textContent).toBe("");
    view.clearAll.click();
    const tabButton = view.page.add("other-tab", "button");
    tabButton.setAttribute("role", "tab");
    tabButton.click();
    expect(view.status.textContent).toBe("");
  });
});

type Listener = (event: { target: unknown }) => void;

/** An element of the fake page: a role, a text and click listeners, and nothing else. */
class FakeElement {
  readonly #listeners: Listener[] = [];
  textContent = "";
  constructor(
    readonly page: FakePage,
    readonly role = "",
  ) {}
  addEventListener(_type: "click", listener: Listener): void {
    this.#listeners.push(listener);
  }
  closest(selector: string): FakeElement | null {
    return this.role !== "" && selector.includes(`[role="${this.role}"]`) ? this : null;
  }
  /** A click: the element's listeners, then the page's, as the event bubbles up. */
  click(): void {
    for (const listener of this.#listeners) listener({ target: this });
    this.page.dispatch("click", this);
  }
}

/**
 * A page without tabs, like the Viewer's and the Scanner's: one Clear all under `selector` and the
 * line that reports it. The cast feeds the fake as a Document on purpose: it carries only what
 * ClearButtons touches.
 */
class FakePage {
  readonly #listeners = new Map<string, Listener[]>();
  /** The page's listeners of the capture phase, which run before any handler of the target. */
  readonly #capturing = new Map<string, Listener[]>();
  readonly status = new FakeElement(this);
  readonly clearAll = new FakeElement(this);
  readonly radio = new FakeElement(this, "radio");
  constructor(readonly selector: string) {}
  querySelector(selector: string): FakeElement | null {
    if (selector === "#clear-status") return this.status;
    return selector === this.selector ? this.clearAll : null;
  }
  querySelectorAll(): FakeElement[] {
    return [];
  }
  addEventListener(type: string, listener: Listener, capture = false): void {
    const listeners = capture ? this.#capturing : this.#listeners;
    listeners.set(type, [...(listeners.get(type) ?? []), listener]);
  }
  /** An event that reaches the page: its capture listeners, then, as it bubbles, the others. */
  dispatch(type: string, target: unknown = this): void {
    for (const listener of this.#capturing.get(type) ?? []) listener({ target });
    for (const listener of this.#listeners.get(type) ?? []) listener({ target });
  }
  /**
   * A form's submit that a handler of the form stops, as the Viewer's external lookups do: only
   * the page's capture listeners hear it.
   */
  submitStoppedAtForm(): void {
    for (const listener of this.#capturing.get("submit") ?? []) listener({ target: this });
  }
  get document(): Document {
    return this as unknown as Document;
  }
}

function pageWithoutTabs(selector = "#clear-viewer") {
  vi.stubGlobal("Element", FakeElement);
  const fake = new FakePage(selector);
  const buttons = ClearButtons.install(fake.document, { clearAll: selector });
  return { page: fake, wipes: WipeRegistry.of(fake.document), buttons };
}

describe("the Clear all of a page without tabs", () => {
  it("runs every wipe of the page and says it cleared the page", () => {
    const { page: view, wipes } = pageWithoutTabs();
    const seen: string[] = [];
    wipes.register(view.document, () => seen.push("host"));
    wipes.register(view.document, () => seen.push("lookup"));
    view.clearAll.click();
    expect(seen).toEqual(["host", "lookup"]);
    expect(view.status.textContent).toBe("Cleared the page.");
  });

  it("refuses a page whose Clear all is not where the tool says", () => {
    vi.stubGlobal("Element", FakeElement);
    const view = new FakePage("#clear-recovery");
    expect(() => ClearButtons.install(view.document, { clearAll: "#clear-viewer" })).toThrow(
      "#clear-viewer",
    );
  });

  it("drops its report on the next edit, the next run, even one its form stops, and another choice", () => {
    const { page: view, buttons } = pageWithoutTabs("#clear-recovery");
    for (const next of [
      () => view.dispatch("input"),
      () => view.dispatch("submit"),
      () => view.radio.click(),
      () => view.submitStoppedAtForm(),
      // What the page's own events do not show: an edit inside a frame, a run started by a button.
      () => buttons.forget(),
    ]) {
      view.clearAll.click();
      expect(view.status.textContent).toBe("Cleared the page.");
      next();
      expect(view.status.textContent).toBe("");
    }
  });

  it("says that part of the page stayed when a wipe fails, after the others ran", () => {
    const { page: view, wipes } = pageWithoutTabs();
    const after = vi.fn();
    // Fault: a part's own cleanup throws, as an aborted lookup's may.
    wipes.register(view.document, () => {
      throw new Error("Synthetic wipe fault");
    });
    wipes.register(view.document, after);
    expect(() => view.clearAll.click()).toThrow(WipeError);
    expect(after).toHaveBeenCalledOnce();
    expect(view.status.textContent).toBe(
      "Part of the page could not be cleared. Reload the page to clear it.",
    );
  });
});
