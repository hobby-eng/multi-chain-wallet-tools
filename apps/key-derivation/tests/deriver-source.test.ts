import { afterEach, expect, it, vi } from "vitest";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";
import { writeClipboard } from "@ckd/export/clipboard.js";
import { DeriverSource } from "../src/ui/deriver-source.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("retires the native source and references even when its visibility callback fails", () => {
  const { view } = new DeriverViewFixture();
  view.mnemonic.value = "synthetic public source fixture";
  view.passphrase.value = "synthetic public passphrase";
  const source = new DeriverSource(view, {
    writeClipboard,
    onVisibility: () => {
      throw new Error("Synthetic native visibility fault");
    },
  });
  const reference = source.reference();
  expect(() => source.wipe()).toThrow("Synthetic native visibility fault");
  expect(reference.read()).toBeNull();
  expect(source.revealed).toBe(false);
  expect(view.mnemonic.value).toBe("");
  expect(view.passphrase.value).toBe("");
});

it("keeps the selected address range and its path preview for a generated phrase (AUD-039-FUN002)", () => {
  const { view } = new DeriverViewFixture();
  view.controls.start.value = "7";
  view.controls.count.value = "3";
  // The preview the person sees for that range, which a new phrase does not change.
  const preview = "m/44'/0'/0'/0/7 to m/44'/0'/0'/0/9";
  view.controls.preview.textContent = preview;
  const source = new DeriverSource(view, { writeClipboard, onVisibility: () => undefined });
  const phrase = `${"abandon ".repeat(11)}about`;
  source.publish(phrase);
  expect(view.mnemonic.value).toBe(phrase);
  expect([view.controls.start.value, view.controls.count.value]).toEqual(["7", "3"]);
  expect(view.controls.preview.textContent).toBe(preview);
});
