import { afterEach, describe, expect, it, vi } from "vitest";
import { BrowserTurn } from "../src/browser-turn.js";

afterEach(() => vi.useRealTimers());

describe("the shared browser turn", () => {
  it("resolves while timers stand still, as they nearly do in a background tab (R68 Scanner/Viewer M-1)", async () => {
    vi.useFakeTimers();
    const turn = BrowserTurn.yield();
    // A timer turn would wait here until the timers moved on: in a hidden tab, up to a minute.
    expect(vi.getTimerCount()).toBe(0);
    await expect(turn).resolves.toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is a task, not a microtask: the work already queued runs before it resolves", async () => {
    let chained = 0;
    const queueNext = (): void => {
      chained += 1;
      if (chained < 50) queueMicrotask(queueNext);
    };
    queueMicrotask(queueNext);
    await BrowserTurn.yield();
    // A microtask turn would resolve within the chain; Cancel's message could not run before it.
    expect(chained).toBe(50);
  });
});
