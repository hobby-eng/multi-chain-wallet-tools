import { CONSENSUS_LIMITS, RelativeSequence } from "./consensus-limits.js";

const LOCK_KINDS = ["none", "height", "time", "relative-blocks", "relative-time"] as const;
/** The preset lock choices, validated by PolicyLock.kind before use. */
export type LockKind = (typeof LOCK_KINDS)[number];

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
// Builder months are fixed 30-day durations, not calendar months.
const DAYS_PER_MONTH = 30;
const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const SECONDS_PER_DAY = SECONDS_PER_HOUR * HOURS_PER_DAY;
const SECONDS_BY_UNIT = new Map<string, number>([
  ["seconds", 1],
  ["minutes", SECONDS_PER_MINUTE],
  ["hours", SECONDS_PER_HOUR],
  ["days", SECONDS_PER_DAY],
  ["months", DAYS_PER_MONTH * SECONDS_PER_DAY],
]);
// The preset builder supports positive four-byte CScriptNum values (one bit is the sign).
const MAXIMUM_POLICY_LOCK_VALUE = 0x7fffffff;
const REFUSALS = {
  kind: "Select a supported policy lock type.",
  whole: "Lock value must be a whole number.",
  value: "Lock value is outside the supported script-number range.",
  zero: "A lock of 0 imposes no delay; enter at least 1.",
  height: `Absolute block height must be below ${CONSENSUS_LIMITS.absoluteLockTimeThreshold}; larger values are timestamps.`,
  time: `Absolute Unix locktime must be at least ${CONSENSUS_LIMITS.absoluteLockTimeThreshold}.`,
  "relative-blocks": `Relative block delay cannot exceed ${CONSENSUS_LIMITS.bip68SequenceMask}.`,
  unit: "Unsupported relative time unit.",
} as const;

/** A coded policy admission refusal without interpolating caller input. */
export class PolicyLockError extends Error {
  readonly code: `policy.lock.${keyof typeof REFUSALS}`;
  constructor(code: keyof typeof REFUSALS) {
    super(REFUSALS[code]);
    this.name = "PolicyLockError";
    this.code = `policy.lock.${code}`;
  }
}

/** A preset policy's numeric lock, its Miniscript operand and its spending requirement. */
export class PolicyLock {
  readonly #fragment: string;
  readonly #requirement: string;
  /** The fragment's name with the lock's kind and effective units, as `expression` writes them. */
  readonly #condition: { readonly name: "after" | "older"; readonly units: string } | null;

  constructor(inputKind: unknown, value: number) {
    const kind = PolicyLock.kind(inputKind);
    if (kind === "none") {
      this.#fragment = "";
      this.#requirement = "No timelock";
      this.#condition = null;
      return;
    }
    // NaN is what a field's text that writes no whole number reads as (ui-common.ts).
    if (!Number.isInteger(value)) throw new PolicyLockError("whole");
    if (value < 0 || value > MAXIMUM_POLICY_LOCK_VALUE) throw new PolicyLockError("value");
    // after(0) and older(0) do not compile, but 0 seconds would round to older(4194304), a
    // "delayed" branch with no delay: every kind refuses 0 here, with one reason (R63 L-1).
    if (value === 0) throw new PolicyLockError("zero");
    let encoded = value;
    let condition: { readonly name: "after" | "older"; readonly units: string };
    if (kind === "height") {
      if (value >= CONSENSUS_LIMITS.absoluteLockTimeThreshold) throw new PolicyLockError("height");
      condition = { name: "after", units: `block height ${value}` };
      this.#requirement = `Absolute block height ≥ ${value}; spending input sequence must not be final`;
    } else if (kind === "time") {
      if (value < CONSENSUS_LIMITS.absoluteLockTimeThreshold) throw new PolicyLockError("time");
      condition = { name: "after", units: `Unix time ${value}` };
      this.#requirement = `Absolute median-time-past locktime ≥ ${value}; spending input sequence must not be final`;
    } else if (kind === "relative-blocks") {
      if (value > CONSENSUS_LIMITS.bip68SequenceMask) throw new PolicyLockError("relative-blocks");
      const { delay } = new RelativeSequence(value);
      condition = { name: "older", units: delay };
      this.#requirement = `Relative delay of ${delay} via BIP68/BIP112 sequence`;
    } else {
      const sequence = RelativeSequence.fromSeconds(value);
      encoded = sequence.value;
      // The delay the operand encodes: whole 512-second units, rounded up from the typed seconds.
      condition = { name: "older", units: sequence.delay };
      this.#requirement = `Relative delay of ${sequence.seconds} seconds (${sequence.units} × ${RelativeSequence.secondsPerUnit}-second units) via BIP68/BIP112 sequence`;
    }
    this.#condition = condition;
    this.#fragment = `${condition.name}(${encoded})`;
  }

  /** Refuses unknown runtime kinds instead of silently selecting relative-time behavior. */
  static kind(value: unknown): LockKind {
    const kind = LOCK_KINDS.find((candidate) => candidate === value);
    if (kind === undefined) throw new PolicyLockError("kind");
    return kind;
  }

  /** Convert either builder field to the library's units; only relative time uses a selector. */
  static normalizeInputValue(inputKind: unknown, value: number, timeUnit: string): number {
    const kind = PolicyLock.kind(inputKind);
    if (kind !== "relative-time") return value;
    const multiplier = SECONDS_BY_UNIT.get(timeUnit);
    if (multiplier === undefined) throw new PolicyLockError("unit");
    return value * multiplier;
  }

  /** The admitted Miniscript lock fragment; empty only for the explicit none choice. */
  get fragment(): string {
    return this.#fragment;
  }

  /** The corresponding spending constraint, using the same encoded units as the fragment. */
  get requirement(): string {
    return this.#requirement;
  }

  /**
   * `inner` behind the lock, as the policy expression writes it: the fragment's own name, after or
   * older, with the lock's kind and effective units, such as after(block height 25,2-of-3) or
   * older(1024 seconds,2-of-3) for 513 seconds; `inner` alone without a lock. A relative lock read
   * as after(513,…) looked absolute and gave the typed seconds, not the encoded delay
   * (AUD-041-UI004).
   */
  expression(inner: string): string {
    return this.#condition === null
      ? inner
      : `${this.#condition.name}(${this.#condition.units},${inner})`;
  }
}
