// The Demeter API key as a page reads it from the person's field: screened for private material
// before it becomes a ProviderKey. The screen sits here, at the field, and not in ProviderKey, so
// that the Scanner's Network Worker, which takes only keys the vault has read so, holds no copy of
// the public-input guard.
import { assertPublicLookupInput } from "@ckd/secret-boundary/public-input-guard.js";
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import { CARDANO_ERRORS } from "./cardano-facts.js";
import { ProviderKey } from "./provider-key.js";

/**
 * Hex digits alone: entropy, a seed or a private key of any length in hex. Decided: refused as a
 * key, since what such a text can be outweighs a Demeter key of only hex digits, which no key seen
 * has been.
 */
const HEX_ONLY = /^(?:0x)?[0-9a-f]+$/iu;

/** Whether the public-input guard refuses `text` as private material. */
function holdsPrivateMaterial(text: string): boolean {
  try {
    assertPublicLookupInput(text);
    return false;
  } catch (cause) {
    if (isPrivateMaterialError(cause)) return true;
    throw cause;
  }
}

/**
 * The key that `text`, the field as typed, holds: refused as ProviderKey refuses a text of another
 * shape (cardano.key-shape), and a text of the shape that the public-input guard reads as private
 * material (an extended or WIF private key, a phrase run together, a CIP-5 secret key) or that
 * holds only hex digits with cardano.key-private. Neither message repeats the text.
 */
export function readProviderKey(text: string): ProviderKey {
  const key = new ProviderKey(text);
  if (HEX_ONLY.test(text) || holdsPrivateMaterial(text)) throw CARDANO_ERRORS.keyPrivate();
  return key;
}
