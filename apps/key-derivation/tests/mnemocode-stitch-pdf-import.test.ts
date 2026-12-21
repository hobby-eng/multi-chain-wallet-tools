// "Open a cross-stitch pattern (PDF)" in Decode and Re-encode: the PDF's bytes, whose key page
// holds the legend line, are wiped once read, refused or overtaken by another choice, and a PDF
// over MnemoCode's limit is refused by its size before it is read.
import { afterEach, expect, it, vi } from "vitest";
import { smoothPicture } from "../../../test/support/synthetic-png.mjs";
import { RecoveryFeatureFixture } from "@ckd/test-support/recovery-feature.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import type { MnemoCodeBinding } from "@ckd/recovery-backup/mnemocode-engine.js";
import { makeStitchPattern, stitchPdfMaxBytes } from "@ckd/recovery-backup/mnemocode-stitch.js";
import { installStitchPdfImport } from "../src/ui/recovery-mnemocode-stitch-pdf.js";

// A public BIP39 test phrase and a synthetic picture only.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const FOREIGN_PDF = "%PDF-1.7\n%%EOF\n";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
const binding: MnemoCodeBinding = await loadMnemoCode();

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The import beside a Decode field, with what it said. */
function importer() {
  const { page } = new RecoveryFeatureFixture();
  const field = page.require("mnemocode-input");
  const said: string[] = [];
  installStitchPdfImport(field as unknown as HTMLTextAreaElement, (message) => said.push(message));
  const input = page.body.querySelector("label.file-choice input");
  if (input === null) throw new Error("The pattern chooser is missing.");
  return {
    field,
    said,
    choose: (file: File): void => {
      Object.assign(input, { files: [file] });
      input.dispatchEvent(new Event("change"));
    },
  };
}

/** A file whose bytes are `bytes`, handed over as the browser hands them, without a copy. */
function fileOf(name: string, bytes: Uint8Array) {
  const copy = new Uint8Array(bytes);
  const file = Object.assign(new File([copy], name), { arrayBuffer: async () => copy.buffer });
  return { file, bytes: copy };
}

it("fills the field with a pattern's legend and wipes the PDF it read", async () => {
  const { pdf } = makeStitchPattern(binding, {
    phrase: PHRASE,
    dates: "",
    picture: smoothPicture(),
    stitchesAcross: 0,
    mode: "direct",
    fabric: "14",
  });
  const { field, said, choose } = importer();
  const pattern = fileOf("pattern.pdf", pdf);
  choose(pattern.file);
  await vi.waitFor(() => expect(said).toHaveLength(1), { timeout: 20_000 });
  expect(said[0]).toMatch(/^The legend line was read from the pattern/u);
  expect(field.value.split(" ")).toHaveLength(12);
  expect(pattern.bytes.every((byte) => byte === 0)).toBe(true);
}, 120_000);

it("wipes a PDF that keeps no legend line", async () => {
  const { said, choose } = importer();
  const foreign = fileOf("letter.pdf", new TextEncoder().encode(FOREIGN_PDF));
  choose(foreign.file);
  await vi.waitFor(() => expect(said).toHaveLength(1));
  expect(said[0]).toMatch(/^This PDF keeps no legend line/u);
  expect(foreign.bytes.every((byte) => byte === 0)).toBe(true);
});

it("wipes a PDF that another choice overtook, and says nothing of it", async () => {
  const { said, choose } = importer();
  let release: () => void = () => undefined;
  const slow = new Uint8Array(new TextEncoder().encode(FOREIGN_PDF));
  const late = new Promise<ArrayBuffer>((resolve) => (release = () => resolve(slow.buffer)));
  choose(Object.assign(new File([FOREIGN_PDF], "first.pdf"), { arrayBuffer: () => late }));
  const second = fileOf("second.pdf", new TextEncoder().encode(FOREIGN_PDF));
  choose(second.file);
  await vi.waitFor(() => expect(said).toHaveLength(1));
  release();
  await vi.waitFor(() => expect(slow.every((byte) => byte === 0)).toBe(true));
  expect(said).toHaveLength(1);
});

it("refuses a PDF one byte over MnemoCode's limit by its size, without reading it", async () => {
  const { said, choose } = importer();
  const read = vi.fn(async () => new ArrayBuffer(0));
  const large = Object.assign(new File([FOREIGN_PDF], "large.pdf"), { arrayBuffer: read });
  Object.defineProperty(large, "size", { value: stitchPdfMaxBytes() + 1 });
  choose(large);
  await vi.waitFor(() => expect(said).toHaveLength(1));
  expect(said[0]).toBe("A pattern PDF must be between 1 byte and 64 MiB.");
  expect(read).not.toHaveBeenCalled();
});
