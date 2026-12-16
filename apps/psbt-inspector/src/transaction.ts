import { bytesToHex, concatBytes, sha256 } from "@ckd/core/crypto.js";
import type { InspectorCoin, PsbtChain } from "./inspector-coin.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { Reader, reverseHex } from "./psbt-binary.js";

/** Dash Core's CTransaction::SPECIAL_VERSION: the first version with a DIP2 extra payload. */
const DASH_SPECIAL_VERSION = 3;
/** Dash Core's asset unlock type, its payload size (version 1, index 8, fee 4 and the quorum info),
 *  the quorum signing info's size (4 + 32 + 96) and the first payload version its txid leaves out. */
const DASH_ASSET_UNLOCK = 9;
const ASSET_UNLOCK_QUORUM_INFO_BYTES = 132;
const ASSET_UNLOCK_PAYLOAD_BYTES = 1 + 8 + 4 + ASSET_UNLOCK_QUORUM_INFO_BYTES;
const ASSET_UNLOCK_STABLE_ID_VERSION = 2;
/** The witness flag bit, and Litecoin's MWEB flag bit (0x08) of its extension-block transactions. */
const WITNESS_FLAG = 0x01;
const MWEB_FLAG = 0x08;

export interface TransactionInput {
  readonly txid: string;
  readonly vout: number;
  readonly scriptSig: string;
  readonly sequence: number;
}

export interface TransactionOutput {
  readonly value: bigint;
  readonly script: Uint8Array;
}

export interface ParsedTransaction {
  readonly raw: Uint8Array;
  /** The version as serialized, unsigned: what consensus rules such as BIP68 compare. */
  readonly version: number;
  /** The version as the coin's node shows it: signed where the node keeps it signed. */
  readonly displayVersion: number;
  readonly dashType: number | null;
  readonly hasWitness: boolean;
  readonly inputs: readonly TransactionInput[];
  readonly outputs: readonly TransactionOutput[];
  readonly lockTime: number;
  readonly extraPayload: Uint8Array | null;
}

/** @help standard-dip2 */
/** The longest scriptPubKey a transaction or a PSBT v2 output is read with. */
export const MAXIMUM_SCRIPT_PUBKEY_BYTES = 100_000;

export function readTransaction(
  bytes: Uint8Array,
  chain: PsbtChain,
  allowWitness = true,
): ParsedTransaction {
  const coin = InspectorNetworkChoice.coin(chain);
  const reader = new Reader(bytes);
  let version: number;
  let dashType: number | null = null;
  if (coin.specialTransactions) {
    version = reader.u16();
    dashType = reader.u16();
  } else {
    version = reader.u32();
  }
  let hasWitness = false;
  if (
    allowWitness &&
    coin.witness !== "none" &&
    reader.peek() === 0 &&
    reader.peek(1) !== undefined &&
    reader.peek(1) !== 0
  ) {
    reader.read(1);
    const flags = reader.u8();
    if ((flags & MWEB_FLAG) !== 0 && coin.mwebRefusal !== undefined)
      throw new Error(coin.mwebRefusal);
    if ((flags & WITNESS_FLAG) === 0 || (flags & ~WITNESS_FLAG) !== 0) {
      throw new Error(`${coin.name} transaction contains unsupported witness flags.`);
    }
    hasWitness = true;
  }
  const inputCount = reader.compactNumber("transaction input count");
  const inputs: TransactionInput[] = [];
  for (let index = 0; index < inputCount; index += 1) {
    inputs.push({
      txid: reverseHex(reader.read(32)),
      vout: reader.u32(),
      scriptSig: bytesToHex(reader.varBytes("scriptSig length", 100_000)),
      sequence: reader.u32(),
    });
  }
  const outputCount = reader.compactNumber("transaction output count");
  const outputs: TransactionOutput[] = [];
  for (let index = 0; index < outputCount; index += 1) {
    outputs.push({
      value: reader.u64(),
      script: reader.varBytes("scriptPubKey length", MAXIMUM_SCRIPT_PUBKEY_BYTES),
    });
  }
  if (hasWitness) {
    let hasWitnessData = false;
    for (let inputIndex = 0; inputIndex < inputCount; inputIndex += 1) {
      const itemCount = reader.compactNumber("witness item count");
      if (itemCount > 0) hasWitnessData = true;
      for (let itemIndex = 0; itemIndex < itemCount; itemIndex += 1)
        reader.varBytes("witness item length", 4_000_000);
    }
    if (!hasWitnessData)
      throw new Error(`${coin.name} transaction contains a superfluous empty witness record.`);
  }
  const lockTime = reader.u32();
  let extraPayload: Uint8Array | null = null;
  // Dash Core reads vExtraPayload, CompactSize-prefixed, only when the signed 16-bit version is at
  // least 3 and the type is not 0 (v24.0.6 primitives/transaction.h). The PSBT global transaction
  // is serialised the same way, so every caller uses this one framing.
  if (coin.specialTransactions && dashType !== 0 && signed16(version) >= DASH_SPECIAL_VERSION)
    extraPayload = reader.varBytes("Dash special payload length");
  if (reader.remaining !== 0)
    throw new Error("Unsigned transaction contains unsupported or trailing data.");
  return {
    raw: bytes.slice(),
    version,
    displayVersion: displayedVersion(version, coin),
    dashType,
    hasWitness,
    inputs,
    outputs,
    lockTime,
    extraPayload,
  };
}

function signed16(value: number): number {
  return (value << 16) >> 16;
}

/**
 * The version as `coin`'s node shows it: Dash Core's int16_t, the int32_t of Litecoin, Bitcoin
 * Cash and Dogecoin, Bitcoin Core's uint32_t (AUD-035-FUN004).
 */
function displayedVersion(version: number, coin: InspectorCoin): number {
  if (!coin.signedVersion) return version;
  return coin.specialTransactions ? signed16(version) : version | 0;
}

/** One serialized output (amount and script), the record `label` names in messages. */
export function readTxOut(value: Uint8Array, label = "Witness UTXO"): TransactionOutput {
  const reader = new Reader(value);
  const output = {
    value: reader.u64(),
    script: reader.varBytes(`${label} script length`, 100_000),
  };
  if (reader.remaining !== 0) throw new Error(`${label} contains trailing data.`);
  return output;
}

export function parsedTransactionId(transaction: ParsedTransaction): string {
  let serialized = transaction.raw;
  if (transaction.hasWitness) {
    const reader = new Reader(serialized);
    reader.read(6);
    const start = reader.offset;
    for (let n = reader.compactNumber("input count"); n > 0; n -= 1) {
      reader.read(36);
      reader.varBytes("scriptSig");
      reader.read(4);
    }
    for (let n = reader.compactNumber("output count"); n > 0; n -= 1) {
      reader.read(8);
      reader.varBytes("scriptPubKey");
    }
    const end = reader.offset;
    for (const _input of transaction.inputs) {
      for (let n = reader.compactNumber("witness count"); n > 0; n -= 1) reader.varBytes("witness");
    }
    serialized = concatBytes(serialized.slice(0, 4), serialized.slice(start, end), reader.read(4));
  }
  if (hasStableUnlockId(transaction)) {
    serialized = serialized.slice();
    serialized.fill(0, serialized.length - ASSET_UNLOCK_QUORUM_INFO_BYTES);
  }
  return reverseHex(sha256(sha256(serialized)));
}

/**
 * Whether Dash Core hashes this transaction as an asset unlock (a Platform credit withdrawal) whose
 * txid leaves out the quorum signing info, so that every re-signed instance of one withdrawal keeps
 * one txid: type 9, a 145-byte payload of version 2 or later. That info (requestedHeight, quorumHash,
 * quorumSig) ends the payload, and the payload ends the serialization, so its bytes are the last ones
 * (v24.0.6 primitives/transaction.h, IsAssetUnlockWithStableTxid; transaction.cpp,
 * ComputeStableUnlockHash). The hash of the full bytes is Dash Core's instance hash.
 */
function hasStableUnlockId(transaction: ParsedTransaction): boolean {
  const payload = transaction.extraPayload;
  return (
    transaction.dashType === DASH_ASSET_UNLOCK &&
    payload !== null &&
    payload.length === ASSET_UNLOCK_PAYLOAD_BYTES &&
    (payload[0] ?? 0) >= ASSET_UNLOCK_STABLE_ID_VERSION
  );
}
