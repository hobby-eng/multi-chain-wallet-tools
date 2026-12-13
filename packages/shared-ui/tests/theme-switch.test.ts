import { describe, expect, it } from "vitest";
import { systemTheme, THEMES, ThemeSwitch } from "../src/theme-switch.js";

/** An element of the fake page: what the switch reads and writes, and nothing else. */
class FakeElement {
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly dataset: Record<string, string | undefined> = {};
  readonly #listeners: (() => void)[] = [];
  className = "";
  textContent = "";
  type = "";

  constructor(readonly tagName: string) {}

  append(child: FakeElement): void {
    this.children.push(child);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  addEventListener(_type: "click", listener: () => void): void {
    this.#listeners.push(listener);
  }
  click(): void {
    for (const listener of this.#listeners) listener();
  }
}

/** A page with a top bar (or none), whose system prefers a light appearance or not; `change` flips it. */
function page(prefersLight: boolean, topBar = true) {
  const root = new FakeElement("html");
  const host = new FakeElement("div");
  const system = { matches: prefersLight, listeners: [] as (() => void)[] };
  const media = {
    get matches() {
      return system.matches;
    },
    addEventListener: (_type: "change", listener: () => void) => system.listeners.push(listener),
  };
  const document = {
    documentElement: root,
    defaultView: { matchMedia: () => media },
    querySelector: (selector: string) => (topBar && selector === ".topbar-actions" ? host : null),
    createElement: (tag: string) => new FakeElement(tag),
  };
  const change = (light: boolean) => {
    system.matches = light;
    for (const listener of system.listeners) listener();
  };
  // The fake carries only what ThemeSwitch touches; the cast feeds it as a Document on purpose.
  return { document: document as unknown as Document, root, host, change };
}

function pressed(host: FakeElement): string[] {
  const group = host.children[0];
  if (group === undefined) throw new Error("no switch");
  return group.children
    .filter((button) => button.attributes.get("aria-pressed") === "true")
    .map((button) => button.textContent);
}

describe("the theme switch of a tool page", () => {
  it("follows the system until someone chooses: Light when it prefers light, Default otherwise", () => {
    expect(systemTheme(true)).toBe("light");
    expect(systemTheme(false)).toBe("default");
    const { document, root, host, change } = page(false);
    const themes = new ThemeSwitch();
    themes.install(document);
    expect(root.dataset.theme).toBeUndefined();
    expect(themes.theme).toBe("default");
    expect(pressed(host)).toEqual(["Default"]);
    change(true);
    expect(themes.theme).toBe("light");
    expect(pressed(host)).toEqual(["Light"]);
  });

  it("is a labelled group of three real buttons, one pressed", () => {
    const { document, host } = page(true);
    new ThemeSwitch().install(document);
    const group = host.children[0];
    expect(group?.className).toBe("theme-switch");
    expect(group?.attributes.get("role")).toBe("group");
    expect(group?.attributes.get("aria-label")).toBe("Colour theme");
    expect(
      group?.children.map((button) => [button.tagName, button.type, button.textContent]),
    ).toEqual([
      ["button", "button", "Default"],
      ["button", "button", "Dark"],
      ["button", "button", "Light"],
    ]);
    expect(pressed(host)).toEqual(["Light"]);
  });

  it("sets data-theme on the root element, and a choice outlives a change of the system", () => {
    const { document, root, host, change } = page(true);
    const themes = new ThemeSwitch();
    themes.install(document);
    for (const [index, theme] of THEMES.entries()) {
      host.children[0]?.children[index]?.click();
      expect(root.dataset.theme).toBe(theme);
      expect(themes.theme).toBe(theme);
      expect(pressed(host)).toHaveLength(1);
    }
    themes.choose("dark");
    change(false);
    expect(themes.theme).toBe("dark");
    expect(pressed(host)).toEqual(["Dark"]);
  });

  it("tells the page's frames each choice", () => {
    const { document, host } = page(false);
    const heard: string[] = [];
    const themes = new ThemeSwitch();
    themes.install(document, (theme) => heard.push(theme));
    host.children[0]?.children[2]?.click();
    themes.choose("dark");
    expect(heard).toEqual(["light", "dark"]);
  });

  it("ignores a data-theme it does not know and refuses a page without a top bar", () => {
    const { document, root } = page(false);
    const themes = new ThemeSwitch();
    themes.install(document);
    root.dataset.theme = "sepia";
    expect(themes.theme).toBe("default");
    expect(() => new ThemeSwitch().choose("dark")).toThrow("not installed");
    expect(() => new ThemeSwitch().install(page(false, false).document)).toThrow(".topbar-actions");
  });
});
