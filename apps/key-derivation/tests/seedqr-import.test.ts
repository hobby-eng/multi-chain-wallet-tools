// SeedQR Decode's image import with its actual installer, QR decoder and MnemoCode's hidden
// reader: a SeedQR restores the wallet it was made from in every segment layout, compared by the
// phrase and by the fingerprint the page shows (AUD-040-FUN001). Only the browser's bitmap is
// passive. Published SeedSigner vectors and zero-entropy phrases only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { hexToBytes } from "@noble/hashes/utils.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { fingerprintWithoutPassphrase } from "@ckd/recovery-backup/fingerprint.js";
import { HiddenSeedQr } from "@ckd/recovery-backup/hidden-seedqr.js";
import { loadMnemoCode } from "@ckd/recovery-backup/mnemocode-module.js";
import { QrImageBoundary } from "@ckd/test-support/qr-image-boundary.js";
import type { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { asciiBytes, segmentedQrModules, type QrSegment } from "@ckd/test-support/segmented-qr.js";
import { qrModulesPng } from "../../../test/support/synthetic-png.mjs";
import { jpeg } from "../../../packages/shared-ui/tests/image-headers.js";
import type { RecoveryTestElement } from "./fake-recovery-page.js";
import { installSeedQr, seedQrPage } from "./seedqr-page-fixture.js";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface SeedQrSource {
  readonly phrase: string;
  /** Its Standard SeedQR's digits. */
  readonly standard: string;
  /** Its CompactSeedQR's bytes in hexadecimal. */
  readonly compact: string;
}

/** The phrase of zero entropy in `words` words: word 0 but for its last, `last`, number `index`. */
function zeroEntropy(words: number, last: string, index: string): SeedQrSource {
  return {
    phrase: `${"abandon ".repeat(words - 1)}${last}`,
    standard: `${"0000".repeat(words - 1)}${index}`,
    compact: "00".repeat((words * 4) / 3),
  };
}

/** The public zero-entropy phrase, whose master fingerprint BIP84's and BIP86's vectors give. */
const ZERO = zeroEntropy(12, "about", "0003");
const ZERO_FINGERPRINT = "73c5da0a";

/**
 * A phrase of every BIP39 length: SeedSigner's published vectors for 12 and 24 words, and zero
 * entropy, checked against @scure/bip39, for the lengths between.
 */
const SOURCES: readonly SeedQrSource[] = [
  {
    phrase: "forum undo fragile fade shy sign arrest garment culture tube off merit",
    standard: "073318950739065415961602009907670428187212261116",
    compact: "5bbd9d71a8ec7990831aff359d426545",
  },
  zeroEntropy(15, "address", "0027"),
  zeroEntropy(18, "agent", "0039"),
  zeroEntropy(21, "admit", "0029"),
  {
    phrase:
      "attack pizza motion avocado network gather crop fresh patrol unusual wild holiday candy pony ranch winter theme error hybrid van cereal salon goddess expire",
    standard:
      "011513251154012711900771041507421289190620080870026613431420201617920614089619290300152408010643",
    compact: "0e74b64107f94cc0ccfae6a13dcbec3662154fec67e0e00999c07892597d190a",
  },
];

/**
 * The segment layouts of a SeedQR: its digits in numeric mode; its digits split so that a byte
 * segment has a CompactSeedQR's length, after the numeric part as in AUD-040's image or before
 * it; and its entropy as the one byte segment.
 */
const LAYOUTS: Readonly<Record<string, (source: SeedQrSource) => QrSegment[]>> = {
  numeric: ({ standard }) => [{ digits: standard }],
  "digits, then bytes": ({ standard, compact }) => {
    const split = standard.length - compact.length / 2;
    return [{ digits: standard.slice(0, split) }, { bytes: asciiBytes(standard.slice(split)) }];
  },
  "bytes, then digits": ({ standard, compact }) => {
    const split = compact.length / 2;
    return [{ bytes: asciiBytes(standard.slice(0, split)) }, { digits: standard.slice(split) }];
  },
  compact: ({ compact }) => [{ bytes: Array.from(hexToBytes(compact)) }],
};

const MIXED_SEGMENTS = "This QR code holds no SeedQR: it mixes raw bytes with other data.";

/** Decode of the SeedQR tab with its hidden form, its import's chooser and the browser's bitmap. */
class SeedQrDecode {
  readonly page: PassiveQrPage = seedQrPage();
  readonly #images: QrImageBoundary;

  constructor() {
    installSeedQr(ZERO.phrase);
    this.#images = new QrImageBoundary(this.page);
  }

  get payload(): string {
    return this.page.require("seedqr-payload").value;
  }

  get format(): string {
    return this.page.require("seedqr-restore-format").value;
  }

  get result(): RecoveryTestElement {
    return this.page.require("seedqr-restore-result");
  }

  /** The note under the field that the import shows, or undefined while it is hidden. */
  get note(): string | undefined {
    const note = this.page.require("seedqr-restore-panel").querySelector(".qr-import-note");
    return note === null || note.hidden ? undefined : (note.textContent ?? "");
  }

  /** Imports a JPEG, which no hidden reader opens, whose pixels are the QR code of `segments`. */
  async importJpeg(segments: readonly QrSegment[]): Promise<void> {
    await this.#import(new File([jpeg(1, 1)], "seedqr.jpg", { type: "image/jpeg" }), segments);
  }

  /** Imports `png`; where its pixels are read, they are the QR code of `segments`. */
  async importPng(png: Uint8Array<ArrayBuffer>, segments?: readonly QrSegment[]): Promise<void> {
    await this.#import(new File([png], "seedqr.png", { type: "image/png" }), segments);
  }

  /** Restores the payload: the phrase shown, and the fingerprint its Seed Diagnostic shows. */
  restored(): { phrase: string | undefined; fingerprint: string | undefined } {
    this.page.require("restore-seedqr").click();
    this.result.querySelector(".secret-toggle")?.click();
    const term = this.result
      .querySelectorAll("dt")
      .find((label) => label.textContent === "BIP32 master fingerprint");
    return {
      phrase: this.result.querySelector("textarea")?.value,
      fingerprint: term?.nextElementSibling?.textContent ?? undefined,
    };
  }

  async #import(file: File, segments: readonly QrSegment[] | undefined): Promise<void> {
    const pending = this.#images.pending.length;
    const chooser = this.page
      .require("seedqr-restore-panel")
      .querySelectorAll("input")
      .find((input) => input.type === "file");
    if (chooser === undefined) throw new Error("The SeedQR import's chooser is missing.");
    Object.defineProperty(chooser, "files", { value: [file], configurable: true });
    chooser.dispatchEvent(new Event("change"));
    if (segments !== undefined) {
      await vi.waitFor(() => expect(this.#images.pending).toHaveLength(pending + 1));
      this.#images.pending[pending]!.releaseModules(segmentedQrModules(segments));
    }
    await vi.waitFor(() => expect(this.payload + (this.result.textContent ?? "")).not.toBe(""));
  }
}

describe.each(SOURCES.map((source) => [source.phrase.split(" ").length, source] as const))(
  "a %i-word SeedQR",
  (_, source) => {
    it.each(Object.keys(LAYOUTS))(
      "restores the source's phrase and fingerprint from %s",
      async (layout) => {
        const decode = new SeedQrDecode();
        await decode.importJpeg(LAYOUTS[layout]!(source));
        expect([decode.format, decode.payload]).toEqual(
          layout === "compact" ? ["compact", source.compact] : ["standard", source.standard],
        );
        expect(decode.restored()).toEqual({
          phrase: source.phrase,
          fingerprint: fingerprintWithoutPassphrase(source.phrase, mnemonicToSeed),
        });
      },
    );
  },
);

it.each(Object.keys(LAYOUTS))(
  "restores the zero-entropy wallet 73c5da0a from AUD-040's %s image",
  async (layout) => {
    const decode = new SeedQrDecode();
    await decode.importJpeg(LAYOUTS[layout]!(ZERO));
    expect(decode.restored()).toEqual({ phrase: ZERO.phrase, fingerprint: ZERO_FINGERPRINT });
  },
);

it.each([
  [
    "digits, then bytes that are no digits",
    [{ digits: ZERO.standard.slice(0, 32) }, { bytes: [0xff, 1, 2] }],
  ],
  [
    "a CompactSeedQR's bytes, then digits",
    [{ bytes: Array.from(hexToBytes(ZERO.compact)) }, { digits: "3" }],
  ],
  [
    "two byte segments of entropy",
    [
      { bytes: Array.from(hexToBytes(ZERO.compact.slice(16))) },
      { bytes: [0, 0, 0, 0, 0, 0, 0, 0] },
    ],
  ],
] as const)("refuses %s, which make no SeedQR, and fills nothing", async (_, segments) => {
  const decode = new SeedQrDecode();
  await decode.importJpeg(segments);
  expect(decode.result.textContent).toBe(MIXED_SEGMENTS);
  expect(decode.payload).toBe("");
});

describe("the hidden form's import of a PNG", () => {
  it.each([SOURCES[0]!, SOURCES[4]!])(
    "restores a SeedQR hidden behind a decoy: $phrase",
    async (source) => {
      const decode = new SeedQrDecode();
      const hidden = new HiddenSeedQr(source.phrase, "Public example decoy");
      const png = new Uint8Array(hidden.png);
      hidden.wipe();
      await decode.importPng(png);
      expect([decode.format, decode.payload, decode.note]).toEqual([
        "standard",
        source.standard,
        undefined,
      ]);
      expect(decode.restored()).toEqual({
        phrase: source.phrase,
        fingerprint: fingerprintWithoutPassphrase(source.phrase, mnemonicToSeed),
      });
    },
  );

  it.each([
    ["without a hidden record", 330, 330, 10, undefined],
    ["too large for its hidden reader", 1179, 2556, 16, "Read as an ordinary QR code. "],
  ] as const)(
    "reads a segmented SeedQR in a PNG %s as its whole digits",
    async (_, width, height, scale, note) => {
      const decode = new SeedQrDecode();
      const segments = LAYOUTS["digits, then bytes"]!(ZERO);
      await decode.importPng(qrModulesPng(segmentedQrModules(segments), width, height, scale), [
        ...segments,
      ]);
      expect([decode.format, decode.payload]).toEqual(["standard", ZERO.standard]);
      if (note === undefined) expect(decode.note).toBeUndefined();
      else expect(decode.note).toMatch(new RegExp(`^${note}`, "u"));
      expect(decode.restored()).toEqual({ phrase: ZERO.phrase, fingerprint: ZERO_FINGERPRINT });
    },
  );
});
