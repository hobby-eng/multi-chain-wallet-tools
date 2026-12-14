import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeTask } from "../src/ui/recovery-mhfe-task.js";
import { installPage } from "./fake-mhfe-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

function task(onEdit?: () => void, source?: string) {
  const element = installPage();
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  const status = element("#task-status");
  const cancel = element("#task-cancel");
  const owner = new MhfeTask({ jobs } as never, new MhfeEngine(), {
    status: status as never,
    cancel: cancel as never,
    name: "synthetic task",
    failure: "Synthetic failure.",
    // A tab's fields and the cleanup of its result, which their edits call.
    ...(onEdit === undefined ? {} : { inputs: element("#task-panel") as never, onEdit }),
    ...(source === undefined ? {} : { source }),
  });
  return { owner, status, jobs };
}

describe("MHFE tasks distinguish waiting from failure", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns a waiting message without reporting failure or holding the job", async () => {
    const t = task();
    const failed = vi.fn();
    const holds = vi.fn(async () => undefined);
    await t.owner.run(async () => ({ wait: "Choose a password repair." }), { failed, holds });
    expect(t.status.textContent).toBe("Choose a password repair.");
    expect(t.status.classList.contains("warning")).toBe(false);
    expect(failed).not.toHaveBeenCalled();
    expect(holds).not.toHaveBeenCalled();
    expect(t.jobs.runningJob).toBeNull();
  });

  it("reports a refused operation through the failure handler", async () => {
    const t = task();
    const cause = new Error("Synthetic refusal.");
    const failed = vi.fn();
    await t.owner.run(
      async () => {
        throw cause;
      },
      { failed },
    );
    expect(t.status.textContent).toBe("Synthetic refusal.");
    expect(t.status.classList.contains("warning")).toBe(true);
    expect(failed).toHaveBeenCalledExactlyOnceWith(cause);
    expect(t.jobs.runningJob).toBeNull();
  });

  it("keeps a successful session reserved until its owner releases it", async () => {
    const t = task();
    let release = (): void => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const holds = vi.fn(() => held);
    const running = t.owner.run(async () => undefined, { holds });
    await vi.waitFor(() => expect(holds).toHaveBeenCalledOnce());
    expect(t.jobs.runningJob).not.toBeNull();
    release();
    await running;
    expect(t.jobs.runningJob).toBeNull();
  });
});

describe("MHFE tasks on Clear", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stops a run that watches no fields, frees the job and keeps the status line empty", async () => {
    // As MHFE's Check: its task watches no fields, and its own check says why a run stopped.
    const t = task();
    const started = vi.fn();
    const shown = vi.fn();
    const said = vi.fn(() => {
      t.status.textContent = "The fields changed while the check ran.";
      return false;
    });
    let finish = (): void => {};
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let calls = 0;
    const running = t.owner.run(
      async (run) => {
        started();
        t.status.textContent = "Checking…";
        await gate;
        run.assertCurrent();
        shown();
      },
      { current: () => (calls++ === 0 ? true : said()) },
    );
    await vi.waitFor(() => expect(started).toHaveBeenCalledOnce());
    clearAll(document);
    expect(t.owner.cleared).toBe(true);
    expect(t.status.textContent).toBe("");
    finish();
    await running;
    expect(shown).not.toHaveBeenCalled();
    expect(said).not.toHaveBeenCalled();
    expect(t.status.textContent).toBe("");
    expect(t.jobs.runningJob).toBeNull();
  });

  it("says nothing when a later wipe changes the linked source of a cleared run", async () => {
    // As Encode on a phrase linked from Generate & Derive: the panel's unlink is wiped after the
    // task's Clear and changes the source while the cancelled run has not settled yet.
    const onEdit = vi.fn();
    const t = task(onEdit, "synthetic-source");
    const started = vi.fn();
    const shown = vi.fn();
    let finish = (): void => {};
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const running = t.owner.run(async (run) => {
      started();
      t.status.textContent = "Encrypting…";
      await gate;
      run.assertCurrent();
      shown();
    });
    await vi.waitFor(() => expect(started).toHaveBeenCalledOnce());
    clearAll(document);
    document.dispatchEvent(
      new CustomEvent("recovery-source-change", { detail: "synthetic-source" }),
    );
    expect(onEdit).toHaveBeenCalled();
    expect(t.status.textContent).toBe("");
    finish();
    await running;
    expect(shown).not.toHaveBeenCalled();
    expect(t.status.textContent).toBe("");
    expect(t.jobs.runningJob).toBeNull();
  });

  it("empties what a finished run said, and speaks again for the next run", async () => {
    const t = task();
    await t.owner.run(async () => {
      t.status.textContent = "Check complete in 1 s.";
    });
    clearAll(document);
    expect(t.status.textContent).toBe("");
    await t.owner.run(async () => ({ wait: "Choose a password repair." }));
    expect(t.owner.cleared).toBe(false);
    expect(t.status.textContent).toBe("Choose a password repair.");
  });
});

describe("MHFE task results on a failed self-test", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("retires the tab's result when a self-test fails (R67 L-1)", async () => {
    const onEdit = vi.fn();
    const t = task(onEdit);
    await t.owner.run(async () => {
      t.status.textContent = "Decrypted.";
    });
    expect(t.status.textContent).toBe("Decrypted.");
    t.jobs.failSelfTest();
    expect(onEdit).toHaveBeenCalledOnce();
    expect(t.status.textContent).toBe("");
  });

  it("drops the result of a run that ends after a self-test failed (R67 L-1)", async () => {
    const onEdit = vi.fn();
    const t = task(onEdit);
    const started = vi.fn();
    const shown = vi.fn();
    let finish = (): void => {};
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const running = t.owner.run(async (run) => {
      started();
      await gate;
      run.assertCurrent();
      shown();
    });
    await vi.waitFor(() => expect(started).toHaveBeenCalledOnce());
    t.jobs.failSelfTest();
    finish();
    await running;
    expect(shown).not.toHaveBeenCalled();
    expect(onEdit).toHaveBeenCalledOnce();
    expect(t.status.textContent).toBe(
      "A self-test failed while the operation ran. Its result was dropped.",
    );
    expect(t.jobs.runningJob).toBeNull();
  });
});
