import { afterEach, expect, it, vi } from "vitest";
import { failedCheck } from "@ckd/ui/passport-self-test.js";
import { RANDOMNESS_CHECK, runStartupSelfTests } from "../src/ui/startup-self-test.js";

afterEach(() => vi.unstubAllGlobals());

it("names a failed randomness check as its pass names it", async () => {
  // A source that returns only zeros fails the health check before the worker starts.
  vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(0) });
  const createWorker = vi.fn();
  const failure = await runStartupSelfTests({
    runBip39SelfTest: vi.fn(),
    runRecoveryBackupSelfTest: vi.fn(),
    createWorker,
  }).catch((cause: unknown) => cause);
  expect(failedCheck(failure)).toBe(RANDOMNESS_CHECK);
  expect(createWorker).not.toHaveBeenCalled();
});
