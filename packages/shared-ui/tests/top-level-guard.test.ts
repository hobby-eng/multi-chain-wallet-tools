import { describe, expect, it } from "vitest";
import { isolatedFromParent } from "../src/top-level-guard.js";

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
