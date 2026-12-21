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
/**
 * Opens the records with each permit the person supplied on its own: the recipient key first, then
 * the password, then the records alone (SSKR shares, or an Envelope with no protection). The first
 * that opens the content wins, so that a stale recipient key or an unrelated password no longer
 * hides a valid permit (AUD-035-FUN001). When none opens it, the refusal is that of the first
 * permit tried, which names what the person most likely meant.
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
      refusal ??= cause;
    }
  }
  // The Envelope module's own refusal, passed on unchanged for displayFailure.
  throw refusal;
}

export function recoverProtectedGordianSeedEnvelope(
  records: readonly string[],
  password = "",
  recipientPrivateKey = "",
): Uint8Array {
  initializeEnvelopeWasm();
  const joined = records.join("\n");
  return openWithEachPermit(password, recipientPrivateKey, (permitPassword, permitKey) =>
    recover_seed_envelope_advanced(joined, permitPassword, permitKey),
  );
}

interface RecoveredGordianSeedBundle {
  readonly entropy: Uint8Array;
  readonly bip39Passphrase?: string | undefined;
}

/**
 * The entropy and any BIP39 passphrase inside protected Seed Envelope records. Tries the recipient
 * key, then the password, then the records alone, and throws the first refusal when none opens
 * them. The caller wipes the entropy.
 */
export function recoverProtectedGordianSeedEnvelopeBundle(
  records: readonly string[],
  password = "",
  recipientPrivateKey = "",
): RecoveredGordianSeedBundle {
  initializeEnvelopeWasm();
  const joined = records.join("\n");
  const parsed = JSON.parse(
    openWithEachPermit(password, recipientPrivateKey, (permitPassword, permitKey) =>
      recover_seed_envelope_bundle_advanced(joined, permitPassword, permitKey),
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
