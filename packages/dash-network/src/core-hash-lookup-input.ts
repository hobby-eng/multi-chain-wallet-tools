// What a person types to look up one Dash Core transaction, or one masternode by its ProTx hash,
// read locally: txid:<64 hex> or protx:<64 hex>. A bare 64-hex value stays refused as a possible
// private key (public-input-guard.ts), because a transaction ID and a raw key have the same form;
// the prefix says which one the value is. No request, so that the Activity Viewer's Orchard
// boundary, which connects nowhere, can check a typed value with it.
import { assertPublicLookupInput } from "@ckd/secret-boundary/public-input-guard.js";

/** The kinds of hash lookup: a transaction by its ID, a masternode by its ProTx hash. */
export const CORE_HASH_LOOKUP_KINDS = ["transaction", "masternode"] as const;
/** What a hash lookup names. */
export type CoreHashLookupKind = (typeof CORE_HASH_LOOKUP_KINDS)[number];

/** A hash lookup read from typed text: its kind and the hash in lower case. */
export interface CoreHashLookup {
  readonly kind: CoreHashLookupKind;
  readonly hash: string;
}

/** The prefix a person writes before each kind's hash. */
export const CORE_HASH_PREFIXES: Readonly<Record<CoreHashLookupKind, string>> = {
  transaction: "txid",
  masternode: "protx",
};

const PREFIXED_HASH = /^(txid|protx)\s*:\s*(?:0x)?([0-9a-f]{64})$/iu;
const PREFIX = /^(?:txid|protx)\s*:/iu;

const ERRORS = {
  "core.hash.form": "Enter txid:<64-hex transaction ID> or protx:<64-hex ProTx hash>.",
  "core.hash.kind-transaction": "This type takes a transaction as txid:<64-hex transaction ID>.",
  "core.hash.kind-masternode": "This type takes a masternode as protx:<64-hex ProTx hash>.",
} as const;

/** Stable refusals of a hash lookup's text; none repeats the value. */
export type CoreHashLookupErrorCode = keyof typeof ERRORS;

/** A refused hash lookup; the value is never normalized or forwarded to a provider. */
export class CoreHashLookupError extends Error {
  constructor(readonly code: CoreHashLookupErrorCode) {
    super(ERRORS[code]);
    this.name = "CoreHashLookupError";
  }
}

/** The hash lookup that `value` is written as, or null; it reads the form, not private material. */
function hashLookupOf(value: string): CoreHashLookup | null {
  const [, prefix, hash] = PREFIXED_HASH.exec(value.trim()) ?? [];
  if (prefix === undefined || hash === undefined) return null;
  const kind: CoreHashLookupKind =
    prefix.toLowerCase() === CORE_HASH_PREFIXES.masternode ? "masternode" : "transaction";
  return { kind, hash: hash.toLowerCase() };
}

/**
 * `value` written the one way its lookup reads it, so that two spellings of one lookup are seen as
 * one: a hash lookup as its prefix and hash in lower case, without 0x or spaces; any other value as
 * it is. It reads the form only; the lookup itself still refuses private material first.
 */
export function canonicalCoreHashText(value: string): string {
  const lookup = hashLookupOf(value);
  return lookup === null ? value : `${CORE_HASH_PREFIXES[lookup.kind]}:${lookup.hash}`;
}

/** Whether `value` starts with txid: or protx:, so that Auto detection reads it as a hash lookup. */
export function hasCoreHashPrefix(value: string): boolean {
  return PREFIX.test(value.trim());
}

/**
 * Reads `value` as a hash lookup. Private material is refused first (PrivateMaterialError), any
 * other form as CoreHashLookupError; with `kind`, a hash of the other kind is refused too.
 */
export function normalizeCoreHashLookupInput(
  value: string,
  kind?: CoreHashLookupKind,
): CoreHashLookup {
  assertPublicLookupInput(value);
  const found = hashLookupOf(value);
  if (found === null) throw new CoreHashLookupError("core.hash.form");
  if (kind !== undefined && kind !== found.kind)
    throw new CoreHashLookupError(`core.hash.kind-${kind}`);
  return found;
}
