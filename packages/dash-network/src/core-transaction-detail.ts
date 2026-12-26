// One Dash Core transaction as DashScan's /transaction/:hash answers it, read whole: its inputs and
// outputs with exact amounts in duffs, its fee where every amount is known, and the public fields
// of its special payload (DIP2), each checked against its form. The answer is untrusted: a field
// in the wrong form refuses the transaction, and nothing in it is shown unchecked.
import { hexToBytes } from "@ckd/core/crypto.js";
import { encodeCoreAddress } from "./address-forms.js";
import {
  CoreTransactionError,
  dashScanAmount,
  dashScanFee,
  dashScanOutputAddresses,
  dashScanRows,
  dashScanTotal,
} from "./core-transaction.js";
import {
  dashScanAddress as address,
  dashScanDate,
  dashScanHash as hash,
  dashScanInteger as integer,
  dashScanRecord as record,
  dashScanService,
  MAX_PORT,
} from "./dashscan-values.js";
import type { ViewerNetwork } from "./types.js";

/** One input: the output it spends and that output's address and amount, where reported. */
export interface CoreTransactionInputView {
  readonly previousTxid: string | null;
  readonly previousIndex: number | null;
  readonly address: string | null;
  readonly amountDuffs: bigint | null;
}

/**
 * One output: its address where it pays one, its script type and the transaction that spent it. A
 * script that several addresses share pays none of them alone: they are in `sharedAddresses`.
 */
export interface CoreTransactionOutputView {
  readonly index: number;
  readonly address: string | null;
  readonly sharedAddresses: readonly string[];
  readonly scriptType: string | null;
  readonly valueDuffs: bigint;
  readonly spentByTxid: string | null;
}

/** One public field of a special payload; a bigint value is an amount in duffs. */
export interface CoreSpecialField {
  readonly key: string;
  readonly label: string;
  readonly value: string | bigint;
}

/**
 * A whole transaction; the fee is null unless it has inputs whose amounts are all reported.
 */
export interface CoreTransactionDetail {
  readonly txid: string;
  readonly type: string;
  readonly blockHeight: number | null;
  readonly blockHash: string | null;
  readonly timestampMs: number | null;
  readonly confirmations: number | null;
  readonly instantLocked: boolean;
  readonly chainLocked: boolean;
  readonly sizeBytes: number | null;
  readonly coinjoin: boolean;
  readonly inputs: readonly CoreTransactionInputView[];
  readonly outputs: readonly CoreTransactionOutputView[];
  readonly inputTotalDuffs: bigint | null;
  readonly outputTotalDuffs: bigint;
  readonly feeDuffs: bigint | null;
  readonly special: readonly CoreSpecialField[];
  /** The masternode the transaction names: its own hash for a ProRegTx, the payload's for updates. */
  readonly proTxHash: string | null;
}

/** DashScan's name of a masternode registration, whose hash is the masternode's ProTx hash. */
export const PROVIDER_REGISTRATION = "PROVIDER_REGISTRATION";

/** What each of DashScan's transaction types is (DIP2 special transactions and the classic one). */
const TRANSACTION_TYPE_LABELS: Readonly<Record<string, string>> = {
  CLASSIC: "Classic transaction",
  COINBASE: "Coinbase (CbTx)",
  [PROVIDER_REGISTRATION]: "Masternode registration (ProRegTx)",
  PROVIDER_UPDATE_SERVICE: "Masternode service update (ProUpServTx)",
  PROVIDER_UPDATE_REGISTRAR: "Masternode registrar update (ProUpRegTx)",
  PROVIDER_UPDATE_REVOCATION: "Masternode revocation (ProUpRevTx)",
  PROVIDER_DISSOLVE: "Masternode dissolution (ProDisTx)",
  PROVIDER_UPDATE_SHARE: "Masternode share update (ProUpShareTx)",
  PROVIDER_UPDATE_SHARED_REGISTRAR: "Masternode shared registrar update (ProUpSharedRegTx)",
  QUORUM_COMMITMENT: "Quorum commitment (QcTx)",
  MASTERNODE_HARD_FORK_SIGNAL: "Hard fork signal (MnHfTx)",
  ASSET_LOCK: "Asset lock for Platform credits",
  ASSET_UNLOCK: "Asset unlock: Platform withdrawal",
};

/** A person's name for DashScan's transaction type `type`; an unknown type keeps its own name. */
export function coreTransactionTypeLabel(type: string): string {
  return TRANSACTION_TYPE_LABELS[type] ?? type;
}
/**
 * The most inputs or outputs read from one answer. The 8 MiB bound of a provider's JSON already
 * keeps a list below about 28,000 rows of DashScan's form; a list beyond this is refused.
 */
const MAX_TRANSACTION_ROWS = 25_000;
/** The most credit outputs read from an asset lock's payload. */
const MAX_CREDIT_OUTPUTS = 100;
/** The longest script text a payload may carry. */
const MAX_SCRIPT_TEXT = 10_000;
const TRANSACTION_TYPE = /^[A-Z_]{1,40}$/u;
const SCRIPT_TYPE = /^[a-z0-9_]{1,32}$/u;
const P2PKH_SCRIPT =
  /^OP_DUP OP_HASH160 OP_PUSHBYTES_20 ([0-9a-f]{40}) OP_EQUALVERIFY OP_CHECKSIG$/u;
const P2SH_SCRIPT = /^OP_HASH160 OP_PUSHBYTES_20 ([0-9a-f]{40}) OP_EQUAL$/u;
const NULL_HASH = "0".repeat(64);
/** The operator reward is in hundredths of a percent, at most 100%. */
const MAX_OPERATOR_REWARD = 10_000;
/** DIP3's masternode types and revocation reasons, by number. */
const MASTERNODE_TYPES = ["Regular", "Evo"] as const;
const REVOCATION_REASONS = [
  "Not specified",
  "Termination of service",
  "Compromised keys",
  "Change of keys",
] as const;

function payloadError(): CoreTransactionError {
  return new CoreTransactionError("core.transaction.payload");
}

type ShapeError = () => CoreTransactionError;
const shape: ShapeError = () => new CoreTransactionError("core.transaction.shape");

function inputView(value: unknown, network: ViewerNetwork): CoreTransactionInputView {
  const input = record(value, shape);
  return {
    previousTxid: hash(input.prevTxHash, shape),
    previousIndex: integer(input.vOutIndex, shape),
    address: address(input.address, network, shape),
    amountDuffs: dashScanAmount(input.amount),
  };
}

function outputView(value: unknown, position: number, network: ViewerNetwork) {
  const output = record(value, shape);
  const valueDuffs = dashScanAmount(output.value);
  if (valueDuffs === null) throw new CoreTransactionError("core.transaction.amount");
  const payees = dashScanOutputAddresses(output).flatMap(
    (payee) => address(payee, network, shape) ?? [],
  );
  const scriptType = output.scriptPubKeyType ?? null;
  if (scriptType !== null && (typeof scriptType !== "string" || !SCRIPT_TYPE.test(scriptType)))
    throw shape();
  return {
    index: integer(output.number, shape) ?? position,
    address: payees.length === 1 ? (payees[0] ?? null) : null,
    sharedAddresses: payees.length > 1 ? payees : [],
    scriptType,
    valueDuffs,
    spentByTxid: hash(output.spentTxId, shape),
  };
}

/** The fields of a payload, read by one entry of PAYLOAD_FIELDS. */
type PayloadReader = (
  payload: Record<string, unknown>,
  network: ViewerNetwork,
) => CoreSpecialField[];

function field(key: string, label: string, value: string | bigint | null): CoreSpecialField[] {
  return value === null ? [] : [{ key, label, value }];
}

function keyAddress(key: string, label: string, source: string): PayloadReader {
  return (payload, network) => {
    const value = payload[source];
    if (value === null || value === undefined) return [];
    if (typeof value !== "string" || !/^[0-9a-f]{40}$/u.test(value)) throw payloadError();
    return field(key, label, encodeCoreAddress(hexToBytes(value), "p2pkh", network));
  };
}

function scriptAddress(key: string, label: string, source: string): PayloadReader {
  return (payload, network) => {
    const value = payload[source];
    if (value === null || value === undefined || value === "") return [];
    if (typeof value !== "string" || value.length > MAX_SCRIPT_TEXT) throw payloadError();
    const p2pkh = P2PKH_SCRIPT.exec(value)?.[1];
    const p2sh = P2SH_SCRIPT.exec(value)?.[1];
    const hash160 = p2pkh ?? p2sh;
    if (hash160 === undefined) return field(key, label, "Non-standard script");
    return field(
      key,
      label,
      encodeCoreAddress(hexToBytes(hash160), p2pkh === undefined ? "p2sh" : "p2pkh", network),
    );
  };
}

function hexValue(key: string, label: string, source: string, digits: number): PayloadReader {
  const pattern = new RegExp(`^[0-9a-f]{${digits}}$`, "u");
  return (payload) => {
    const value = payload[source];
    if (value === null || value === undefined) return [];
    if (typeof value !== "string" || !pattern.test(value.toLowerCase())) throw payloadError();
    return field(key, label, value.toLowerCase());
  };
}

function numberValue(key: string, label: string, source: string): PayloadReader {
  return (payload) => {
    const value = integer(payload[source], payloadError);
    return field(key, label, value === null ? null : value.toLocaleString("en-US"));
  };
}

/** A payload's amount in duffs, or null where it is left out. */
function payloadDuffs(value: unknown): bigint | null {
  try {
    return dashScanAmount(value);
  } catch {
    throw payloadError();
  }
}

function duffsValue(key: string, label: string, source: string): PayloadReader {
  return (payload) => field(key, label, payloadDuffs(payload[source]));
}

const service: PayloadReader = (payload) => {
  const ip = payload.ipAddress;
  const port = integer(payload.port, payloadError, MAX_PORT);
  if (ip === null || ip === undefined) return [];
  if (typeof ip !== "string" || port === null) throw payloadError();
  const text = dashScanService(ip, port);
  if (text === null) throw payloadError();
  return field("service", "Service address", text);
};

const masternodeType: PayloadReader = (payload) => {
  const type = integer(payload.type, payloadError);
  if (type === null) return [];
  return field("masternode_type", "Masternode type", MASTERNODE_TYPES[type] ?? `Type ${type}`);
};

const collateral: PayloadReader = (payload) => {
  if (payload.collateralOutpoint === null || payload.collateralOutpoint === undefined) return [];
  const outpoint = record(payload.collateralOutpoint, payloadError);
  const txid = hash(outpoint.txId, payloadError);
  const index = integer(outpoint.vOut, payloadError);
  if (txid === null || index === null) throw payloadError();
  // A null hash means the collateral is an output of the registration itself (DIP3).
  const value = txid === NULL_HASH ? `Output ${index} of this transaction` : `${txid}:${index}`;
  return field("collateral_outpoint", "Collateral", value);
};

const operatorReward: PayloadReader = (payload) => {
  const reward = integer(payload.operatorReward, payloadError, MAX_OPERATOR_REWARD);
  return field("operator_reward", "Operator reward", reward === null ? null : `${reward / 100}%`);
};

const revocationReason: PayloadReader = (payload) => {
  const reason = integer(payload.reason, payloadError);
  if (reason === null) return [];
  return field("revocation_reason", "Reason", REVOCATION_REASONS[reason] ?? `Reason ${reason}`);
};

const creditOutputs: PayloadReader = (payload) => {
  const outputs = payload.outputs ?? [];
  if (!Array.isArray(outputs) || outputs.length > MAX_CREDIT_OUTPUTS) throw payloadError();
  return outputs.flatMap((value, at) => {
    const output = record(value, payloadError);
    const script = typeof output.script === "string" ? output.script : "";
    const keyHash = P2PKH_SCRIPT.exec(script)?.[1];
    if (keyHash === undefined) throw payloadError();
    const number = at + 1;
    const amount = payloadDuffs(output.satoshis);
    if (amount === null) throw payloadError();
    return [
      ...field(`credit_output_${number}`, `Credit output ${number}`, amount),
      ...field(`credit_output_${number}_key_hash`, `Credit output ${number} key hash`, keyHash),
    ];
  });
};

const operatorKey = hexValue("operator_public_key", "Operator public key", "pubKeyOperator", 96);
const platformNode: PayloadReader[] = [
  hexValue("platform_node_id", "Platform node ID", "platformNodeID", 40),
  numberValue("platform_p2p_port", "Platform P2P port", "platformP2PPort"),
  numberValue("platform_http_port", "Platform HTTP port", "platformHTTPPort"),
];

/** The public fields shown for each special transaction type; other types show none. */
const PAYLOAD_FIELDS: Readonly<Record<string, readonly PayloadReader[]>> = {
  [PROVIDER_REGISTRATION]: [
    masternodeType,
    collateral,
    service,
    keyAddress("owner_address", "Owner address", "keyIdOwner"),
    keyAddress("voting_address", "Voting address", "keyIdVoting"),
    scriptAddress("payout_address", "Payout address", "scriptPayout"),
    operatorKey,
    operatorReward,
    ...platformNode,
  ],
  PROVIDER_UPDATE_SERVICE: [
    service,
    scriptAddress("operator_payout_address", "Operator payout address", "scriptOperatorPayout"),
    ...platformNode,
  ],
  PROVIDER_UPDATE_REGISTRAR: [
    operatorKey,
    keyAddress("voting_address", "Voting address", "keyIdVoting"),
    scriptAddress("payout_address", "Payout address", "scriptPayout"),
  ],
  PROVIDER_UPDATE_REVOCATION: [revocationReason],
  COINBASE: [
    numberValue("coinbase_height", "Block height (payload)", "height"),
    duffsValue("credit_pool_balance", "Platform credit pool", "creditPoolBalance"),
    hexValue("masternode_list_root", "Masternode list merkle root", "merkleRootMNList", 64),
  ],
  ASSET_LOCK: [creditOutputs],
  ASSET_UNLOCK: [
    numberValue("withdrawal_index", "Withdrawal index", "index"),
    duffsValue("withdrawal_fee", "Withdrawal fee", "fee"),
    numberValue("requested_height", "Requested height", "requestedHeight"),
    hexValue("quorum_hash", "Signing quorum", "quorumHash", 64),
  ],
};

function specialFields(type: string, value: unknown, network: ViewerNetwork): CoreSpecialField[] {
  if (value === null || value === undefined) return [];
  const payload = record(value, payloadError);
  return (PAYLOAD_FIELDS[type] ?? []).flatMap((read) => read(payload, network));
}

/** The masternode a transaction names, where its type names one. */
function namedMasternode(type: string, txid: string, payload: unknown): string | null {
  if (type === PROVIDER_REGISTRATION) return txid;
  if (!type.startsWith("PROVIDER_") || payload === null || payload === undefined) return null;
  return hash(record(payload, payloadError).proTxHash, payloadError);
}

/**
 * Reads DashScan's answer `value` for the transaction `expectedHash` on `network`. A different
 * hash is refused as "core.transaction.hash", a malformed field as CoreTransactionError.
 */
export function readCoreTransactionDetail(
  value: unknown,
  expectedHash: string,
  network: ViewerNetwork,
): CoreTransactionDetail {
  const tx = record(value, shape);
  if (hash(tx.hash, shape) !== expectedHash)
    throw new CoreTransactionError("core.transaction.hash");
  if (typeof tx.type !== "string" || !TRANSACTION_TYPE.test(tx.type)) throw shape();
  const type = tx.type;
  const inputs = dashScanRows(tx.vIn, type, "inputs", MAX_TRANSACTION_ROWS).map((input) =>
    inputView(input, network),
  );
  const outputs = dashScanRows(tx.vOut, type, "outputs", MAX_TRANSACTION_ROWS).map((output, at) =>
    outputView(output, at, network),
  );
  if (new Set(outputs.map(({ index }) => index)).size !== outputs.length) throw shape();
  // A coinbase input's amount is not reported, so its fee and input total stay unknown.
  const spent = inputs.map(({ amountDuffs }) => amountDuffs);
  const paid = outputs.map(({ valueDuffs }) => valueDuffs);
  return {
    txid: expectedHash,
    type,
    blockHeight: integer(tx.blockHeight, shape),
    blockHash: hash(tx.blockHash, shape),
    timestampMs: dashScanDate(tx.timestamp, shape),
    confirmations: integer(tx.confirmations, shape),
    instantLocked: typeof tx.instantLock === "string" && tx.instantLock.length > 0,
    chainLocked: tx.chainLocked === true,
    sizeBytes: integer(tx.size, shape),
    coinjoin: tx.coinjoin === true,
    inputs,
    outputs,
    inputTotalDuffs: inputs.length === 0 ? null : dashScanTotal(spent),
    outputTotalDuffs: dashScanTotal(paid) ?? 0n,
    feeDuffs: dashScanFee(spent, paid),
    special: specialFields(type, tx.extraPayload, network),
    proTxHash: namedMasternode(type, expectedHash, tx.extraPayload),
  };
}
