// The person's Blockfrost project ID: its shape, checked before any request, and the object that
// carries it so that no text, template or JSON can print it. The key is a credential the person
// can revoke at Blockfrost, not wallet material: it arrives as the text of a field and leaves as
// the text of a header, so it is held as text; JavaScript cannot erase a string (TS-07), and a
// byte copy would add a copy without erasing either.
import { bytesToHex, sha256 } from "@ckd/core/crypto.js";
import { CARDANO_ERRORS } from "./cardano-facts.js";

/**
 * The shape of a Blockfrost Cardano mainnet project ID: "mainnet" and 32 letters or digits.
 * Blockfrost documents only the prefix; a key of another form is refused until a live check has
 * seen that form, and the pattern is then widened to exactly it, never to any text.
 */
const MAINNET_PROJECT_ID = /^mainnet[0-9A-Za-z]{32}$/u;
/**
 * The prefixes of Blockfrost's project IDs of Cardano's test networks, each network having its own
 * project ID (OpenAPI "Available networks").
 */
const TEST_NETWORK_PROJECT_ID = /^(?:preprod|preview)[0-9A-Za-z]{32}$/u;
/** What a provider key turns into wherever it would become text. */
const REDACTED = "[Blockfrost project ID]";

/**
 * A Blockfrost Cardano mainnet project ID, checked at construction. Its text and its JSON read
 * "[Blockfrost project ID]", and the value sits in a private field, which JSON, templates and
 * Node's inspect do not show; only reveal() gives it, and only the request builder of the
 * Blockfrost reader calls it.
 */
export class ProviderKey {
  readonly #value: string;

  /**
   * Takes `text` as typed, without trimming: anything but the mainnet shape fails with
   * cardano.key-network (a preprod or preview ID) or cardano.key-shape, whose messages never
   * repeat the text, since a phrase pasted into the wrong field must not be shown or sent.
   */
  constructor(text: string) {
    if (!MAINNET_PROJECT_ID.test(text)) {
      throw TEST_NETWORK_PROJECT_ID.test(text)
        ? CARDANO_ERRORS.keyNetwork()
        : CARDANO_ERRORS.keyShape();
    }
    this.#value = text;
  }

  /** The project ID itself, for the project_id header of a Blockfrost request and nothing else. */
  reveal(): string {
    return this.#value;
  }

  /**
   * The SHA-256 digest of the project ID, in hex: what tells two projects apart where a reader keeps
   * a project's own state (its day's requests used up) without holding the ID. The ID's 32 letters
   * and digits are a random secret of about 190 bits, so the digest does not give it back.
   */
  projectDigest(): string {
    const bytes = new TextEncoder().encode(this.#value);
    try {
      return bytesToHex(sha256(bytes));
    } finally {
      bytes.fill(0);
    }
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }
}
