import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FRAMED_PAGE_MESSAGE,
  isolatedFromParent,
  startsOnlyAtTopLevel,
} from "../src/top-level-guard.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * The global document of a page whose window is `top` itself, or a frame of another window, or
 * (null) a document without a window.
 */
function page(framed: boolean | null) {
  const body = { children: ["tool controls", "vault frame"] as unknown[] };
  const view: { top: unknown } = { top: undefined };
  view.top = framed === true ? {} : view;
  const document = {
    defaultView: framed === null ? null : view,
    body: Object.assign(body, {
      replaceChildren: (...children: unknown[]) => {
        body.children = children;
      },
    }),
    createElement: () => ({ id: "", textContent: "", setAttribute() {} }),
  };
  vi.stubGlobal("document", document);
  return { body };
}

describe("the top-level guard of a tool page", () => {
  it("lets the top document start its tool and leaves its body as it is", () => {
    const { body } = page(false);
    expect(startsOnlyAtTopLevel()).toBe(true);
    expect(body.children).toEqual(["tool controls", "vault frame"]);
  });

  it("keeps a framed page from starting and shows only the message", () => {
    const { body } = page(true);
    expect(startsOnlyAtTopLevel()).toBe(false);
    expect(body.children).toEqual([
      expect.objectContaining({ id: "framed-page-message", textContent: FRAMED_PAGE_MESSAGE }),
    ]);
  });

  it("keeps a document without a window from starting too", () => {
    const { body } = page(null);
    expect(startsOnlyAtTopLevel()).toBe(false);
    expect(body.children).toEqual([expect.objectContaining({ id: "framed-page-message" })]);
  });
});

describe("the isolation check of a page's own opaque frame", () => {
  it("lets a frame start whose parent's document the browser refuses to it", () => {
    const parent = {
      get document(): never {
        throw new DOMException(
          "Blocked a frame from accessing a cross-origin frame.",
          "SecurityError",
        );
      },
    };
    expect(isolatedFromParent({ parent })).toBe(true);
  });

  it("keeps a frame from starting that reads its parent's document: its sandbox was changed", () => {
    expect(isolatedFromParent({ parent: { document: { body: "the page" } } })).toBe(false);
  });

  it("keeps a document from starting that is opened on its own, its own parent", () => {
    interface OwnParent {
      readonly document: unknown;
      readonly parent: OwnParent;
    }
    const view: OwnParent = {
      document: { body: "the boundary" },
      get parent() {
        return view;
      },
    };
    expect(isolatedFromParent(view)).toBe(false);
  });
});
