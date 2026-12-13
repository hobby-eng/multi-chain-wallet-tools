import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { HiddenQr } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { MnemoCodeEncodeTab } from "../src/ui/recovery-mnemocode-encode.js";
import { MnemoCodeBackupPlan } from "../src/ui/recovery-mnemocode-backup-plan.js";
import { BackupFiles, backupSteps } from "../src/ui/recovery-mnemocode-backup-steps.js";
import { isEncodedFormat, isMaskingMode } from "@ckd/recovery-backup/mnemocode-facts.js";
import { edit } from "./fake-recovery-page.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import type { RecoveryFeatureContext } from "../src/ui/recovery-workspace-shared.js";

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

beforeAll(async () => {
  await loadMnemoCode();
});

const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const MASKED = "wool abuse actual wool abuse actual wool abuse actual wool abuse congress";
/** The codes of the public zero phrase in Direct mode, written in colors. */
const DIRECT_COLORS = "#000064 #1EAB91 #3D0964 #5BB491 #7A1264 #98BD91 #B71B64 #D5C694";

/** Encode on a passive page whose QR popovers close on pagehide as a browser's do. */
function page(jobs = new RecoveryJobGate()) {
  const page = new PassiveQrPage();
  page.add("clear-all", "button");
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
    "mnemocode-encode-result",
    "mnemocode-encode-mask-note",
    "mnemocode-encode-repair-label",
    "mnemocode-encode-repair-note",
    "mnemocode-show-masked-words-field",
    "mnemocode-encode-repair-field",
    "mnemocode-codes-output",
    "mnemocode-stitch-settings",
    "mnemocode-stitch-output",
  ])
    page.add(id, "div", root);
  page.add("mnemocode-show-masked-words", "input", root).type = "checkbox";
  // The fixture's own button for Create backup of one copy of codes.
  page.add("encode-mnemocode", "button", root);
  page.add("toggle-mnemocode-created", "button", root);
  // The record's hidden QR under the result, which a new result takes away.
  const hidden = page.add("mnemocode-hidden-section", "details", root);
  for (const [id, tag] of [
    ["mnemocode-hidden-note", "p"],
    ["mnemocode-hidden-make", "button"],
    ["mnemocode-hidden-result", "div"],
    ["mnemocode-hidden-decoy", "div"],
    ["mnemocode-hidden-decoy-kind", "select"],
    ["mnemocode-hidden-decoy-fields", "div"],
  ] as const)
    page.add(id, tag, hidden);
  page.require("mnemocode-hidden-decoy-kind").value = "text";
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
  // Create backup of one copy runs Encode's registered step with the choices of the fields.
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
    expect(p.require("mnemocode-encode-result").textContent).toBe("");
    expect(p.require("mnemocode-encode-result").querySelectorAll("article")).toHaveLength(1);
    expect(p.require("mnemocode-show-masked-words").checked).toBe(false);
  });

  it("adds concealed masked words only after opt-in and clears them on changing the choice", () => {
    const p = page();
    p.require("mnemocode-show-masked-words").checked = true;
    p.require("encode-mnemocode").click();
    const articles = p.require("mnemocode-encode-result").querySelectorAll("article");
    expect(articles).toHaveLength(2);
    const words = articles.at(-1)?.querySelector(".share-secret");
    expect(words?.textContent).toBe(MASKED);
    expect(words?.classList.contains("concealed")).toBe(true);
    p.require("mnemocode-show-masked-words").dispatchEvent(new Event("change"));
    expect(p.require("mnemocode-encode-result").children).toHaveLength(0);
    expect(words?.textContent).toBe("");
  });

  it("never duplicates the words when English is already the selected representation", () => {
    const p = page();
    p.require("mnemocode-encode-format").value = "english";
    p.require("mnemocode-show-masked-words").checked = true;
    p.require("encode-mnemocode").click();
    expect(p.require("mnemocode-encode-result").querySelectorAll("article")).toHaveLength(1);
    expect(p.require("mnemocode-encode-result").querySelector(".share-secret")?.textContent).toBe(
      MASKED,
    );
  });

  it("hides the after-Seedshift choice for Direct", () => {
    const p = page();
    p.require("mnemocode-encode-mode").value = "direct";
    p.require("mnemocode-encode-mode").dispatchEvent(new Event("change"));
    expect(p.require("mnemocode-show-masked-words").disabled).toBe(true);
    expect(p.require("mnemocode-show-masked-words-field").hidden).toBe(true);
  });

  it.each(["unicode", "colors-unicode"])(
    "retires both joined and separated %s codes when the source changes",
    (format) => {
      const p = page();
      p.require("mnemocode-encode-mode").value = "direct";
      p.require("mnemocode-encode-format").value = format;
      p.require("encode-mnemocode").click();
      const result = p.require("mnemocode-encode-result");
      const joined = result.querySelector(".share-secret");
      const separated = result.querySelector(".apart-codes");
      expect(joined?.textContent.length).toBeGreaterThan(0);
      expect(separated?.textContent.length).toBeGreaterThan(0);
      p.require("mnemocode-source").dispatchEvent(new Event("input"));
      expect(joined?.textContent).toBe("");
      expect(separated?.textContent).toBe("");
    },
  );
});

describe("Encode's record lifetime", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(["Clear all", "pagehide", "gate loss"])(
    "takes the record and its hidden QR's PNG back on %s (R65 L-2)",
    (reason) => {
      const jobs = new RecoveryJobGate();
      const p = page(jobs);
      p.require("mnemocode-encode-mode").value = "direct";
      p.require("encode-mnemocode").click();
      const result = p.require("mnemocode-encode-result");
      const record = result.querySelector(".share-secret");
      expect(record?.textContent).toBe(DIRECT_COLORS);
      edit(p.require("mnemocode-hidden-decoy-text-text"), "Meeting at noon");
      p.require("mnemocode-hidden-make").click();
      const hidden = p.require("mnemocode-hidden-result");
      expect(hidden.querySelectorAll("article")).toHaveLength(1);
      const wipe = vi.spyOn(HiddenQr.prototype, "wipe");
      if (reason === "Clear all") p.require("clear-all").click();
      else if (reason === "pagehide") p.window.dispatchEvent(new Event("pagehide"));
      else jobs.setReady(false);
      expect(record?.textContent).toBe("");
      expect(result.children).toHaveLength(0);
      expect(wipe).toHaveBeenCalledOnce();
      expect(hidden.children).toHaveLength(0);
      expect(p.require("mnemocode-hidden-section").hidden).toBe(true);
    },
  );
});
