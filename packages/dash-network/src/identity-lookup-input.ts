// What a person may type to look up a Dash Platform Identity, read locally: an Identity ID, a
// public key or its HASH160, a registration transition's hash or a DPNS name. No request, so that
// the Activity Viewer's Orchard boundary, which connects nowhere, can check a typed value with it.
import { base58 } from "@scure/base";
import { BLS_KEY_HEX, COMPRESSED_KEY_HEX, HASH160_HEX, normalizedHex } from "@ckd/core/key-text.js";
import { bytesToHex, hash160, hexToBytes, secp256k1, wipe } from "@ckd/core/crypto.js";
import {
  assertPublicLookupInput,
  PrivateMaterialError,
} from "@ckd/secret-boundary/public-input-guard.js";
import { validateCoreAddress, validatePlatformAddress } from "./address-forms.js";
import { PlatformIdentifier } from "./platform-identifier.js";
import { canonicalTransitionHash } from "./platform-transition-hash.js";

const HEX_IDENTIFIER_PATTERN = /^[0-9a-f]{64}$/u;
const EXPLICIT_BLS_PUBLIC_KEY_PATTERN = /^bls:\s*(?:0x)?([0-9a-f]{96})$/iu;
const DPNS_NAME_PATTERN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.dash)?$/u;
const EXPLICIT_HEX_ID_PATTERN = /^idhex:\s*(?:0x)?([0-9a-f]{64})$/iu;
const EXPLICIT_REGISTRATION_TRANSACTION_PATTERN = /^(?:tx|transition):\s*(?:0x)?([0-9a-f]{64})$/iu;
/**
 * A bare value of only hex digits (hyphens, white space and 0x aside) this long or longer, half of a
 * 32-byte key, is never read as a DPNS name or an Identity ID: no one chooses such a name, and it
 * can be a part of a private or viewing key written in groups or wrapped around other lines. The
 * explicit DPNS form, name.dash, stays open.
 */
const KEY_PART_HEX_DIGITS = 32;
const KEY_PART_MESSAGE =
  "A bare hex value of 32 or more digits could be part of a private or viewing key and was erased without a network request. For a DPNS name use name.dash; for a public hex Identity ID use idhex:<hex>.";
/** How a batch writes a DPNS name, which the Viewer also tells where a batch was refused. */
export const BATCH_DPNS_NAME_ADVICE = "In a batch, write each DPNS name as name.dash.";
/**
 * The refusal of a DPNS name without .dash in a batch, where a bare name could be a line of a key
 * wrapped over the batch (normalizeBatchIdentityLookupInput).
 */
const BATCH_BARE_NAME_MESSAGE = `A bare name could be a line of a key wrapped over the batch, so it was not looked up. ${BATCH_DPNS_NAME_ADVICE}`;
/** The refusal of a Dash address, which a batch would otherwise read as a bare DPNS name. */
const BATCH_ADDRESS_MESSAGE =
  "A Dash address is no Identity lookup, so it was not looked up. Look it up with Auto detection or the Core or Platform type.";
const ADDRESS_CHECKS = [validateCoreAddress, validatePlatformAddress] as const;
const ADDRESS_NETWORKS = ["mainnet", "testnet"] as const;

/** The kinds of value an Identity lookup names. */
export const IDENTITY_LOOKUP_KINDS = [
  "identity-id",
  "identity-id-hex",
  "registration-transaction",
  "public-key-hash",
  "ecdsa-public-key",
  "bls-public-key",
  "dpns-name",
] as const;
/** What kind of value an Identity lookup names. */
export type IdentityLookupKind = (typeof IDENTITY_LOOKUP_KINDS)[number];

/** An Identity lookup read from typed text: its kind, a label for it and what it names. */
export interface NormalizedIdentityLookup {
  kind: IdentityLookupKind;
  label: string;
  identityId?: string;
  publicKeyHashHex?: string;
  publicKeyHex?: string;
  dpnsName?: string;
  registrationTransactionHash?: string;
}

/**
 * The canonical public value `lookup` names, by which its result is told from another's: a DPNS
 * name, an Identity ID in Base58 however it was typed, `tx:` and a registration transition's hash,
 * or a public key's HASH160 in hex.
 */
export function identityLookupValue(lookup: NormalizedIdentityLookup): string {
  const { dpnsName, identityId, registrationTransactionHash, publicKeyHashHex } = lookup;
  const value =
    dpnsName ??
    identityId ??
    (registrationTransactionHash === undefined
      ? publicKeyHashHex
      : `tx:${registrationTransactionHash}`);
  if (value === undefined) throw new Error("The Identity lookup names no public value.");
  return value;
}

/**
 * Reads `value` as an Identity lookup. Refuses private material, a bare 64- or 96-hex value and any
 * other bare value of KEY_PART_HEX_DIGITS hex digits or more as PrivateMaterialError, and any other
 * form with a message that does not repeat the value.
 */
export function normalizeIdentityLookupInput(value: string): NormalizedIdentityLookup {
  const trimmed = value.trim();
  const hex = normalizedHex(trimmed);
  if (HEX_IDENTIFIER_PATTERN.test(hex)) {
    throw new PrivateMaterialError(
      "A bare 64-character hex value could be a private key and was erased without a network request. " +
        "For a public hex Identity ID use idhex:<hex>; for a registration transition use tx:<hash>.",
    );
  }
  assertPublicLookupInput(value);
  const explicitHexIdentifier = trimmed.match(EXPLICIT_HEX_ID_PATTERN)?.[1]?.toLowerCase();
  if (explicitHexIdentifier !== undefined) {
    const bytes = hexToBytes(explicitHexIdentifier);
    try {
      return {
        kind: "identity-id-hex",
        label: "Hex Identity ID",
        identityId: base58.encode(bytes),
      };
    } finally {
      wipe(bytes);
    }
  }
  const registrationTransactionHash = canonicalTransitionHash(
    trimmed.match(EXPLICIT_REGISTRATION_TRANSACTION_PATTERN)?.[1],
  );
  if (registrationTransactionHash !== null) {
    return {
      kind: "registration-transaction",
      label: "Identity registration transition hash",
      registrationTransactionHash,
    };
  }
  const explicitBlsPublicKey = trimmed.match(EXPLICIT_BLS_PUBLIC_KEY_PATTERN)?.[1]?.toLowerCase();
  if (explicitBlsPublicKey !== undefined) {
    const bytes = hexToBytes(explicitBlsPublicKey);
    try {
      return {
        kind: "bls-public-key",
        label: "BLS12_381 public key",
        publicKeyHashHex: bytesToHex(hash160(bytes)),
        publicKeyHex: explicitBlsPublicKey,
      };
    } finally {
      wipe(bytes);
    }
  }
  if (HASH160_HEX.test(hex)) {
    return {
      kind: "public-key-hash",
      label: "Public-key HASH160",
      publicKeyHashHex: hex,
    };
  }
  if (COMPRESSED_KEY_HEX.test(hex)) {
    try {
      secp256k1.Point.fromHex(hex);
    } catch {
      throw new Error("The compressed secp256k1 public key is invalid.");
    }
    const bytes = hexToBytes(hex);
    try {
      return {
        kind: "ecdsa-public-key",
        label: "ECDSA_SECP256K1 public key",
        publicKeyHashHex: bytesToHex(hash160(bytes)),
        publicKeyHex: hex,
      };
    } finally {
      wipe(bytes);
    }
  }
  if (BLS_KEY_HEX.test(hex)) {
    throw new PrivateMaterialError(
      "A bare 96-character hex value is ambiguous with truncated viewing-key material and was erased " +
        "without a network request. For a BLS12_381 public key use bls:<hex>.",
    );
  }
  const digits = hex.replaceAll("-", "");
  if (/^[0-9a-f]+$/u.test(digits) && digits.length >= KEY_PART_HEX_DIGITS)
    throw new PrivateMaterialError(KEY_PART_MESSAGE);
  if (PlatformIdentifier.is(trimmed)) {
    return {
      kind: "identity-id",
      label: "Base58 Identity ID",
      identityId: trimmed,
    };
  }
  const name = trimmed.toLowerCase();
  if (DPNS_NAME_PATTERN.test(name)) {
    return {
      kind: "dpns-name",
      label: "DPNS name",
      dpnsName: name.endsWith(".dash") ? name : `${name}.dash`,
    };
  }
  throw new Error(
    "Enter a Base58 Identity ID, idhex:<hex ID>, tx:<registration hash>, 40-character HASH160, compressed ECDSA key, BLS key, or DPNS name.",
  );
}

/** Whether `value` is a Dash Core or Platform address of either network. */
function isDashAddress(value: string): boolean {
  return ADDRESS_CHECKS.some((check) =>
    ADDRESS_NETWORKS.some((network) => {
      try {
        check(value, network);
        return true;
      } catch {
        return false;
      }
    }),
  );
}

/**
 * Reads `value`, a line of a batch, as an Identity lookup (normalizeIdentityLookupInput), and also
 * refuses a DPNS name that does not end in .dash: a bare label takes almost any short text, a line
 * of a key wrapped over the batch in any of its formats included, and a list of names written
 * name.dash holds no such line. A Dash address, which is such a label too, is refused as no Identity
 * lookup. The single field takes a bare name as it is.
 */
export function normalizeBatchIdentityLookupInput(value: string): NormalizedIdentityLookup {
  const lookup = normalizeIdentityLookupInput(value);
  if (lookup.kind === "dpns-name" && !value.trim().toLowerCase().endsWith(".dash"))
    throw new Error(isDashAddress(value) ? BATCH_ADDRESS_MESSAGE : BATCH_BARE_NAME_MESSAGE);
  return lookup;
}
