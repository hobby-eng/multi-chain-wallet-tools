import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FullSelfTestControl,
  FullSelfTestParts,
  type HeavyJobs,
  type SelfTestPart,
} from "../src/full-self-test-control.js";
import { SELF_TEST_TEXT } from "../src/passport-self-test.js";
import { resultRows, settle, stubFullSelfTestPage } from "@ckd/test-support/full-self-test-page.js";

/** A part whose run waits until the test lets it pass, or makes it fail. */
function heldPart(names: readonly string[]) {
  let pass!: () => void;
  let fail!: (cause: Error) => void;
  const part = vi.fn(
    () =>
      new Promise<readonly { name: string }[]>((resolve, reject) => {
        pass = () => resolve(names.map((name) => ({ name })));
        fail = reject;
      }),
  );
  return { part, pass: () => pass(), fail: (cause: Error) => fail(cause) };
}

function install(parts: FullSelfTestParts, prefix = "viewer-", jobs?: HeavyJobs) {
  const page = stubFullSelfTestPage(prefix);
  const control = FullSelfTestControl.install(document, prefix, parts, jobs);
  return { page, control };
}

describe("the full self-test of a release passport", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays closed until the startup checks have passed", async () => {
    const parts = new FullSelfTestParts();
    const part = vi.fn(async () => [{ name: "BIP39" }]);
    parts.add(part);
    const { page, control } = install(parts);
    expect(page.button.disabled).toBe(true);
    expect(page.summary.textContent).toBe("Full: not run");
    page.button.click();
    await settle();
    expect(part).not.toHaveBeenCalled();
    control.enabled = true;
    expect(page.button.disabled).toBe(false);
  });

  it("shows a running job, then every row that passed with its count and time", async () => {
    const parts = new FullSelfTestParts();
    const first = heldPart(["Blob Worker execution", "Public-input guard"]);
    parts.add(first.part);
    parts.add(async () => [{ name: "Orchard ZIP-32 vector", milliseconds: 3 }]);
    parts.note(SELF_TEST_TEXT.startupChecksOnly);
    const { page, control } = install(parts);
    const changes: boolean[] = [];
    control.onRunningChange(() => changes.push(control.running));
    control.enabled = true;

    page.button.click();
    await settle();
    expect(control.running).toBe(true);
    expect(page.button.disabled).toBe(true);
    expect(page.status.textContent).toBe("Running the full self-test…");
    expect(page.summary.textContent).toBe("Full: running…");
    expect(page.results.hidden).toBe(true);

    first.pass();
    await settle();
    expect(changes).toEqual([true, false]);
    expect(page.button.disabled).toBe(false);
    expect(page.status.textContent).toBe("Every check passed: 3 checks in 0 ms");
    expect(page.summary.textContent).toBe("Full: 3 passed · 0 ms");
    expect(page.resultsTitle.textContent).toBe("Full self-test results (3)");
    expect(page.results.hidden).toBe(false);
    // A pass leaves the results folded.
    expect(page.results.attributes.has("open")).toBe(false);
    expect(resultRows(page.result)).toEqual([
      ["✓ Blob Worker execution", "", ""],
      ["✓ Public-input guard", "", ""],
      ["✓ Orchard ZIP-32 vector", "", "3 ms"],
    ]);
    // The note says that the run repeated the startup checks.
    expect(page.result.children[1]).toMatchObject({
      textContent: SELF_TEST_TEXT.startupChecksOnly,
    });
  });

  it("stops at a failed check, keeps the rows above it, and opens the results on it", async () => {
    const parts = new FullSelfTestParts();
    parts.add(async () => [{ name: "BIP39" }]);
    parts.add(() => Promise.reject(new Error("Cryptographic self-test failed: Orchard ZIP-32.")));
    const later = vi.fn(async () => [{ name: "Never run" }]);
    parts.add(later);
    const { page, control } = install(parts, "recovery-");
    const failures: unknown[] = [];
    control.onFailure((cause) => failures.push(cause));
    control.enabled = true;

    page.button.click();
    await settle();
    expect(later).not.toHaveBeenCalled();
    expect(page.status.textContent).toBe("Failed: Orchard ZIP-32");
    expect(page.status.classes.has("warning")).toBe(true);
    expect(page.summary.textContent).toBe("Full: failed");
    expect(page.resultsTitle.textContent).toBe("Full self-test results (1 passed, 1 failed)");
    expect(page.results.attributes.has("open")).toBe(true);
    expect(resultRows(page.result)).toEqual([
      ["✓ BIP39", ""],
      ["✗ Orchard ZIP-32", ""],
    ]);
    expect(failures).toEqual([new Error("Cryptographic self-test failed: Orchard ZIP-32.")]);
    expect(control.running).toBe(false);
  });

  it("clears the last result when it runs again, and runs once for a double click", async () => {
    const parts = new FullSelfTestParts();
    const part = vi.fn<SelfTestPart>(async () => [{ name: "BIP39" }]);
    parts.add(part);
    const { page, control } = install(parts, "psbt-");
    control.enabled = true;
    page.button.click();
    page.button.click();
    await settle();
    expect(part).toHaveBeenCalledOnce();
    expect(page.summary.textContent).toBe("Full: 1 passed · 0 ms");

    const held = heldPart(["BIP39", "BIP32"]);
    part.mockImplementationOnce(held.part);
    page.button.click();
    await settle();
    // The second run starts with no result of the first.
    expect(page.results.hidden).toBe(true);
    expect(page.result.children).toEqual([]);
    expect(page.summary.textContent).toBe("Full: running…");
    expect(page.summary.classes.has("passed")).toBe(false);
    held.pass();
    await settle();
    expect(page.status.textContent).toBe("Every check passed: 2 checks in 0 ms");
    expect(resultRows(page.result)).toEqual([
      ["✓ BIP39", ""],
      ["✓ BIP32", ""],
    ]);
  });

  it("waits for another heavy job and names it", async () => {
    let otherJob: string | null = "The MHFE self-test";
    const listeners: (() => void)[] = [];
    const jobs: HeavyJobs = {
      get runningJob() {
        return otherJob;
      },
      runHeavy: (_name, job) => job(),
      onChange: (listener) => void listeners.push(listener),
    };
    const parts = new FullSelfTestParts();
    const part = vi.fn(async () => [{ name: "BIP39" }]);
    parts.add(part);
    const { page, control } = install(parts, "", jobs);
    control.enabled = true;
    expect(page.button.disabled).toBe(true);
    otherJob = null;
    for (const listener of listeners) listener();
    expect(page.button.disabled).toBe(false);
    otherJob = "The MHFE self-test";
    page.button.click();
    await settle();
    expect(part).not.toHaveBeenCalled();
    expect(page.status.textContent).toBe(
      "The MHFE self-test is running. Run the full self-test when it ends.",
    );
  });
});
