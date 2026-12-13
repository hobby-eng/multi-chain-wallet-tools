// The TypeScript binding of the Zcash Orchard WebAssembly module (packages/zcash-orchard-wasm): one
// ZIP-32 account m_Orchard/32'/133'/account' of Zcash mainnet, its viewing key items and receivers,
// which of a list of receivers it owns, and which of them are Orchard receivers at all. Worker side
// only: the derivation worker and the self-tests import it, page code never does. No Orchard
// spending key, chain code or seed byte leaves the module (its crate doc).
//
// The exports take account, start and count as u32, and the glue converts any number modulo 2^32;
// a BigInt, a Symbol or a value whose conversion throws makes the call throw after the glue has
// copied the seed, which then stays in the module's memory. So every argument is checked here,
// before any call: a whole number of type number, an account below 2^31, a start below 2^32 and a
// count of 1 to MAX_BATCH_SIZE. The module receives a copy of the seed, which it zeroes; the
// binding zeroes that copy again in `finally`, and keeps no other.
import { MAX_BATCH_SIZE } from "@ckd/core/bip32-limits.js";
import { concatBytes, wipe } from "@ckd/core/crypto.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import wasmBytes from "@ckd/zcash-orchard-wasm/zcash_orchard_wasm_bg.wasm";
import {
  initSync,
  orchard_account as orchardAccount,
  orchard_owned_indexes as orchardOwnedIndexRecords,
  orchard_receiver_checks as orchardReceiverChecks,
} from "@ckd/zcash-orchard-wasm/zcash_orchard_wasm.js";

/**
 * A raw Orchard receiver d ‖ pk_d (protocol §5.6.4.2), a point of the Pallas curve.
 * @help curve-pallas-vesta
 */
export const ORCHARD_RECEIVER_BYTES = 43;
/** The Orchard FVK Encoding ak ‖ nk ‖ rivk (protocol §5.6.4.4), ZIP-316's FVK item. */
export const ORCHARD_FVK_BYTES = 96;
/** The Orchard IVK Encoding dk ‖ ivk (protocol §5.6.4.3), ZIP-316's IVK item. */
export const ORCHARD_IVK_BYTES = 64;
/**
 * The most receivers one call checks: the module's MAX_RECEIVERS, a deliberate copy of the Wallet
 * Matcher's MAX_MATCHER_TARGETS (packages/wallet-recovery/src/matcher-targets.ts); the tests keep
 * the three equal.
 */
export const MAX_ORCHARD_RECEIVERS = 1_000;

/** The first hardened index: an account is below it (ZIP-32). */
const ACCOUNT_BOUND = 2 ** 31;
/** u32's bound: a diversifier index the module takes is below it. */
const U32_BOUND = 2 ** 32;
/** An ownership record of orchard_owned_indexes: the status byte, then j in 11 bytes, LE. */
const RECORD_BYTES = 12;
const STATUS = Object.freeze({ notOwned: 0, owned: 1, notAReceiver: 2 });

const ERRORS = new ErrorCatalog("zcash.orchard", {
  seed: { kind: "range", text: () => "A ZIP-32 seed has 32 to 252 bytes." },
  account: { kind: "range", text: () => "Account must be below 2^31." },
  count: {
    kind: "range",
    text: () => `Number of results must be an integer from 1 to ${MAX_BATCH_SIZE}.`,
  },
  range: { kind: "range", text: () => "The diversifier index range passes 2^32 − 1." },
  key: {
    kind: "range",
    text: () =>
      "This seed gives no valid Orchard key for this account (ZIP-32); choose another account.",
  },
  receivers: {
    kind: "range",
    text: () =>
      `Give 1 to ${MAX_ORCHARD_RECEIVERS.toLocaleString("en-US")} Orchard receivers of ${ORCHARD_RECEIVER_BYTES} bytes each.`,
  },
});

type OrchardCode = "seed" | "account" | "count" | "range" | "key" | "receivers";
const CODES: readonly OrchardCode[] = ["seed", "account", "count", "range", "key", "receivers"];

let initialized = false;

/** Instantiates the module once, on first use. */
function initModule(): void {
  if (initialized) return;
  initSync({ module: wasmBytes });
  initialized = true;
}

/** Whether `value` is a whole number of type number from 0 to below `bound`. */
const isIndexBelow = (value: unknown, bound: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < bound;

/** Refuses (zcash.orchard.account) an account that is not a whole number below 2^31. */
function assertAccount(account: unknown): asserts account is number {
  if (!isIndexBelow(account, ACCOUNT_BOUND)) throw ERRORS.create("account", []);
}

/** Refuses (zcash.orchard.receivers) a list that is not 1 to 1,000 receivers of 43 bytes each. */
function assertReceivers(receivers: readonly Uint8Array[]): void {
  if (
    !Array.isArray(receivers) ||
    receivers.length < 1 ||
    receivers.length > MAX_ORCHARD_RECEIVERS ||
    !receivers.every(
      (receiver) => receiver instanceof Uint8Array && receiver.length === ORCHARD_RECEIVER_BYTES,
    )
  )
    throw ERRORS.create("receivers", []);
}

/** The module's refusal, thrown as its code string, as the binding's coded error; others pass on. */
function coded(error: unknown): unknown {
  if (typeof error !== "string" || !error.startsWith("zcash.orchard.")) return error;
  const code = CODES.find((candidate) => error === `zcash.orchard.${candidate}`);
  return code === undefined ? new Error(error) : ERRORS.create(code, []);
}

/**
 * Calls `run` with a copy of `seed` that the module zeroes, and zeroes it again afterwards; the
 * caller's seed is not changed. The module's refusals become coded errors.
 */
function withSeedCopy<Result>(seed: Uint8Array, run: (copy: Uint8Array) => Result): Result {
  const copy = seed.slice();
  try {
    initModule();
    return run(copy);
  } catch (error) {
    throw coded(error);
  } finally {
    wipe(copy);
  }
}

/**
 * One Zcash Orchard account's receivers and viewing key items, made by the WebAssembly module; it
 * owns its bytes, and wipe() erases them.
 */
export class OrchardAccount implements Disposable {
  readonly #layout: Uint8Array;
  readonly #start: number;
  readonly #count: number;

  private constructor(layout: Uint8Array, start: number, count: number) {
    this.#layout = layout;
    this.#start = start;
    this.#count = count;
  }

  /**
   * Account m_Orchard/32'/133'/`account`' of `seed`, with its receivers at j = `start` …
   * `start` + `count` − 1; the caller's seed is not changed. Throws zcash.orchard.account, .range or
   * .count for an argument the module would wrap, before any call; and the module's
   * zcash.orchard.seed, .range or .key.
   */
  static derive(seed: Uint8Array, account: number, start: number, count: number): OrchardAccount {
    assertAccount(account);
    if (!isIndexBelow(start, U32_BOUND)) throw ERRORS.create("range", []);
    if (!isIndexBelow(count, MAX_BATCH_SIZE + 1) || count < 1) throw ERRORS.create("count", []);
    const layout = withSeedCopy(seed, (copy) => orchardAccount(copy, account, start, count));
    const expected = ORCHARD_FVK_BYTES + ORCHARD_IVK_BYTES + ORCHARD_RECEIVER_BYTES * count;
    if (layout.length !== expected) {
      wipe(layout);
      throw new Error("The Orchard module returned an account of an unexpected length.");
    }
    return new OrchardAccount(layout, start, count);
  }

  /** The first diversifier index of the derived range. */
  get start(): number {
    return this.#start;
  }

  /** How many receivers were derived. */
  get count(): number {
    return this.#count;
  }

  /** A copy of the FVK Encoding ak ‖ nk ‖ rivk (96 bytes); the caller wipes it. */
  fullViewingKeyEncoding(): Uint8Array {
    return this.#layout.slice(0, ORCHARD_FVK_BYTES);
  }

  /** A copy of the external IVK Encoding dk ‖ ivk (64 bytes); the caller wipes it. */
  incomingViewingKeyEncoding(): Uint8Array {
    return this.#layout.slice(ORCHARD_FVK_BYTES, ORCHARD_FVK_BYTES + ORCHARD_IVK_BYTES);
  }

  /** A copy of the raw receiver d ‖ pk_d (43 bytes) at diversifier index `j` of the range. */
  receiverAt(j: number): Uint8Array {
    if (!Number.isInteger(j) || j < this.#start || j >= this.#start + this.#count)
      throw new RangeError(
        `Diversifier index ${String(j)} is outside the derived range ${this.#start} to ${this.#start + this.#count - 1}.`,
      );
    const at = ORCHARD_FVK_BYTES + ORCHARD_IVK_BYTES + ORCHARD_RECEIVER_BYTES * (j - this.#start);
    return this.#layout.slice(at, at + ORCHARD_RECEIVER_BYTES);
  }

  /** Erases the viewing key items and receivers. */
  wipe(): void {
    wipe(this.#layout);
  }

  [Symbol.dispose](): void {
    this.wipe();
  }
}

/**
 * For each raw receiver of `receivers`: its diversifier index j when account
 * m_Orchard/32'/133'/`account`' of `seed` owns it in its external scope, null when not, and
 * "invalid" when its bytes are no Orchard receiver. The caller's seed is not changed. Throws
 * zcash.orchard.account or .receivers before any call, and the module's .seed or .key.
 */
export function orchardOwnedIndexes(
  seed: Uint8Array,
  account: number,
  receivers: readonly Uint8Array[],
): readonly (bigint | null | "invalid")[] {
  assertAccount(account);
  assertReceivers(receivers);
  const joined = concatBytes(...receivers);
  let records: Uint8Array;
  try {
    records = withSeedCopy(seed, (copy) => orchardOwnedIndexRecords(copy, account, joined));
  } finally {
    wipe(joined);
  }
  if (records.length !== RECORD_BYTES * receivers.length)
    throw new Error("The Orchard module returned records of an unexpected length.");
  return receivers.map((_, at) => {
    const record = records.subarray(RECORD_BYTES * at, RECORD_BYTES * (at + 1));
    const status = record[0];
    if (status === STATUS.notAReceiver) return "invalid";
    if (status === STATUS.notOwned) return null;
    if (status !== STATUS.owned) throw new Error("The Orchard module returned an unknown status.");
    let j = 0n;
    for (let byte = RECORD_BYTES - 1; byte >= 1; byte -= 1)
      j = (j << 8n) | BigInt(record[byte] ?? 0);
    return j;
  });
}

/**
 * For each raw receiver of `receivers`: whether its bytes are an Orchard receiver, its pk_d a
 * Pallas point other than the identity. Throws zcash.orchard.receivers.
 */
export function orchardReceiversValid(receivers: readonly Uint8Array[]): readonly boolean[] {
  assertReceivers(receivers);
  initModule();
  let checks: Uint8Array;
  const joined = concatBytes(...receivers);
  try {
    checks = orchardReceiverChecks(joined);
  } catch (error) {
    throw coded(error);
  } finally {
    wipe(joined);
  }
  if (checks.length !== receivers.length)
    throw new Error("The Orchard module returned checks of an unexpected length.");
  return Array.from(checks, (check) => check === 1);
}
