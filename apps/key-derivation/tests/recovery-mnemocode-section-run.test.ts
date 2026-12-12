import { afterEach, describe, expect, it, vi } from "vitest";
import { clearWithPage, clearWithSource } from "../src/ui/recovery-mnemocode-section-run.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";

function pagePorts() {
  const clear = new EventTarget();
  const page = new EventTarget();
  // Only native event registration is replaced; the production cleanup function runs unchanged.
  vi.stubGlobal("document", {
    querySelector: (selector: string) => (selector === "#clear-all" ? clear : null),
  });
  vi.stubGlobal("window", page);
  return { clear, page };
}

describe("a section's explicit private input cleanup boundary", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("empties registered fields before the Clear callback", () => {
    const { clear } = pagePorts();
    // Native field ports: this boundary reads/writes only their value property.
    const text = { value: "public synthetic text" } as HTMLTextAreaElement;
    const password = { value: "public synthetic password" } as HTMLInputElement;
    const callback = vi.fn(() => {
      expect(text.value).toBe("");
      expect(password.value).toBe("");
    });
    clearWithPage(callback, [text, password]);
    expect(text.value).toBe("public synthetic text");
    clear.dispatchEvent(new Event("click"));
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("clears a selected-file field on page departure", () => {
    const { page } = pagePorts();
    // Native file-input port: assigning the empty string is its supported reset operation.
    const file = { value: "public-fixture.jpg" } as HTMLInputElement;
    const callback = vi.fn();
    clearWithPage(callback, [file]);
    page.dispatchEvent(new Event("pagehide"));
    expect(file.value).toBe("");
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("preserves ordinary edits until an explicit cleanup boundary", () => {
    const { clear, page } = pagePorts();
    // Native input port with a public value; no production owner is mocked.
    const text = { value: "public in-progress edit" } as HTMLInputElement;
    const callback = vi.fn();
    clearWithPage(callback, [text]);
    clear.dispatchEvent(new Event("input"));
    page.dispatchEvent(new Event("change"));
    expect(text.value).toBe("public in-progress edit");
    expect(callback).not.toHaveBeenCalled();
  });

  it("preserves callers that register only result cleanup", () => {
    const { clear, page } = pagePorts();
    const callback = vi.fn();
    clearWithPage(callback);
    clear.dispatchEvent(new Event("click"));
    page.dispatchEvent(new Event("pagehide"));
    expect(callback).toHaveBeenCalledTimes(2);
  });
});

describe("what a section shows from the MnemoCode panel's phrase", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes with a new linked phrase, Clear all, the page and readiness (R66 L-1)", () => {
    const clear = new EventTarget();
    const page = new EventTarget();
    // Native event ports only; the production owner and readiness gate run unchanged.
    const document = Object.assign(new EventTarget(), {
      querySelector: (selector: string) => (selector === "#clear-all" ? clear : null),
    });
    vi.stubGlobal("document", document);
    vi.stubGlobal("window", page);
    const jobs = new RecoveryJobGate();
    jobs.setReady(true);
    const callback = vi.fn();
    // Encode's record and Stitch's pattern are retired through this one owner.
    clearWithSource(jobs, callback);
    document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "seedqr" }));
    jobs.setReady(true);
    expect(callback).not.toHaveBeenCalled();
    document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "mnemocode" }));
    clear.dispatchEvent(new Event("click"));
    page.dispatchEvent(new Event("pagehide"));
    jobs.setReady(false);
    expect(callback).toHaveBeenCalledTimes(4);
  });
});
