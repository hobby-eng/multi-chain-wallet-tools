// A Derive with a phrase that has no BIP39 seed: the page names the reason, through the library's
// own refusal of the phrase, and no worker derives. Public BIP39 test words only.
import { afterEach, expect, it, vi } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { settle, streamHarness } from "./controller-harness.js";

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
    text: "Enter exactly 12, 15, 18, 21, or 24 BIP39 English words.",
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
