// "QR code with the record hidden" under Encode's result: the record just made hidden behind a
// visible text the person chooses, as MnemoCode's qr-hide makes it, read back by MnemoCode, the
// PNG wiped when the result goes. Public test phrase and synthetic visible texts only.
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { HiddenQr, readHiddenQrRecord } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import { MnemoCodeHiddenRecord } from "../src/ui/recovery-mnemocode-hidden-record.js";
import { edit, settlePromises, type RecoveryTestElement } from "./fake-recovery-page.js";
import { RecoverySecretToggle } from "../src/ui/recovery-secret-toggle.js";

const PHRASE = `${"abandon ".repeat(11)}about`;

beforeAll(async () => {
  await loadMnemoCode();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The section on a synthetic page, with its Show toggle as the page installs it. */
function section() {
  const page = new PassiveQrPage();
  const root = page.add("mnemocode-hidden-section", "details");
  root.dataset.secretScope = "";
  for (const [id, tag] of [
    ["mnemocode-hidden-note", "p"],
    ["mnemocode-hidden-make", "button"],
    ["toggle-mnemocode-hidden-result", "button"],
    ["mnemocode-hidden-result", "div"],
  ] as const)
    page.add(id, tag, root);
  const decoy = page.add("mnemocode-hidden-decoy", "div", root);
  page.add("mnemocode-hidden-decoy-kind", "select", decoy).value = "text";
  page.add("mnemocode-hidden-decoy-fields", "div", decoy);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:public-qr-fixture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  const hidden = new MnemoCodeHiddenRecord();
  new RecoverySecretToggle(
    page.require("toggle-mnemocode-hidden-result") as unknown as HTMLButtonElement,
    "#mnemocode-hidden-result .share-secret",
    { reveal: "Show record", hide: "Hide record" },
  );
  return { page, hidden, root, result: page.require("mnemocode-hidden-result") };
}

it("keeps a record as the hidden record of a QR whose visible text MnemoCode reads back", () => {
  const record = encodeMnemoCode(PHRASE, "seedshift", "english", "23-09-2026", 3).record;
  using qr = new HiddenQr("Meeting at noon", record);
  expect(readHiddenQrRecord(qr.png)).toBe(record);
  qr.wipe();
  expect(qr.png.every((byte) => byte === 0)).toBe(true);
  expect(() => new HiddenQr("", record)).toThrow();
});

it("offers the QR of the record shown, saves its PNG once shown, and wipes it when the result goes", async () => {
  const { page, hidden, root, result } = section();
  // The browser's decoder of the PNG shown; its pixels are MnemoCode's (seedqr-hidden case).
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({ width: 290, height: 290, close: () => undefined }),
  );
  expect(root.hidden).toBe(true);
  const record = encodeMnemoCode(PHRASE, "direct", "unicode", undefined).record;
  hidden.offer(record, () => true);
  expect(root.hidden).toBe(false);
  edit(page.require("mnemocode-hidden-decoy-text-text"), "Meeting at noon");
  const pngs = vi.spyOn(HiddenQr.prototype, "png", "get");
  page.require("mnemocode-hidden-make").click();
  const card = result.querySelector("article");
  if (card === null) throw new Error("The hidden QR card is missing.");
  expect(card.querySelector(".decoy-text")?.textContent).toBe("Meeting at noon");
  expect(card.querySelector(".share-secret")?.textContent).toBe(record);
  const save = card.querySelector("button.secret-copy-action") as RecoveryTestElement;
  expect(save.disabled).toBe(true);
  // The PNG itself, blurred until Show record, with Save PNG under it.
  await settlePromises();
  const image = card.querySelector(".qr-image")!;
  const [canvas] = page.canvases;
  expect(image.classList.contains("concealed")).toBe(true);
  expect(canvas!.width).toBe(290);
  expect(card.children.indexOf(image)).toBeLessThan(card.children.indexOf(save.parentElement!));
  page.require("toggle-mnemocode-hidden-result").click();
  expect(image.classList.contains("concealed")).toBe(false);
  save.click();
  expect(page.downloads).toEqual(["text-qr.png"]);
  const png = pngs.mock.results[0]?.value as Uint8Array;
  expect(readHiddenQrRecord(png)).toBe(record);
  hidden.offer(undefined, () => false);
  expect(png.every((byte) => byte === 0)).toBe(true);
  expect([canvas!.width, canvas!.height]).toEqual([0, 0]);
  expect(result.children).toHaveLength(0);
  expect(root.hidden).toBe(true);
});

it("refuses an empty visible text, and makes nothing for a result no longer shown", () => {
  const { page, hidden, result } = section();
  const record = encodeMnemoCode(PHRASE, "direct", "unicode", undefined).record;
  hidden.offer(record, () => true);
  page.require("mnemocode-hidden-make").click();
  expect(result.querySelector("article")).toBeNull();
  expect(result.querySelector("p.warning-callout")?.textContent).toBe("Fill in the decoy's text.");
  hidden.offer(record, () => false);
  edit(page.require("mnemocode-hidden-decoy-text-text"), "Meeting at noon");
  page.require("mnemocode-hidden-make").click();
  expect(result.querySelector("article")).toBeNull();
});
