// A Derive with a phrase that has no BIP39 seed: the page names the reason, through the library's
// own refusal of the phrase, and no worker derives; an edit that stops a run takes its progress line
// with it. Public BIP39 test words only.
import { afterEach, expect, it, vi } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import type { DerivationResult } from "@ckd/core/types.js";
import type { DerivationWorkerClient } from "../src/workers/derive-client.js";
import { settle, streamHarness, streamResult } from "./controller-harness.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  { name: "an empty", phrase: "", text: "Enter the BIP39 recovery phrase first." },
  { name: "a blank", phrase: "  \n ", text: "Enter the BIP39 recovery phrase first." },
  {
    name: "an eleven-word",
    phrase: "abandon ".repeat(11).trim(),
    text: "Enter exactly 12, 15, 18, 21, or 24 English BIP39 words.",
  },
  {
    name: "an unknown-word",
    phrase: `${"abandon ".repeat(11)}abandonx`,
    text: "One or more words are not in the BIP39 English list: the Seed Diagnostic shows which.",
  },
  {
    name: "a checksum-invalid",
    phrase: "abandon ".repeat(12).trim(),
    text: "The BIP39 checksum of this phrase is invalid: check its words and their order.",
  },
])(
  "names why $name phrase has no seed, not only that the derivation failed (R68 L-2)",
  async ({ phrase, text }) => {
    const { view, form, createWorker } = await streamHarness({ mnemonicToSeed });
    view.mnemonic.value = phrase;
    const derive = vi.fn();
    createWorker.mockReturnValue({ ready: async () => undefined, derive, terminate: vi.fn() });
    form.submit();
    await settle();
    expect(view.showError).toHaveBeenLastCalledWith(text);
    expect(view.showError).not.toHaveBeenCalledWith("Derivation failed.");
    expect(derive).not.toHaveBeenCalled();
  },
);

it("keeps deriving a valid phrase through the same seed (R68 L-2)", async () => {
  const { view, form, createWorker } = await streamHarness({ mnemonicToSeed });
  view.mnemonic.value = `${"abandon ".repeat(11)}about`;
  const derive = vi.fn(async () => {
    throw new Error("Synthetic stop after the seed");
  });
  createWorker.mockReturnValue({ ready: async () => undefined, derive, terminate: vi.fn() });
  form.submit();
  await vi.waitFor(() => expect(derive).toHaveBeenCalled());
  expect(view.showError).not.toHaveBeenCalledWith(expect.stringContaining("BIP39"));
});

it.each(["mnemonic", "passphrase"] as const)(
  "clears the progress line of a run that a %s edit stops, with no complete phrase (R69 L-1)",
  async (field) => {
    const { view, form, createWorker } = await streamHarness();
    // The main status line, as KeyDerivationView.showStatus and clearMessages keep it.
    let status: string | null = null;
    vi.mocked(view.showStatus).mockImplementation((message) => {
      status = message;
    });
    vi.mocked(view.clearMessages).mockImplementation(() => {
      status = null;
    });
    let finishLate!: (result: DerivationResult) => void;
    const late = new Promise<DerivationResult>((resolve) => {
      finishLate = resolve;
    });
    const derive = vi
      .fn<DerivationWorkerClient["derive"]>()
      .mockResolvedValueOnce(streamResult(0))
      .mockReturnValueOnce(late);
    createWorker.mockReturnValue({ ready: async () => undefined, derive, terminate: vi.fn() });
    form.submit();
    await vi.waitFor(() => expect(derive).toHaveBeenCalledTimes(2));
    expect(status).toBe("Derived 2 of 6 total results for BIP44.");
    view.mnemonic.value = "abandon ".repeat(11).trim();
    view[field].dispatchEvent(new Event("input"));
    expect(status).toBeNull();
    finishLate(streamResult(2));
    await vi.waitFor(() => expect(view.showDerivationIdle).toHaveBeenCalled());
    expect(status).toBeNull();
  },
);
