import { afterEach, expect, it } from "vitest";
import { shownRepair, shownSplit } from "../src/ui/recovery-mnemocode-share-store.js";

afterEach(() => {
  shownSplit.shares = undefined;
});

it("ends the retained share-set lifetime through disposal without changing its temporary text views", () => {
  const records = ["\uFEFFsynthetic share\r\n\ud800"];
  shownSplit.shares = { records, form: "words", masked: false };
  records[0] = "synthetic changed caller array";
  expect(shownSplit.shares?.records).toEqual(["\uFEFFsynthetic share\r\n\ud800"]);
  shownRepair.wipe();
  expect(shownSplit.shares).toBeDefined();
  const view = shownSplit.shares;
  expect(shownSplit.shares).toBe(view);
  const dispose: unknown = Reflect.get(shownSplit, Symbol.dispose);
  expect(typeof dispose).toBe("function");
  if (typeof dispose !== "function") throw new Error("The share set must own its lifetime.");
  Reflect.apply(dispose, shownSplit, []);
  expect(shownSplit.shares).toBeUndefined();
  expect(() => {
    Reflect.get(view ?? {}, "records");
  }).toThrow(expect.objectContaining({ code: "core.secret-value.wiped" }));
});
