import { describe, expect, it } from "vitest";
import { installArrowKeys, isTabKey, markRadio, tabIndexAfter } from "../src/tabs.js";

// The keys of a tab list (WAI-ARIA tabs pattern), the one rule every tool's tabs follow.

describe("the keys of a tab list", () => {
  it("moves to the neighbour, wrapping round, and to the ends", () => {
    expect(tabIndexAfter("ArrowRight", 0, 3)).toBe(1);
    expect(tabIndexAfter("ArrowRight", 2, 3)).toBe(0);
    expect(tabIndexAfter("ArrowLeft", 0, 3)).toBe(2);
    expect(tabIndexAfter("Home", 2, 3)).toBe(0);
    expect(tabIndexAfter("End", 0, 3)).toBe(2);
  });

  it("ignores other keys and an empty list", () => {
    expect(isTabKey("Enter")).toBe(false);
    expect(tabIndexAfter("Enter", 0, 3)).toBeUndefined();
    expect(tabIndexAfter("ArrowRight", 0, 0)).toBeUndefined();
  });
});

/** An item of a fake tab list: what the keys read and write, and nothing else. */
class FakeItem {
  readonly attributes = new Map<string, string>();
  readonly classes = new Set<string>();
  readonly classList = {
    toggle: (name: string, on: boolean): void => {
      if (on) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  hidden = false;
  tabIndex = 0;
  clicks = 0;
  focused = false;
  #keydown: ((event: { key: string; preventDefault(): void }) => void) | undefined;

  constructor(disabled = false) {
    if (disabled) this.attributes.set("disabled", "");
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  addEventListener(
    _type: "keydown",
    listener: (event: { key: string; preventDefault(): void }) => void,
  ): void {
    this.#keydown = listener;
  }
  click(): void {
    this.clicks += 1;
  }
  focus(): void {
    this.focused = true;
  }
  press(key: string): boolean {
    let prevented = false;
    this.#keydown?.({ key, preventDefault: () => (prevented = true) });
    return prevented;
  }
}

/** The fake items as the elements the helpers take: they read and write only what FakeItem has. */
function asElements(items: readonly FakeItem[]): HTMLElement[] {
  return items as unknown as HTMLElement[];
}

describe("the arrow keys of a tab list or a radio group", () => {
  it("click and focus the neighbour, skipping hidden and disabled items", () => {
    const items = [new FakeItem(), new FakeItem(true), new FakeItem(), new FakeItem()];
    const [first, , third, fourth] = items;
    if (first === undefined || third === undefined || fourth === undefined)
      throw new Error("items");
    fourth.hidden = true;
    installArrowKeys(asElements(items));
    expect(first.press("ArrowRight")).toBe(true);
    expect(third.clicks).toBe(1);
    expect(third.focused).toBe(true);
    third.press("ArrowRight");
    expect(first.clicks).toBe(1);
    first.press("End");
    expect(third.clicks).toBe(2);
  });

  it("move between radios with Up and Down too, but not between tabs", () => {
    const radios = [new FakeItem(), new FakeItem()];
    for (const radio of radios) radio.setAttribute("role", "radio");
    installArrowKeys(asElements(radios));
    expect(radios[0]?.press("ArrowDown")).toBe(true);
    expect(radios[1]?.clicks).toBe(1);
    const tabs = [new FakeItem(), new FakeItem()];
    installArrowKeys(asElements(tabs));
    expect(tabs[0]?.press("ArrowDown")).toBe(false);
  });

  it("leave other keys to the page", () => {
    const items = [new FakeItem(), new FakeItem()];
    installArrowKeys(asElements(items));
    expect(items[0]?.press("Enter")).toBe(false);
    expect(items[1]?.clicks).toBe(0);
  });
});

describe("a radio group choice", () => {
  it("is checked, active and the only one Tab reaches", () => {
    const on = new FakeItem();
    const off = new FakeItem();
    const [onElement, offElement] = asElements([on, off]);
    if (onElement === undefined || offElement === undefined) throw new Error("items");
    markRadio(onElement, true);
    markRadio(offElement, false);
    expect(on.attributes.get("aria-checked")).toBe("true");
    expect(on.classes.has("active")).toBe(true);
    expect(on.tabIndex).toBe(0);
    expect(off.attributes.get("aria-checked")).toBe("false");
    expect(off.classes.has("active")).toBe(false);
    expect(off.tabIndex).toBe(-1);
  });
});
