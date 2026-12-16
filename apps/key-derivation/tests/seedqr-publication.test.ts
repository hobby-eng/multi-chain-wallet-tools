import { QrImageBoundary } from "../../../test/support/qr-image-boundary.js";
// Actual installer, SeedQR/QR encoding and download helper; only browser rendering is passive.
import { afterEach, expect, it, vi } from "vitest";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { createCoinRegistry } from "@ckd/coins/registry-base.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { recoveryFeature } from "../src/ui/recovery-seedqr.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import type { RecoveryFeatureContext } from "../src/ui/recovery-workspace-shared.js";
import { settlePromises } from "./fake-recovery-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { jpeg } from "../../../packages/shared-ui/tests/image-headers.js";

// The SeedQR tab of a build without MnemoCode: the build's selection gives it no hidden form
// (build-key-derivation-html.mjs). The hidden form has its browser case, seedqr-hidden.
vi.mock("../src/ui/recovery-seedqr-hidden-selection.js", () => ({ hiddenSeedQr: undefined }));

const PHRASE = `${"abandon ".repeat(11)}about`;

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(format: string) {
  vi.useFakeTimers();
  const page = new PassiveQrPage();
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  for (const id of [
    "toggle-seedqr-source",
    "seedqr-source",
    "toggle-seedqr-created",
    "toggle-seedqr-payload",
    "seedqr-payload",
    "seedqr-restore-format",
    "seedqr-restore-result",
    "seedqr-create-result",
    "create-seedqr",
    "save-seedqr-png",
    "seedqr-format",
    "restore-seedqr",
  ])
    page.add(id, id.includes("source") || id === "seedqr-payload" ? "textarea" : "button");
  // Decode's result owner watches its section (R65 M-1); its fields' edits are pinned with the
  // other restore sections' in backup-output-lifetime.test.ts.
  page.add("seedqr-restore-panel", "section");
  page.require("seedqr-payload").after = (...nodes) => page.body.append(...nodes);
  page.require("seedqr-format").value = format;
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:public-qr-fixture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  const context: RecoveryFeatureContext = {
    jobs,
    registry: createCoinRegistry([]),
    detectTargets: () => [],
    linkedValue: () => null,
    linkedSourceRevealed: () => false,
    readMnemonic: () => {
      jobs.assertReady();
      return PHRASE;
    },
    mnemonicToSeed,
    writeClipboard: async () => {
      jobs.assertReady();
    },
    downloadText: () => {
      throw new Error("PNG export uses the actual blob download helper.");
    },
    useMnemonicInDeriver: () => undefined,
  };
  recoveryFeature.install(context);
  page.require("create-seedqr").click();
  const result = page.require("seedqr-create-result");
  if (result.querySelector(".qr-image") === null)
    throw new Error("The real SeedQR installer did not produce its card.");
  const save = page.require("save-seedqr-png");
  return { page, jobs, result, save };
}

it.each(["standard", "compact"])("keeps a concealed %s SeedQR closed", (format) => {
  const { page, result, save } = setup(format);
  // No QR action repeats the card's image, and Save as PNG waits for Show payload.
  expect(result.querySelector(".qr-trigger")).toBeNull();
  expect(save.hidden).toBe(true);
  save.click();
  // Only the card's own image is drawn, not rendered until Show payload; no PNG export starts.
  const image = result.querySelector(".qr-image");
  expect(image?.classList.contains("concealed")).toBe(true);
  expect(page.canvases).toEqual([image?.querySelector("canvas")]);
  expect(page.pending).toHaveLength(0);
});

it.each(["standard", "compact"])(
  "shows a %s SeedQR's image with its payload and wipes it with the result",
  (format) => {
    const { page, result } = setup(format);
    const image = result.querySelector(".qr-image")!;
    const [canvas] = page.canvases;
    expect(canvas!.width).toBeGreaterThan(0);
    page.require("toggle-seedqr-created").click();
    expect(image.classList.contains("concealed")).toBe(false);
    page.require("toggle-seedqr-created").click();
    expect(image.classList.contains("concealed")).toBe(true);
    page.require("seedqr-source").dispatchEvent(new Event("input", { bubbles: true }));
    expect(result.children).toHaveLength(0);
    expect([canvas!.width, canvas!.height]).toEqual([0, 0]);
  },
);

it.each(["standard", "compact"])("revokes a pending %s SeedQR PNG on gate loss", async (format) => {
  const { page, jobs, save } = setup(format);
  page.require("toggle-seedqr-created").click();
  save.click();
  expect(page.pending).toHaveLength(1);
  jobs.setReady(false);
  page.pending[0]!(new Blob(["public synthetic PNG"], { type: "image/png" }));
  await settlePromises();
  expect(page.downloads).toEqual([]);
  for (const canvas of page.canvases) expect([canvas.width, canvas.height]).toEqual([0, 0]);
});

it("still downloads a current and revealed SeedQR", async () => {
  const { page, save } = setup("standard");
  page.require("toggle-seedqr-created").click();
  expect(save.hidden).toBe(false);
  save.click();
  page.pending[0]!(new Blob(["public synthetic PNG"], { type: "image/png" }));
  await settlePromises();
  expect(page.downloads).toEqual(["standard-seedqr-qr.png"]);
});

it("offers Save as PNG only while the payload is shown, and not after Hide or a new SeedQR", () => {
  const { page, save } = setup("standard");
  page.require("toggle-seedqr-created").click();
  expect(save.hidden).toBe(false);
  // Element.click represents keyboard activation too.
  page.require("toggle-seedqr-created").click();
  expect(save.hidden).toBe(true);
  page.require("toggle-seedqr-created").click();
  page.require("create-seedqr").click();
  expect(save.hidden).toBe(true);
  page.require("seedqr-source").dispatchEvent(new Event("input", { bubbles: true }));
  expect(save.hidden).toBe(true);
});

it.each(["source", "format", "clear", "linked", "gate cycle"])(
  "revokes a pending SeedQR after %s changes",
  async (reason) => {
    const { page, jobs, save } = setup("standard");
    page.require("seedqr-source").value = PHRASE;
    page.require("toggle-seedqr-created").click();
    save.click();
    if (reason === "source") {
      page.require("seedqr-source").value = "";
      page.require("seedqr-source").dispatchEvent(new Event("input", { bubbles: true }));
    } else if (reason === "format") {
      page.require("seedqr-format").value = "compact";
      page.require("seedqr-format").dispatchEvent(new Event("change", { bubbles: true }));
    } else if (reason === "clear") clearAll(page);
    else if (reason === "linked")
      page.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "seedqr" }));
    else {
      jobs.setReady(false);
      jobs.setReady(true);
    }
    page.pending[0]!(new Blob(["public synthetic PNG"], { type: "image/png" }));
    await settlePromises();
    expect(page.downloads).toEqual([]);
  },
);

it("empties a retired SeedQR's payload text before removing it (R64 L-3)", () => {
  const { page, result } = setup("standard");
  const [payload] = result.querySelectorAll(".share-secret");
  // AUD-035-SEC001: the concealed payload holds no digits until Show.
  expect(payload?.textContent).toBe("Hidden");
  page.require("toggle-seedqr-created").click();
  expect(payload?.textContent).toBe("000000000000000000000000000000000000000000000003");
  page.require("seedqr-source").dispatchEvent(new Event("input", { bubbles: true }));
  expect(result.children).toHaveLength(0);
  expect(payload?.textContent).toBe("");
});

it.each([false, true])(
  "actual SeedQR import respects Clear=%s before its format callback",
  async (cleared) => {
    const { page } = setup("standard");
    const { pending } = new QrImageBoundary(page);
    const target = page.require("seedqr-payload");
    target.value = "existing public SeedQR";
    page.require("seedqr-restore-format").value = "compact";
    const chooser = page.body.querySelectorAll("input").find((input) => input.type === "file");
    if (chooser === undefined) throw new Error("The actual SeedQR FileChoice input is missing.");
    Object.defineProperty(chooser, "files", {
      // A one-pixel JPEG header, which the size admission reads before the decoder.
      value: [new File([jpeg(1, 1)], "public.jpg", { type: "image/jpeg" })],
    });
    chooser.dispatchEvent(new Event("change"));
    await settlePromises();
    if (cleared) clearAll(page);
    pending[0]!.release("public imported standard text");
    await settlePromises();
    expect(target.value).toBe(cleared ? "existing public SeedQR" : "public imported standard text");
    expect(page.require("seedqr-restore-format").value).toBe(cleared ? "compact" : "standard");
    expect(pending[0]!.close).toHaveBeenCalledOnce();
  },
);
