import { SecretValue } from "@ckd/core/secret-value.js";

/**
 * The most raw UTF-8 bytes of one phrase, container or repair-word field, or of a secret that MHFE
 * takes: the line MHFE's command line reads (TYPED_LINE_BYTES of MHFE's memory.rs). MHFE's browser
 * package refuses a longer secret itself, with SECRET_TOO_LONG (SECRET_BYTES of its
 * runtime/runtime.js), and MhfeRepair a container phrase or card of more UTF-16 units, with
 * INVALID_CONTAINER or INVALID_REPAIR_WORDS (TYPED_TEXT_LENGTH of its repair/repair.js); the core's
 * classes only check that a container is text. The package exports neither value, so the page
 * keeps this copy, which a test holds to SECRET_BYTES, to refuse a field before it keeps a copy of
 * the text. tooling/browser-cases/mhfe-input-lifecycle.mjs holds it once more (RAW_INPUT_BYTES),
 * which a Node script cannot import: a change goes to both.
 */
export const MHFE_INPUT_TEXT_BYTES = 8_192;

/** Stable host refusal of a malformed or oversized input. */
export class MhfeInputTextError extends Error {
  readonly code = "mhfe.input.admission";
  constructor(message = "The MHFE input could not be admitted.", cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "MhfeInputTextError";
  }
}

/** A lone surrogate: text that is no well-formed UTF-16 and has no UTF-8 form. */
const LONE_SURROGATE = /\p{Surrogate}/u;

/** The UTF-8 length of well-formed `text`, counted without encoding it. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** The most bytes as the page's messages write them: "8,192". */
const MOST_BYTES = MHFE_INPUT_TEXT_BYTES.toLocaleString("en-US");

/**
 * Why MHFE would refuse `text` as a secret, in the order its encoder checks (encodeSecret of its
 * runtime/runtime.js), or undefined when it takes it: more UTF-16 units than its line, refused at
 * once since each unit takes a UTF-8 byte at least, so a huge paste is never walked; a lone
 * surrogate (INVALID_PASSWORD_TEXT); then more UTF-8 bytes than its line (SECRET_TOO_LONG).
 */
function refusalOf(text: string): "tooLong" | "notText" | undefined {
  if (text.length > MHFE_INPUT_TEXT_BYTES) return "tooLong";
  if (LONE_SURROGATE.test(text)) return "notText";
  return utf8Length(text) > MHFE_INPUT_TEXT_BYTES ? "tooLong" : undefined;
}

/**
 * Refuses a secret that MHFE would refuse, a lone surrogate or more than MHFE's typed line as
 * UTF-8, before work of the page's own that would end in that refusal: a draw for MHFE's wallet
 * check, or the answer of a question that MHFE measures inside its own callback, where a refusal
 * ends the operation. `name` names the field in the message, which never repeats the text.
 */
export function requireMhfeSecret(text: string, name: string): void {
  const refusal = refusalOf(text);
  if (refusal === "tooLong")
    throw new MhfeInputTextError(`The ${name} is longer than ${MOST_BYTES} bytes: shorten it.`);
  if (refusal === "notText")
    throw new MhfeInputTextError(
      `The ${name} holds an unpaired surrogate, which is not valid text: type it again.`,
    );
}

/**
 * One borrowed MHFE phrase, container or repair-word field admitted before a retained copy.
 * Password/passphrase rules remain with their separate MHFE operations.
 */
export class MhfeInputText implements Disposable {
  readonly #value: SecretValue<string>;

  constructor(value: unknown) {
    if (typeof value !== "string") throw new MhfeInputTextError();
    const refusal = refusalOf(value);
    if (refusal === "notText") throw new MhfeInputTextError();
    if (refusal === "tooLong")
      throw new MhfeInputTextError(`The MHFE input is longer than ${MOST_BYTES} bytes.`);
    this.#value = SecretValue.text(value);
  }

  /** Refuses a new operation after this input's owned bytes have been wiped. */
  assertLive(): void {
    this.#value.assertLive();
  }

  /** A separately disposable snapshot for an operation that outlives its displayed source. */
  copy(): MhfeInputText {
    return this.use((text) => new MhfeInputText(text));
  }

  /** Supplies a temporary string in a synchronous adapter frame, including calls returning promises. */
  use<Result>(action: (text: string) => Result): Result {
    return action(this.#value.value);
  }

  /** Drops owned bytes; runtime copies and strings previously given to a caller cannot be recalled. */
  wipe(): void {
    this.#value.wipe();
  }

  /** Ends the borrowed input lifetime, including failed or cancelled operations. */
  [Symbol.dispose](): void {
    this.wipe();
  }
}

/** Refuses sharing ownership of one snapshot between overlapping operations. */
export class MhfeInputLifetimeError extends Error {
  readonly code = "mhfe.input.owned";
  constructor() {
    super("The MHFE input already belongs to an active operation.");
    this.name = "MhfeInputLifetimeError";
  }
}

/**
 * Owns active borrowed inputs until completion or explicit retirement, whichever comes first.
 * Retirement wipes managed bytes immediately, even while a worker's reply remains pending.
 * Previously supplied strings and copies inside the worker remain outside this owner's control.
 */
export class MhfeInputLifetime implements Disposable {
  readonly #active = new Set<MhfeInputText>();

  /** Takes sole ownership; always wipes on completion, failure or an intervening wipe(). */
  async hold<Result>(
    input: MhfeInputText,
    action: (input: MhfeInputText) => Promise<Result>,
  ): Promise<Result> {
    input.assertLive();
    if (this.#active.has(input)) throw new MhfeInputLifetimeError();
    this.#active.add(input);
    try {
      return await action(input);
    } finally {
      input.wipe();
      this.#active.delete(input);
    }
  }

  /** Retires current operations; subsequent operations receive their own independent lifetime. */
  wipe(): void {
    const active = Array.from(this.#active);
    this.#active.clear();
    for (const input of active) input.wipe();
  }

  /** Wipes every still-pending input when the host owning this registry ends. */
  [Symbol.dispose](): void {
    this.wipe();
  }
}
