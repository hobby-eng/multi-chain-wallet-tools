import { afterEach, expect, it, vi } from "vitest";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import type { ChosenBackup } from "@ckd/recovery-backup/mnemocode-files.js";
import { BackupFilePick, type PickTaking } from "../src/ui/recovery-mnemocode-file-pick.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

// A public BIP39 test phrase and MnemoCode's published date example only.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The lines that the entries of `list` say. */
function lines(list: { querySelectorAll(selector: string): { textContent: string | null }[] }) {
  return list.querySelectorAll("p").map((line) => line.textContent);
}

/** The pick of the tab `prefix`, taking `taking`, with MnemoCode ready or not. */
function pickOf(prefix: string, taking: PickTaking, ready = true) {
  const fixture = new RecoveryFeatureFixture();
  fixture.jobs.setReady(ready);
  const { page, context } = fixture;
  const chosen: ChosenBackup[] = [];
  // The chooser takes the input into its button, where the synthetic page no longer finds it by id.
  const input = page.require(`mnemocode-${prefix}-files-pick`);
  new BackupFilePick(context, prefix, taking, (entry) => chosen.push(entry));
  return {
    page,
    chosen,
    status: page.require(`mnemocode-${prefix}-files-status`),
    list: page.require(`mnemocode-${prefix}-files-list`),
    stop: page.require(`mnemocode-${prefix}-files-stop`),
    choose: (files: readonly File[]): void => {
      Object.assign(input, { files });
      input.dispatchEvent(new Event("change"));
    },
  };
}

/** A QR code image of a public record and a foreign PDF, with the record. */
function qrAndLetter() {
  const record = encodeMnemoCode(PHRASE, "seedshift", "english", "23-09-2026").record;
  return {
    record,
    files: [
      new File([Uint8Array.from(mnemocode().qrPng(record))], "qr-code.png", { type: "image/png" }),
      new File(["%PDF-1.7\n%%EOF\n"], "letter.pdf", { type: "application/pdf" }),
    ],
  };
}

/** A file whose bytes arrive only when `release` is called, as a slow disk gives them. */
function slowFile(name: string) {
  let release: (bytes: ArrayBuffer) => void = () => undefined;
  const pending = new Promise<ArrayBuffer>((resolve) => (release = resolve));
  const file = Object.assign(new File(["%PDF-1.7\n%%EOF\n"], name), { arrayBuffer: () => pending });
  return { file, release: () => release(new TextEncoder().encode("%PDF-1.7\n%%EOF\n").buffer) };
}

/** A pick of `prefix` taking `taking`, given a QR code image of a record and a foreign PDF. */
async function picked(prefix: string, taking: PickTaking) {
  const pick = pickOf(prefix, taking);
  const { record, files } = qrAndLetter();
  pick.choose(files);
  await vi.waitFor(() => expect(pick.status.textContent).toMatch(/found/u), { timeout: 20_000 });
  return { ...pick, record };
}

it("lists what the files hold, counts a foreign file, and fills the tab with the entry chosen", async () => {
  const { status, chosen, record, list } = await picked("decode", "both");
  expect(status.textContent).toBe(
    "1 found. 1 file gave nothing: no backup MnemoCode reads, such as a QR code of something else, or past the most card codes one pick reads.",
  );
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

it("says that MnemoCode is not ready yet, and reads nothing", async () => {
  const { status, list, choose } = pickOf("decode", "both", false);
  choose(qrAndLetter().files);
  await vi.waitFor(() => expect(status.textContent).toBe("MnemoCode is not ready yet."));
  expect(status.classList.contains("warning")).toBe(true);
  expect(list.children).toHaveLength(0);
});

it("says why a file could not be read, and keeps nothing", async () => {
  const { status, list, choose } = pickOf("reencode", "backups");
  // Fault: the browser refuses to read a picked file, as it does for one removed meanwhile.
  const lost = Object.assign(new File(["x"], "gone.png"), {
    arrayBuffer: () => Promise.reject(new Error("The file is no longer there.")),
  });
  choose([lost]);
  await vi.waitFor(() => expect(status.textContent).toBe("The file is no longer there."));
  expect(status.classList.contains("warning")).toBe(true);
  expect(list.children).toHaveLength(0);
});

it("stops a reading on Cancel, and a late file changes nothing", async () => {
  const { status, list, stop, choose } = pickOf("decode", "both");
  const slow = slowFile("a.pdf");
  choose([slow.file]);
  await vi.waitFor(() => expect(status.textContent).toBe("Reading 1 of 1 files…"));
  expect(stop.hidden).toBe(false);
  stop.click();
  expect(status.textContent).toBe("Reading stopped; nothing was kept.");
  expect(stop.hidden).toBe(true);
  slow.release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(status.textContent).toBe("Reading stopped; nothing was kept.");
  expect(list.children).toHaveLength(0);
});

it("lets a second pick replace a running one", async () => {
  const { status, list, choose } = pickOf("decode", "both");
  const slow = slowFile("first.pdf");
  choose([slow.file]);
  await vi.waitFor(() => expect(status.textContent).toBe("Reading 1 of 1 files…"));
  choose(qrAndLetter().files);
  await vi.waitFor(() => expect(status.textContent).toMatch(/^1 found\./u), { timeout: 20_000 });
  slow.release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(status.textContent).toMatch(/^1 found\./u);
  expect(list.querySelector("strong")?.textContent).toBe("QR code of a backup");
});

it("forgets a reading and a list shown when the page goes away or everything is cleared", async () => {
  const away = pickOf("decode", "both");
  const slow = slowFile("a.pdf");
  away.choose([slow.file]);
  await vi.waitFor(() => expect(away.status.textContent).toBe("Reading 1 of 1 files…"));
  window.dispatchEvent(new Event("pagehide"));
  slow.release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(away.list.children).toHaveLength(0);
  const shown = await picked("restore", "shares");
  expect(shown.list.children).toHaveLength(1);
  window.dispatchEvent(new Event("pagehide"));
  expect(shown.list.children).toHaveLength(0);
  const cleared = await picked("reencode", "backups");
  expect(cleared.list.children).toHaveLength(1);
  clearAll(cleared.page);
  expect(cleared.list.children).toHaveLength(0);
});

it("offers no copy found as the only one when more files were picked than MnemoCode reads", async () => {
  const { status, list, chosen, choose } = pickOf("decode", "both");
  const most = mnemocode().backupFolderMaxFiles();
  const { record, files } = qrAndLetter();
  // The QR code first in MnemoCode's order of names, then foreign PDFs, one past its most files.
  const foreign = Array.from(
    { length: most },
    (_, at) => new File(["%PDF-1.7\n%%EOF\n"], `z-letter-${String(at).padStart(4, "0")}.pdf`),
  );
  choose([files[0]!, ...foreign]);
  await vi.waitFor(() => expect(status.textContent).toMatch(/found/u), { timeout: 60_000 });
  expect(status.textContent).toMatch(/^1 found in what was read\. 1,023 files gave nothing/u);
  expect(status.textContent).toContain(
    "Only the first 1,024 files were read; 1 more was left aside.",
  );
  expect(status.textContent).toMatch(
    /none of those found is the only one, nor known to be complete\.$/u,
  );
  // The one entry found waits for the person: nothing is filled in by itself.
  expect(chosen).toEqual([]);
  list.querySelector("button")?.click();
  expect(chosen).toEqual([{ kind: "backup", text: record, form: "english", cards: undefined }]);
}, 120_000);
