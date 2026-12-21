import { secureRandomBytes } from "@ckd/core/secure-random.js";
import {
  decode_codex32_seed as decodeSeedWasm,
  codex32_parameters_json as parametersWasm,
  encode_codex32_random_share as encodeRandomShareWasm,
  encode_codex32_seed as encodeSeedWasm,
  initSync as initCodex32,
  interpolate_codex32 as interpolateWasm,
} from "@ckd/recovery-codex32-wasm/recovery_codex32_wasm.js";
import codex32WasmBytes from "@ckd/recovery-codex32-wasm/recovery_codex32_wasm_bg.wasm";
import { defined } from "@ckd/core/defined.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";

let initialized = false;
interface Codex32Parameters {
  readonly seedBytes: readonly number[];
  readonly shareIndices: string;
  readonly minThreshold: number;
  readonly maxThreshold: number;
  readonly seedLengthError: string;
}
let parameters: Codex32Parameters;

interface Codex32ShareSet {
  readonly identifier: string;
  readonly threshold: number;
  readonly shares: readonly string[];
}

function initialize(): void {
  if (initialized) return;
  initCodex32({ module: codex32WasmBytes });
  parameters = JSON.parse(parametersWasm()) as Codex32Parameters;
  initialized = true;
}

function validateSeedLength(seed: Uint8Array): void {
  initialize();
  if (!parameters.seedBytes.includes(seed.length)) {
    throw new Error(parameters.seedLengthError);
  }
}

/** The normalized BIP93 identifier, admitted once for every host. */
export class Codex32Identifier {
  readonly #value: string;

  constructor(input: string) {
    initialize();
    const value = input.trim().toLowerCase();
    const alphabet = `${parameters.shareIndices}s`;
    if (
      value.length !== 4 ||
      Array.from(value).some((character) => !alphabet.includes(character))
    ) {
      throw new Error(
        "Codex32 identifier must contain exactly four Bech32 characters; b, i, o, and 1 are not available.",
      );
    }
    this.#value = value;
  }

  get value(): string {
    return this.#value;
  }
}

function validateInteger(value: number, label: string, minimum: number, maximum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${label} must be an integer from ${minimum} to ${maximum}.`);
  }
}

const ERRORS = new ErrorCatalog("backup.codex32", {
  "threshold-not-passed": (action: string, threshold: string, supplied: string) =>
    `${action}: ${threshold} distinct compatible shares are required; ${supplied} were supplied.`,
  "repeated-index": (action: string) =>
    `${action}: the same Codex32 share index was supplied twice.`,
  "mismatched-id": (action: string) => `${action}: the Codex32 records use different identifiers.`,
  "mismatched-hrp": (action: string) => `${action}: the Codex32 records use incompatible prefixes.`,
  "mismatched-length": (action: string) => `${action}: the Codex32 records differ in length.`,
  "mismatched-threshold": (action: string) =>
    `${action}: the Codex32 records name different thresholds.`,
  "invalid-checksum": (action: string) => `${action}: a Codex32 record has an invalid checksum.`,
  "invalid-character": (action: string) =>
    `${action}: a Codex32 record holds a character outside the Codex32 alphabet.`,
  "mixed-case": (action: string) => `${action}: a Codex32 record mixes upper and lower case.`,
  "invalid-length": (action: string) =>
    `${action}: a Codex32 record has a length that BIP93 does not allow.`,
  "incomplete-group": (action: string) =>
    `${action}: a Codex32 record holds more characters than its secret data fills.`,
  "invalid-threshold": (action: string) =>
    `${action}: a Codex32 record names a threshold other than 0 or 2 to 9.`,
  "invalid-share-index": (action: string) =>
    `${action}: a Codex32 record with threshold 0 must use share index s.`,
  "invalid-record": (action: string) => `${action}: a Codex32 record is not valid.`,
  "different-sets": (action: string) =>
    `${action}: the shares do not all belong to one Codex32 set.`,
  // One of the WASM's own fixed refusals (record.rs), such as the ms1-prefix rule.
  refused: (action: string, sentence: string) => `${action}: ${sentence}`,
});

/** rust-codex32 0.1.0's error variants without a count to report, by their Debug names. */
const VARIANT_CODES = new Map(
  Object.entries({
    RepeatedIndex: "repeated-index",
    MismatchedId: "mismatched-id",
    MismatchedHrp: "mismatched-hrp",
    MismatchedLength: "mismatched-length",
    MismatchedThreshold: "mismatched-threshold",
    InvalidChecksum: "invalid-checksum",
    InvalidChar: "invalid-character",
    InvalidCase: "mixed-case",
    InvalidLength: "invalid-length",
    IncompleteGroup: "incomplete-group",
    InvalidThreshold: "invalid-threshold",
    InvalidThresholdN: "invalid-threshold",
    InvalidShareIndex: "invalid-share-index",
  } as const),
);

// The WASM's own refusals are fixed sentences without quotes or brackets and pass unchanged. Any
// other text is the Debug form of a rust-codex32 error, such as InvalidChar('b') or
// InvalidThreshold('f'), which repeats characters of the concealed record (CORE-24): it becomes a
// fixed sentence by its variant name, and an unknown variant a general one.
const WASM_SENTENCE = /^[A-Z][^'"(){}[\]]*\.$/u;

function codex32Failure(action: string, cause: unknown): Error {
  const detail = cause instanceof Error ? cause.message : String(cause);
  if (WASM_SENTENCE.test(detail)) return ERRORS.create("refused", [action, detail]);
  const threshold = /^ThresholdNotPassed\s*\{\s*threshold:\s*(\d+),\s*n_shares:\s*(\d+)/u.exec(
    detail,
  );
  if (threshold !== null)
    return ERRORS.create("threshold-not-passed", [
      action,
      defined(threshold[1]),
      defined(threshold[2]),
    ]);
  const variant = /^\w*/u.exec(detail)?.[0] ?? "";
  return ERRORS.create(VARIANT_CODES.get(variant) ?? "invalid-record", [action]);
}

function callCodex32<T>(action: string, operation: () => T): T {
  try {
    return operation();
  } catch (cause) {
    throw codex32Failure(action, cause);
  }
}

/**
 * Splits `masterSeed` into `count` BIP93 shares under `identifierInput`, any `threshold` of which
 * restore it, drawing the other shares' randomness from the browser's CSPRNG; threshold 0 gives the
 * unshared secret as one record. Throws when the seed length, identifier, threshold or count is
 * outside what the Codex32 WebAssembly takes, and a Codex32 error when encoding fails.
 * @help standard-bip93
 */
export function createCodex32Shares(
  masterSeed: Uint8Array,
  identifierInput: string,
  threshold: number,
  count: number,
): Codex32ShareSet {
  validateSeedLength(masterSeed);
  const identifier = new Codex32Identifier(identifierInput).value;
  initialize();
  if (threshold === 0) {
    if (count !== 1) throw new Error("An unsplit Codex32 secret creates exactly one record.");
    return {
      identifier,
      threshold,
      shares: [
        callCodex32("Codex32 encoding failed", () =>
          encodeSeedWasm(masterSeed, 0, identifier, "s"),
        ),
      ],
    };
  }
  const shareIndices = parameters.shareIndices.split("");
  validateInteger(threshold, "Codex32 threshold", parameters.minThreshold, parameters.maxThreshold);
  validateInteger(count, "Codex32 share count", threshold, shareIndices.length);

  const basis = [
    callCodex32("Codex32 encoding failed", () =>
      encodeSeedWasm(masterSeed, threshold, identifier, "s"),
    ),
  ];
  let random: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
  try {
    for (let index = 0; index < threshold - 1; index += 1) {
      random.fill(0);
      // The final byte supplies independent random padding in the last GF(32)
      // symbol; random basis shares must not inherit the seed's zero padding.
      random = secureRandomBytes(masterSeed.length + 1);
      basis.push(
        callCodex32("Codex32 encoding failed", () =>
          encodeRandomShareWasm(
            random.subarray(0, masterSeed.length),
            threshold,
            identifier,
            defined(shareIndices[index]),
            defined(random[masterSeed.length]),
          ),
        ),
      );
    }
    const basisText = basis.join("\n");
    const shares = shareIndices
      .slice(0, count)
      .map((index) =>
        callCodex32("Codex32 share creation failed", () => interpolateWasm(basisText, index)),
      );
    return { identifier, threshold, shares };
  } finally {
    random.fill(0);
    basis.fill("");
  }
}

/**
 * Refuses shares beyond the threshold that the first threshold-many shares do not give at their own
 * index. The interpolation takes every share, so a further share of another set with the same
 * identifier and threshold would otherwise turn into a third secret without an error, as SLIP-39
 * shares and Seed Envelope records are refused (AUD-040-FUN005). Exactly threshold-many shares of
 * two such sets cannot be told apart. Called once the interpolation has accepted the shares.
 */
function assertOneSet(shares: readonly string[]): void {
  const threshold = Number(defined(shares[0])[3]);
  if (!(threshold >= 2) || shares.length <= threshold) return;
  const basis = shares.slice(0, threshold).join("\n");
  for (const share of shares.slice(threshold)) {
    const index = defined(share.toLowerCase()[8]);
    const expected = callCodex32("Codex32 restoration failed", () => interpolateWasm(basis, index));
    if (expected.toLowerCase() !== share.toLowerCase())
      throw ERRORS.create("different-sets", ["Codex32 restoration failed"]);
  }
}

/**
 * The master seed that one unshared Codex32 secret, or enough shares of one set, restore; blank
 * entries are skipped. Throws on no input and on records that fail their checksum or do not
 * combine. The caller wipes the seed.
 */
export function recoverCodex32Shares(values: readonly string[]): Uint8Array {
  const shares = values.map((value) => value.trim()).filter(Boolean);
  if (shares.length === 0) throw new Error("Enter at least one Codex32 secret or share.");
  initialize();
  const master =
    shares.length === 1 && defined(shares[0]).toLowerCase()[8] === "s"
      ? defined(shares[0])
      : callCodex32("Codex32 restoration failed", () => interpolateWasm(shares.join("\n"), "s"));
  assertOneSet(shares);
  const seed = callCodex32("Codex32 decoding failed", () => decodeSeedWasm(master));
  try {
    validateSeedLength(seed);
    return seed.slice();
  } finally {
    seed.fill(0);
  }
}
