import { describe, expect, it, vi } from "vitest";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import type { MhfeClassReport } from "@ckd/verification/mhfe-checks.js";
import type { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { MhfePanelCheck } from "../src/ui/recovery-mhfe-self-check.js";
import { announceShownPanels, onPanelShown } from "../src/ui/recovery-panel-shown.js";
import { RecoveryTestPage, settlePromises } from "./fake-recovery-page.js";

const passed: MhfeClassReport[] = [];
const wrong = [
  { name: "Core", report: { passed: false, components: [] } },
] as unknown as MhfeClassReport[];

/** The MHFE panel as the only tab of the workspace, over checks that answer in `answers`' order. */
function setup(...answers: (() => Promise<readonly MhfeClassReport[]>)[]) {
  const page = new RecoveryTestPage();
  const panel = Object.assign(page.add("mhfe-panel", "section"), { inert: false });
  const status = page.add("mhfe-self-check-status", "p");
  const tab = page.add("mhfe-tab", "button");
  tab.setAttribute("aria-controls", "mhfe-panel");
  tab.setAttribute("aria-selected", "true");
  const startupChecks = vi.fn(async () => await (answers.shift() ?? (async () => passed))());
  const engine = { startupChecks, passed: vi.fn() };
  const check = new MhfePanelCheck(
    engine as unknown as MhfeEngine,
    panel as unknown as HTMLElement,
    status as unknown as HTMLElement,
  );
  onPanelShown(panel as unknown as HTMLElement, () => void check.ensure());
  const open = announceShownPanels([tab as unknown as HTMLButtonElement]);
  return { panel, status, tab, engine, open };
}

describe("MHFE's quick checks as the first and only recovery tab (AUD-044-UI002)", () => {
  it("start when the workspace opens, without a click, and run once", async () => {
    const { panel, status, tab, engine, open } = setup();
    expect(engine.startupChecks).not.toHaveBeenCalled();
    open();
    expect([panel.inert, status.textContent]).toEqual([
      true,
      "Checking MHFE before its fields open…",
    ]);
    await settlePromises();
    expect([panel.inert, status.hidden, engine.passed.mock.calls.length]).toEqual([false, true, 1]);
    open();
    tab.click();
    await settlePromises();
    expect(engine.startupChecks).toHaveBeenCalledTimes(1);
  });

  it("run again on the next opening after a worker that did not start, never after a wrong answer", async () => {
    const { panel, engine, open } = setup(
      async () => {
        throw new MhfeError("WORKER_FAILED", "The synthetic worker did not start.");
      },
      async () => wrong,
    );
    for (const calls of [1, 2, 2]) {
      open();
      await settlePromises();
      expect(engine.startupChecks).toHaveBeenCalledTimes(calls);
      expect(panel.inert).toBe(true);
    }
    expect(engine.passed).not.toHaveBeenCalled();
  });
});
