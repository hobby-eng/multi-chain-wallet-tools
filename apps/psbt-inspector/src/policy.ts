import { bytesToHex, hash160, hexToBytes, secp256k1, sha256 } from "@ckd/core/crypto.js";
import { descriptorChecksum } from "@ckd/core/descriptor-checksum.js";
import { assertStagedDescriptorKeys, type StagedDescriptorKeys } from "./staged-descriptor-keys.js";
import { buildCustomMiniscriptPolicy, type CustomMiniscriptContext } from "./custom-miniscript.js";
import { compilePolicyMiniscript } from "./miniscript-engine.js";
import { assertCoreMiniscript } from "./core-miniscript-rules.js";
import { fragmentBodies } from "./balanced-syntax.js";
import { signatureThreshold } from "./signature-threshold.js";
import { repeatedPublicKeys } from "./descriptor-key-identity.js";
import { analyzeMusigDescriptor } from "./musig-descriptor.js";
import type { HashlockKind } from "./descriptor-fragments.js";
import type { PsbtChain, PsbtNetwork } from "./psbt.js";
import { CONSENSUS_LIMITS, redeemScriptLimit } from "./consensus-limits.js";
import { PolicyLock, type LockKind } from "./policy-lock.js";
import { InspectorNetworkProfile } from "./network-profile.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { multisigImportRefusal } from "./multisig-import.js";
import type { InspectorCoin, PolicyWrapper } from "./inspector-coin.js";
import { defined } from "@ckd/core/defined.js";

export type { LockKind } from "./policy-lock.js";
import { admitPolicyChoices, type PolicyMode } from "./policy-choices.js";

export type { PolicyMode } from "./policy-choices.js";

export interface PolicyRequest {
  readonly chain: PsbtChain;
  readonly network: PsbtNetwork;
  readonly required: number;
  readonly publicKeys: readonly string[];
  readonly keyOrder?: "supplied" | "bip67";
  readonly lockKind: LockKind;
  readonly lockValue: number;
  readonly bitcoinWrapper: "p2wsh" | "p2sh" | "p2tr" | "p2tr-musig2";
  readonly mode?: PolicyMode;
  readonly recoveryPublicKey?: string;
  readonly recoveryPublicKeys?: readonly string[];
  readonly recoveryRequired?: number;
  readonly secondLockKind?: LockKind;
  readonly secondLockValue?: number;
  readonly emergencyPublicKeys?: readonly string[];
  readonly emergencyRequired?: number;
  readonly hashKind?: HashlockKind;
  readonly hashDigest?: string;
  readonly stagedDescriptorKeys?: StagedDescriptorKeys;
  readonly customMiniscript?: string;
  readonly customContext?: CustomMiniscriptContext;
}

/** One signing branch's threshold, as the compiled policy commits it. */
export interface PolicyThreshold {
  readonly branch: "Primary" | "Recovery" | "Emergency" | "Decayed" | "Expanded";
  readonly required: number;
  readonly keys: number;
}

interface BuiltPolicy {
  readonly redeemScript: Uint8Array;
  readonly scriptPubKey: Uint8Array;
  readonly address: string;
  readonly spendingRequirement: string;
  readonly compatibility: string;
  readonly keyOrder: "supplied" | "bip67";
  readonly policyExpression: string;
  readonly descriptor: string;
  readonly miniscript: string;
  readonly miniscriptAsm: string;
  readonly miniscriptAnalysis: string;
  /**
   * The branches' thresholds, primary first, from the values the policy compiled rather than from
   * form fields a mode leaves unused (AUD-034-UI001). Empty for custom Miniscript.
   */
  readonly thresholds: readonly PolicyThreshold[];
}

function validatePublicKeys(values: readonly string[]): Uint8Array[] {
  const maximum = CONSENSUS_LIMITS.maximumCheckMultisigKeys;
  if (values.length < 1 || values.length > maximum)
    throw new Error(`Enter from 1 to ${maximum} compressed public keys.`);
  const seen = new Set<string>();
  return values.map((value, index) => {
    const normalized = value.trim().toLowerCase();
    if (
      /^[xt]pub[1-9a-hj-np-za-km-z]+$/u.test(normalized) ||
      /^\[[0-9a-f]{8}\/[^]+\][xt]pub/u.test(normalized)
    ) {
      throw new Error(
        `Public key ${index + 1} is an account xpub, not a compressed child public key. Use Multisig wallet -> Deterministic ranged wallet for xpubs, or paste a derived 33-byte child public key that starts with 02 or 03.`,
      );
    }
    if (!/^(02|03)[0-9a-f]{64}$/u.test(normalized))
      throw new Error(`Public key ${index + 1} must be a compressed 33-byte secp256k1 key.`);
    if (seen.has(normalized)) throw new Error(`Public key ${index + 1} duplicates an earlier key.`);
    seen.add(normalized);
    const bytes = hexToBytes(normalized);
    try {
      secp256k1.Point.fromBytes(bytes);
    } catch {
      throw new Error(`Public key ${index + 1} is not a valid secp256k1 point.`);
    }
    return bytes;
  });
}

function orderedPolicyKeys(
  values: readonly string[],
  keyOrder: "supplied" | "bip67",
  tapscript: boolean,
): Uint8Array[] {
  const keys = validatePublicKeys(values).map((key) => (tapscript ? key.slice(1) : key));
  if (tapscript && new Set(keys.map(bytesToHex)).size !== keys.length) {
    throw new Error("Taproot participant keys must have distinct x-only public keys.");
  }
  return keys.sort((left, right) =>
    keyOrder === "bip67" ? bytesToHex(left).localeCompare(bytesToHex(right)) : 0,
  );
}

function orderKeyBytes(keys: readonly Uint8Array[], keyOrder: "supplied" | "bip67"): Uint8Array[] {
  return [...keys].sort((left, right) =>
    keyOrder === "bip67" ? bytesToHex(left).localeCompare(bytesToHex(right)) : 0,
  );
}

function multisigMiniscript(
  keys: readonly Uint8Array[],
  required: number,
  tapscript: boolean,
): string {
  return `${tapscript ? "multi_a" : "multi"}(${required},${keys.map(bytesToHex).join(",")})`;
}

function signingMiniscript(
  keys: readonly Uint8Array[],
  required: number,
  tapscript: boolean,
): string {
  return keys.length === 1 && required === 1
    ? `pk(${bytesToHex(defined(keys[0]))})`
    : multisigMiniscript(keys, required, tapscript);
}

function lockedMiniscript(inner: string, lock: PolicyLock): string {
  return lock.fragment.length === 0 ? inner : `and_v(v:${lock.fragment},${inner})`;
}

function checksummedDescriptor(payload: string): string {
  return `${payload}#${descriptorChecksum(payload)}`;
}

/**
 * BIP341's unspendable internal key H, the SHA-256 of the uncompressed generator point. Deliberate
 * copy of Scure BTC Signer's taprootNumsKey(), which custom-miniscript.ts takes: this module is in
 * every build, Dash's included, whose passport names no Scure BTC Signer, so it does not import
 * that library. A test keeps both keys equal (policy-staged-keys.test.ts).
 */
function taprootNumsKey(): Uint8Array {
  return sha256(secp256k1.Point.BASE.toBytes(false));
}

/** What every preset reads: the request and its ordered primary keys. */
interface PresetContext {
  readonly request: PolicyRequest;
  readonly mode: PolicyMode;
  readonly keys: readonly Uint8Array[];
  readonly keyOrder: "supplied" | "bip67";
  readonly tapscript: boolean;
  /**
   * Whether the policy must be sane Miniscript, as Bitcoin Core reads P2WSH and Tapscript: no key
   * may appear twice, so a preset over the same keys is written with thresh().
   */
  readonly distinctKeys: boolean;
  readonly primaryExpression: string;
  readonly primaryMiniscript: string;
}

/** A preset's policy, before compilation; a descriptor body only where keys stay portable. */
interface PresetPolicy {
  readonly requirement: string;
  readonly policyExpression: string;
  readonly miniscript: string;
  readonly portableDescriptorBody: string | null;
  /** The thresholds of the branches besides the primary signers. */
  readonly laterThresholds: readonly PolicyThreshold[];
}

/**
 * A preset's recovery keys, in its key order, and their threshold: the one entered, or by default
 * as many as the primary threshold where there are enough keys. `label` names the branch when the
 * threshold is refused.
 */
function recoveryBranch(
  preset: PresetContext,
  label = "Recovery",
): { readonly keys: Uint8Array[]; readonly required: number } {
  const { request, keyOrder, tapscript } = preset;
  const keys = orderedPolicyKeys(request.recoveryPublicKeys ?? [], keyOrder, tapscript);
  const required = signatureThreshold(
    request.recoveryRequired ?? Math.min(request.required, keys.length),
    keys.length,
    label,
  );
  return { keys, required };
}

/** HTLC-like: the primary signers with a hash preimage, or recovery signers after the lock. */
function htlcPreset(preset: PresetContext): PresetPolicy {
  const { request, keys, tapscript, primaryExpression } = preset;
  if (request.lockKind === "none")
    throw new Error("An HTLC-like fallback branch requires an absolute or relative timelock.");
  const { keys: recoveryKeys, required: recoveryRequired } = recoveryBranch(preset);
  const hashKind = request.hashKind ?? "sha256";
  // The digest's length is checked with every other fragment argument when the policy compiles
  // (miniscript-arguments.ts), before anything is shown.
  const digest = (request.hashDigest ?? "").trim().toLowerCase();
  const delayed = new PolicyLock(request.lockKind, request.lockValue);
  const recoveryExpression = `${recoveryRequired}-of-${recoveryKeys.length}`;
  const requirement = `${request.required}-of-${keys.length} plus an exact 32-byte ${hashKind} preimage immediately OR ${recoveryExpression} after: ${delayed.requirement}`;
  const policyExpression = `htlc(primary:${primaryExpression}+${hashKind}:${digest},fallback:${delayed.expression(recoveryExpression)})`;
  const miniscript = `andor(${signingMiniscript(keys, request.required, tapscript)},${hashKind}(${digest}),${lockedMiniscript(signingMiniscript(recoveryKeys, recoveryRequired, tapscript), delayed)})`;
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [
      { branch: "Recovery", required: recoveryRequired, keys: recoveryKeys.length },
    ],
  };
}

/** The primary signers at once, or one recovery key after the lock. */
function delayedRecoveryPreset(preset: PresetContext): PresetPolicy {
  const { request, keys, tapscript, primaryExpression, primaryMiniscript } = preset;
  if (request.lockKind === "none")
    throw new Error("A delayed recovery branch requires an absolute or relative timelock.");
  const recoveryInputs = request.recoveryPublicKeys ?? [request.recoveryPublicKey ?? ""];
  if (recoveryInputs.length !== 1)
    throw new Error("Delayed recovery requires exactly one recovery key.");
  const recoveryKey = defined(orderedPolicyKeys(recoveryInputs, "supplied", tapscript)[0]);
  const delayed = new PolicyLock(request.lockKind, request.lockValue);
  const requirement = `${request.required}-of-${keys.length} immediately OR recovery key after: ${delayed.requirement}`;
  const policyExpression = `or(${primaryExpression},${delayed.expression("recovery-key")})`;
  const miniscript = `or_i(${primaryMiniscript},${lockedMiniscript(`pk(${bytesToHex(recoveryKey)})`, delayed)})`;
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [{ branch: "Recovery", required: 1, keys: 1 }],
  };
}

/** The primary signers at once, or a recovery or backup committee after the lock. */
function delayedCommitteePreset(preset: PresetContext): PresetPolicy {
  const { request, keys, tapscript, primaryExpression, primaryMiniscript, mode } = preset;
  if (request.lockKind === "none")
    throw new Error(
      "A delayed recovery or backup branch requires an absolute or relative timelock.",
    );
  const { keys: recoveryKeys, required: recoveryRequired } = recoveryBranch(
    preset,
    mode === "backup-committee" ? "Backup committee" : "Recovery",
  );
  const delayed = new PolicyLock(request.lockKind, request.lockValue);
  const requirement =
    mode === "backup-committee"
      ? `${request.required}-of-${keys.length} primary committee immediately OR ${recoveryRequired}-of-${recoveryKeys.length} backup committee after: ${delayed.requirement}`
      : `${request.required}-of-${keys.length} immediately OR ${recoveryRequired}-of-${recoveryKeys.length} recovery keys after: ${delayed.requirement}`;
  const policyExpression =
    mode === "backup-committee"
      ? `or(primary:${primaryExpression},${delayed.expression(`backup:${recoveryRequired}-of-${recoveryKeys.length}`)})`
      : `or(${primaryExpression},${delayed.expression(`recovery:${recoveryRequired}-of-${recoveryKeys.length}`)})`;
  const miniscript = `or_i(${primaryMiniscript},${lockedMiniscript(multisigMiniscript(recoveryKeys, recoveryRequired, tapscript), delayed)})`;
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [
      { branch: "Recovery", required: recoveryRequired, keys: recoveryKeys.length },
    ],
  };
}

/**
 * A thresh() of `required` over each key once and the given extra conditions: the first key as
 * pk(), each further key as s:pk(), each condition as it is written (wrapped to W already).
 */
function thresholdMiniscript(
  required: number,
  keys: readonly Uint8Array[],
  conditions: readonly string[],
): string {
  const signers = keys.map((key, index) => `${index === 0 ? "" : "s:"}pk(${bytesToHex(key)})`);
  return `thresh(${[required, ...signers, ...conditions].join(",")})`;
}

/**
 * One satisfied lock per signature the threshold lets go after it (Miniscript's sln:older idiom):
 * before the lock none counts, after it each stands in for one signature.
 */
function lockStandIns(lock: PolicyLock, count: number): string[] {
  return Array.from({ length: count }, () => `sln:${lock.fragment}`);
}

/** The primary threshold at once, or a lower threshold of the same keys after the lock. */
function decayingPreset(preset: PresetContext): PresetPolicy {
  const { request, keys, tapscript, primaryExpression, primaryMiniscript } = preset;
  if (request.lockKind === "none") throw new Error("Decaying multisig requires a timelock.");
  if (request.required < 2)
    throw new Error(
      "Decaying multisig needs at least 2 required signatures, to lower after the lock.",
    );
  const recoveryRequired = signatureThreshold(
    request.recoveryRequired ?? request.required - 1,
    request.required - 1,
    "Decayed",
  );
  const delayed = new PolicyLock(request.lockKind, request.lockValue);
  const requirement = `${request.required}-of-${keys.length} immediately OR decays to ${recoveryRequired}-of-${keys.length} after: ${delayed.requirement}`;
  const policyExpression = `or(${primaryExpression},${delayed.expression(`decayed:${recoveryRequired}-of-${keys.length}`)})`;
  const miniscript = preset.distinctKeys
    ? thresholdMiniscript(
        request.required,
        keys,
        lockStandIns(delayed, request.required - recoveryRequired),
      )
    : `or_i(${primaryMiniscript},${lockedMiniscript(multisigMiniscript(keys, recoveryRequired, tapscript), delayed)})`;
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [{ branch: "Decayed", required: recoveryRequired, keys: keys.length }],
  };
}

/** The primary signers at once, or a threshold over the primary and extra keys after the lock. */
function expandingPreset(preset: PresetContext): PresetPolicy {
  const { request, keys, keyOrder, tapscript, primaryExpression, primaryMiniscript } = preset;
  if (request.lockKind === "none") throw new Error("Expanding multisig requires a timelock.");
  const recoveryKeys = orderedPolicyKeys(request.recoveryPublicKeys ?? [], keyOrder, tapscript);
  const primaryKeySet = new Set(keys.map(bytesToHex));
  const duplicate = recoveryKeys.find((key) => primaryKeySet.has(bytesToHex(key)));
  if (duplicate !== undefined)
    throw new Error(
      `Expanding multisig additional key duplicates a primary key: ${bytesToHex(duplicate)}.`,
    );
  const expandedKeys = orderKeyBytes([...keys, ...recoveryKeys], keyOrder);
  const recoveryRequired = signatureThreshold(
    request.recoveryRequired ?? request.required,
    expandedKeys.length,
    "Expanded",
  );
  const delayed = new PolicyLock(request.lockKind, request.lockValue);
  const requirement = `${request.required}-of-${keys.length} immediately OR expands to ${recoveryRequired}-of-${expandedKeys.length} after: ${delayed.requirement}`;
  const policyExpression = `or(${primaryExpression},${delayed.expression(`expanded:${recoveryRequired}-of-${expandedKeys.length}`)})`;
  const miniscript = preset.distinctKeys
    ? expandingThreshold(preset, recoveryKeys, recoveryRequired, delayed)
    : `or_i(${primaryMiniscript},${lockedMiniscript(multisigMiniscript(expandedKeys, recoveryRequired, tapscript), delayed)})`;
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [
      { branch: "Expanded", required: recoveryRequired, keys: expandedKeys.length },
    ],
  };
}

/**
 * An expanding policy without a repeated key: the primary keys count at once, each extra key only
 * after the lock (anl:and_v(v:pk(K),lock)), and locks stand in for the signatures a lower later
 * threshold lets go. A later threshold above the immediate one has no such form.
 */
function expandingThreshold(
  preset: PresetContext,
  recoveryKeys: readonly Uint8Array[],
  recoveryRequired: number,
  delayed: PolicyLock,
): string {
  const { request, keys } = preset;
  if (recoveryRequired > request.required)
    throw new Error(
      `The expanded threshold must be at most the immediate threshold (${request.required}) in a P2WSH or Taproot policy, where Miniscript cannot use a key twice.`,
    );
  const laterKeys = recoveryKeys.map(
    (key) => `anl:and_v(v:pk(${bytesToHex(key)}),${delayed.fragment})`,
  );
  return thresholdMiniscript(request.required, keys, [
    ...laterKeys,
    ...lockStandIns(delayed, request.required - recoveryRequired),
  ]);
}

/** The roles of a staged recovery's three descriptor keys, in the order the request gives them. */
const STAGED_KEY_ROLES = ["primary", "first recovery", "second recovery"] as const;

/**
 * Refuses staged descriptor keys that give one public key on either multipath branch, at the
 * address's index or at index 0, the first of the range. The address is built on one branch, but
 * the exported descriptor holds both, and Bitcoin Core reads its Miniscript with no key repeated:
 * X/<0;1>/* and X/1/* differ on branch 0 and repeat on branch 1 (AUD-041-FUN001).
 */
function assertStagedKeysApart(
  expressions: readonly [string, string, string],
  network: PsbtNetwork,
  wildcardIndex: number,
  tapscript: boolean,
): void {
  for (const index of new Set([wildcardIndex, 0])) {
    const [repeated] = repeatedPublicKeys(expressions, network, [0, 1], index, tapscript);
    if (repeated !== undefined)
      throw new Error(
        `Bitcoin Core refuses this Miniscript policy: on branch ${repeated.branch} the ${repeated.keys.map((place) => STAGED_KEY_ROLES[place - 1]).join(" and ")} descriptor keys give the same public key. Nothing was built.`,
      );
  }
}

/** One primary key at once, a first recovery key after one lock, a second after another. */
function stagedRecoveryPreset(preset: PresetContext): PresetPolicy {
  const { request, keys, tapscript } = preset;
  let portableDescriptorBody: string | null = null;
  if (keys.length !== 1 || request.required !== 1)
    throw new Error(
      "Staged recovery requires exactly one primary key and one required primary signature.",
    );
  const primaryKey = defined(keys[0]);
  if (
    request.lockKind === "none" ||
    request.secondLockKind === undefined ||
    request.secondLockKind === "none"
  ) {
    throw new Error("Staged recovery requires both first and second timelocks.");
  }
  const recoveryKey = orderedPolicyKeys(request.recoveryPublicKeys ?? [], "supplied", tapscript)[0];
  const emergencyKey = orderedPolicyKeys(
    request.emergencyPublicKeys ?? [],
    "supplied",
    tapscript,
  )[0];
  if (recoveryKey === undefined || (request.recoveryPublicKeys?.length ?? 0) !== 1)
    throw new Error("Staged recovery requires exactly one first recovery key.");
  if (emergencyKey === undefined || (request.emergencyPublicKeys?.length ?? 0) !== 1)
    throw new Error("Staged recovery requires exactly one second recovery key.");
  const first = new PolicyLock(request.lockKind, request.lockValue);
  const second = new PolicyLock(request.secondLockKind, request.secondLockValue ?? 0);
  const requirement = `Primary key immediately OR first recovery key after: ${first.requirement} OR second recovery key after: ${second.requirement}`;
  const policyExpression = `or(primary-key,${first.expression("first-recovery-key")},${second.expression("second-recovery-key")})`;
  const recoveryCheck = `${tapscript ? "pk" : "pkh"}(${bytesToHex(recoveryKey)})`;
  const emergencyCheck = `${tapscript ? "pk" : "pkh"}(${bytesToHex(emergencyKey)})`;
  const miniscript = `or_d(pk(${bytesToHex(primaryKey)}),or_i(and_v(v:${recoveryCheck},${first.fragment}),and_v(v:${emergencyCheck},${second.fragment})))`;
  if (request.stagedDescriptorKeys !== undefined) {
    const descriptorKeys = {
      primary: request.stagedDescriptorKeys.primary.trim().replaceAll("\\*", "*"),
      recovery: request.stagedDescriptorKeys.recovery.trim().replaceAll("\\*", "*"),
      emergency: request.stagedDescriptorKeys.emergency.trim().replaceAll("\\*", "*"),
    };
    const keys = [primaryKey, recoveryKey, emergencyKey] as const;
    assertStagedDescriptorKeys(request.stagedDescriptorKeys, keys, request.network, tapscript);
    if (preset.distinctKeys)
      assertStagedKeysApart(
        [descriptorKeys.primary, descriptorKeys.recovery, descriptorKeys.emergency],
        request.network,
        request.stagedDescriptorKeys.wildcardIndex ?? 0,
        tapscript,
      );
    const recoveryFunction = tapscript ? "pk" : "pkh";
    portableDescriptorBody = `or_d(pk(${descriptorKeys.primary}),or_i(and_v(v:${recoveryFunction}(${descriptorKeys.recovery}),${first.fragment}),and_v(v:${recoveryFunction}(${descriptorKeys.emergency}),${second.fragment})))`;
  }
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody,
    // Staged recovery is fixed to 1-of-1 branches, whatever the hidden threshold fields hold.
    laterThresholds: [
      { branch: "Recovery", required: 1, keys: 1 },
      { branch: "Emergency", required: 1, keys: 1 },
    ],
  };
}

/** The primary signers at once, recovery signers after one lock, emergency signers after another. */
function escalatingPreset(preset: PresetContext): PresetPolicy {
  const { request, keys, keyOrder, tapscript, primaryExpression, primaryMiniscript } = preset;
  if (
    request.lockKind === "none" ||
    request.secondLockKind === undefined ||
    request.secondLockKind === "none"
  ) {
    throw new Error("Escalating recovery requires both first and second timelocks.");
  }
  const { keys: recoveryKeys, required: recoveryRequired } = recoveryBranch(preset);
  const emergencyKeys = orderedPolicyKeys(request.emergencyPublicKeys ?? [], keyOrder, tapscript);
  const emergencyRequired = signatureThreshold(
    request.emergencyRequired ?? Math.min(recoveryRequired, emergencyKeys.length),
    emergencyKeys.length,
    "Emergency",
  );
  const first = new PolicyLock(request.lockKind, request.lockValue);
  const second = new PolicyLock(request.secondLockKind, request.secondLockValue ?? 0);
  const requirement = `${request.required}-of-${keys.length} immediately OR ${recoveryRequired}-of-${recoveryKeys.length} after first lock (${first.requirement}) OR ${emergencyRequired}-of-${emergencyKeys.length} after second lock (${second.requirement})`;
  const policyExpression = `or(${primaryExpression},${first.expression(`recovery:${recoveryRequired}-of-${recoveryKeys.length}`)},${second.expression(`emergency:${emergencyRequired}-of-${emergencyKeys.length}`)})`;
  const miniscript = `or_i(${primaryMiniscript},or_i(${lockedMiniscript(multisigMiniscript(recoveryKeys, recoveryRequired, tapscript), first)},${lockedMiniscript(multisigMiniscript(emergencyKeys, emergencyRequired, tapscript), second)}))`;
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [
      { branch: "Recovery", required: recoveryRequired, keys: recoveryKeys.length },
      { branch: "Emergency", required: emergencyRequired, keys: emergencyKeys.length },
    ],
  };
}

/** The primary signers, after the lock when there is one. */
function lockedPreset(preset: PresetContext): PresetPolicy {
  const { request, primaryExpression, primaryMiniscript } = preset;
  const locked = new PolicyLock(request.lockKind, request.lockValue);
  const requirement = locked.requirement;
  const policyExpression = locked.expression(primaryExpression);
  const miniscript = lockedMiniscript(primaryMiniscript, locked);
  return {
    requirement,
    policyExpression,
    miniscript,
    portableDescriptorBody: null,
    laterThresholds: [],
  };
}

/** The spending policy of the preset `preset.mode`. */
function presetPolicy(preset: PresetContext): PresetPolicy {
  switch (preset.mode) {
    case "htlc":
      return htlcPreset(preset);
    case "delayed-recovery":
      return delayedRecoveryPreset(preset);
    case "delayed-recovery-multisig":
    case "backup-committee":
      return delayedCommitteePreset(preset);
    case "decaying-multisig":
      return decayingPreset(preset);
    case "expanding-multisig":
      return expandingPreset(preset);
    case "staged-recovery":
      return stagedRecoveryPreset(preset);
    case "escalating-recovery":
      return escalatingPreset(preset);
    default:
      return lockedPreset(preset);
  }
}

/** A cooperative N-of-N Taproot key-path output (BIP327 MuSig2, BIP390 musig() descriptor). */
function musig2Policy(
  request: PolicyRequest,
  sourceKeys: readonly Uint8Array[],
  keyOrder: "supplied" | "bip67",
  mode: PolicyMode,
): BuiltPolicy {
  if (mode !== "locked-multisig" || request.lockKind !== "none") {
    throw new Error(
      "MuSig2 key-path construction is a cooperative N-of-N spend and cannot represent the selected script policy or timelock.",
    );
  }
  if (request.required !== sourceKeys.length) {
    throw new Error(
      `MuSig2 key-path construction requires all ${sourceKeys.length} participants; it is not M-of-N multisig.`,
    );
  }
  const descriptorBody = `tr(musig(${sourceKeys.map(bytesToHex).join(",")}))`;
  const analysis = analyzeMusigDescriptor(descriptorBody, request.network, 0);
  if (
    analysis?.address === null ||
    analysis?.address === undefined ||
    analysis.outputScript === null
  ) {
    throw new Error("MuSig2 aggregate key could not be converted to a Taproot output.");
  }
  return {
    redeemScript: new Uint8Array(),
    scriptPubKey: hexToBytes(analysis.outputScript),
    address: analysis.address,
    spendingRequirement: `All ${sourceKeys.length} participants cooperate in one BIP327 MuSig2 aggregate Schnorr signature; this is N-of-N, not script multisig.`,
    compatibility:
      "Bitcoin Taproot key-path MuSig2 output using a BIP390 musig() descriptor. Spending requires a signer that implements the MuSig2 nonce and partial-signature protocol; ordinary PSBT multisig signing is not sufficient.",
    keyOrder,
    policyExpression: `musig2(${sourceKeys.length}-of-${sourceKeys.length})`,
    descriptor: checksummedDescriptor(descriptorBody),
    miniscript: "Not applicable: this is a Taproot key-path spend.",
    miniscriptAsm: "No Tapscript leaf.",
    miniscriptAnalysis: `BIP327 KeySort + KeyAgg produced aggregate x-only key ${defined(analysis.keys[0]).aggregateXOnlyKey}.`,
    thresholds: [{ branch: "Primary", required: sourceKeys.length, keys: sourceKeys.length }],
  };
}

/** The output of a compiled policy in the request's wrapper: P2TR, P2WSH, or P2SH. */
function policyOutput(
  request: PolicyRequest,
  miniscript: string,
  redeemScript: Uint8Array,
): { scriptPubKey: Uint8Array; address: string; taprootDescriptor: string | null } {
  let scriptPubKey: Uint8Array;
  let address: string;
  let taprootDescriptor: string | null = null;
  // buildPolicy has admitted the wrapper for the coin.
  if (request.bitcoinWrapper === "p2tr") {
    const taproot = buildCustomMiniscriptPolicy(miniscript, "tapscript", request.network);
    scriptPubKey = taproot.scriptPubKey;
    address = taproot.address;
    taprootDescriptor = taproot.descriptor;
  } else if (request.bitcoinWrapper === "p2wsh") {
    const digest = sha256(redeemScript);
    scriptPubKey = new Uint8Array(34);
    scriptPubKey.set([0x00, 0x20]);
    scriptPubKey.set(digest, 2);
    address = new InspectorNetworkProfile(request.chain, request.network).witnessAddress(0, digest);
  } else {
    const digest = hash160(redeemScript);
    scriptPubKey = new Uint8Array(23);
    scriptPubKey.set([0xa9, 0x14]);
    scriptPubKey.set(digest, 2);
    scriptPubKey[22] = 0x87;
    address = new InspectorNetworkProfile(request.chain, request.network).p2shAddress(digest);
  }
  return { scriptPubKey, address, taprootDescriptor };
}

/**
 * The compatibility note of a coin other than Bitcoin and Dash, by its node's import support and
 * whether the node imports a multisig script of `keys` keys (multisig-import.ts).
 */
function otherCoinCompatibility(
  coin: InspectorCoin,
  keys: number,
  standardMultisig: boolean,
): string {
  const node = coin.node;
  if (standardMultisig) {
    if (coin.multisigImport === null)
      return `Standard ${coin.name} multisig script. ${node} has no descriptor wallet: keep the redeem script, the public keys in their order and every key origin, and confirm each signer supports this script before funding.`;
    const refusal = multisigImportRefusal(coin, keys);
    return refusal === null
      ? `Standard ${coin.name} multisig script. Importing this public-key descriptor into ${node} is watch-only by itself; it signs only when the corresponding private keys are in that wallet.`
      : `Standard ${coin.name} multisig script. ${refusal} Keep the script, the public keys in their order and every key origin, and confirm each signer supports this script before funding.`;
  }
  return `ADVANCED CUSTOM ${coin.name.toUpperCase()} SCRIPT: the exported raw() descriptor identifies the scriptPubKey for watch-only use but does not carry the script policy, and ${node}'s wallet does not satisfy custom conditional, hashlock, CLTV or CSV branches by itself. Preserve the displayed script and do not fund this address without a tested custom signer and recovery procedure.`;
}

/** What a wallet and signer must support to use the policy of `keys` keys, and what the export leaves out. */
function policyCompatibility(
  request: PolicyRequest,
  keys: number,
  tapscript: boolean,
  standardMultisig: boolean,
): string {
  const coin = InspectorNetworkChoice.coin(request.chain);
  // Bitcoin's and Dash's notes name their own wallets, wrappers and import paths; every other
  // coin's note is written from its facts.
  if (coin.id !== "bitcoin" && coin.id !== "dash")
    return otherCoinCompatibility(coin, keys, standardMultisig);
  return request.chain === "dash"
    ? standardMultisig
      ? "Standard Dash P2SH multisig. Importing this public-key descriptor is watch-only by itself; Dash Core can sign only when the corresponding private keys are also present in that wallet."
      : "ADVANCED CUSTOM DASH P2SH: the exported raw() descriptor identifies the P2SH scriptPubKey for watch-only use, but is not solvable and does not carry the redeemScript policy. Dash Core does not accept Miniscript policy expressions as descriptors and its standard wallet signer does not automatically satisfy custom conditional, hashlock, CLTV, or CSV branches. Preserve the separately displayed redeemScript and do not fund this address without a tested custom signer and recovery procedure."
    : tapscript
      ? "Bitcoin Taproot script-path output with a standard unspendable NUMS internal key, so the displayed Tapscript policy cannot be bypassed by a key-path signature. Every signer must support this exact Tapscript Miniscript leaf."
      : request.bitcoinWrapper === "p2sh" && !standardMultisig
        ? "ADVANCED CUSTOM BITCOIN P2SH: the exported raw() descriptor identifies the watch-only scriptPubKey but does not carry the redeemScript policy or provide automatic Core signing. Preserve the displayed redeemScript and use a separately tested signer and recovery procedure."
        : (request.mode ?? "locked-multisig") === "locked-multisig" && request.lockKind === "none"
          ? "Standard Bitcoin multisig script. Wallet support still depends on the selected P2SH/P2WSH wrapper and imported policy metadata."
          : "Advanced Bitcoin script policy. Confirm Miniscript/descriptor support in every intended wallet and signer before funding.";
}

// Only a coin without Taproot refuses a wrapper, so its message names its SegWit and legacy forms.
const WRAPPER_NAMES: Readonly<Partial<Record<PolicyWrapper, string>>> = {
  p2wsh: "Native P2WSH",
  p2sh: "Legacy P2SH",
};

/** Refuses an output form or a relative lock the coin's consensus does not offer. */
function admitCoinPolicy(coin: InspectorCoin, request: PolicyRequest): void {
  if (!coin.policyWrappers.includes(request.bitcoinWrapper)) {
    const names = coin.policyWrappers.map((wrapper) => WRAPPER_NAMES[wrapper] ?? wrapper);
    throw new Error(
      `${coin.name} policy construction supports ${new Intl.ListFormat("en").format(names)} only.`,
    );
  }
  const locks = [request.lockKind, request.secondLockKind ?? "none"];
  if (!coin.relativeLocks && locks.some((kind) => kind.startsWith("relative")))
    throw new Error(
      `${coin.name} enforces no relative locks (BIP68/BIP112); choose an absolute block height or time.`,
    );
}

/** What an unbalanced fragment's refusal names; the builder's own Miniscript has none. */
const MINISCRIPT = "Miniscript expression";

/**
 * How the policy commits its keys, read from its compiled Miniscript so that the words name the
 * fragments it uses: one key list in multi() or multi_a(), each key in its own pk() of thresh(), or
 * one key per branch; a standard multisig's descriptor sorts with sortedmulti(). A wording fixed
 * per output form said multi_a() for a decaying Taproot policy that compiles to thresh()
 * (AUD-041-UI005).
 */
function keyCommitment(
  miniscript: string,
  policy: {
    readonly primaryKeys: number;
    readonly keyOrder: "supplied" | "bip67";
    readonly tapscript: boolean;
    readonly standardMultisig: boolean;
  },
): string {
  const { tapscript } = policy;
  const sorted = policy.keyOrder === "bip67";
  if (policy.standardMultisig && !tapscript)
    return sorted ? "BIP67 lexicographic sortedmulti" : "committed exactly as entered";
  const uses = (name: string): number => fragmentBodies(miniscript, name, MINISCRIPT).length;
  const keys = tapscript
    ? sorted
      ? "lexicographically sorted x-only keys"
      : "x-only keys"
    : sorted
      ? "BIP67 lexicographically sorted keys"
      : "keys";
  const entered = sorted ? "" : " exactly as entered";
  const list = tapscript ? "multi_a" : "multi";
  if (uses(list) > 0) return `${keys} committed${entered} to ${list}()`;
  if (uses("thresh") > 0) {
    // An expanding policy's thresh() lists its added keys after the primary ones.
    const added = uses("pk") > policy.primaryKeys ? ", the primary keys before the added ones" : "";
    return `${keys}${entered}${added}, each in its own pk() of thresh()`;
  }
  return "one key in each branch, so no key order applies";
}

export function buildPolicy(request: PolicyRequest): BuiltPolicy {
  admitPolicyChoices(request);
  // MuSig2's keys are sorted by KeySort, so its default order is the sorted one.
  const keyOrder =
    request.keyOrder ?? (request.bitcoinWrapper === "p2tr-musig2" ? "bip67" : "supplied");
  const mode = request.mode ?? "locked-multisig";
  const coin = InspectorNetworkChoice.coin(request.chain);
  if (mode === "custom-miniscript") {
    if (coin.descriptorScope !== "full")
      throw new Error("Custom Miniscript creation is available for Bitcoin only.");
    const custom = buildCustomMiniscriptPolicy(
      request.customMiniscript ?? "",
      request.customContext ?? "p2wsh",
      request.network,
    );
    return {
      redeemScript: custom.script,
      scriptPubKey: custom.scriptPubKey,
      address: custom.address,
      spendingRequirement: custom.requirement,
      compatibility: custom.compatibility,
      keyOrder,
      policyExpression: `custom-${request.customContext ?? "p2wsh"}`,
      descriptor: custom.descriptor,
      miniscript: custom.miniscript,
      miniscriptAsm: custom.asm,
      miniscriptAnalysis: custom.analysis,
      thresholds: [],
    };
  }
  admitCoinPolicy(coin, request);
  const musig2 = request.bitcoinWrapper === "p2tr-musig2";
  const tapscript = request.bitcoinWrapper === "p2tr";
  const sourceKeys = validatePublicKeys(request.publicKeys);
  const keys = orderedPolicyKeys(request.publicKeys, keyOrder, tapscript);
  signatureThreshold(request.required, keys.length, "Required");
  if (musig2) return musig2Policy(request, sourceKeys, keyOrder, mode);
  const primaryExpression = `${request.required}-of-${keys.length}`;
  const primaryMiniscript = multisigMiniscript(keys, request.required, tapscript);
  // Bitcoin Core reads P2WSH and Tapscript policies as Miniscript, which must be sane.
  const distinctKeys = coin.descriptorScope === "full" && request.bitcoinWrapper !== "p2sh";
  const { requirement, policyExpression, miniscript, portableDescriptorBody, laterThresholds } =
    presetPolicy({
      request,
      mode,
      keys,
      keyOrder,
      tapscript,
      distinctKeys,
      primaryExpression,
      primaryMiniscript,
    });
  const compiled = compilePolicyMiniscript(miniscript, {
    tapscript,
    context: tapscript ? "tapscript" : request.bitcoinWrapper === "p2wsh" ? "p2wsh" : "p2sh",
  });
  if (distinctKeys) assertCoreMiniscript(miniscript, compiled, tapscript ? "tapscript" : "p2wsh");
  const redeemScript = compiled.script;
  if (
    request.bitcoinWrapper === "p2sh" &&
    redeemScript.length > CONSENSUS_LIMITS.maximumScriptElementBytes
  ) {
    // Node wallets create no P2SH redeem script longer than this, even where consensus spends one.
    throw new Error(
      `This P2SH redeem script exceeds ${CONSENSUS_LIMITS.maximumScriptElementBytes} bytes, ${redeemScriptLimit(coin) === CONSENSUS_LIMITS.maximumScriptElementBytes ? "the script element limit" : `the longest ${coin.name} node wallets create`}. Use fewer public keys${coin.policyWrappers.includes("p2wsh") ? ` or ${coin.name} P2WSH` : ""}.`,
    );
  }

  const { scriptPubKey, address, taprootDescriptor } = policyOutput(
    request,
    miniscript,
    redeemScript,
  );
  const standardMultisig = mode === "locked-multisig" && request.lockKind === "none";
  const descriptorBody =
    portableDescriptorBody ??
    (standardMultisig
      ? `${keyOrder === "bip67" ? "sortedmulti" : "multi"}(${request.required},${keys.map(bytesToHex).join(",")})`
      : miniscript);
  // Only Bitcoin's descriptors carry a custom policy; elsewhere, and in P2SH, a custom script is
  // exported as its watch-only raw() scriptPubKey.
  const descriptor =
    request.bitcoinWrapper === "p2tr" && portableDescriptorBody !== null
      ? checksummedDescriptor(`tr(${bytesToHex(taprootNumsKey())},${portableDescriptorBody})`)
      : (taprootDescriptor ??
        ((coin.descriptorScope !== "full" || request.bitcoinWrapper === "p2sh") && !standardMultisig
          ? checksummedDescriptor(`raw(${bytesToHex(scriptPubKey)})`)
          : checksummedDescriptor(
              `${request.bitcoinWrapper === "p2wsh" ? "wsh" : "sh"}(${descriptorBody})`,
            )));
  const keyOrderDescription = keyCommitment(miniscript, {
    primaryKeys: keys.length,
    keyOrder,
    tapscript,
    standardMultisig,
  });
  return {
    redeemScript,
    scriptPubKey,
    address,
    spendingRequirement: `${requirement}; key order is ${keyOrderDescription}`,
    compatibility: policyCompatibility(request, keys.length, tapscript, standardMultisig),
    keyOrder,
    policyExpression,
    descriptor,
    miniscript,
    miniscriptAsm: compiled.asm,
    miniscriptAnalysis: compiled.analysis,
    thresholds: [
      { branch: "Primary", required: request.required, keys: keys.length },
      ...laterThresholds,
    ],
  };
}

export function policyHex(policy: BuiltPolicy): { redeemScript: string; scriptPubKey: string } {
  return {
    redeemScript: bytesToHex(policy.redeemScript),
    scriptPubKey: bytesToHex(policy.scriptPubKey),
  };
}
