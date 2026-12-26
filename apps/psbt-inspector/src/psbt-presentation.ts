import { BIP32_HARDENED_OFFSET } from "@ckd/core/bip32-limits.js";
import { bytesToHex, encodeBase58Check } from "@ckd/core/crypto.js";
import { Reader, littleU32, reverseHex, type PsbtPair } from "./psbt-binary.js";
import { isUnsupportedField, type PsbtMapScope } from "./psbt-field-registry.js";
import type { PsbtChain, PsbtNetwork } from "./psbt-types.js";
import { InspectorNetworkProfile, type EncodedAddress } from "./network-profile.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { InspectorCoin } from "./inspector-coin.js";
import { defined } from "@ckd/core/defined.js";

export function pairName(scope: PsbtMapScope, type: bigint, chain: PsbtChain = "bitcoin"): string {
  const names: Record<string, Record<string, string>> = {
    global: {
      "0": "Unsigned transaction",
      "1": "Extended public key",
      "2": "Transaction version (v2)",
      "3": "Fallback locktime (v2)",
      "4": "Input count (v2)",
      "5": "Output count (v2)",
      "6": "Transaction modifiable flags (v2)",
      "251": "PSBT version",
      "252": "Proprietary",
    },
    input: {
      "0": "Non-witness UTXO",
      "1": "Witness UTXO",
      "2": "Partial signature",
      "3": "Sighash type",
      "4": "Redeem script",
      "5": "Witness script",
      "6": "BIP32 derivation",
      "7": "Final scriptSig",
      "8": "Final script witness",
      "9": "Proof-of-reserves commitment",
      "10": "RIPEMD160 preimage",
      "11": "SHA256 preimage",
      "12": "HASH160 preimage",
      "13": "HASH256 preimage",
      "14": "Previous txid (v2)",
      "15": "Output index (v2)",
      "16": "Sequence (v2)",
      "17": "Required time lock (v2)",
      "18": "Required height lock (v2)",
      "19": "Taproot key signature",
      "20": "Taproot script signature",
      "21": "Taproot leaf script",
      "22": "Taproot BIP32 derivation",
      "23": "Taproot internal key",
      "24": "Taproot Merkle root",
      "26": "MuSig2 participant public keys",
      "27": "MuSig2 public nonce",
      "28": "MuSig2 partial signature",
      "252": "Proprietary",
    },
    output: {
      "0": "Redeem script",
      "1": "Witness script",
      "2": "BIP32 derivation",
      "3": "Amount (v2)",
      "4": "Script (v2)",
      "5": "Taproot internal key",
      "6": "Taproot tree",
      "7": "Taproot BIP32 derivation",
      "8": "MuSig2 participant public keys",
      "252": "Proprietary",
    },
  };
  if (isUnsupportedField(chain, scope, type)) {
    const coin = InspectorNetworkChoice.coin(chain).name;
    return `Unknown / passthrough ${coin} field · type 0x${type.toString(16).padStart(2, "0")}`;
  }
  // Bitcoin Cash Node's PSBT_IN_UTXO holds one output under the type of Bitcoin's previous
  // transaction.
  if (scope === "input" && type === 0n && InspectorNetworkChoice.coin(chain).psbt.utxo === "output")
    return "UTXO (amount and script)";
  return names[scope]?.[type.toString()] ?? `Unknown type ${type}`;
}

export function pairSummary(
  scope: "global" | "input" | "output",
  pair: PsbtPair,
  chain: PsbtChain = "bitcoin",
): string | null {
  if (isUnsupportedField(chain, scope, pair.type)) return null;
  // A global xpub record's key data is the 78-byte serialization of the extended key (BIP174).
  if (scope === "global" && pair.type === 0x01n && pair.keyData.length === EXTENDED_KEY_BYTES)
    return `${encodeBase58Check(pair.keyData)} · ${derivationSummary(pair.value, 0)}`;
  // validateMap admits this record with a one-byte value only.
  if (scope === "global" && pair.type === 0x06n)
    return modifiableFlagsSummary(defined(pair.value[0]));
  if (scope === "input") {
    const v2 = v2InputSummary(pair);
    if (v2 !== null) return v2;
  }
  const classicDerivation =
    (scope === "global" && pair.type === 0x01n) ||
    (scope === "input" && pair.type === 0x06n) ||
    (scope === "output" && pair.type === 0x02n);
  if (classicDerivation) return derivationSummary(pair.value, 0);
  const taprootDerivation =
    (scope === "input" && pair.type === 0x16n) || (scope === "output" && pair.type === 0x07n);
  if (taprootDerivation && pair.value.length > 0) {
    // The count as validateMap read it: one byte up to 252 leaves, three from 253 on.
    const reader = new Reader(pair.value);
    reader.read(reader.compactNumber("Tapleaf hashes") * 32);
    return derivationSummary(pair.value, pair.value.length - reader.remaining);
  }
  if (!InspectorNetworkChoice.coin(chain).psbt.musig) return null;
  if ((scope === "input" && pair.type === 0x1an) || (scope === "output" && pair.type === 0x08n)) {
    return `${pair.value.length / 33} compressed participant public key(s) for aggregate key ${bytesToHex(pair.keyData)}`;
  }
  if (scope === "input" && (pair.type === 0x1bn || pair.type === 0x1cn)) {
    return `${pair.keyData.length === 98 ? "Tapleaf-scoped" : "key-path"} MuSig2 ${pair.type === 0x1bn ? "public nonce" : "partial signature"} for participant ${bytesToHex(pair.keyData.slice(0, 33))}`;
  }
  return null;
}

/** BIP32's serialization of an extended key: version, depth, fingerprint, child, chain code, key. */
const EXTENDED_KEY_BYTES = 78;

/**
 * BIP370's PSBT_GLOBAL_TX_MODIFIABLE flags, each with what it says while set and while clear: the
 * Signer sets bit 2 for a SIGHASH_SINGLE signature, and a Constructor then adds inputs and outputs
 * before its pair only in equal numbers.
 */
const MODIFIABLE_FLAGS = [
  {
    bit: 0x01,
    set: "Inputs modifiable (bit 0 set): inputs may be added or removed",
    clear: "Inputs not modifiable (bit 0 clear): no input may be added or removed",
  },
  {
    bit: 0x02,
    set: "Outputs modifiable (bit 1 set): outputs may be added or removed",
    clear: "Outputs not modifiable (bit 1 clear): no output may be added or removed",
  },
  {
    bit: 0x04,
    set: "Has SIGHASH_SINGLE (bit 2 set): a signature binds its input to the output at the same index, so inputs and outputs are added before that pair only in equal numbers",
    clear:
      "No SIGHASH_SINGLE (bit 2 clear): no signature that binds an input to the output at its index is declared",
  },
] as const;

/** The bits of a PSBT_GLOBAL_TX_MODIFIABLE value that BIP370 gives no meaning. */
export function undefinedModifiableBits(value: number): number {
  return MODIFIABLE_FLAGS.reduce((bits, { bit }) => bits & ~bit, value);
}

/**
 * Each of BIP370's transaction-modifiable flags in `value`, set or clear, then its undefined bits,
 * which are kept as supplied (AUD-041-DOC001).
 */
function modifiableFlagsSummary(value: number): string {
  const flags: string[] = MODIFIABLE_FLAGS.map(({ bit, set, clear }) =>
    (value & bit) === 0 ? clear : set,
  );
  const undefinedBits = undefinedModifiableBits(value);
  if (undefinedBits !== 0)
    flags.push(
      `Undefined bits 0x${undefinedBits.toString(16).padStart(2, "0")}: no BIP370 meaning, kept as supplied`,
    );
  return flags.join(" · ");
}

/** The meaning of a BIP370 input record of a PSBT v2: outpoint, sequence and required locks. */
function v2InputSummary(pair: PsbtPair): string | null {
  switch (pair.type) {
    case 0x0en:
      return `Transaction ID ${reverseHex(pair.value)}`;
    case 0x0fn:
      return `Output index ${littleU32(pair.value, "PSBT v2 previous output index")}`;
    case 0x10n: {
      const sequence = littleU32(pair.value, "PSBT v2 sequence");
      return `0x${sequence.toString(16).padStart(8, "0")} (${sequence})`;
    }
    case 0x11n:
      return `Unix time ${littleU32(pair.value, "PSBT v2 required time lock")}`;
    case 0x12n:
      return `Block height ${littleU32(pair.value, "PSBT v2 required height lock")}`;
    default:
      return null;
  }
}

function derivationSummary(value: Uint8Array, offset: number): string {
  const remaining = value.length - offset;
  if (remaining < 4 || remaining % 4 !== 0)
    return "Malformed BIP32 key origin; expected a 4-byte fingerprint followed by zero or more child indexes.";
  const fingerprint = bytesToHex(value.slice(offset, offset + 4));
  const path: string[] = [];
  for (let position = offset + 4; position < value.length; position += 4) {
    const child =
      ((value[position] ?? 0) |
        ((value[position + 1] ?? 0) << 8) |
        ((value[position + 2] ?? 0) << 16) |
        ((value[position + 3] ?? 0) << 24)) >>>
      0;
    const hardened = child >= BIP32_HARDENED_OFFSET;
    path.push(`${hardened ? child - BIP32_HARDENED_OFFSET : child}${hardened ? "'" : ""}`);
  }
  return `Master fingerprint ${fingerprint} · path m${path.length === 0 ? "" : `/${path.join("/")}`}`;
}

/** The version and program of a witness program (BIP141). */
interface WitnessProgram {
  readonly version: number;
  readonly program: Uint8Array;
}

/** What an output script is, the address it pays to, and the token data before it on Bitcoin Cash. */
export interface ScriptDescription {
  readonly type: string;
  readonly address: string | null;
  /** The same output in another form the coin's wallets read, such as Bitcoin Cash's legacy one. */
  readonly otherForm: EncodedAddress["otherForm"];
  /** The witness output's version and program, as the classifier reads it; null for any other. */
  readonly witness: WitnessProgram | null;
  /** The CashTokens prefix of a Bitcoin Cash output, as one line; null without one. */
  readonly tokens: string | null;
}

const NO_ADDRESS = { address: null, otherForm: null, witness: null } as const;
const OP_CHECKSIG = 0xac;
const OP_CHECKMULTISIG = 0xae;
const OP_1 = 0x51;
const OP_16 = 0x60;
/** A public key's length by its first byte, as Bitcoin Core's CPubKey::ValidSize reads it. */
const PUBLIC_KEY_LENGTH: Readonly<Record<number, number>> = {
  0x02: 33,
  0x03: 33,
  0x04: 65,
  0x06: 65,
  0x07: 65,
};
/** BIP-350's witness program lengths, and Bitcoin's pay-to-anchor program (witness v1, 4e73). */
const MIN_WITNESS_PROGRAM = 2;
const MAX_WITNESS_PROGRAM = 40;
const PAY_TO_ANCHOR = "51024e73";
/** BIP141's two version 0 programs: P2WPKH's 20-byte key hash, P2WSH's 32-byte script hash. */
export const P2WPKH_PROGRAM_BYTES = 20;
export const P2WSH_PROGRAM_BYTES = 32;

/** The value of OP_1 to OP_16; null for any other opcode. */
function smallNumber(opcode: number | undefined): number | null {
  return opcode !== undefined && opcode >= OP_1 && opcode <= OP_16 ? opcode - OP_1 + 1 : null;
}

const OP_PUSHDATA1 = 0x4c;
const OP_PUSHDATA2 = 0x4d;
const OP_PUSHDATA4 = 0x4e;
/** The bytes of the length after OP_PUSHDATA1, 2 and 4. */
const PUSHDATA_LENGTH_BYTES: Readonly<Record<number, number>> = {
  [OP_PUSHDATA1]: 1,
  [OP_PUSHDATA2]: 2,
  [OP_PUSHDATA4]: 4,
};
/** CHECKMULTISIG's limit, the largest key count written as a pushed number. */
const MAXIMUM_MULTISIG_KEYS = 20;

/** The public key pushed at `offset`, its length checked against its first byte; null otherwise. */
function pushedKeyLength(script: Uint8Array, offset: number): number | null {
  const length = script[offset];
  const expected = PUBLIC_KEY_LENGTH[script[offset + 1] ?? -1];
  return length !== undefined && length === expected && offset + 1 + length <= script.length
    ? length
    : null;
}

const OP_RETURN = 0x6a;

/** Whether `script` holds only complete pushes (opcodes up to OP_16) from `offset` on. */
function pushOnlyFrom(script: Uint8Array, offset: number): boolean {
  let at = offset;
  while (at < script.length) {
    const opcode = script[at] ?? 0;
    if (opcode > OP_16) return false;
    const lengthBytes = PUSHDATA_LENGTH_BYTES[opcode] ?? 0;
    let length = opcode < OP_PUSHDATA1 ? opcode : 0;
    for (let index = lengthBytes; index >= 1; index -= 1)
      length = length * 256 + (script[at + index] ?? 0);
    at += 1 + lengthBytes + length;
    if (at > script.length) return false;
  }
  return true;
}

/** Whether `script` is <key> OP_CHECKSIG, Bitcoin Core's pubkey template. */
function isPayToPublicKey(script: Uint8Array): boolean {
  const length = pushedKeyLength(script, 0);
  return length !== null && script.length === length + 2 && script[length + 1] === OP_CHECKSIG;
}

/**
 * The bytes of a public key pushed at `offset`, push opcode and length included, its length checked
 * against its first byte; null otherwise. OP_PUSHDATA1, 2 and 4 count only with `anyPush`.
 */
function keyPushBytes(script: Uint8Array, offset: number, anyPush: boolean): number | null {
  const opcode = script[offset];
  if (opcode === undefined) return null;
  const lengthBytes = anyPush ? (PUSHDATA_LENGTH_BYTES[opcode] ?? 0) : 0;
  if (lengthBytes === 0) {
    const length = pushedKeyLength(script, offset);
    return length === null ? null : length + 1;
  }
  const start = offset + 1 + lengthBytes;
  if (start > script.length) return null;
  let length = 0;
  for (let index = start - 1; index > offset; index -= 1)
    length = length * 256 + (script[index] ?? 0);
  return PUBLIC_KEY_LENGTH[script[start] ?? -1] === length && start + length <= script.length
    ? 1 + lengthBytes + length
    : null;
}

/**
 * A multisig count at `offset` and its bytes: OP_1 to OP_16, or with `pushed` 17 to 20 as a minimal
 * one-byte push (Bitcoin Core's GetScriptNumber); null otherwise.
 */
function multisigCount(
  script: Uint8Array,
  offset: number,
  pushed: boolean,
): { value: number; bytes: number } | null {
  const small = smallNumber(script[offset]);
  if (small !== null) return { value: small, bytes: 1 };
  const value = script[offset + 1];
  return pushed &&
    script[offset] === 1 &&
    value !== undefined &&
    value > OP_16 - OP_1 + 1 &&
    value <= MAXIMUM_MULTISIG_KEYS
    ? { value, bytes: 2 }
    : null;
}

/**
 * The M and N of OP_M <key>… OP_N OP_CHECKMULTISIG with N keys, in the forms the coin's node types
 * as multisig (InspectorCoin.bareMultisigForms); null for any other script.
 */
function bareMultisig(
  script: Uint8Array,
  forms: InspectorCoin["bareMultisigForms"],
): { required: number; keys: number } | null {
  const pushed = forms?.pushedCounts === true;
  const anyPush = forms?.anyKeyPush === true;
  const required = script.at(-1) === OP_CHECKMULTISIG ? multisigCount(script, 0, pushed) : null;
  if (required === null) return null;
  let offset = required.bytes;
  let keys = 0;
  for (let size = keyPushBytes(script, offset, anyPush); size !== null;) {
    offset += size;
    keys += 1;
    size = keyPushBytes(script, offset, anyPush);
  }
  const total = multisigCount(script, offset, pushed);
  return total?.value === keys &&
    keys >= required.value &&
    offset + total.bytes + 1 === script.length
    ? { required: required.value, keys }
    : null;
}

/**
 * The version and program of `script` when it has a witness program's form (BIP141): OP_0 or OP_1
 * to OP_16, then one push of 2 to 40 bytes and nothing after it; null for any other script.
 */
export function witnessProgram(script: Uint8Array): WitnessProgram | null {
  const version = script[0] === 0 ? 0 : smallNumber(script[0]);
  const length = script[1];
  return version !== null &&
    length !== undefined &&
    length >= MIN_WITNESS_PROGRAM &&
    length <= MAX_WITNESS_PROGRAM &&
    script.length === length + 2
    ? { version, program: script.slice(2) }
    : null;
}

/** Whether `program` is one of BIP141's two version 0 programs, P2WPKH's or P2WSH's. */
export function isVersion0Program(program: WitnessProgram | null): boolean {
  return (
    program?.version === 0 &&
    (program.program.length === P2WPKH_PROGRAM_BYTES ||
      program.program.length === P2WSH_PROGRAM_BYTES)
  );
}

function lockingDescription(
  script: Uint8Array,
  coin: InspectorCoin,
  profile: InspectorNetworkProfile,
): Omit<ScriptDescription, "tokens"> {
  const hex = bytesToHex(script);
  if (/^76a914[0-9a-f]{40}88ac$/u.test(hex))
    return { type: "P2PKH", ...profile.p2pkhForms(script.slice(3, 23)), witness: null };
  if (/^a914[0-9a-f]{40}87$/u.test(hex))
    return { type: "P2SH", ...profile.p2shForms(script.slice(2, 22)), witness: null };
  const own = coin.ownScriptHash;
  const ownHash = own?.hashOf(script) ?? null;
  if (own !== undefined && ownHash !== null)
    return {
      type: own.name,
      address: profile.ownScriptHashAddress(ownHash),
      otherForm: null,
      witness: null,
    };
  // A coin's own output form comes before the generic ones it could resemble, such as a witness
  // program of a version the coin gives its own meaning.
  const ownType = coin.ownOutputType?.(script) ?? null;
  if (ownType !== null) return { type: ownType, ...NO_ADDRESS };
  const witness = coin.witness === "none" ? null : witnessProgram(script);
  const witnessOutput = (
    type: string,
    program: WitnessProgram,
  ): Omit<ScriptDescription, "tokens"> => ({
    type,
    address: profile.witnessAddress(program.version, program.program),
    otherForm: null,
    witness: program,
  });
  if (witness !== null && isVersion0Program(witness))
    return witnessOutput(
      witness.program.length === P2WPKH_PROGRAM_BYTES ? "P2WPKH" : "P2WSH",
      witness,
    );
  if (coin.witness === "taproot" && witness !== null && /^5120[0-9a-f]{64}$/u.test(hex))
    return witnessOutput("P2TR", witness);
  if (coin.payToAnchor === true && witness !== null && hex === PAY_TO_ANCHOR)
    return witnessOutput("P2A anchor", witness);
  // A version 0 program of another length is invalid, not unknown: no address (BIP141).
  if (witness !== null && witness.version > 0)
    return witnessOutput(`Witness v${witness.version} (unknown program)`, witness);
  if (isPayToPublicKey(script)) return { type: "P2PK", ...NO_ADDRESS };
  const multisig = bareMultisig(script, coin.bareMultisigForms);
  if (multisig !== null)
    return { type: `Bare multisig ${multisig.required}-of-${multisig.keys}`, ...NO_ADDRESS };
  // Null data, as nodes type it: OP_RETURN and nothing after it but pushes.
  if (script[0] === OP_RETURN && pushOnlyFrom(script, 1))
    return { type: "OP_RETURN", ...NO_ADDRESS };
  return { type: "Non-standard / unrecognized", ...NO_ADDRESS };
}

export function describeScript(
  script: Uint8Array,
  chain: PsbtChain,
  network: PsbtNetwork,
): ScriptDescription {
  const coin = InspectorNetworkChoice.coin(chain);
  const profile = new InspectorNetworkProfile(chain, network);
  const token = coin.tokenOutput?.(script) ?? null;
  return {
    ...lockingDescription(token?.lockingBytecode ?? script, coin, profile),
    tokens: token?.summary ?? null,
  };
}
