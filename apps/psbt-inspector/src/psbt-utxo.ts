import { equalBytes } from "@ckd/core/bytes.js";
import { hash160, sha256 } from "@ckd/core/crypto.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { pair, v2Outpoint, type PsbtPair } from "./psbt-binary.js";
import {
  parsedTransactionId,
  readTransaction,
  readTxOut,
  type TransactionInput,
} from "./transaction.js";
import type { PsbtChain, SuppliedUtxo } from "./psbt-types.js";
import { PsbtFieldRegistry } from "./psbt-field-registry.js";

export function inputUtxo(
  rawMap: readonly PsbtPair[],
  txInput: TransactionInput | undefined,
  chain: PsbtChain,
): SuppliedUtxo | null {
  const map = new PsbtFieldRegistry(chain).interpreted(rawMap, "input");
  const previous = pair(map, 0x00);
  // Bitcoin Cash Node writes one output under 0x00 (PSBT_IN_UTXO), never a previous transaction.
  if (InspectorNetworkChoice.coin(chain).psbt.utxo === "output")
    return previous === undefined
      ? null
      : {
          ...readTxOut(previous.value, "Input UTXO"),
          binding: "output-only",
          previousTransaction: null,
        };
  // Only a coin whose format defines the witness UTXO keeps 0x01 in the interpreted map.
  const witnessPair = pair(map, 0x01);
  const witness = witnessPair === undefined ? undefined : readTxOut(witnessPair.value);
  // A PSBT v0 input is read from the unsigned transaction, a v2 one from its own records.
  const v2 = txInput === undefined ? v2Outpoint(map) : {};
  const outputIndex = txInput?.vout ?? v2.vout;
  if (previous === undefined)
    return witness === undefined
      ? null
      : { ...witness, binding: "witness-only", previousTransaction: null };
  const transaction = readTransaction(previous.value, chain, true);
  const id = txInput?.txid ?? v2.txid;
  if (id === undefined || parsedTransactionId(transaction) !== id)
    throw new Error("Non-witness UTXO transaction ID does not match the referenced input.");
  const output = outputIndex === undefined ? undefined : transaction.outputs[outputIndex];
  if (output === undefined)
    throw new Error("Referenced output is absent from the non-witness UTXO.");
  if (
    witness !== undefined &&
    (witness.value !== output.value || !equalBytes(witness.script, output.script))
  ) {
    throw new Error("Witness and non-witness UTXOs disagree.");
  }
  return { ...output, binding: "non-witness", previousTransaction: transaction };
}

export function validateMoney(value: bigint, chain: PsbtChain, label: string): void {
  const coin = InspectorNetworkChoice.coin(chain);
  if (value > coin.maxMoney) throw new Error(`${label} exceeds ${coin.name} MAX_MONEY.`);
}

function p2shCommitment(script: Uint8Array): Uint8Array {
  return Uint8Array.of(0xa9, 0x14, ...hash160(script), 0x87);
}

/**
 * True when the supplied UTXO is the P2SH output, or the coin's own script-hash output, that commits
 * to this redeemScript; on Bitcoin Cash its locking bytecode follows the output's CashTokens prefix,
 * if it has one.
 */
export function redeemScriptMatches(
  utxo: SuppliedUtxo,
  redeem: Uint8Array,
  chain: PsbtChain,
): boolean {
  const coin = InspectorNetworkChoice.coin(chain);
  const locking = coin.tokenOutput?.(utxo.script)?.lockingBytecode ?? utxo.script;
  const own = coin.ownScriptHash;
  return (
    equalBytes(locking, p2shCommitment(redeem)) ||
    (own !== undefined && equalBytes(locking, own.scriptPubKey(own.redeemHash(redeem))))
  );
}

function p2wshCommitment(script: Uint8Array): Uint8Array {
  return Uint8Array.of(0x00, 0x20, ...sha256(script));
}

/** Whether `script` is a version 0 witness program of `bytes` bytes (P2WPKH 20, P2WSH 32). */
function isV0Program(script: Uint8Array, bytes: number): boolean {
  return script.length === bytes + 2 && script[0] === 0x00 && script[1] === bytes;
}

/**
 * What a passed script commitment check compared, and only that: a legacy redeemScript's hash, a
 * nested P2WPKH program, a nested or native P2WSH witnessScript. A redeemScript that holds a P2WSH
 * program without its witnessScript is said to be unchecked there (AUD-037-FUN001). Called for an
 * input whose metadata passed scriptCommitmentFailure against `utxo`.
 */
export function scriptCommitmentDetail(
  rawMap: readonly PsbtPair[],
  utxo: SuppliedUtxo,
  chain: PsbtChain,
): string {
  const map = new PsbtFieldRegistry(chain).interpreted(rawMap, "input");
  const redeem = pair(map, 0x04)?.value;
  const witness = pair(map, 0x05)?.value;
  if (redeem === undefined)
    return "The witnessScript's SHA256 matched the supplied UTXO's P2WSH witness program (native P2WSH).";
  const coin = InspectorNetworkChoice.coin(chain);
  const locking = coin.tokenOutput?.(utxo.script)?.lockingBytecode ?? utxo.script;
  const hash = equalBytes(locking, p2shCommitment(redeem))
    ? "HASH160"
    : `${coin.ownScriptHash?.name ?? "script"} hash`;
  const matched = `The redeemScript's ${hash} matched the supplied UTXO.`;
  if (witness !== undefined)
    return `${matched} The witnessScript's SHA256 matched the P2WSH witness program the redeemScript holds (nested P2WSH).`;
  if (isV0Program(redeem, 20))
    return `${matched} The redeemScript is a P2WPKH witness program (nested P2WPKH); no script commits further.`;
  if (isV0Program(redeem, 32))
    return `${matched} The redeemScript is a P2WSH witness program, but no witnessScript was supplied: its SHA256 commitment was not checked.`;
  return `${matched} It is a legacy redeemScript; no witness program is involved.`;
}

export function scriptCommitmentFailure(
  rawMap: readonly PsbtPair[],
  utxo: SuppliedUtxo | null,
  chain: PsbtChain,
): string | null {
  const map = new PsbtFieldRegistry(chain).interpreted(rawMap, "input");
  const redeem = pair(map, 0x04)?.value;
  const witness = pair(map, 0x05)?.value;
  if (redeem !== undefined && utxo !== null && !redeemScriptMatches(utxo, redeem, chain)) {
    return "redeemScript hash does not match the supplied UTXO scriptPubKey.";
  }
  if (witness !== undefined) {
    const commitment = p2wshCommitment(witness);
    if (redeem !== undefined && !equalBytes(redeem, commitment)) {
      return "witnessScript SHA256 does not match the supplied P2SH redeem-script witness program.";
    }
    if (redeem === undefined && utxo !== null && !equalBytes(utxo.script, commitment)) {
      return "witnessScript SHA256 does not match the supplied UTXO witness program.";
    }
  }
  return null;
}
