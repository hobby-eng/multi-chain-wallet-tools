// Blockfrost's answers (OpenAPI @1d4d5d8, the excerpt in tests/fixtures/blockfrost/) turned into
// the checked values of chain-reader.ts. A field the reads use must be present, of its documented
// type and of the form the chain allows; a field they do not use, documented or new, is ignored,
// so that a deprecated field (tx_index) or a later one does not break a read. Anything else fails
// as cardano.response, named from a fixed description and never with the provider's own text.
import { isExactRecord } from "@ckd/core/records.js";
import { bech32 } from "@scure/base";
import { isUint256Decimal, MAX_UINT256 } from "@ckd/core/numeric-limits.js";
import {
  readCardanoMainnetAddress,
  type CardanoAddressReading,
} from "@ckd/coins/cardano/address.js";
import {
  CARDANO_ERRORS,
  CARDANO_FACTS,
  MAX_LOVELACE,
  MAX_OUTPUT_ASSET_QUANTITY,
} from "./cardano-facts.js";
import type {
  CardanoAmount,
  CardanoAsset,
  CardanoStakeAccount,
  CardanoTotals,
  CardanoUtxo,
} from "./chain-reader.js";

/** A native asset's unit: its policy id (28 bytes) and its name (at most 32 bytes), lower-case hex. */
const ASSET_UNIT = /^[0-9a-f]{56}(?:[0-9a-f]{2}){0,32}$/u;
/** The unit Blockfrost names ADA by in an amount. */
const LOVELACE = "lovelace";
/**
 * A transaction's or a block's hash: 32 bytes (BLAKE2b-256) in lower-case hex, as Blockfrost
 * writes every hex value.
 */
const HASH = /^[0-9a-f]{64}$/u;
/** A character of bech32's data part. */
const BECH32 = "[02-9ac-hj-np-z]";
/** A pool id: pool1 and the 51 characters of a 28-byte hash with its checksum (CIP-5). */
const POOL_ID = new RegExp(`^pool1${BECH32}{51}$`, "u");
/**
 * A DRep's bech32 id: a key's or script's id of CIP-105 (28 bytes, 51 characters) or of CIP-129 (a
 * header byte and 28 bytes, 53 characters).
 */
const DREP_ID = new RegExp(
  `^(?:drep1${BECH32}{51}|drep1${BECH32}{53}|drep_script1${BECH32}{51})$`,
  "u",
);
/** The two predefined DReps, which have no id of their own (CIP-1694). */
const PREDEFINED_DREPS: readonly string[] = ["drep_always_abstain", "drep_always_no_confidence"];

/** The ceilings of one kind of amount: its lovelace and each of its native assets. */
interface AmountCeilings {
  readonly lovelace: bigint;
  readonly asset: bigint;
}

/** One output's amount: lovelace within the supply, each asset within the ledger's Word64. */
const OUTPUT_AMOUNT: AmountCeilings = { lovelace: MAX_LOVELACE, asset: MAX_OUTPUT_ASSET_QUANTITY };
/** An address's balance: lovelace within the supply; an asset summed over outputs may pass Word64. */
const BALANCE_AMOUNT: AmountCeilings = { lovelace: MAX_LOVELACE, asset: MAX_UINT256 };
/** A lifetime sum, which counts the same lovelace each time it is received again. */
const LIFETIME_AMOUNT: AmountCeilings = { lovelace: MAX_UINT256, asset: MAX_UINT256 };

/** The coded failure of an answer that is `what`, such as "malformed account data". */
const malformed = (what: string) => CARDANO_ERRORS.response(what);

/** `value` as a plain object, or the failure of `what`. */
function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw malformed(what);
  // An object that is neither null nor an array, as checked above.
  return value as Record<string, unknown>;
}

/** `value` as decimal text of a non-negative integer at most `ceiling`, or the failure of `what`. */
function decimalAtMost(value: unknown, ceiling: bigint, what: string): string {
  if (!isUint256Decimal(value) || BigInt(value) > ceiling) throw malformed(what);
  return value;
}

/** `value` as a non-negative safe integer, or the failure of `what`. */
function count(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw malformed(what);
  return value;
}

/**
 * Whether `value` is a text that `pattern` admits (its prefix, length and lower-case alphabet)
 * with a valid bech32 checksum and padding, so that an id with a changed character is refused.
 */
function isBech32Id(value: unknown, pattern: RegExp): value is string {
  if (typeof value !== "string" || !pattern.test(value)) return false;
  try {
    bech32.decodeToBytes(value);
    return true;
  } catch {
    // Refused by @scure/base: a wrong checksum or padding. Its message, which holds the text,
    // goes nowhere.
    return false;
  }
}

/** Whether `value` is a pool's bech32 id with a valid checksum. */
export const isPoolId = (value: unknown): value is string => isBech32Id(value, POOL_ID);

/** Whether `value` is a native asset's unit: a policy id and a name of at most 32 bytes, in hex. */
export const isAssetUnit = (value: unknown): value is string =>
  typeof value === "string" && ASSET_UNIT.test(value);

/** Whether `value` is a transaction's or a block's hash in lower-case hex. */
export const isHash = (value: unknown): value is string =>
  typeof value === "string" && HASH.test(value);

/** Whether `value` is a DRep: one of the two predefined DReps or a bech32 id. */
export function isDrep(value: unknown): value is string {
  return (
    (typeof value === "string" && PREDEFINED_DREPS.includes(value)) || isBech32Id(value, DREP_ID)
  );
}

/** `value` as a page of entries: an array of at most one page's size. */
function page(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw malformed(what);
  if (value.length > CARDANO_FACTS.pageSize)
    throw malformed(`a page of more than ${CARDANO_FACTS.pageSize} entries`);
  return value;
}

/** `value` as a list of native assets with unique units, each quantity at most `ceiling`. */
function assetsOf(value: unknown, ceiling: bigint, what: string): CardanoAsset[] {
  if (!Array.isArray(value)) throw malformed(what);
  const assets: CardanoAsset[] = [];
  const units = new Set<string>();
  for (const entry of value) {
    const { unit, quantity } = record(entry, what);
    if (typeof unit !== "string" || !ASSET_UNIT.test(unit))
      throw malformed("a malformed asset unit");
    if (units.has(unit)) throw malformed("the same asset unit twice in one amount");
    units.add(unit);
    assets.push({
      unit,
      quantity: decimalAtMost(quantity, ceiling, "an asset quantity out of range"),
    });
  }
  return assets;
}

/** `value` as an amount: lovelace exactly once and native assets, within `ceilings`. */
function amountOf(value: unknown, ceilings: AmountCeilings): CardanoAmount {
  if (!Array.isArray(value)) throw malformed("a malformed amount");
  const entries = value.map((entry) => record(entry, "a malformed amount"));
  const [ada, ...more] = entries.filter(({ unit }) => unit === LOVELACE);
  if (ada === undefined || more.length > 0)
    throw malformed("an amount without exactly one lovelace entry");
  return {
    lovelace: decimalAtMost(ada.quantity, ceilings.lovelace, "an amount of lovelace out of range"),
    assets: assetsOf(
      entries.filter(({ unit }) => unit !== LOVELACE),
      ceilings.asset,
      "a malformed amount",
    ),
  };
}

/** The latest block as `/blocks/latest` gives it: its hash, and its height as decimal text. */
export interface LatestBlock {
  readonly hash: string;
  readonly height: string;
}

/** The latest block of `/blocks/latest`'s answer. */
export function latestBlockOf(body: unknown): LatestBlock {
  const { hash, height } = record(body, "malformed block data");
  if (typeof hash !== "string" || !HASH.test(hash))
    throw malformed("a latest block with a malformed hash");
  return { hash, height: String(count(height, "a latest block without a height")) };
}

/** The state of `stakeAddress` that `/accounts/{stake_address}` gave (an account the chain has seen). */
export function stakeAccountOf(body: unknown, stakeAddress: string): CardanoStakeAccount {
  const answer = record(body, "malformed account data");
  if (answer.stake_address !== stakeAddress) throw malformed("an account of another stake address");
  const { registered, pool_id: pool, drep_id: drep } = answer;
  if (typeof registered !== "boolean") throw malformed("malformed account data");
  if (pool !== null && !isPoolId(pool)) throw malformed("a malformed pool id");
  if (drep !== null && !isDrep(drep)) throw malformed("a malformed DRep id");
  return {
    stakeAddress,
    seen: true,
    registered,
    controlled: decimalAtMost(
      answer.controlled_amount,
      MAX_LOVELACE,
      "an account amount out of range",
    ),
    withdrawable: decimalAtMost(
      answer.withdrawable_amount,
      MAX_LOVELACE,
      "an account amount out of range",
    ),
    pool,
    drep,
  };
}

/** The state of a stake account the chain has never seen, which Blockfrost answers with its 404. */
export function unseenStakeAccount(stakeAddress: string): CardanoStakeAccount {
  return {
    stakeAddress,
    seen: false,
    registered: false,
    controlled: "0",
    withdrawable: "0",
    pool: null,
    drep: null,
  };
}

/**
 * `value` as an address that may be listed under `stakeAddress`: a base address of that stake key,
 * or a pointer address, whose stake key only the chain resolves. Any other address (another stake
 * key's, an enterprise or a reward address) is refused.
 */
export function addressUnder(value: unknown, stakeAddress: string): string {
  if (typeof value !== "string") throw malformed("malformed address data");
  const reading = readCardanoMainnetAddress(value);
  if (reading === undefined) throw malformed("an address that is not a Cardano mainnet address");
  const ofAccount =
    reading.kind === "pointer" ||
    (reading.kind === "base" && reading.stakeAddress === stakeAddress);
  if (!ofAccount) throw malformed("an address of another stake account");
  return value;
}

/** One page of `/accounts/{stake_address}/addresses`. */
export function addressPage(body: unknown, stakeAddress: string): string[] {
  return page(body, "malformed address data").map((entry) =>
    addressUnder(record(entry, "malformed address data").address, stakeAddress),
  );
}

/** One page of `/accounts/{stake_address}/utxos`. */
export function utxoPage(body: unknown, stakeAddress: string): CardanoUtxo[] {
  return page(body, "malformed UTxO data").map((entry) => {
    const utxo = record(entry, "malformed UTxO data");
    const { tx_hash: txHash } = utxo;
    if (typeof txHash !== "string" || !HASH.test(txHash))
      throw malformed("a malformed transaction hash");
    const { lovelace, assets } = amountOf(utxo.amount, OUTPUT_AMOUNT);
    return {
      address: addressUnder(utxo.address, stakeAddress),
      txHash,
      outputIndex: count(utxo.output_index, "a malformed output index"),
      lovelace,
      assets,
    };
  });
}

/** One page of `/accounts/{stake_address}/addresses/assets`: the sums of native assets, no ADA. */
export function assetPage(body: unknown): CardanoAsset[] {
  return assetsOf(page(body, "malformed asset data"), MAX_UINT256, "malformed asset data");
}

/** Whether `totals` hold nothing: no transaction, and neither lovelace nor an asset either way. */
function isEmpty({ received, sent, transactions }: CardanoTotals): boolean {
  return (
    transactions === 0 &&
    [received, sent].every(({ lovelace, assets }) => lovelace === "0" && assets.length === 0)
  );
}

/**
 * Whether `totals` sent more than they received of lovelace or of an asset, which no chain can
 * show: what was sent is the part of the received outputs that was spent.
 */
function sentBeyondReceived({ received, sent }: CardanoTotals): boolean {
  if (BigInt(sent.lovelace) > BigInt(received.lovelace)) return true;
  const receivedOf = new Map(received.assets.map(({ unit, quantity }) => [unit, BigInt(quantity)]));
  return sent.assets.some(({ unit, quantity }) => BigInt(quantity) > (receivedOf.get(unit) ?? 0n));
}

/**
 * The lifetime totals of `/addresses/{address}/total` (`field` "address") or
 * `/accounts/{stake_address}/addresses/total` (`field` "stake_address"), which must name `value`.
 * Blockfrost takes a stake account's name from the outputs it sums, so it names none for an
 * account the chain has seen that no output names, such as a key only registered by a
 * certificate: those totals come with the empty name "" and must be empty. The documented name
 * is a string that is never null, and Blockfrost's backend writes the name it lacks as "".
 */
export function totalsOf(
  body: unknown,
  field: "address" | "stake_address",
  value: string,
): CardanoTotals {
  const answer = record(body, "malformed totals");
  const totals = {
    received: amountOf(answer.received_sum, LIFETIME_AMOUNT),
    sent: amountOf(answer.sent_sum, LIFETIME_AMOUNT),
    transactions: count(answer.tx_count, "a malformed transaction count"),
  };
  if (sentBeyondReceived(totals)) throw malformed("totals that sent more than they received");
  // Lovelace or an asset received or sent came in some transaction (AUD-042-FUN005).
  if (totals.transactions === 0 && !isEmpty(totals))
    throw malformed("totals that received or sent funds in no transaction");
  const name = answer[field];
  const unnamed = field === "stake_address" && name === "" && isEmpty(totals);
  if (name !== value && !unnamed) throw malformed("totals of another address");
  return totals;
}

/** What `/addresses/{address}` says of an address the chain has seen. */
export interface SeenAddress {
  readonly balance: CardanoAmount;
  readonly stakeAddress: string | null;
  readonly script: boolean;
}

/**
 * The balance of `address` (read locally as `reading`) that `/addresses/{address}` gave. Its stake
 * address and script flag must be what the address itself says: a base address's stake address,
 * none for an enterprise address; a pointer address's is the provider's, a canonical stake address
 * or none.
 */
export function seenAddressOf(
  body: unknown,
  address: string,
  reading: CardanoAddressReading,
): SeenAddress {
  const answer = record(body, "malformed address data");
  if (answer.address !== address) throw malformed("the balance of another address");
  if (answer.type !== "shelley" || answer.script !== reading.script)
    throw malformed("an address of another kind");
  const { stake_address: stakeAddress } = answer;
  const stakeOk =
    reading.kind === "pointer"
      ? stakeAddress === null ||
        (typeof stakeAddress === "string" &&
          readCardanoMainnetAddress(stakeAddress)?.kind === "reward")
      : stakeAddress === reading.stakeAddress;
  if (!stakeOk) throw malformed("an address with another stake address");
  return {
    balance: amountOf(answer.amount, BALANCE_AMOUNT),
    // A string or null, as checked above.
    stakeAddress: stakeAddress as string | null,
    script: reading.script,
  };
}

/** The message of Blockfrost's documented 404 answer, word for word. */
const NOT_FOUND_MESSAGE = "The requested component has not been found.";

/**
 * Whether `body` is Blockfrost's documented 404 answer, exactly (`status_code` 404, `error`
 * "Not Found" and its message), which alone means that the chain has never seen an account or an
 * address. Any other 404, such as a page of a proxy or a JSON error of a route that is not there,
 * is no answer about the chain (AUD-036-FUN001).
 */
export function isNotFoundAnswer(body: unknown): boolean {
  // The three fields and no other: one beside them is another answer (AUD-035-FUN003's variant).
  return isExactRecord(body, { status_code: 404, error: "Not Found", message: NOT_FOUND_MESSAGE });
}

/** The latest time a JavaScript Date holds, in seconds: 8.64 × 10^15 ms after the epoch. */
const LATEST_TIME = 8_640_000_000_000;

/** A block's time in seconds since the Unix epoch, which a Date can hold. */
function blockTime(value: unknown): number {
  const time = count(value, "a malformed block time");
  if (time > LATEST_TIME) throw malformed("a malformed block time");
  return time;
}

/** One entry of `/addresses/{address}/transactions`: a transaction and its place in the chain. */
export interface TransactionEntry {
  readonly hash: string;
  readonly height: number;
  /** The transaction's place in its block. */
  readonly index: number;
  /** The block's time, in seconds since the Unix epoch. */
  readonly time: number;
}

/** A page of `/addresses/{address}/transactions`. */
export function transactionPage(body: unknown): TransactionEntry[] {
  return page(body, "a malformed transaction list").map((entry) => {
    const answer = record(entry, "a malformed transaction list");
    if (typeof answer.tx_hash !== "string" || !HASH.test(answer.tx_hash))
      throw malformed("a malformed transaction hash");
    return {
      hash: answer.tx_hash,
      height: count(answer.block_height, "a malformed block height"),
      index: count(answer.tx_index, "a malformed transaction index"),
      time: blockTime(answer.block_time),
    };
  });
}

/** What `/txs/{hash}` says of a transaction that the reads use. */
export interface TransactionContent {
  readonly height: number;
  /** The block's time, in seconds since the Unix epoch. */
  readonly time: number;
  /** The fee in lovelace. */
  readonly fee: string;
  /** False for a transaction whose script failed: it took its collateral instead. */
  readonly valid: boolean;
}

/** The content of the transaction `hash` that `/txs/{hash}` gave. */
export function transactionOf(body: unknown, hash: string): TransactionContent {
  const answer = record(body, "malformed transaction data");
  if (answer.hash !== hash) throw malformed("another transaction");
  if (typeof answer.valid_contract !== "boolean") throw malformed("malformed transaction data");
  return {
    height: count(answer.block_height, "a malformed block height"),
    time: blockTime(answer.block_time),
    fee: decimalAtMost(answer.fees, MAX_LOVELACE, "a fee out of range"),
    valid: answer.valid_contract,
  };
}

/** An input or an output of a transaction: its address, its amount and its role. */
export interface TransactionIo {
  readonly address: string;
  readonly amount: CardanoAmount;
  /** An input offered as collateral, or an output that returns collateral. */
  readonly collateral: boolean;
  /** An input only referenced (CIP-31), never spent. */
  readonly reference: boolean;
}

/** `value` as the inputs or outputs of a transaction. */
function ioList(value: unknown, what: string): TransactionIo[] {
  if (!Array.isArray(value)) throw malformed(what);
  return value.map((entry) => {
    const io = record(entry, what);
    if (typeof io.address !== "string" || io.address.length === 0) throw malformed(what);
    if (typeof io.collateral !== "boolean") throw malformed(what);
    if (io.reference !== undefined && typeof io.reference !== "boolean") throw malformed(what);
    return {
      address: io.address,
      amount: amountOf(io.amount, OUTPUT_AMOUNT),
      collateral: io.collateral,
      reference: io.reference === true,
    };
  });
}

/** The inputs and outputs of the transaction `hash` that `/txs/{hash}/utxos` gave. */
export function transactionUtxosOf(
  body: unknown,
  hash: string,
): { readonly inputs: TransactionIo[]; readonly outputs: TransactionIo[] } {
  const answer = record(body, "malformed transaction inputs and outputs");
  if (answer.hash !== hash) throw malformed("the inputs and outputs of another transaction");
  return {
    inputs: ioList(answer.inputs, "a malformed transaction input"),
    outputs: ioList(answer.outputs, "a malformed transaction output"),
  };
}
