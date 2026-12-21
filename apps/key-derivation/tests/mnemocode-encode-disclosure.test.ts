import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { MnemoCodeEncodeTab } from "../src/ui/recovery-mnemocode-encode.js";
import { MnemoCodeBackupPlan } from "../src/ui/recovery-mnemocode-backup-plan.js";
import { BackupFiles, backupSteps } from "../src/ui/recovery-mnemocode-backup-steps.js";
import { isEncodedFormat, isMaskingMode } from "@ckd/recovery-backup/mnemocode-facts.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import type { RecoveryFeatureContext } from "../src/ui/recovery-workspace-shared.js";
import { clearAll } from "@ckd/test-support/clear-all.js";
import { RenderedSecrets } from "../src/ui/secrets.js";

/** `element` with every concealed output inside it shown, as its Show button would. */
function shown<Element extends object>(element: Element): Element {
  RenderedSecrets.setVisible(element as unknown as HTMLElement, true);
  return element;
}

vi.mock("@ckd/recovery-backup/fingerprint.js", () => ({
  fingerprintWithoutPassphrase: () => "00000000",
}));
vi.mock("../src/ui/recovery-mnemocode-backup-check.js", () => ({
  BackupCheckSection: class {
    offer(): void {}
  },
}));
vi.mock("../src/ui/recovery-workspace-shared.js", async (original) => ({
  ...(await original<typeof import("../src/ui/recovery-workspace-shared.js")>()),
  installFieldImports: () => undefined,
}));

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const MASKED = "wool abuse actual wool abuse actual wool abuse actual wool abuse congress";
/** The codes of the public zero phrase in Direct mode, written in colors. */
const DIRECT_COLORS = "#000064 #1EAB91 #3D0964 #5BB491 #7A1264 #98BD91 #B71B64 #D5C694";

/** Encode on a passive page whose QR popovers close on pagehide as a browser's do. */
function page(jobs = new RecoveryJobGate()) {
  const page = new PassiveQrPage();
  const root = page.add("operation");
  root.className = "backup-operation";
  root.dataset.secretScope = "";
  for (const id of ["mnemocode-encode-mode", "mnemocode-encode-format", "mnemocode-encode-repair"])
    page.add(id, "select", root);
  page.require("mnemocode-encode-mode").value = "direct";
  page.require("mnemocode-encode-format").value = "colors";
  for (const id of ["mnemocode-encode-dates", "mnemocode-source"]) page.add(id, "textarea", root);
  for (const id of [
    "mnemocode-encode-dates-field",
    "mnemocode-encode-mask-note",
    "mnemocode-encode-repair-label",
    "mnemocode-encode-repair-note",
    "mnemocode-show-masked-words-field",
    "mnemocode-encode-repair-field",
    "mnemocode-stitch-settings",
    "mnemocode-stitch-output",
  ])
    page.add(id, "div", root);
  // The result's blocks: what to write down, the fingerprints and the masked phrase, each a scope
  // of its own Show control.
  const block = (id: string) => {
    const section = page.add(id, "section", root);
    section.dataset.secretScope = "";
    return section;
  };
  const codes = block("mnemocode-codes-output");
  page.add("toggle-mnemocode-created", "button", codes);
  for (const id of ["mnemocode-encode-copy", "mnemocode-encode-save-record"])
    page.add(id, "button", codes).className = "secret-copy-action";
  for (const id of ["mnemocode-encode-codes-note", "mnemocode-encode-record-note"])
    page.add(id, "p", codes);
  page.add("mnemocode-encode-result", "div", codes);
  const fingerprints = block("mnemocode-fingerprints-output");
  for (const id of ["mnemocode-encode-fingerprints", "mnemocode-encode-fingerprints-note"])
    page.add(id, "p", fingerprints);
  const masked = block("mnemocode-masked-output");
  page.add("toggle-mnemocode-masked", "button", masked);
  page.add("mnemocode-masked-copy", "button", masked).className = "secret-copy-action";
  page.add("mnemocode-masked-result", "div", masked);
  page.add("mnemocode-show-masked-words", "input", root).type = "checkbox";
  // The fixture's own Encode button for one copy of codes.
  page.add("encode-mnemocode", "button", root);
  jobs.setReady(true);
  new MnemoCodeEncodeTab({
    jobs,
    readMnemonic: () => PHRASE,
    writeClipboard: vi.fn(),
    mnemonicToSeed: vi.fn(),
    downloadText: vi.fn(),
  } as unknown as RecoveryFeatureContext);
  page.require("mnemocode-encode-mode").value = "seedshift";
  page.require("mnemocode-encode-mode").dispatchEvent(new Event("change"));
  page.require("mnemocode-encode-format").value = "colors";
  page.require("mnemocode-encode-dates").value = "23-09-2026";
  // The Encode button of one copy runs Encode's registered step with the choices of the fields.
  page.require("encode-mnemocode").addEventListener("click", () => {
    const format = page.require("mnemocode-encode-format").value;
    const mode = page.require("mnemocode-encode-mode").value;
    const plan = new MnemoCodeBackupPlan({
      mode: isMaskingMode(mode) ? mode : "direct",
      form: isEncodedFormat(format) ? format : "colors",
      split: undefined,
      shareForm: undefined,
      repair: undefined,
      words: 12,
    });
    void backupSteps.backup(plan)?.run(plan, new BackupFiles());
  });
  return page;
}

describe("Ordinary Encode's separate masked-English opt-in", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows only the selected code representation by default", () => {
    const p = page();
    p.require("encode-mnemocode").click();
    const codes = p.require("mnemocode-encode-result").querySelectorAll(".share-secret");
    // The codes, then the palette of a form written in colours; no masked phrase.
    expect(codes).toHaveLength(2);
    expect(codes[0]?.classList.contains("concealed")).toBe(true);
    expect(p.require("mnemocode-masked-output").hidden).toBe(true);
    expect(p.require("mnemocode-fingerprints-output").hidden).toBe(false);
    expect(p.require("mnemocode-show-masked-words").checked).toBe(false);
  });

  it("adds concealed masked words only after opt-in and clears them on changing the choice", () => {
    const p = page();
    p.require("mnemocode-show-masked-words").checked = true;
    p.require("encode-mnemocode").click();
    const masked = p.require("mnemocode-masked-result");
    expect(p.require("mnemocode-masked-output").hidden).toBe(false);
    // Its warning first, inside the same block, then the words.
    expect(masked.firstElementChild?.classList.contains("warning-callout")).toBe(true);
    const words = masked.querySelector(".share-secret");
    // AUD-035-SEC001: concealed, the words are not on the page until Show.
    expect(words?.textContent).toBe("Hidden");
    shown(masked);
    expect(words?.textContent).toBe(MASKED);
    expect(words?.classList.contains("concealed")).toBe(true);
    p.require("mnemocode-show-masked-words").dispatchEvent(new Event("change"));
    expect(masked.children).toHaveLength(0);
    expect(p.require("mnemocode-masked-output").hidden).toBe(true);
    expect(words?.textContent).toBe("");
  });

  it("never duplicates the words when English is already the selected representation", () => {
    const p = page();
    p.require("mnemocode-encode-format").value = "english";
    p.require("mnemocode-show-masked-words").checked = true;
    p.require("encode-mnemocode").click();
    expect(p.require("mnemocode-masked-output").hidden).toBe(true);
    expect(
      shown(p.require("mnemocode-encode-result")).querySelector(".share-secret")?.textContent,
    ).toBe(MASKED);
  });

  it("hides the after-Seedshift choice for Direct", () => {
    const p = page();
    p.require("mnemocode-encode-mode").value = "direct";
    p.require("mnemocode-encode-mode").dispatchEvent(new Event("change"));
    expect(p.require("mnemocode-show-masked-words").disabled).toBe(true);
    expect(p.require("mnemocode-show-masked-words-field").hidden).toBe(true);
  });

  it.each(["unicode", "colors-unicode"])(
    "shows %s codes apart only, no joined line, and retires them when the source changes",
    (format) => {
      const p = page();
      p.require("mnemocode-encode-mode").value = "direct";
      p.require("mnemocode-encode-format").value = format;
      p.require("encode-mnemocode").click();
      const result = shown(p.require("mnemocode-encode-result"));
      const codes = result.querySelector(".share-secret");
      expect(codes?.textContent).toMatch(/^[0-9A-F]{4}(?: [0-9A-F]{4})+$/u);
      expect(result.textContent).not.toContain("Joined");
      p.require("mnemocode-source").dispatchEvent(new Event("input"));
      expect(codes?.textContent).toBe("");
    },
  );
});

describe("Encode's record lifetime", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(["Clear all", "pagehide", "gate loss"])(
    "takes the record and its blocks back on %s (R65 L-2)",
    (reason) => {
      const jobs = new RecoveryJobGate();
      const p = page(jobs);
      p.require("mnemocode-encode-mode").value = "direct";
      p.require("encode-mnemocode").click();
      const result = shown(p.require("mnemocode-encode-result"));
      const record = result.querySelector(".share-secret");
      expect(record?.textContent).toBe(DIRECT_COLORS);
      expect(p.require("mnemocode-encode-fingerprints").textContent).toMatch(/^Original /u);
      if (reason === "Clear all") clearAll(p);
      else if (reason === "pagehide") p.window.dispatchEvent(new Event("pagehide"));
      else jobs.setReady(false);
      expect(record?.textContent).toBe("");
      expect(result.children).toHaveLength(0);
      expect(p.require("mnemocode-encode-fingerprints").textContent).toBe("");
      expect(p.require("mnemocode-fingerprints-output").hidden).toBe(true);
    },
  );

  it("labels the swatches of colour Unicode codes with their own code points", () => {
    const p = page();
    p.require("mnemocode-encode-mode").value = "direct";
    p.require("mnemocode-encode-format").value = "colors-unicode";
    p.require("encode-mnemocode").click();
    const result = p.require("mnemocode-encode-result");
    // Concealed, the palette shows neither its colours' labels nor its colours (AUD-035-SEC001).
    expect(
      [...result.querySelectorAll(".mnemocode-swatch code")].map((label) => label.textContent),
    ).toEqual(Array.from({ length: 8 }, () => "Hidden"));
    shown(result);
    const labels = [...result.querySelectorAll(".mnemocode-swatch code")].map(
      (label) => label.textContent,
    );
    expect(labels).toHaveLength(8);
    for (const label of labels) expect(label).toMatch(/^[0-9A-F]{4} [0-9A-F]{4}$/u);
    expect(labels.join(" ")).toBe(result.querySelector(".share-secret")?.textContent);
  });
});
