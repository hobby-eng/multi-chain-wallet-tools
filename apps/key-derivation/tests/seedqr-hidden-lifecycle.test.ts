// The SeedQR tab's hidden form with its actual installer, MnemoCode's WebAssembly and the download
// helper; only browser rendering is passive. Public test phrase and a synthetic contact only.
import { afterEach, expect, it, vi } from "vitest";
import type { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { HiddenSeedQr } from "@ckd/recovery-backup/hidden-seedqr.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { edit, settlePromises, type RecoveryTestElement } from "./fake-recovery-page.js";
import { installSeedQr, seedQrPage } from "./seedqr-page-fixture.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

const PHRASE = `${"abandon ".repeat(11)}about`;

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Makes a hidden SeedQR behind a contact card, shows it and saves its PNG; returns that PNG. */
function savedHiddenPng(page: PassiveQrPage): Uint8Array {
  const hidden = page.require("seedqr-qr-form-hidden");
  hidden.checked = true;
  hidden.dispatchEvent(new Event("change", { bubbles: true }));
  edit(page.require("seedqr-decoy-contact-name"), "Ana Ruiz");
  const pngs = vi.spyOn(HiddenSeedQr.prototype, "png", "get");
  page.require("create-seedqr").click();
  const card = page.require("seedqr-create-result").querySelector("article");
  if (card === null) throw new Error("The hidden SeedQR card is missing.");
  const save = card.querySelector("button.secret-copy-action") as RecoveryTestElement;
  expect(save.disabled).toBe(true);
  page.require("toggle-seedqr-created").click();
  save.click();
  expect(page.downloads).toEqual(["contact-qr.png"]);
  const png = pngs.mock.results[0]?.value as Uint8Array;
  expect(png.some((byte) => byte !== 0)).toBe(true);
  return png;
}

it.each([
  "source edit",
  "decoy edit",
  "Generate",
  "form change",
  "Clear all",
  "pagehide",
  "gate loss",
])("zeroes the shown hidden SeedQR's PNG and its image after %s", async (reason) => {
  const page = seedQrPage();
  const jobs = installSeedQr(PHRASE);
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({ width: 290, height: 290, close: () => undefined }),
  );
  const png = savedHiddenPng(page);
  await settlePromises();
  const [canvas] = page.canvases;
  expect(canvas!.width).toBe(290);
  if (reason === "source edit") edit(page.require("seedqr-source"), "edited");
  else if (reason === "decoy edit") edit(page.require("seedqr-decoy-contact-name"), "Ana R.");
  else if (reason === "Generate") page.require("seedqr-decoy-generate").click();
  else if (reason === "form change") {
    page.require("seedqr-qr-form-hidden").checked = false;
    page.require("seedqr-qr-form-hidden").dispatchEvent(new Event("change", { bubbles: true }));
  } else if (reason === "Clear all") clearAll(page);
  else if (reason === "pagehide") page.window.dispatchEvent(new Event("pagehide"));
  else jobs.setReady(false);
  expect(png.every((byte) => byte === 0)).toBe(true);
  expect([canvas!.width, canvas!.height]).toEqual([0, 0]);
  expect(page.require("seedqr-create-result").children).toHaveLength(0);
});

it("zeroes the previous PNG when a new hidden SeedQR is made", () => {
  const page = seedQrPage();
  installSeedQr(PHRASE);
  const png = savedHiddenPng(page);
  page.require("create-seedqr").click();
  expect(png.every((byte) => byte === 0)).toBe(true);
});

it("conceals a new SeedQR of either form, with Show payload and Save PNG to match", () => {
  const page = seedQrPage();
  installSeedQr(PHRASE);
  savedHiddenPng(page);
  const toggle = page.require("toggle-seedqr-created");
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  // An ordinary SeedQR after a shown hidden one starts concealed too.
  const hidden = page.require("seedqr-qr-form-hidden");
  hidden.checked = false;
  hidden.dispatchEvent(new Event("change", { bubbles: true }));
  page.require("create-seedqr").click();
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  expect(toggle.textContent).toBe("Show payload");
  const payload = page.require("seedqr-create-result").querySelector(".share-secret");
  expect(payload?.classList.contains("concealed")).toBe(true);
});

it("fills every field of the decoy's kind with a new sample on each Generate", () => {
  const page = seedQrPage();
  installSeedQr(PHRASE);
  const fields = ["name", "organisation", "title", "phone", "email", "website"].map((name) =>
    page.require(`seedqr-decoy-contact-${name}`),
  );
  edit(page.require("seedqr-decoy-contact-name"), "Ana Ruiz");
  const generate = page.require("seedqr-decoy-generate");
  generate.click();
  const first = fields.map((field) => field.value);
  expect(first.every((value) => value !== "")).toBe(true);
  expect(first[0]).not.toBe("Ana Ruiz");
  expect(first[5]).toMatch(/\.example$/u);
  generate.click();
  expect(fields.map((field) => field.value)).not.toEqual(first);
});
