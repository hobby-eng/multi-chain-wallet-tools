import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CLEAR_SCOPE_ATTRIBUTE,
  WipeError,
  WipeRegistry,
  clearScopeOf,
  clearScopeRoots,
} from "../src/wipe-registry.js";
import { RecoveryTestPage } from "../../../apps/key-derivation/tests/fake-recovery-page.js";

/** A page of two tabs, each with one field, and a field outside both. */
function twoTabs() {
  const page = new RecoveryTestPage();
  const tab = (id: string, name: string) => {
    const root = page.add(id, "section");
    root.setAttribute(CLEAR_SCOPE_ATTRIBUTE, name);
    return page.add(`${id}-field`, "textarea", root);
  };
  const wipes = WipeRegistry.of(page as unknown as Document);
  return {
    page,
    wipes,
    first: tab("first", "First"),
    second: tab("second", "Second"),
    outside: page.add("outside", "textarea"),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("the wipes of a page", () => {
  it("keeps one registry per document", () => {
    const { page, wipes } = twoTabs();
    expect(WipeRegistry.of(page as unknown as Document)).toBe(wipes);
    expect(WipeRegistry.of(new RecoveryTestPage() as unknown as Document)).not.toBe(wipes);
  });

  it("runs a tab's wipes alone on its Clear, in the order they were registered", () => {
    const { wipes, first, second, outside, page } = twoTabs();
    const order: string[] = [];
    wipes.register(first, () => order.push("first, field"));
    wipes.register(second, () => order.push("second"));
    wipes.register(outside, () => order.push("outside"));
    wipes.register(page.require("first"), () => order.push("first, root"));
    wipes.register(page as unknown as Document, () => order.push("page"));
    wipes.wipeScope("First");
    expect(order).toEqual(["first, field", "first, root"]);
    order.length = 0;
    wipes.wipeScope("Second");
    expect(order).toEqual(["second"]);
    order.length = 0;
    wipes.wipeScope("No such tab");
    expect(order).toEqual([]);
  });

  it("runs every wipe on Clear all, those outside every tab included, in registration order", () => {
    const { wipes, first, second, outside, page } = twoTabs();
    const order: string[] = [];
    wipes.register(second, () => order.push("second"));
    wipes.register(page as unknown as Document, () => order.push("page"));
    wipes.register(first, () => order.push("first"));
    wipes.register(outside, () => order.push("outside"));
    wipes.wipeAll();
    expect(order).toEqual(["second", "page", "first", "outside"]);
  });

  it("keeps the tab a part had when it registered, after the part leaves the page", () => {
    const { wipes, first } = twoTabs();
    const wipe = vi.fn();
    wipes.register(first, wipe);
    first.remove();
    wipes.wipeScope("First");
    expect(wipe).toHaveBeenCalledOnce();
  });

  it("runs the other wipes when one fails, then throws every failure together", () => {
    const { wipes, first } = twoTabs();
    const before = vi.fn();
    const after = vi.fn();
    const fault = new Error("Synthetic wipe fault");
    const second = new Error("Second synthetic wipe fault");
    wipes.register(first, before);
    // Fault: a part's own cleanup throws, as a terminated worker's refusal can.
    wipes.register(first, () => {
      throw fault;
    });
    wipes.register(first, () => {
      throw second;
    });
    wipes.register(first, after);
    let thrown: unknown;
    try {
      wipes.wipeScope("First");
    } catch (cause) {
      thrown = cause;
    }
    expect(before).toHaveBeenCalledOnce();
    expect(after).toHaveBeenCalledOnce();
    expect(thrown).toBeInstanceOf(WipeError);
    expect(thrown).toMatchObject({ code: "ui.wipe.failed", errors: [fault, second] });
    expect(() => wipes.wipeAll()).toThrow(WipeError);
    expect(after).toHaveBeenCalledTimes(2);
  });

  it("leaves a part registered during a wipe for the next Clear", () => {
    const { wipes, first } = twoTabs();
    const later = vi.fn();
    wipes.register(first, () => wipes.register(first, later));
    wipes.wipeScope("First");
    expect(later).not.toHaveBeenCalled();
    wipes.wipeScope("First");
    expect(later).toHaveBeenCalledOnce();
  });

  it("names the tab of an element and finds the roots of one tab or of all", () => {
    const { page, first, outside } = twoTabs();
    const more = page.add("first-more", "section");
    more.setAttribute(CLEAR_SCOPE_ATTRIBUTE, "First");
    expect(clearScopeOf(first)).toBe("First");
    expect(clearScopeOf(outside)).toBeUndefined();
    // The synthetic page stands in for the document's own lookup.
    const document = page as unknown as ParentNode;
    expect(clearScopeRoots(document).map(({ id }) => id)).toEqual([
      "first",
      "second",
      "first-more",
    ]);
    expect(clearScopeRoots(document, "First").map(({ id }) => id)).toEqual(["first", "first-more"]);
  });

  it("puts a target that is no element, such as a window, under Clear all alone", () => {
    const { wipes, page } = twoTabs();
    const wipe = vi.fn();
    wipes.register(page.window, wipe);
    wipes.wipeScope("First");
    expect(wipe).not.toHaveBeenCalled();
    wipes.wipeAll();
    expect(wipe).toHaveBeenCalledOnce();
  });

  it("forgets the wipe of a part that ended, and only that one", () => {
    const { wipes, first } = twoTabs();
    const ended = vi.fn();
    const kept = vi.fn();
    const registration = wipes.register(first, ended);
    wipes.register(first, kept);
    registration[Symbol.dispose]();
    // A second disposal of the same part changes nothing.
    registration[Symbol.dispose]();
    wipes.wipeAll();
    expect(ended).not.toHaveBeenCalled();
    expect(kept).toHaveBeenCalledOnce();
  });
});
