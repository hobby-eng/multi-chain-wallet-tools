import {
  create_seed_envelope,
  create_seed_envelope_advanced,
  derive_seed_recipient_keys,
  initSync,
  recover_seed_envelope,
  recover_seed_envelope_advanced,
  recover_seed_envelope_bundle_advanced,
} from "@ckd/recovery-envelope-wasm/recovery_envelope_wasm.js";
import wasmBytes from "@ckd/recovery-envelope-wasm/recovery_envelope_wasm_bg.wasm";
import { equalBytes } from "@ckd/core/bytes.js";
import { validateSskrGroups, type SskrGroupSpec } from "./sskr-groups.js";

let initialized = false;
function initializeEnvelopeWasm(): void {
  if (initialized) return;
  initSync({ module: wasmBytes });
  initialized = true;
}
interface GordianRecipientKeys {
  readonly privateKey: string;
  readonly publicKey: string;
}
export function createGordianSeedEnvelope(
  entropy: Uint8Array,
  name = "",
  note = "",
  password = "",
): string {
  initializeEnvelopeWasm();
  return create_seed_envelope(entropy, name, note, password);
}
export function recoverGordianSeedEnvelope(record: string, password = ""): Uint8Array {
  initializeEnvelopeWasm();
  return recover_seed_envelope(record, password);
}
/**
 * The X25519 recipient key pair of a 64-byte BIP39 seed, the private and public key in UR form, by
 * Blockchain Commons' derivation, so the BIP39 passphrase is part of it. Throws on a seed of
 * another length.
 */
export function deriveGordianRecipientKeys(bip39Seed: Uint8Array): GordianRecipientKeys {
  initializeEnvelopeWasm();
  return JSON.parse(derive_seed_recipient_keys(bip39Seed)) as GordianRecipientKeys;
}

interface GordianProtection {
  readonly password?: string;
  readonly bip39Passphrase?: string | undefined;
  readonly recipientPublicKeys?: readonly string[];
  readonly sskrGroupThreshold?: number | undefined;
  readonly sskrGroups?: readonly SskrGroupSpec[];
}
/**
 * The records of a Seed Envelope of `entropy`, one per array entry: encrypted with a new key that
 * the password, each recipient public key and each SSKR share set of `options` can open, with the
 * BIP39 passphrase inside when given. Throws on SSKR groups that validateSskrGroups refuses and on
 * a refusal of the Envelope WebAssembly.
 */
export function createProtectedGordianSeedEnvelope(
  entropy: Uint8Array,
  name: string,
  note: string,
  options: GordianProtection,
): string[] {
  initializeEnvelopeWasm();
  const groups = options.sskrGroups ?? [];
  const packedGroups = validateSskrGroups(options.sskrGroupThreshold, groups, {
    label: "Envelope SSKR",
    allowEmpty: true,
  });
  return create_seed_envelope_advanced(
    entropy,
    name,
    note,
    options.password ?? "",
    options.bip39Passphrase ?? "",
    (options.recipientPublicKeys ?? []).join("\n"),
    options.sskrGroupThreshold ?? 0,
    packedGroups,
  ).split("\n");
}
const UNRELATED_RECORDS =
  "The records do not all belong to one envelope. Restore one envelope at a time: its record, or its SSKR shares.";

/** Refusal of records that do not all open, with one permit, to one envelope's content. */
export class GordianEnvelopeRecordsError extends Error {
  readonly code = "envelope.records.unrelated";
  constructor() {
    super(UNRELATED_RECORDS);
    this.name = "GordianEnvelopeRecordsError";
  }
}

/**
 * What `open` gives for `records`, where every record belongs to it: each record, put first, opens
 * to the same content. The Envelope module opens only the first record with a key or a password,
 * and its SSKR join opens the first record with the first quorum it finds, so that a record of
 * another envelope, before or after, would otherwise decide the wallet (AUD-040-FUN005). Records of
 * two envelopes of the same content give the same wallet and are taken. Where the records do not
 * open, a record that opens when put first belongs to another envelope too; where none does, the
 * Envelope module's refusal of the records stands. `release` wipes what a check opened, and what
 * this refuses.
 */
function openTogether<T>(
  records: readonly string[],
  open: (joined: string) => T,
  same: (first: T, other: T) => boolean,
  release: (opened: T) => void,
): T {
  /** What the records open to with the record at `index` first; undefined where they do not. */
  const openFirst = (index: number): T | undefined => {
    const first = records.filter((_, other) => other === index);
    try {
      return open([...first, ...records.filter((_, other) => other !== index)].join("\n"));
    } catch {
      // The Envelope module refuses with a string, which needs no freeing.
      return undefined;
    }
  };
  let opened: T;
  try {
    opened = open(records.join("\n"));
  } catch (refusal) {
    for (let index = 1; index < records.length; index += 1) {
      const other = openFirst(index);
      if (other === undefined) continue;
      release(other);
      throw new GordianEnvelopeRecordsError();
    }
    throw refusal;
  }
  try {
    for (let index = 1; index < records.length; index += 1) {
      const other = openFirst(index);
      if (other === undefined) throw new GordianEnvelopeRecordsError();
      try {
        if (!same(opened, other)) throw new GordianEnvelopeRecordsError();
      } finally {
        release(other);
      }
    }
  } catch (cause) {
    release(opened);
    throw cause;
  }
  return opened;
}

/**
 * Opens the records with each permit the person supplied on its own: the recipient key first, then
 * the password, then the records alone (SSKR shares, or an Envelope with no protection). The first
 * that opens the content wins, so that a stale recipient key or an unrelated password no longer
 * hides a valid permit (AUD-035-FUN001). Records that a permit opens but that do not belong
 * together are refused at once: no other permit opens them all either. When none opens them, the
 * refusal is that of the first permit tried, which names what the person most likely meant.
 */
function openWithEachPermit<T>(
  password: string,
  recipientPrivateKey: string,
  open: (password: string, recipientPrivateKey: string) => T,
): T {
  const permits: (readonly [string, string])[] = [];
  if (recipientPrivateKey !== "") permits.push(["", recipientPrivateKey]);
  if (password !== "") permits.push([password, ""]);
  permits.push(["", ""]);
  let refusal: unknown;
  for (const [permitPassword, permitKey] of permits) {
    try {
      return open(permitPassword, permitKey);
    } catch (cause) {
      if (cause instanceof GordianEnvelopeRecordsError) throw cause;
      refusal ??= cause;
    }
  }
  // The Envelope module's own refusal, passed on unchanged for displayFailure.
  throw refusal;
}

/**
 * The entropy inside protected Seed Envelope records that all belong to one envelope. Tries the
 * recipient key, then the password, then the records alone, as the bundle does; the caller wipes
 * the entropy.
 */
export function recoverProtectedGordianSeedEnvelope(
  records: readonly string[],
  password = "",
  recipientPrivateKey = "",
): Uint8Array {
  initializeEnvelopeWasm();
  return openWithEachPermit(password, recipientPrivateKey, (permitPassword, permitKey) =>
    openTogether(
      records,
      (joined) => recover_seed_envelope_advanced(joined, permitPassword, permitKey),
      equalBytes,
      (entropy) => entropy.fill(0),
    ),
  );
}

interface RecoveredGordianSeedBundle {
  readonly entropy: Uint8Array;
  readonly bip39Passphrase?: string | undefined;
}

/**
 * The entropy and any BIP39 passphrase inside protected Seed Envelope records. Tries the recipient
 * key, then the password, then the records alone, and throws the first refusal when none opens
 * them, or GordianEnvelopeRecordsError for records of more than one envelope. The caller wipes the
 * entropy.
 */
export function recoverProtectedGordianSeedEnvelopeBundle(
  records: readonly string[],
  password = "",
  recipientPrivateKey = "",
): RecoveredGordianSeedBundle {
  initializeEnvelopeWasm();
  // The bundle's JSON, entropy and passphrase together, is compared whole: two envelopes of the
  // same entropy with different passphrases are two wallets.
  const parsed = JSON.parse(
    openWithEachPermit(password, recipientPrivateKey, (permitPassword, permitKey) =>
      openTogether(
        records,
        (joined) => recover_seed_envelope_bundle_advanced(joined, permitPassword, permitKey),
        (first, other) => first === other,
        () => undefined,
      ),
    ),
  ) as { entropy: number[]; bip39Passphrase: string | null };
  try {
    return {
      entropy: Uint8Array.from(parsed.entropy),
      ...(parsed.bip39Passphrase === null ? {} : { bip39Passphrase: parsed.bip39Passphrase }),
    };
  } finally {
    // The parsed numbers are a working copy of the entropy; only the returned bytes stay (SEC005).
    parsed.entropy.fill(0);
  }
}
