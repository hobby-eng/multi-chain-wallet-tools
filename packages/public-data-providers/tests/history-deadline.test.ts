import { afterEach, describe, expect, it, vi } from "vitest";
import { withinDeadline } from "../src/http.js";

afterEach(() => vi.useRealTimers());

/** A read that waits until its signal aborts and then fails as the readers do, as a cancellation. */
const waitForAbort = (signal: AbortSignal): Promise<never> =>
  new Promise((_resolve, reject) =>
    signal.addEventListener(
      "abort",
      () => reject(new Error("Recovery network operation cancelled.")),
      {
        once: true,
      },
    ),
  );

describe("an address history under its total deadline", () => {
  it("fails as a timeout, not as the person's Cancel, when the deadline passes", async () => {
    vi.useFakeTimers();
    const read = withinDeadline("Bitcoin address history", 60, undefined, waitForAbort);
    const failed = expect(read).rejects.toThrow(
      "Bitcoin address history did not finish within 60 seconds.",
    );
    await vi.advanceTimersByTimeAsync(60_000);
    await failed;
  });

  it("keeps the cancellation when the person cancels first", async () => {
    const controller = new AbortController();
    const read = withinDeadline("Bitcoin address history", 60, controller.signal, waitForAbort);
    controller.abort();
    await expect(read).rejects.toThrow("Recovery network operation cancelled.");
  });
});
