import { describe, expect, it } from "vitest";
import { DropdownMenus } from "../src/dropdown-menus.js";

/** A node of the fake page: a menu holds its summary and items, and knows what it contains. */
class FakeNode {
  readonly children: FakeNode[] = [];
  focused = false;
  open = false;

  constructor(readonly tag: string) {}

  add(child: FakeNode): FakeNode {
    this.children.push(child);
    return child;
  }
  contains(node: FakeNode): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  querySelector(selector: string): FakeNode | null {
    return this.children.find((child) => child.tag === selector) ?? null;
  }
  focus(): void {
    this.focused = true;
  }
}

/** A page with two menus and a spot outside both; `fire` sends an event to the installed listeners. */
function page() {
  const listeners = new Map<string, ((event: object) => void)[]>();
  const menus: [FakeNode, FakeNode] = [new FakeNode("details"), new FakeNode("details")];
  const summaries: [FakeNode, FakeNode] = [
    menus[0].add(new FakeNode("summary")),
    menus[1].add(new FakeNode("summary")),
  ];
  const items: [FakeNode, FakeNode] = [
    menus[0].add(new FakeNode("button")),
    menus[1].add(new FakeNode("button")),
  ];
  const outside = new FakeNode("main");
  const document = {
    addEventListener(type: string, listener: (event: object) => void): void {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    querySelectorAll(selector: string): FakeNode[] {
      expect(selector).toBe(".recovery-source-menu[open]");
      return menus.filter((menu) => menu.open);
    },
  };
  new DropdownMenus().install(document as unknown as Document);
  const fire = (type: string, event: object): void => {
    for (const listener of listeners.get(type) ?? []) listener(event);
  };
  return { menus, summaries, items, outside, fire };
}

describe("DropdownMenus", () => {
  it("closes an open menu when the pointer goes down outside it", () => {
    const { menus, outside, fire } = page();
    menus[0].open = true;
    fire("pointerdown", { target: outside });
    expect(menus[0].open).toBe(false);
  });

  it("keeps a menu open when the pointer goes down on its own items", () => {
    const { menus, items, fire } = page();
    menus[0].open = true;
    fire("pointerdown", { target: items[0] });
    expect(menus[0].open).toBe(true);
  });

  it("closes the other menu when the pointer goes down inside one", () => {
    const { menus, items, fire } = page();
    menus[0].open = true;
    menus[1].open = true;
    fire("pointerdown", { target: items[1] });
    expect(menus.map((menu) => menu.open)).toEqual([false, true]);
  });

  it("closes a menu when the keyboard focus moves outside it", () => {
    const { menus, outside, items, fire } = page();
    menus[0].open = true;
    fire("focusin", { target: items[0] });
    expect(menus[0].open).toBe(true);
    fire("focusin", { target: outside });
    expect(menus[0].open).toBe(false);
  });

  it("closes on Escape and returns the focus to the menu's summary", () => {
    const { menus, summaries, fire } = page();
    menus[1].open = true;
    fire("keydown", { key: "Escape" });
    expect(menus[1].open).toBe(false);
    expect(summaries[1].focused).toBe(true);
    expect(summaries[0].focused).toBe(false);
  });

  it("leaves an Escape that another handler took", () => {
    const { menus, summaries, fire } = page();
    menus[0].open = true;
    fire("keydown", { key: "Escape", defaultPrevented: true });
    expect(menus[0].open).toBe(true);
    expect(summaries[0].focused).toBe(false);
  });

  it("ignores other keys", () => {
    const { menus, fire } = page();
    menus[0].open = true;
    fire("keydown", { key: "Enter" });
    expect(menus[0].open).toBe(true);
  });
});
