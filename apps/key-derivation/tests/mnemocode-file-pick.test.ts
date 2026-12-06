import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import type { ChosenBackup } from "@ckd/recovery-backup/mnemocode-files.js";
import { BackupFilePick, type PickTaking } from "../src/ui/recovery-mnemocode-file-pick.js";

// A public BIP39 test phrase and MnemoCode's published date example only.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

beforeAll(async () => {
  await loadMnemoCode();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The lines that the entries of `list` say. */
function lines(list: { querySelectorAll(selector: string): { textContent: string | null }[] }) {
  return list.querySelectorAll("p").map((line) => line.textContent);
}

/** A pick of `prefix` taking `taking`, given a QR code image of a record and a foreign PDF. */
async function picked(prefix: string, taking: PickTaking) {
  const fixture = new RecoveryFeatureFixture();
  fixture.jobs.setReady(true);
  const { page, context } = fixture;
  const chosen: ChosenBackup[] = [];
  // The chooser takes the input into its button, where the synthetic page no longer finds it by id.
  const input = page.require(`mnemocode-${prefix}-files-pick`);
  new BackupFilePick(context, prefix, taking, (entry) => chosen.push(entry));
  const record = encodeMnemoCode(PHRASE, "seedshift", "english", "23-09-2026").record;
  Object.assign(input, {
    files: [
      new File([Uint8Array.from(mnemocode().qrPng(record))], "qr-code.png", { type: "image/png" }),
      new File(["%PDF-1.7\n%%EOF\n"], "letter.pdf", { type: "application/pdf" }),
    ],
  });
  input.dispatchEvent(new Event("change"));
  const status = page.require(`mnemocode-${prefix}-files-status`);
  await vi.waitFor(() => expect(status.textContent).toMatch(/found/u), { timeout: 20_000 });
  return { page, status, chosen, record, list: page.require(`mnemocode-${prefix}-files-list`) };
}

it("lists what the files hold, counts a foreign file, and fills the tab with the entry chosen", async () => {
  const { status, chosen, record, list } = await picked("decode", "both");
  expect(status.textContent).toBe("1 found. 1 file holds nothing MnemoCode reads.");
  expect(list.querySelector("strong")?.textContent).toBe("QR code of a backup");
  expect(lines(list)).toContain("Files: qr-code.png.");
  const button = list.querySelector("button");
  expect(button?.textContent).toBe("Read this backup");
  button?.click();
  expect(chosen).toEqual([{ kind: "backup", text: record, form: "english", cards: undefined }]);
  // Nothing of the list is kept once an entry is chosen.
  expect(list.children).toHaveLength(0);
  expect(status.textContent).toBe("QR code of a backup is in the field above.");
});

it("offers in Restore only the sets of shares, and says where a backup is read", async () => {
  const { chosen, list } = await picked("restore", "shares");
  const button = list.querySelector("button");
  expect(button?.disabled).toBe(true);
  expect(lines(list)).toContain("A backup that is not split is read in Decode.");
  button?.click();
  expect(chosen).toEqual([]);
});
