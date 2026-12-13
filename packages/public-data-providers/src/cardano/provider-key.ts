// The person's Demeter API key: its shape, checked before any request, and the object that carries
// it so that no text, template or JSON can print it. The key is a credential the person can revoke
// at Demeter, not wallet material: it arrives as the text of a field and leaves as the text of a
// header, so it is held as text; JavaScript cannot erase a string (TS-07), and a byte copy would
// add a copy without erasing either.
import { CARDANO_ERRORS } from "./cardano-facts.js";

/**
 * The shape of a Demeter API key that the reader sends: 16 to 128 letters, digits, "-" or "_".
 * Decided: Demeter documents no format for its keys, only that a key may stand as the first label
 * of a host name, so the shape admits the characters a header value and a host label share. A
 * spaced phrase and a single word of one fall outside it; what else it admits, a page screens as
 * it reads the field (provider-key-input.ts).
 */
const DEMETER_KEY = /^[0-9A-Za-z_-]{16,128}$/u;
/** What a provider key turns into wherever it would become text. */
const REDACTED = "[Demeter API key]";

/**
 * A Demeter API key of the shape above, checked at construction. Its text and its JSON read
 * "[Demeter API key]", and the value sits in a private field, which JSON, templates and Node's
 * inspect do not show; only reveal() gives it, and only the request builder of the Cardano reader
 * calls it.
 */
export class ProviderKey {
  readonly #value: string;

  /**
   * Takes `text` as typed, without trimming: anything but the shape fails with cardano.key-shape,
   * whose message never repeats the text, since a phrase pasted into the wrong field must not be
   * shown or sent.
   */
  constructor(text: string) {
    if (!DEMETER_KEY.test(text)) throw CARDANO_ERRORS.keyShape();
    this.#value = text;
  }

  /** The key itself, for the project_id header of a Cardano request and nothing else. */
  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }
}
