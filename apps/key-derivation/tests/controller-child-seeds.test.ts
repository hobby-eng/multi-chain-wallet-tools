// The controller beside the Child seeds block: the block is no workspace of the derivation, so the
// main results derive on the form's submission and on a new phrase while the block derives on its
// own (Bip85Feature.scheduleRefresh). Synthetic results; no wallet data.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ControllerTestControl as TestControl } from "@ckd/test-support/controller-events.js";
import { streamHarness, streamResult, type ResultTestWorker } from "./controller-harness.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Key Derivation beside the Child seeds block", () => {
  it("derives the main results on the form's submission and on a new phrase, not the block", async () => {
    const childSeeds = {
      derive: vi.fn(async () => undefined),
      scheduleRefresh: vi.fn(),
      invalidate: vi.fn(),
      reset: vi.fn(),
      setEnabled: vi.fn(),
      setSecretsVisible: vi.fn(),
    };
    const { view, form, createWorker, dependencies } = await streamHarness({
      installBip85Feature: () => childSeeds,
    });
    const derive = vi.fn<ResultTestWorker["derive"]>(async (_adapter, input) =>
      streamResult(input.start),
    );
    createWorker.mockReturnValue({ ready: async () => undefined, derive, terminate: () => {} });
    view.mnemonic.value = `${"abandon ".repeat(11)}about`;
    form.submit();
    await vi.waitFor(() => expect(view.showDerivationIdle).toHaveBeenCalledWith(true));
    expect(derive).toHaveBeenCalled();
    expect(view.toggleResultSecrets.hidden).toBe(false);
    // The block derives through its own pause and admission (Bip85Feature.scheduleRefresh).
    vi.mocked(dependencies.generateMnemonic).mockReturnValue(
      "legal winner thank year wave sausage worth useful legal winner thank yellow",
    );
    const calls = derive.mock.calls.length;
    (view.generate12Button as unknown as TestControl).click();
    await vi.waitFor(() => expect(derive.mock.calls.length).toBeGreaterThan(calls));
    expect(childSeeds.scheduleRefresh).toHaveBeenCalledOnce();
    expect(childSeeds.derive).not.toHaveBeenCalled();
  });
});
