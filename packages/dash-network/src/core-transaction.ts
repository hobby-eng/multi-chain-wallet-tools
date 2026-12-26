import { PROVIDER_UNSIGNED_DECIMAL } from "@ckd/core/numeric-limits.js";
import { requireRecord } from "@ckd/core/records.js";
import { indexDateMs } from "./platform-explorer.js";
import { createProviderHttp } from "./provider-http.js";

/** Exact address flow in duffs; an unavailable whole-transaction fee remains null. */
export interface CoreAddressTransaction {
  txid: string;
  type: string | null;
  timestampMs: number | null;
  blockHeight: number | null;
  confirmations: number | null;
  instantLocked: boolean;
  chainLocked: boolean;
  receivedDuffs: bigint;
  spentInputDuffs: bigint;
  netDuffs: bigint;
  feeDuffs: bigint | null;
  blockHash: string | null;
}

const ERRORS = {
  "core.transaction.shape": "DashScan returned malformed transaction input or output data.",
  "core.transaction.amount": "DashScan returned an invalid or missing transaction amount.",
  "core.transaction.payload": "DashScan returned a malformed special transaction payload.",
  "core.transaction.hash": "DashScan returned a different transaction than the one requested.",
} as const;

/** Stable refusal codes for untrusted transaction shape and exact-duff amounts. */
export type CoreTransactionErrorCode = keyof typeof ERRORS;

/** Refuses incomplete address flow without echoing provider-controlled values. */
export class CoreTransactionError extends Error {
  constructor(readonly code: CoreTransactionErrorCode) {
    super(ERRORS[code]);
    this.name = "CoreTransactionError";
  }
}

interface FlowItem {
  readonly matches: boolean;
  readonly amount: bigint | null;
}

const { optionalInteger, exactInteger } = createProviderHttp("DashScan");

/**
 * A DashScan amount in duffs: null when the provider left it out, else an exact non-negative
 * integer; any other value is refused as CoreTransactionError "core.transaction.amount".
 */
export function dashScanAmount(value: unknown): bigint | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && !PROVIDER_UNSIGNED_DECIMAL.test(value)) {
    throw new CoreTransactionError("core.transaction.amount");
  }
  let amount: bigint;
  try {
    amount = exactInteger(value, "transaction amount");
  } catch {
    throw new CoreTransactionError("core.transaction.amount");
  }
  if (amount < 0n) throw new CoreTransactionError("core.transaction.amount");
  return amount;
}

/** The special transactions without inputs, and those without outputs, which DashScan lists as null. */
const WITHOUT_INPUTS = new Set([
  "QUORUM_COMMITMENT",
  "MASTERNODE_HARD_FORK_SIGNAL",
  "ASSET_UNLOCK",
]);
const WITHOUT_OUTPUTS = new Set(["QUORUM_COMMITMENT", "MASTERNODE_HARD_FORK_SIGNAL"]);

/**
 * The `side` of a transaction of DashScan type `type`, at most `maximum` rows: null reads as none
 * only where the type has none, and anything else but a list is refused as "core.transaction.shape".
 */
export function dashScanRows(
  value: unknown,
  type: unknown,
  side: "inputs" | "outputs",
  maximum = Number.MAX_SAFE_INTEGER,
): unknown[] {
  const none = side === "inputs" ? WITHOUT_INPUTS : WITHOUT_OUTPUTS;
  if (value === null && typeof type === "string" && none.has(type)) return [];
  if (!Array.isArray(value) || value.length > maximum)
    throw new CoreTransactionError("core.transaction.shape");
  return value;
}

/** The sum of `amounts` in duffs, or null when one of them is not reported. */
export function dashScanTotal(amounts: readonly (bigint | null)[]): bigint | null {
  let total = 0n;
  for (const amount of amounts) {
    if (amount === null) return null;
    total += amount;
  }
  return total;
}

/**
 * The fee of a transaction whose inputs spend `inputAmounts` and whose outputs pay
 * `outputAmounts`: null when it has no spending input or an amount is not reported. Outputs above
 * the inputs are refused as "core.transaction.amount", since no valid transaction creates value.
 */
export function dashScanFee(
  inputAmounts: readonly (bigint | null)[],
  outputAmounts: readonly (bigint | null)[],
): bigint | null {
  if (inputAmounts.length === 0) return null;
  const inputs = dashScanTotal(inputAmounts);
  const outputs = dashScanTotal(outputAmounts);
  if (inputs === null || outputs === null) return null;
  if (outputs > inputs) throw new CoreTransactionError("core.transaction.amount");
  return inputs - outputs;
}

function transactionShape(): CoreTransactionError {
  return new CoreTransactionError("core.transaction.shape");
}

function reportedAddress(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw transactionShape();
  return value;
}

/**
 * The addresses an output names, each once: DashScan writes a payee as `address`, as the list
 * `addresses` or as both, and only a script shared by several names more than one. An `address`
 * outside its own list is refused as "core.transaction.shape" (AUD-048-FUN003).
 */
export function dashScanOutputAddresses(output: Record<string, unknown>): string[] {
  const address = reportedAddress(output.address);
  if (output.addresses === undefined || output.addresses === null)
    return address === null ? [] : [address];
  if (!Array.isArray(output.addresses)) throw transactionShape();
  const listed = output.addresses.map((value: unknown) => {
    const read = reportedAddress(value);
    if (read === null) throw transactionShape();
    return read;
  });
  if (address !== null && !listed.includes(address)) throw transactionShape();
  return [...new Set(listed)];
}

/** Admits a whole transaction before exposing any exact address flow. */
export class CoreTransaction {
  readonly #view: CoreAddressTransaction;

  /** Missing relevant amounts or malformed containers fail; absent unrelated amounts only hide the fee. */
  constructor(value: unknown, address: string) {
    const tx = CoreTransaction.#record(value);
    const inputs = dashScanRows(tx.vIn, tx.type, "inputs").map((value) => {
      const input = CoreTransaction.#record(value);
      const inputAddress = reportedAddress(input.address);
      return { matches: inputAddress === address, amount: dashScanAmount(input.amount) };
    });
    const outputs = dashScanRows(tx.vOut, tx.type, "outputs").map((value) => {
      const output = CoreTransaction.#record(value);
      return {
        matches: dashScanOutputAddresses(output).includes(address),
        amount: dashScanAmount(output.value),
      };
    });
    const spentInputDuffs = CoreTransaction.#flow(inputs);
    const receivedDuffs = CoreTransaction.#flow(outputs);
    if (typeof tx.hash !== "string") throw new CoreTransactionError("core.transaction.shape");
    const time = indexDateMs(tx.timestamp);
    this.#view = {
      txid: tx.hash,
      type: typeof tx.type === "string" ? tx.type : null,
      timestampMs: Number.isFinite(time) ? time : null,
      blockHeight: optionalInteger(tx.blockHeight),
      confirmations: optionalInteger(tx.confirmations),
      instantLocked: typeof tx.instantLock === "string" && tx.instantLock.length > 0,
      chainLocked: tx.chainLocked === true,
      receivedDuffs,
      spentInputDuffs,
      netDuffs: receivedDuffs - spentInputDuffs,
      feeDuffs: dashScanFee(
        inputs.map(({ amount }) => amount),
        outputs.map(({ amount }) => amount),
      ),
      blockHash: typeof tx.blockHash === "string" ? tx.blockHash : null,
    };
  }

  /** Returns a detached public record; no partially parsed transaction can escape. */
  get view(): CoreAddressTransaction {
    return { ...this.#view };
  }

  static #record(value: unknown): Record<string, unknown> {
    try {
      return requireRecord(value, ERRORS["core.transaction.shape"]);
    } catch {
      throw new CoreTransactionError("core.transaction.shape");
    }
  }

  static #flow(items: readonly FlowItem[]): bigint {
    let total = 0n;
    for (const item of items) {
      if (!item.matches) continue;
      if (item.amount === null) throw new CoreTransactionError("core.transaction.amount");
      total += item.amount;
    }
    return total;
  }
}
