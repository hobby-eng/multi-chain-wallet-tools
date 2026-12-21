import decodeQr from "qr/decode.js";
import { MEBIBYTE } from "@ckd/core/byte-units.js";
import { FieldImportRevision, type FieldImportCapture } from "./field-import-revision.js";
import { SecretValue } from "@ckd/core/secret-value.js";
import { FileChoice } from "./file-choice.js";
import { ImageAdmissionError, ImageHeaderAdmission } from "./image-admission.js";
import { BrowserPngAdmission, PNG_MIME_TYPE } from "./png-admission.js";
import { qrText } from "./qr-text.js";
import { WipeRegistry } from "./wipe-registry.js";

const MAX_IMAGE_BYTES = 20 * MEBIBYTE;
const MAX_DECODE_DIMENSION = 4096;
const PNG_ADMISSION = new BrowserPngAdmission();

/**
 * What a QR code in an imported image holds: its text, whether that text is exact UTF-8, and the
 * raw bytes of a payload that is one byte segment.
 */
export interface DecodedQrImage {
  /** The text of the QR code; U+FFFD stands for the bytes of a segment that are not UTF-8. */
  readonly text: string;
  /** Whether every byte segment is valid UTF-8 text, so that `text` is what was written. */
  readonly utf8: boolean;
  /**
   * The payload's bytes, embedded NUL/CR/LF bytes included, where one byte-mode segment is all of
   * it. A byte segment beside other segments is read in `text` only (AUD-040-FUN001).
   */
  readonly binaryData?: Uint8Array;
  /**
   * Set where byte-mode data shares the payload with another segment (numeric, alphanumeric or a
   * second byte segment): no byte string is then the whole payload, and only `text` holds all of it.
   */
  readonly mixedSegments?: boolean;
  /**
   * Why a hidden record could not be looked for in this PNG (HiddenQrReader): the import says it
   * beside a refusal of what the image gives, and in a note under the field when it imports it.
   */
  readonly hiddenUnread?: string;
}

export function decodeQrPixels(
  image: Readonly<{ width: number; height: number; data: Uint8ClampedArray }>,
): DecodedQrImage {
  const byteSegments: Uint8Array[] = [];
  const textDecoder = new TextDecoder("utf-8", { fatal: false });
  const strictDecoder = new TextDecoder("utf-8", { fatal: true });
  let utf8 = true;
  /** The characters of the text that byte segments gave; numeric and alphanumeric gave the rest. */
  let byteCharacters = 0;
  try {
    const text = decodeQr(image, {
      effort: 3,
      timeLimit: 1500,
      textDecoder(bytes) {
        byteSegments.push(bytes.slice());
        try {
          strictDecoder.decode(bytes);
        } catch (cause) {
          // TextDecoder refuses with a TypeError, which names no byte of the text.
          if (!(cause instanceof TypeError)) throw cause;
          utf8 = false;
        }
        const segmentText = textDecoder.decode(bytes);
        byteCharacters += segmentText.length;
        return segmentText;
      },
    });
    // The decoder joins the segments' texts in order, so one byte segment that gave the whole
    // text is the whole payload. Only then are its bytes the payload, as a CompactSeedQR's are: a
    // byte segment that is one part of a Standard SeedQR's digits is no CompactSeedQR.
    const whole = byteSegments.length === 1 && byteCharacters === text.length;
    const mixedSegments = byteSegments.length > 0 && !whole;
    const binaryData = whole ? byteSegments.pop() : undefined;
    return binaryData === undefined
      ? { text, utf8, mixedSegments }
      : { text, utf8, binaryData, mixedSegments };
  } finally {
    for (const bytes of byteSegments) bytes.fill(0);
  }
}

/**
 * Reads a record a QR's PNG keeps beyond what ordinary scanners show, such as MnemoCode's hidden
 * QR record; undefined where the image keeps none, and the image is then read as any QR code. A
 * reader that could not look, such as one with a smaller pixel limit than the page's, says why
 * through `unread` before it returns undefined.
 */
export type HiddenQrReader = (
  png: Uint8Array,
  unread: (reason: string) => void,
) => string | undefined;

/** `cause` with `reason` after its message, for a refusal of what an image gave. */
function withUnreadReason(cause: unknown, reason: string): Error {
  const message = cause instanceof Error ? cause.message : "The QR image could not be decoded.";
  return new Error(`${message} ${reason}`, { cause });
}

/** The ordinary reading of a PNG whose hidden record went unread, with that reason kept. */
async function readWithoutHidden(
  decoding: Promise<DecodedQrImage | undefined>,
  reason: string,
): Promise<DecodedQrImage | undefined> {
  let decoded: DecodedQrImage | undefined;
  try {
    decoded = await decoding;
  } catch (cause) {
    throw withUnreadReason(cause, reason);
  }
  return decoded === undefined ? undefined : { ...decoded, hiddenUnread: reason };
}

async function decodeQrImage(
  file: File,
  current: () => boolean,
  readHidden?: HiddenQrReader,
): Promise<DecodedQrImage | undefined> {
  if (!file.type.startsWith("image/")) throw new ImageAdmissionError("image.format");
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES)
    throw new Error("QR image must be between 1 byte and 20 MiB.");

  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Error("The QR image could not be read.");
  }
  let admitted: Blob;
  try {
    if (!current()) return undefined;
    if (file.type === PNG_MIME_TYPE || BrowserPngAdmission.hasSignature(bytes)) {
      const unread: string[] = [];
      const hidden = readHidden?.(bytes, (reason) => void unread.push(reason));
      if (hidden !== undefined) return { text: hidden, utf8: true };
      // decode() owns its snapshot synchronously, so the file-read buffer can be wiped now.
      const decoding = PNG_ADMISSION.decode(bytes, (owned) =>
        decodeQrBlob(new Blob([owned], { type: PNG_MIME_TYPE }), current),
      );
      const [reason] = unread;
      return reason === undefined ? decoding : readWithoutHidden(decoding, reason);
    }
    // The browser allocates the whole bitmap before the canvas below is bounded, so the size the
    // header declares is admitted first (AUD-035-SEC004). The bytes admitted are the bytes
    // decoded: the file is not read a second time, when it could have changed.
    ImageHeaderAdmission.admit(bytes);
    admitted = new Blob([bytes], { type: file.type });
  } finally {
    bytes.fill(0);
  }
  return decodeQrBlob(admitted, current);
}

async function decodeQrBlob(
  file: Blob,
  current: () => boolean,
): Promise<DecodedQrImage | undefined> {
  const bitmap = await createImageBitmap(file);
  let canvas: HTMLCanvasElement | undefined;
  try {
    if (!current()) return undefined;
    const scale = Math.min(1, MAX_DECODE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("Canvas image decoding is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    try {
      return decodeQrPixels(image);
    } finally {
      image.data.fill(0);
    }
  } finally {
    try {
      if (canvas !== undefined) {
        canvas.width = 0;
        canvas.height = 0;
      }
    } finally {
      bitmap.close();
    }
  }
}

/** Presentation callbacks borrow decoded bytes only until onDecoded returns. */
export interface QrImageImportOptions {
  readonly label?: string;
  readonly multiple?: boolean;
  /** Tried first on a PNG: the hidden record it keeps, read instead of the visible text. */
  readonly readHidden?: HiddenQrReader;
  onDecoded?(decoded: DecodedQrImage): string;
  onError?(message: string): void;
}

/** What the note under a field says first, before why an image's hidden record went unread. */
const READ_AS_ORDINARY = "Read as an ordinary QR code.";

/**
 * The note under a field after an import of an image whose hidden record went unread, so that a
 * decoy taken for a payload is never taken silently. It goes with the field's next edit, the next
 * import and Clear all.
 */
class UnreadHiddenRecordNote {
  readonly #element: HTMLParagraphElement;

  /** A note placed by its import, which watches `target` for the edits that end it. */
  constructor(document: Document, target: HTMLTextAreaElement) {
    this.#element = document.createElement("p");
    this.#element.className = "field-note qr-import-note";
    this.#element.setAttribute("role", "status");
    this.#element.hidden = true;
    for (const type of ["input", "change"]) target.addEventListener(type, () => this.clear());
    WipeRegistry.of(document).register(target, () => this.clear());
  }

  get element(): HTMLParagraphElement {
    return this.#element;
  }

  show(reason: string): void {
    this.#element.textContent = `${READ_AS_ORDINARY} ${reason}`;
    this.#element.hidden = false;
  }

  clear(): void {
    this.#element.textContent = "";
    this.#element.hidden = true;
  }
}

/** Owns one field's chooser and publication revisions through asynchronous image decoding. */
export class QrImageImport {
  readonly #target: HTMLTextAreaElement;
  readonly #options: QrImageImportOptions;
  readonly #inputs: FieldImportRevision;
  /** Only an import with a hidden reader has one: no other import leaves a record unread. */
  readonly #note: UnreadHiddenRecordNote | undefined;

  /** Installs local-only import; no callback or value publishes after the field lifetime changes. */
  constructor(document: Document, target: HTMLTextAreaElement, options: QrImageImportOptions = {}) {
    this.#target = target;
    this.#options = { ...options };
    this.#inputs = new FieldImportRevision(document, target);
    const choice = FileChoice.create(document, options.label ?? "Import QR image", {
      accept: "image/png,image/jpeg,image/webp,image/gif,image/bmp",
      multiple: options.multiple === true,
    });
    this.#note =
      options.readHidden === undefined ? undefined : new UnreadHiddenRecordNote(document, target);
    // The chooser right after its field, and the note under the button that imported.
    target.after(...choice.elements, ...(this.#note === undefined ? [] : [this.#note.element]));
    choice.onChoose(() => {
      this.#note?.clear();
      this.#inputs.revise();
      const files = choice.files;
      choice.clear();
      if (files.length === 0 || target.disabled || !target.isConnected) return;
      void this.#read(files, this.#inputs.capture());
    });
  }

  async #read(files: readonly File[], capture: FieldImportCapture): Promise<void> {
    using current = capture;
    const values: SecretValue<readonly string[]>[] = [];
    let unread: string | undefined;
    try {
      for (const file of files) {
        if (!current.current()) return;
        const decoded = await decodeQrImage(
          file,
          () => current.current(),
          this.#options.readHidden,
        );
        if (decoded === undefined) return;
        try {
          if (!current.current()) return;
          const value = this.#value(decoded);
          // A callback can synchronously edit the field or revoke the page lifetime.
          if (!current.current()) return;
          values.push(SecretValue.utf16Texts([value]));
          unread ??= decoded.hiddenUnread;
        } finally {
          decoded.binaryData?.fill(0);
        }
      }
      if (!current.current()) return;
      const incoming = values
        .flatMap((value) => value.value)
        .filter((value) => value.length > 0)
        .join("\n");
      this.#target.value = current.importedText(incoming, this.#options.multiple === true);
      this.#target.dispatchEvent(new Event("input", { bubbles: true }));
      // After the input event, whose listeners clear the note of the field's earlier text.
      if (unread !== undefined) this.#note?.show(unread);
    } catch (cause) {
      if (current.current())
        this.#options.onError?.(
          cause instanceof Error ? cause.message : "The QR image could not be decoded.",
        );
    } finally {
      for (const value of values) value.wipe();
    }
  }

  /** The field's text of one image; a refusal of it names a hidden record that went unread. */
  #value(decoded: DecodedQrImage): string {
    try {
      return this.#options.onDecoded?.(decoded) ?? qrText(decoded);
    } catch (cause) {
      if (decoded.hiddenUnread === undefined) throw cause;
      throw withUnreadReason(cause, decoded.hiddenUnread);
    }
  }
}

/** Thin browser installer; the class owns the operation, revisions and retained input lifetime. */
export function installQrImageImport(
  document: Document,
  target: HTMLTextAreaElement,
  options: QrImageImportOptions = {},
): void {
  new QrImageImport(document, target, options);
}
