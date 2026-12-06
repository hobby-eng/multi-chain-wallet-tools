import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { zip } from "../src/workbook-zip.js";

/** fflate's `zip` of `files`, as write-excel-file calls it: a promise of the archive. */
const zipped = (files: Record<string, Uint8Array>): Promise<Uint8Array> =>
  new Promise((resolve, reject) =>
    zip(files, (error, archive) => (error === null ? resolve(archive) : reject(error))),
  );

describe("the zip that write-excel-file's workbooks are built with", () => {
  it("answers after the current turn with the archive of every file, a large one included", async () => {
    // Over fflate's 160,000 bytes, where its async zip would start a worker.
    const large = new TextEncoder().encode("synthetic public row\n".repeat(10_000));
    const files = { "xl/a.xml": large, "b.txt": new TextEncoder().encode("public") };
    // The callback itself is not called inside the call.
    let called = false;
    zip(files, () => (called = true));
    expect(called).toBe(false);
    const entries = unzipSync(await zipped(files));
    expect(entries["xl/a.xml"]).toEqual(large);
    expect(strFromU8(entries["b.txt"]!)).toBe("public");
  });

  it("passes zipSync's error to the callback, and drops an answer once cancelled", async () => {
    await expect(zipped({ ["a".repeat(65536)]: Uint8Array.of(1) })).rejects.toThrow(
      "filename too long",
    );
    let calls = 0;
    const cancel = zip({ "public.txt": Uint8Array.of(1) }, () => (calls += 1));
    cancel();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toBe(0);
  });

  it("fails at once when called without a callback, as fflate's own zip does", () => {
    // fflate's three-argument form (data, options, callback) puts its options where this one
    // takes the callback.
    const call = zip as unknown as (data: object, options: object, callback: () => void) => void;
    expect(() => call({ "public.txt": Uint8Array.of(1) }, {}, () => {})).toThrow(TypeError);
  });
});
