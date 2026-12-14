import { afterEach, describe, expect, it, vi } from "vitest";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { clearWithPage, clearWithSource } from "../src/ui/recovery-mnemocode-section-run.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";

function pagePorts() {
  const document = new EventTarget();
  const page = new EventTarget();
  // Only native event registration is replaced; the production cleanup function runs unchanged.
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", page);
  return { document, page };
}

describe("a section's cleanup boundary", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("runs on Clear and on page departure, and not on an ordinary edit", () => {
    const { document, page } = pagePorts();
    const owner = new EventTarget();
    const callback = vi.fn();
    clearWithPage(owner, callback);
    owner.dispatchEvent(new Event("input"));
    page.dispatchEvent(new Event("change"));
    expect(callback).not.toHaveBeenCalled();
    clearAll(document);
    page.dispatchEvent(new Event("pagehide"));
    expect(callback).toHaveBeenCalledTimes(2);
  });
});

describe("what a section shows from the MnemoCode panel's phrase", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes with a new linked phrase, Clear, the page and readiness (R66 L-1)", () => {
    const { document, page } = pagePorts();
    const jobs = new RecoveryJobGate();
    jobs.setReady(true);
    const callback = vi.fn();
    // Encode's record and Stitch's pattern are retired through this one owner.
    clearWithSource(jobs, new EventTarget(), callback);
    document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "seedqr" }));
    jobs.setReady(true);
    expect(callback).not.toHaveBeenCalled();
    document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "mnemocode" }));
    clearAll(document);
    page.dispatchEvent(new Event("pagehide"));
    jobs.setReady(false);
    expect(callback).toHaveBeenCalledTimes(4);
  });
});
