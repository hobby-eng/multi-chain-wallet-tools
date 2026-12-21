// Encode's QR choice (stage 5) and the result's QR code block: the QR code of the codes written
// down, or of each share, made by the pipeline's "qr" extra, concealed until Show, saved as PNG
// only while shown, and wiped with its image when the backup goes. Public test phrase and
// synthetic visible texts only.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { NOTES } from "@ckd/recovery-backup/decoy-sample-data.js";
import { readHiddenQrRecord } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import { edit, settlePromises, type RecoveryTestElement } from "./fake-recovery-page.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
/** The public phrase's codes in #RRGGBB colors, Direct, as a backup step writes them down. */
const codes = (): string => encodeMnemoCode(PHRASE, "direct", "colors", undefined).payload;

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();
beforeEach(() => {
  // A fresh owner for each page, which is installed once per page, with its own MnemoCode.
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Stage 5's QR choice and the result's QR code block on a synthetic page, with the owner. */
async function setup(made: "ordinary" | "hidden") {
  const page = new PassiveQrPage();
  page.add("mnemocode-encode-format", "select").value = "colors";
  const field = page.add("mnemocode-encode-qr-field", "div");
  page.add("mnemocode-encode-qr", "select", field).value = made;
  const decoy = page.add("mnemocode-encode-qr-decoy", "div", field);
  page.add("mnemocode-encode-qr-decoy-kind", "select", decoy).value = "text";
  page.add("mnemocode-encode-qr-decoy-generate", "button", decoy);
  page.add("mnemocode-encode-qr-decoy-fields", "div", decoy);
  const block = page.add("mnemocode-qr-output", "section");
  block.dataset.secretScope = "";
  page.add("toggle-mnemocode-qr", "button", block);
  page.add("mnemocode-qr-save", "button", block);
  page.add("mnemocode-qr-images", "div", block);
  // What each Save hands the browser, read back as the file saved.
  const blobs: Blob[] = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return "blob:public-qr-fixture";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  // The browser's decoder of the PNG shown; its pixels are MnemoCode's.
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({ width: 290, height: 290, close: () => undefined }),
  );
  await (await import("@ckd/recovery-backup/mnemocode-module.js")).loadMnemoCode();
  const { MnemoCodeEncodeQr } = await import("../src/ui/recovery-mnemocode-encode-qr.js");
  const steps = await import("../src/ui/recovery-mnemocode-backup-steps.js");
  const { MnemoCodeBackupPlan } = await import("../src/ui/recovery-mnemocode-backup-plan.js");
  MnemoCodeEncodeQr.install();
  const plan = (split: boolean) =>
    new MnemoCodeBackupPlan({
      mode: "direct",
      form: "colors",
      split: split ? { threshold: 2, count: 3 } : undefined,
      shareForm: "words",
      repair: undefined,
      words: 12,
    });
  /** Runs the "qr" extra after a backup step that wrote `copies` down. */
  const run = async (copies: readonly { label: string; text: string; fileName: string }[]) => {
    const split = copies.length > 1;
    const files = new steps.BackupFiles();
    files.written = copies;
    const [qr] = steps.backupSteps.extras(plan(split)).filter((step) => step.name === "qr");
    if (qr === undefined) throw new Error("The QR extra does not apply.");
    await qr.run(plan(split), files);
    return files;
  };
  const save = page.require("mnemocode-qr-save");
  return {
    page,
    block,
    save,
    blobs,
    run,
    forget: () => steps.backupSteps.forget(),
    MnemoCodeEncodeQr,
  };
}

it("makes the QR code of the codes, offers Save as PNG only while shown, and wipes it with the backup", async () => {
  const { page, block, save, run, forget, MnemoCodeEncodeQr } = await setup("ordinary");
  expect(MnemoCodeEncodeQr.made).toBe("ordinary");
  const pngs = vi.spyOn(Uint8Array.prototype, "fill");
  const files = await run([{ label: "QR code", text: codes(), fileName: "qr-code.png" }]);
  await settlePromises();
  // The ZIP of a backup without a split holds the PNG.
  expect(files.labels).toEqual(["QR code (PNG)"]);
  expect(block.hidden).toBe(false);
  const image = page.require("mnemocode-qr-images").children[0] as RecoveryTestElement | undefined;
  expect(image?.classList.contains("concealed")).toBe(true);
  expect(save.hidden).toBe(true);
  page.require("toggle-mnemocode-qr").click();
  expect(image?.classList.contains("concealed")).toBe(false);
  expect(save.hidden).toBe(false);
  save.click();
  expect(page.downloads).toEqual(["qr-code.png"]);
  page.require("toggle-mnemocode-qr").click();
  expect(save.hidden).toBe(true);
  // The backup goes: the PNG is zeroed, its pixels taken off and the block hidden.
  const [canvas] = page.canvases;
  pngs.mockClear();
  forget();
  expect(pngs).toHaveBeenCalled();
  expect([canvas!.width, canvas!.height]).toEqual([0, 0]);
  expect(page.require("mnemocode-qr-images").children).toHaveLength(0);
  expect(block.hidden).toBe(true);
  expect(save.hidden).toBe(true);
});

it("hides the codes behind the decoy chosen, and refuses an empty decoy", async () => {
  const { page, block, blobs, run, forget } = await setup("hidden");
  await expect(run([{ label: "QR code", text: codes(), fileName: "qr-code.png" }])).rejects.toThrow(
    "Fill in the decoy's text.",
  );
  forget();
  expect(block.hidden).toBe(true);
  expect(page.require("mnemocode-qr-images").children).toHaveLength(0);
  edit(page.require("mnemocode-encode-qr-decoy-text-text"), "Meeting at noon");
  const made = await run([{ label: "QR code", text: codes(), fileName: "qr-code.png" }]);
  expect(made.labels).toEqual(["QR code (PNG)"]);
  page.require("toggle-mnemocode-qr").click();
  page.require("mnemocode-qr-save").click();
  const [saved] = blobs;
  if (saved === undefined) throw new Error("Nothing was saved.");
  // MnemoCode reads the codes as written behind the decoy, as its encode --qr-hidden keeps them.
  expect(readHiddenQrRecord(new Uint8Array(await saved.arrayBuffer()))).toBe(codes());
  forget();
  expect(block.hidden).toBe(true);
});

it("hides the codes behind a decoy that Generate fills, a new note on each click", async () => {
  const { page, blobs, run, forget } = await setup("hidden");
  const text = page.require("mnemocode-encode-qr-decoy-text-text");
  const generate = page.require("mnemocode-encode-qr-decoy-generate");
  generate.click();
  const first = text.value;
  expect(NOTES).toContain(first);
  generate.click();
  expect(NOTES).toContain(text.value);
  expect(text.value).not.toBe(first);
  await run([{ label: "QR code", text: codes(), fileName: "qr-code.png" }]);
  page.require("toggle-mnemocode-qr").click();
  page.require("mnemocode-qr-save").click();
  const [saved] = blobs;
  if (saved === undefined) throw new Error("Nothing was saved.");
  expect(readHiddenQrRecord(new Uint8Array(await saved.arrayBuffer()))).toBe(codes());
  forget();
});

it("gives each share its own QR code, saved from the block and kept out of the shares' files", async () => {
  const { page, run, forget } = await setup("ordinary");
  const files = await run([
    { label: "Share 1", text: "share one", fileName: "share-1-qr.png" },
    { label: "Share 2", text: "share two", fileName: "share-2-qr.png" },
  ]);
  expect(files.count).toBe(0);
  const items = page.require("mnemocode-qr-images").children as RecoveryTestElement[];
  expect(items).toHaveLength(2);
  const saves = items.map((item) => item.querySelector("button") as RecoveryTestElement);
  expect(saves.every((button) => button.hidden)).toBe(true);
  // One image each: the header's Save is for a single QR code only.
  page.require("toggle-mnemocode-qr").click();
  expect(page.require("mnemocode-qr-save").hidden).toBe(true);
  expect(saves.every((button) => !button.hidden)).toBe(true);
  saves[1]?.click();
  expect(page.downloads).toEqual(["share-2-qr.png"]);
  forget();
  expect(page.require("mnemocode-qr-images").children).toHaveLength(0);
});

it("wipes the first share's QR code when the second does not fit behind the decoy", async () => {
  const { page, block, run, forget } = await setup("hidden");
  edit(page.require("mnemocode-encode-qr-decoy-text-text"), "Meeting at noon");
  const pngs = vi.spyOn(Uint8Array.prototype, "fill");
  // The second share is too long for one QR code with the decoy (MnemoCode's 2324-byte budget).
  await expect(
    run([
      { label: "Share 1", text: "share one", fileName: "share-1-qr.png" },
      { label: "Share 2", text: "7".repeat(3000), fileName: "share-2-qr.png" },
    ]),
  ).rejects.toThrow("The visible text and hidden record do not fit in one QR code.");
  const [canvas] = page.canvases;
  expect(canvas).toBeDefined();
  // The pipeline takes a stopped run back through every step's forget.
  pngs.mockClear();
  forget();
  expect(pngs).toHaveBeenCalled();
  expect([canvas!.width, canvas!.height]).toEqual([0, 0]);
  expect(page.require("mnemocode-qr-images").children).toHaveLength(0);
  expect(block.hidden).toBe(true);
});
