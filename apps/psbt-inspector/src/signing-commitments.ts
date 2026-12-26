import { bytesToHex } from "@ckd/core/crypto.js";
import { CONSENSUS_LIMITS, RelativeSequence } from "./consensus-limits.js";
import type { ParsedPsbt, PsbtPair } from "./psbt.js";
import { redeemScriptMatches } from "./psbt-utxo.js";
import { isVersion0Program, witnessProgram } from "./psbt-presentation.js";
import { PsbtV2Locktime, type TransactionLocktime } from "./psbt-locktime.js";
import { PsbtFieldRegistry } from "./psbt-field-registry.js";
import { DEFAULT_SEQUENCE } from "./psbt-v2-transaction.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { PsbtChain, SighashCommitments } from "./inspector-coin.js";
import { defined } from "@ckd/core/defined.js";

type SignedProtocol = "legacy" | "segwit-v0" | "taproot";
// "unencumbered-witness": a witness version with no signature hash defined (BIP141 leaves versions
// 1 to 16 unencumbered; BIP341 defines only version 1 with a 32-byte program). "invalid-witness": a
// version 0 program of neither 20 nor 32 bytes, which BIP141 lets no spend satisfy.
type UnsignedProtocol = "unencumbered-witness" | "invalid-witness";
type SighashProtocol = SignedProtocol | UnsignedProtocol;

const TAPROOT_OUTPUT = /^5120[0-9a-f]{64}$/u;
const P2SH_OUTPUT = /^a914[0-9a-f]{40}87$/u;

const PROTOCOL_LABELS: Readonly<Record<SignedProtocol, string>> = {
  legacy: "Legacy Script",
  "segwit-v0": "SegWit v0 / BIP143",
  taproot: "Taproot / BIP341",
};
/** What stands in place of a signature hash where the output has none: its label and each row. */
const NO_SIGHASH: Readonly<Record<UnsignedProtocol, { label: string; row: string }>> = {
  "unencumbered-witness": {
    label: "No signature hash defined for this witness version",
    row: "Not defined · this witness version has no signature hash",
  },
  "invalid-witness": {
    label: "None · no signature can spend an invalid witness program",
    row: "Nothing · no signature can spend an invalid witness program",
  },
};
// Legacy SIGHASH_SINGLE truncates the outputs after the signed input's index and blanks the
// earlier ones (amount -1, empty script), so their number is committed but not their content.
const LEGACY_SINGLE_OUTPUTS =
  "The output with the same index is committed; earlier outputs only as blank placeholders (their number, not their amounts or scripts); later outputs are not committed";
const NO_UTXO_PROTOCOL =
  "Unknown · no UTXO was supplied, so the spending protocol is not established";
const UNBOUND_P2SH_PROTOCOL =
  "Unknown · the P2SH redeemScript is missing or does not match the UTXO";
const PROTOCOL_DEPENDENT =
  "Unknown · depends on the spending protocol, which the supplied data does not establish";
const LEGACY_AMOUNT = "Not committed by legacy sighash";
// A finalized input's signatures sit in its final scripts, and BIP174's finalizer clears its
// sighash field: the page reads no type from arbitrary final scripts (AUD-041-UI003).
const FINALIZED_SIGHASH = "No separate sighash field · the input is finalized";
const IN_FINAL_SCRIPTS =
  "Unknown · set by the signatures in the final scripts, which this page does not read";

// BIP370 treats an omitted PSBT_IN_SEQUENCE as final (DEFAULT_SEQUENCE), and consensus ignores
// nLockTime when every input of the transaction is final.
const FINAL_SEQUENCE = DEFAULT_SEQUENCE;

type CommitmentText = Exclude<keyof SighashCommitments, "label" | "known" | "unusual">;

interface SpendingContext {
  /** Every protocol the supplied data leaves possible: exactly one when it is established. */
  readonly candidates: readonly SighashProtocol[];
  readonly label: string;
}

interface InputSigningAnalysis {
  readonly signature: string;
  readonly protocol: string;
  readonly sighash: SighashCommitments;
  readonly rbf: string;
  readonly locktime: string;
  readonly relativeLocktime: string;
}

function field(map: readonly PsbtPair[], type: bigint): PsbtPair | undefined {
  return map.find((item) => item.type === type && item.keyData.length === 0);
}

function u32(bytes: Uint8Array): number {
  if (bytes.length !== 4) throw new Error("Expected a four-byte integer.");
  return (
    ((bytes[0] ?? 0) |
      ((bytes[1] ?? 0) << 8) |
      ((bytes[2] ?? 0) << 16) |
      ((bytes[3] ?? 0) << 24)) >>>
    0
  );
}

function established(protocol: SignedProtocol): SpendingContext {
  return { candidates: [protocol], label: PROTOCOL_LABELS[protocol] };
}

function hasNoSighash(protocol: SighashProtocol): protocol is UnsignedProtocol {
  return protocol === "unencumbered-witness" || protocol === "invalid-witness";
}

/**
 * How a witness program is spent, native or inside P2SH; null for any other script. Version 0 is
 * SegWit's only with a 20- or 32-byte program, and no spend can satisfy another length: such an
 * output was called legacy, with a legacy signature's commitments (AUD-046-FUN002). Version 1 to
 * 16, P2A included, has no signature hash. Callers test native Taproot first; inside P2SH even a
 * 32-byte version 1 program is not Taproot (BIP341 defines native outputs only).
 */
function witnessContext(script: Uint8Array): SpendingContext | null {
  const program = witnessProgram(script);
  if (program === null) return null;
  if (isVersion0Program(program)) return established("segwit-v0");
  if (program.version === 0)
    return {
      candidates: ["invalid-witness"],
      label: `Invalid witness v0 program of ${program.program.length} bytes · no spend can satisfy it`,
    };
  return {
    candidates: ["unencumbered-witness"],
    label: `Witness v${program.version} · no signature hash defined`,
  };
}

// Only the supplied UTXO, and a redeemScript whose HASH160 that UTXO commits to, can establish the
// protocol. Optional metadata (Taproot fields, an unbound redeemScript) never promotes an input.
// Where they do not, every protocol the coin's scripts allow stays a candidate, a witness program
// without a signature hash included, so that no commitment is claimed that one of them lacks
// (AUD-036-FUN005).
function spendingContext(parsed: ParsedPsbt, index: number): SpendingContext {
  // Dash and Dogecoin have neither SegWit nor Taproot; their metadata stays as unknown fields.
  const { witness } = InspectorNetworkChoice.coin(parsed.chain);
  if (witness === "none") return established("legacy");
  const utxo = parsed.inputUtxos[index] ?? null;
  if (utxo === null)
    return {
      candidates:
        witness === "taproot"
          ? ["legacy", "segwit-v0", "taproot", "unencumbered-witness"]
          : ["legacy", "segwit-v0", "unencumbered-witness"],
      label: NO_UTXO_PROTOCOL,
    };
  const script = bytesToHex(utxo.script);
  if (TAPROOT_OUTPUT.test(script)) return established("taproot");
  const native = witnessContext(utxo.script);
  if (native !== null) return native;
  if (!P2SH_OUTPUT.test(script)) return established("legacy");
  const redeem = field(parsed.inputs[index] ?? [], 0x04n)?.value;
  if (redeem === undefined || !redeemScriptMatches(utxo, redeem, parsed.chain))
    return {
      candidates: ["legacy", "segwit-v0", "unencumbered-witness"],
      label: UNBOUND_P2SH_PROTOCOL,
    };
  return witnessContext(redeem) ?? established("legacy");
}

/** The sighash label of a signature in a previous transaction's scriptSig, by the coin's rule. */
export function scriptSigSighashLabel(chain: PsbtChain, value: number): string {
  const rule = InspectorNetworkChoice.coin(chain).sighashRule;
  return rule === undefined
    ? analyzeSighash(value, "legacy").label
    : rule.analyze(value, (base) => analyzeSighash(base, "segwit-v0")).label;
}

export function analyzeSighash(
  value: number | null,
  protocol: SighashProtocol,
  correspondingOutput = true,
): SighashCommitments {
  if (hasNoSighash(protocol)) {
    const { label, row } = NO_SIGHASH[protocol];
    return {
      label,
      known: false,
      unusual: false,
      currentInput: row,
      otherInputs: row,
      otherInputSequences: row,
      outputs: row,
      currentInputAmount: row,
    };
  }
  if (value === null)
    return {
      label: "Not specified · signer decides according to wallet policy",
      known: false,
      unusual: false,
      currentInput: "Unknown until a sighash type is selected",
      otherInputs: "Unknown until a sighash type is selected",
      otherInputSequences: "Unknown until a sighash type is selected",
      outputs: "Unknown until a sighash type is selected",
      currentInputAmount:
        protocol === "legacy" ? LEGACY_AMOUNT : "Unknown until a sighash type is selected",
    };
  if (value > 0xff)
    return {
      label: `Unknown sighash value 0x${value.toString(16)}`,
      known: false,
      unusual: true,
      currentInput: "Unknown",
      otherInputs: "Unknown",
      otherInputSequences: "Unknown",
      outputs: "Unknown",
      currentInputAmount: "Unknown",
    };
  const anyoneCanPay = (value & 0x80) !== 0;
  const base = value & 0x7f;
  const effectiveBase = protocol === "taproot" && base === 0 ? 1 : base;
  if (
    ![1, 2, 3].includes(effectiveBase) ||
    (base === 0 && (protocol !== "taproot" || anyoneCanPay))
  )
    return {
      label: `Unknown sighash value 0x${value.toString(16).padStart(2, "0")}`,
      known: false,
      unusual: true,
      currentInput: "Unknown",
      otherInputs: "Unknown",
      otherInputSequences: "Unknown",
      outputs: "Unknown",
      currentInputAmount: "Unknown",
    };
  const baseName =
    protocol === "taproot" && base === 0
      ? "SIGHASH_DEFAULT"
      : effectiveBase === 1
        ? "SIGHASH_ALL"
        : effectiveBase === 2
          ? "SIGHASH_NONE"
          : "SIGHASH_SINGLE";
  const missingSingleOutput = effectiveBase === 3 && !correspondingOutput;
  if (missingSingleOutput && protocol === "legacy") {
    return {
      label: `${baseName}${anyoneCanPay ? " | ANYONECANPAY" : ""}`,
      known: true,
      unusual: true,
      currentInput: "Not committed · legacy bug returns the constant hash 1",
      otherInputs: "Not committed · legacy bug returns the constant hash 1",
      otherInputSequences: "Not committed · legacy bug returns the constant hash 1",
      outputs: "No corresponding output · legacy SIGHASH_SINGLE returns the constant hash 1",
      currentInputAmount: LEGACY_AMOUNT,
    };
  }
  if (missingSingleOutput && protocol === "taproot") {
    return {
      label: `${baseName}${anyoneCanPay ? " | ANYONECANPAY" : ""}`,
      known: false,
      unusual: true,
      currentInput: "Invalid · no corresponding output",
      otherInputs: "Invalid · no corresponding output",
      otherInputSequences: "Invalid · no corresponding output",
      outputs: "Invalid · SIGHASH_SINGLE has no corresponding output",
      currentInputAmount: "Invalid · no corresponding output",
    };
  }
  const outputs =
    effectiveBase === 1
      ? "All outputs and their amounts are committed"
      : effectiveBase === 2
        ? "No outputs are committed"
        : missingSingleOutput
          ? "No corresponding output is committed"
          : protocol === "legacy"
            ? LEGACY_SINGLE_OUTPUTS
            : "Only the output with the same index is committed";
  return {
    label: `${baseName}${anyoneCanPay ? " | ANYONECANPAY" : ""}`,
    known: true,
    unusual: effectiveBase !== 1 || anyoneCanPay || missingSingleOutput,
    currentInput: "Committed",
    otherInputs: anyoneCanPay ? "Not committed · inputs may be added or removed" : "Committed",
    otherInputSequences:
      anyoneCanPay || (protocol !== "taproot" && effectiveBase !== 1)
        ? "Not committed"
        : "Committed",
    outputs,
    currentInputAmount: protocol === "legacy" ? LEGACY_AMOUNT : "Committed",
  };
}

function agreedText(analyses: readonly SighashCommitments[], key: CommitmentText): string {
  const first = defined(analyses[0])[key];
  return analyses.every((analysis) => analysis[key] === first) ? first : PROTOCOL_DEPENDENT;
}

// Merges the analyses of every candidate protocol: a statement survives only where all agree, so
// an unestablished protocol never yields a "Committed" claim that one candidate contradicts.
function commonCommitments(analyses: readonly SighashCommitments[]): SighashCommitments {
  return {
    label: [...new Set(analyses.map(({ label }) => label))].join(" or "),
    known: analyses.every(({ known }) => known),
    unusual: analyses.some(({ unusual }) => unusual),
    currentInput: agreedText(analyses, "currentInput"),
    otherInputs: agreedText(analyses, "otherInputs"),
    otherInputSequences: agreedText(analyses, "otherInputSequences"),
    outputs: agreedText(analyses, "outputs"),
    currentInputAmount: agreedText(analyses, "currentInputAmount"),
  };
}

/** Whether the input holds a final scriptSig or final script witness (BIP174's finalizer). */
function finalized(map: readonly PsbtPair[]): boolean {
  return field(map, 0x07n) !== undefined || field(map, 0x08n) !== undefined;
}

/**
 * What a finalized input's signatures commit when no sighash type is known: the type of each sits
 * in the final scripts. Only answers that every type gives stay: a legacy input's uncommitted
 * amount, and an output without a signature hash, which has none to choose.
 */
function finalizedCommitments(candidates: readonly SighashProtocol[]): SighashCommitments {
  const [only] = candidates;
  if (candidates.length === 1 && only !== undefined && hasNoSighash(only))
    return analyzeSighash(null, only);
  return {
    label: FINALIZED_SIGHASH,
    known: false,
    unusual: false,
    currentInput: IN_FINAL_SCRIPTS,
    otherInputs: IN_FINAL_SCRIPTS,
    otherInputSequences: IN_FINAL_SCRIPTS,
    outputs: IN_FINAL_SCRIPTS,
    currentInputAmount: candidates.every((protocol) => protocol === "legacy")
      ? LEGACY_AMOUNT
      : IN_FINAL_SCRIPTS,
  };
}

function signatureState(map: readonly PsbtPair[]): string {
  if (finalized(map))
    return "Final script supplied · signatures are not cryptographically verified here";
  const count = map.filter(({ type }) => [0x02n, 0x13n, 0x14n, 0x1cn].includes(type)).length;
  return count === 0
    ? "No signature or final-script fields supplied"
    : `${count} signature field(s) supplied · not cryptographically verified here`;
}

function signatureSighashes(map: readonly PsbtPair[]): number[] {
  const values: number[] = [];
  for (const item of map) {
    if (item.type === 0x02n && item.value.length > 0) values.push(defined(item.value.at(-1)));
    if ((item.type === 0x13n || item.type === 0x14n) && item.value.length === 64) values.push(0);
    if ((item.type === 0x13n || item.type === 0x14n) && item.value.length === 65)
      values.push(defined(item.value[64]));
  }
  return values;
}

function sequence(parsed: ParsedPsbt, index: number): number {
  if (parsed.transaction !== null)
    return parsed.transaction.inputs[index]?.sequence ?? FINAL_SEQUENCE;
  const encoded = field(parsed.inputs[index] ?? [], 0x10n)?.value;
  return encoded === undefined ? FINAL_SEQUENCE : u32(encoded);
}

function everySequenceFinal(parsed: ParsedPsbt): boolean {
  return parsed.inputs.every((_map, index) => sequence(parsed, index) === FINAL_SEQUENCE);
}

function transactionVersion(parsed: ParsedPsbt): number {
  if (parsed.transaction !== null) return parsed.transaction.version;
  const encoded = field(parsed.global, 0x02n)?.value;
  return encoded === undefined ? 2 : u32(encoded);
}

function serializedLockTime(parsed: ParsedPsbt): number {
  if (parsed.transaction !== null) return parsed.transaction.lockTime;
  const fallback = field(parsed.global, 0x03n)?.value;
  return fallback === undefined ? 0 : u32(fallback);
}

function transactionLock(parsed: ParsedPsbt): TransactionLocktime | null {
  const fallback = serializedLockTime(parsed);
  return parsed.version === 2
    ? new PsbtV2Locktime(parsed.inputs).resolve(fallback)
    : { value: fallback, fromRequirements: false };
}

function lockText(lock: TransactionLocktime): string {
  const isHeight = lock.value < CONSENSUS_LIMITS.absoluteLockTimeThreshold;
  if (lock.fromRequirements)
    return `Effective transaction lock: ${isHeight ? "block height" : "Unix time"} ${lock.value}`;
  return `${isHeight ? "Block height" : "Unix time"} ${lock.value}`;
}

// The sequence check comes last and covers every lock source, because final sequences disable
// nLockTime for the whole transaction however its value was determined.
function describeAbsoluteLocktime(parsed: ParsedPsbt): string {
  const lock = transactionLock(parsed);
  if (lock === null) return "Unsatisfiable · inputs require both a block height and a Unix time";
  if (lock.value === 0) return "None";
  const text = lockText(lock);
  return everySequenceFinal(parsed)
    ? `${text} · inactive because every input has a final sequence`
    : text;
}

/**
 * BIP68: a sequence is a relative lock only from transaction version 2 on, without its disable
 * flag, and only on a coin whose consensus enforces BIP68.
 */
function describeRelativeLocktime(parsed: ParsedPsbt, inputSequence: number): string {
  const sequence = new RelativeSequence(inputSequence);
  if (transactionVersion(parsed) < 2 || sequence.disabled) return "None";
  const coin = InspectorNetworkChoice.coin(parsed.chain);
  if (!coin.relativeLocks) return `Not enforced · ${coin.name} has no BIP68 relative locks`;
  return `${sequence.delay} (BIP68)`;
}

export function analyzeInputSigning(rawParsed: ParsedPsbt, index: number): InputSigningAnalysis {
  const registry = new PsbtFieldRegistry(rawParsed.chain);
  // All signing and transaction-wide locktime lookups share the interpreted
  // view. The caller's parsed maps still retain every unknown byte.
  const parsed: ParsedPsbt = {
    ...rawParsed,
    global: registry.interpreted(rawParsed.global, "global"),
    inputs: rawParsed.inputs.map((map) => registry.interpreted(map, "input")),
  };
  const map = parsed.inputs[index] ?? [];
  const coin = InspectorNetworkChoice.coin(parsed.chain);
  const rule = coin.sighashRule;
  // A coin with its own signature hash signs every input with it (Bitcoin Cash's FORKID).
  const context: SpendingContext =
    rule === undefined
      ? spendingContext(parsed, index)
      : { candidates: ["segwit-v0"], label: rule.protocol };
  const requested = field(map, 0x03n)?.value;
  const explicit = requested === undefined ? null : u32(requested);
  const signatureValues = signatureSighashes(map);
  const inferred =
    signatureValues.length > 0 && signatureValues.every((value) => value === signatureValues[0])
      ? defined(signatureValues[0])
      : null;
  const correspondingOutput = index < parsed.outputValues.length;
  // Without a type, a finalized input's signatures, and their types, are in its final scripts.
  const commitments = (value: number | null): SighashCommitments =>
    value === null && finalized(map)
      ? finalizedCommitments(context.candidates)
      : commonCommitments(
          context.candidates.map((protocol) =>
            analyzeSighash(value, protocol, correspondingOutput),
          ),
        );
  // A coin's own rule answers over those commitments, such as Bitcoin Cash's amount.
  const analyze = (value: number | null): SighashCommitments =>
    rule === undefined ? commitments(value) : rule.analyze(value, commitments);
  // The type the input requests, else the one its partial signatures use.
  let sighash = analyze(explicit ?? inferred);
  if (signatureValues.length > 1 && inferred === null) {
    sighash = {
      ...sighash,
      label:
        explicit === null
          ? "Mixed sighash types in supplied signatures"
          : `${sighash.label} requested, but supplied signatures use mixed sighash types`,
      unusual: true,
    };
  } else if (explicit !== null && inferred !== null && explicit !== inferred) {
    const signatureLabel = analyze(inferred).label;
    sighash = {
      ...sighash,
      label: `${sighash.label} requested, but supplied signature uses ${signatureLabel}`,
      unusual: true,
    };
  } else if (inferred !== null && explicit === null) {
    sighash = { ...sighash, label: `${sighash.label} · inferred from supplied signature` };
  }
  const inputSequence = sequence(parsed, index);
  const rbfSignal = inputSequence < 0xfffffffe;
  return {
    signature: signatureState(map),
    protocol: context.label,
    sighash,
    rbf: !coin.replaceByFee
      ? `Not supported by ${coin.node}${rbfSignal ? " · this input has a non-final sequence" : ""}`
      : rbfSignal
        ? `Opt-in RBF signaled · sequence 0x${inputSequence.toString(16).padStart(8, "0")}`
        : "Not signaled",
    locktime: describeAbsoluteLocktime(parsed),
    relativeLocktime: describeRelativeLocktime(parsed, inputSequence),
  };
}

/**
 * The rows of what a signature commits. Without a known sighash the five answers repeat one
 * another, so one "Commitments" row says the shared answer once and only a different one keeps its
 * own row.
 */
export function commitmentRows(sighash: SighashCommitments): [string, string][] {
  const rows: [string, string][] = [
    ["Current input", sighash.currentInput],
    ["Other inputs", sighash.otherInputs],
    ["Other input sequences", sighash.otherInputSequences],
    ["Outputs", sighash.outputs],
    ["Current input amount", sighash.currentInputAmount],
  ];
  if (sighash.known) return rows;
  const shared = sighash.currentInput;
  return [["Commitments", shared], ...rows.filter(([, value]) => value !== shared)];
}
