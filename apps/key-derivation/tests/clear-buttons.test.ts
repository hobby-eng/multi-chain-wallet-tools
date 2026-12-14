import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEAR_SCOPE_ATTRIBUTE, WipeError, WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { ClearButtons } from "../src/ui/clear-buttons.js";
import { RecoveryTestPage, type RecoveryTestElement } from "./fake-recovery-page.js";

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

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the Clear buttons", () => {
  it("name their tab for assistive technology", () => {
    const view = page();
    expect(view.second.clear.getAttribute("aria-label")).toBe("Clear page: the Second tab");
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
