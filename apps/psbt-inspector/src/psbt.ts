import { bytesToHex } from "@ckd/core/crypto.js";
import {
  Reader,
  compactValue,
  decodeText,
  littleU32,
  pair,
  readMap,
  v2Outpoint,
  type PsbtPair,
} from "./psbt-binary.js";
import {
  MAXIMUM_SCRIPT_PUBKEY_BYTES,
  readTransaction,
  type ParsedTransaction,
} from "./transaction.js";
import { inputUtxo, scriptCommitmentFailure, validateMoney } from "./psbt-utxo.js";
import { validateMap, validateMusigPsbtFields, validateVersionFields } from "./psbt-validation.js";
import { inputVerification } from "./psbt-verification.js";
import type { ParsedPsbt, PsbtChain, PsbtVerificationCheck } from "./psbt-types.js";
import { PsbtFieldRegistry } from "./psbt-field-registry.js";
import { DEFAULT_SEQUENCE } from "./psbt-v2-transaction.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { undefinedModifiableBits } from "./psbt-presentation.js";
import { defined } from "@ckd/core/defined.js";

export type { PsbtPair } from "./psbt-binary.js";
export { parsedTransactionId } from "./transaction.js";
export type { ParsedTransaction, TransactionInput, TransactionOutput } from "./transaction.js";
export type {
  ParsedPsbt,
  PsbtChain,
  PsbtNetwork,
  PsbtVerificationCheck,
  SuppliedUtxo,
  VerificationStatus,
} from "./psbt-types.js";
export { validateMusigPsbtFields } from "./psbt-validation.js";
export { describeScript, pairName, pairSummary } from "./psbt-presentation.js";

/** One input's previous output, its txid in display byte order, and its sequence. */
export interface InputOutpoint {
  readonly txid: string;
  readonly vout: number;
  readonly sequence: number;
}

/**
 * The previous output and sequence of every input: from the unsigned transaction of a PSBT v0,
 * from the input records 0x0e, 0x0f and 0x10 of a PSBT v2 (BIP370), which parsePsbt requires.
 */
export function inputOutpoints(parsed: ParsedPsbt): InputOutpoint[] {
  if (parsed.transaction !== null)
    return parsed.transaction.inputs.map(({ txid, vout, sequence }) => ({ txid, vout, sequence }));
  return parsed.inputs.map((map) => {
    const { txid, vout } = v2Outpoint(map);
    const sequence = pair(map, 0x10);
    return {
      txid: defined(txid),
      vout: defined(vout),
      sequence:
        sequence === undefined ? DEFAULT_SEQUENCE : littleU32(sequence.value, "PSBT v2 sequence"),
    };
  });
}

/**
 * Why a PSBT's fee is unknown, as the fee check, the accounting row and the fee-rate row say it:
 * a PSBT with no inputs has no input value to miss.
 */
export function feeUnavailableReason(inputCount: number): string {
  return inputCount === 0 ? "the PSBT has no inputs" : "one or more input values are missing";
}

// BIP174 does not make a negative fee a parse error, so the PSBT is decoded and the check fails.
// Inputs that are each in range can still total more than the coin's MAX_MONEY, which Bitcoin
// Core's CheckTxInputs refuses (bad-txns-inputvalues-outofrange): the check fails then too. The fee
// is at most that total, as the output total is never negative, so its range follows.
function feeCheck(
  fee: bigint | null,
  inputTotal: bigint | null,
  chain: PsbtChain,
  inputCount: number,
): PsbtVerificationCheck {
  const relationship = "Supplied inputs cover the outputs";
  if (fee === null) {
    const reason = feeUnavailableReason(inputCount);
    return {
      relationship,
      status: "not-verified",
      detail: `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`,
    };
  }
  const coin = InspectorNetworkChoice.coin(chain);
  if (inputTotal !== null && inputTotal > coin.maxMoney)
    return {
      relationship,
      status: "failed",
      detail: `The supplied input values total ${inputTotal} ${coin.atomicUnit}, more than ${coin.name}'s MAX_MONEY of ${coin.maxMoney}, so this transaction cannot be valid.`,
    };
  return fee < 0n
    ? {
        relationship,
        status: "failed",
        detail: `The outputs exceed the supplied input values by ${-fee} ${InspectorNetworkChoice.coin(chain).atomicUnit}, so this transaction cannot be valid as it stands.`,
      }
    : {
        relationship,
        status: "verified",
        detail: "The supplied input values cover the outputs.",
      };
}

/**
 * The checks of the whole PSBT: whether the supplied inputs cover the outputs, and BIP370's
 * transaction-modifiable flags where the coin's format defines them.
 */
function globalChecks(
  registry: PsbtFieldRegistry,
  global: readonly PsbtPair[],
  fee: bigint | null,
  inputTotal: bigint | null,
  chain: PsbtChain,
  inputCount: number,
): PsbtVerificationCheck[] {
  const checks: PsbtVerificationCheck[] = [feeCheck(fee, inputTotal, chain, inputCount)];
  // A format without BIP370's global 0x06, such as one that reads PSBT v0 only, has no flags to
  // check.
  if (registry.defines("global", 0x06n))
    checks.push(modifiableFlagsCheck(pair(registry.interpreted(global, "global"), 0x06)?.value[0]));
  return checks;
}

/** Whether the supplied transaction-modifiable bits all have a BIP370 meaning. */
function modifiableFlagsCheck(modifiable: number | undefined): PsbtVerificationCheck {
  const relationship = "PSBT transaction-modifiable flags";
  if (modifiable === undefined)
    return {
      relationship,
      status: "not-applicable",
      detail: "No transaction-modifiable field was supplied.",
    };
  const undefinedBits = undefinedModifiableBits(modifiable);
  return undefinedBits !== 0
    ? {
        relationship,
        status: "not-verified",
        detail: `Undefined flag bits 0x${undefinedBits.toString(16).padStart(2, "0")} are preserved but have no defined BIP370 meaning.`,
      }
    : {
        relationship,
        status: "verified",
        detail: "All supplied transaction-modifiable bits have defined BIP370 meanings.",
      };
}

/** @help standard-bip174 */
export function parsePsbt(text: string, chain: PsbtChain): ParsedPsbt {
  const coin = InspectorNetworkChoice.coin(chain);
  const registry = new PsbtFieldRegistry(chain);
  const reader = new Reader(decodeText(text));
  const magic = reader.read(5);
  if (bytesToHex(magic) !== "70736274ff") throw new Error("Missing PSBT magic bytes 70736274ff.");
  const global = readMap(reader);
  validateMap(global, "global", chain);
  // A format that leaves the version field unknown reads every PSBT as version 0.
  const versionPair = pair(registry.interpreted(global, "global"), 0xfb);
  const version = versionPair === undefined ? 0 : littleU32(versionPair.value, "PSBT version");
  if (version !== 0 && version !== 2) throw new Error(`Unsupported PSBT version ${version}.`);
  if (!coin.psbt.versions.includes(version))
    throw new Error(`${coin.psbtFormat} interoperability is currently limited to PSBT version 0.`);

  const unsignedPair = pair(global, 0x00);
  let transaction: ParsedTransaction | null = null;
  let inputCount: number;
  let outputCount: number;
  if (version === 0) {
    if (unsignedPair === undefined)
      throw new Error("PSBT v0 is missing its global unsigned transaction.");
    try {
      transaction = readTransaction(unsignedPair.value, chain, false);
    } catch (legacyError) {
      if (coin.witness !== "none") {
        const witnessSerializationError = new Error(
          "A PSBT v0 global unsigned transaction must use legacy serialization without witness data.",
        );
        try {
          const witnessCandidate = readTransaction(unsignedPair.value, chain, true);
          if (witnessCandidate.hasWitness) throw witnessSerializationError;
        } catch (witnessError) {
          if (witnessError === witnessSerializationError) throw witnessError;
          if (
            legacyError instanceof Error &&
            legacyError.message === "Unexpected end of PSBT data." &&
            witnessError instanceof Error &&
            /superfluous empty witness record/u.test(witnessError.message)
          ) {
            throw witnessSerializationError;
          }
        }
      }
      throw legacyError;
    }
    if (transaction.inputs.some(({ scriptSig }) => scriptSig.length !== 0)) {
      throw new Error(
        "A PSBT v0 global unsigned transaction must have an empty scriptSig for every input.",
      );
    }
    inputCount = transaction.inputs.length;
    outputCount = transaction.outputs.length;
  } else {
    if (unsignedPair !== undefined)
      throw new Error("PSBT v2 must not contain a global unsigned transaction.");
    const inputCountPair = pair(global, 0x04);
    const outputCountPair = pair(global, 0x05);
    if (inputCountPair === undefined || outputCountPair === undefined)
      throw new Error("PSBT v2 is missing its input or output count.");
    inputCount = compactValue(inputCountPair.value, "PSBT input count");
    outputCount = compactValue(outputCountPair.value, "PSBT output count");
  }
  const inputs = Array.from({ length: inputCount }, () => {
    const map = readMap(reader);
    validateMap(map, "input", chain);
    if (coin.psbt.musig) validateMusigPsbtFields(map, "input");
    return map;
  });
  const outputs = Array.from({ length: outputCount }, () => {
    const map = readMap(reader);
    validateMap(map, "output", chain);
    if (coin.psbt.musig) validateMusigPsbtFields(map, "output");
    return map;
  });
  if (reader.remaining !== 0) throw new Error("PSBT contains trailing data after its maps.");
  const mixedLockKinds = validateVersionFields(global, inputs, outputs, version, chain);
  const suppliedUtxos = inputs.map((map, index) =>
    inputUtxo(map, transaction?.inputs[index], chain),
  );
  const commitmentFailures = suppliedUtxos.map((utxo, index) => {
    if (utxo !== null) validateMoney(utxo.value, chain, `Input ${index} value`);
    return scriptCommitmentFailure(defined(inputs[index]), utxo, chain);
  });
  const inputValues = suppliedUtxos.map((utxo) => utxo?.value ?? null);
  const outputValues =
    transaction === null
      ? outputs.map((map) => {
          const amount = pair(map, 0x03);
          if (amount === undefined || amount.value.length !== 8)
            throw new Error("PSBT v2 output is missing a valid amount.");
          // The same bound as a v0 transaction's outputs (readTransaction).
          if ((pair(map, 0x04)?.value.length ?? 0) > MAXIMUM_SCRIPT_PUBKEY_BYTES)
            throw new Error("PSBT v2 output script is unreasonably large.");
          return new Reader(amount.value).u64();
        })
      : transaction.outputs.map((output) => output.value);
  outputValues.forEach((value, index) => validateMoney(value, chain, `Output ${index} value`));
  const outputTotal = outputValues.reduce((total, value) => total + value, 0n);
  validateMoney(outputTotal, chain, "Transaction output total");
  const knownInputs =
    inputs.length > 0 && inputValues.every((value): value is bigint => value !== null);
  const inputTotal = knownInputs ? inputValues.reduce((total, value) => total + value, 0n) : null;
  const fee = inputTotal === null ? null : inputTotal - outputTotal;
  const globalVerification = globalChecks(registry, global, fee, inputTotal, chain, inputs.length);
  const inputVerificationRows = inputs.map((map, index) =>
    inputVerification(
      map,
      suppliedUtxos[index] ?? null,
      chain,
      commitmentFailures[index] ?? null,
      mixedLockKinds,
    ),
  );
  return {
    chain,
    version,
    global,
    inputs,
    outputs,
    transaction,
    inputUtxos: suppliedUtxos,
    inputValues,
    outputValues,
    fee,
    globalVerification,
    inputVerification: inputVerificationRows,
  };
}
