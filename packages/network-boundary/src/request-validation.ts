import type { RecoveryNetwork, RecoveryNetworkRequest } from "./protocol.js";

const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/u;

type NetworkPayloadValidator = (value: unknown) => void;
/**
 * The payload check of each operation a Network Worker admits, by operation name; a check throws on
 * a payload it refuses.
 */
export type NetworkOperationValidators = Readonly<Record<string, NetworkPayloadValidator>>;

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function exactKeys(
  value: Record<string, unknown>,
  expected: readonly string[],
  label: string,
): void {
  const keys = Object.keys(value).sort();
  const allowed = [...expected].sort();
  if (keys.length !== allowed.length || keys.some((key, index) => key !== allowed[index])) {
    throw new Error(`${label} contains unsupported fields.`);
  }
}

/**
 * `value` as a payload object with exactly the `expected` keys. Throws when it is not a plain
 * object or has a key more or less.
 */
export function exactNetworkPayload(
  value: unknown,
  expected: readonly string[],
): Record<string, unknown> {
  const parsed = record(value, "Network request payload");
  exactKeys(parsed, expected, "Network request payload");
  return parsed;
}

/** Refuses a network other than mainnet and testnet. */
export function assertRecoveryNetwork(value: unknown): asserts value is RecoveryNetwork {
  if (value !== "mainnet" && value !== "testnet")
    throw new Error("Network must be mainnet or testnet.");
}

/** Refuses a payload value that is not one of the names this build admits, such as a coin. */
export function assertOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
): asserts value is T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value))
    throw new Error(`${label} is not included in this build.`);
}

/**
 * Refuses a value that is not a string of 1 to `maximum` characters without white space; the
 * message names it by `label`.
 */
export function assertPublicToken(
  value: unknown,
  label: string,
  maximum = 2048,
): asserts value is string {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > maximum ||
    /\s/u.test(value)
  ) {
    throw new Error(`${label} must be one bounded public value without whitespace.`);
  }
}

/**
 * Refuses an address batch that is not an array of 1 to `maximum` public tokens
 * (assertPublicToken).
 */
export function assertPublicTokenBatch(value: unknown, maximum: number): asserts value is string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > maximum) {
    throw new Error(`Address batch must contain between 1 and ${maximum} entries.`);
  }
  for (const entry of value) assertPublicToken(entry, "Address");
}

/**
 * Refuses a value that is not exactly `bytes` bytes of hex, in either case; the message names it by
 * `label`.
 */
export function assertHex(value: unknown, bytes: number, label: string): asserts value is string {
  if (typeof value !== "string" || !new RegExp(`^[0-9a-f]{${bytes * 2}}$`, "iu").test(value)) {
    throw new Error(`${label} is invalid.`);
  }
}

export function assertDecimal(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || !/^(?:0|[1-9][0-9]{0,19})$/u.test(value)) {
    throw new Error(`${label} is invalid.`);
  }
}

export function assertIntegerRange(
  value: unknown,
  minimum: number,
  maximum: number,
  label: string,
): void {
  if (!Number.isSafeInteger(value) || Number(value) < minimum || Number(value) > maximum) {
    throw new Error(`${label} must be an integer from ${minimum} to ${maximum}.`);
  }
}

/** The largest Orchard pool page a `shielded.page` request may ask for. */
const SHIELDED_PAGE_MAX_COUNT = 8192;

/** The payload of `shielded.page`: a network, a decimal pool position and a bounded count. */
export function validateShieldedPagePayload(value: unknown): void {
  const body = exactNetworkPayload(value, ["network", "startPosition", "count"]);
  assertRecoveryNetwork(body.network);
  assertDecimal(body.startPosition, "Shielded page start position");
  assertIntegerRange(body.count, 1, SHIELDED_PAGE_MAX_COUNT, "Shielded page count");
}

/**
 * Validates the untrusted MessagePort envelope and delegates its payload to the
 * exact operation allowlist supplied by the concrete build. Coin and provider
 * names deliberately live outside this transport package.
 */
export function validateNetworkRequest(
  value: unknown,
  validators: NetworkOperationValidators,
): RecoveryNetworkRequest {
  const request = record(value, "Network request");
  exactKeys(request, ["id", "operation", "payload"], "Network request");
  if (typeof request.id !== "string" || !REQUEST_ID.test(request.id))
    throw new Error("Network request id is invalid.");
  if (typeof request.operation !== "string")
    throw new Error("Network request operation is invalid.");
  if (!Object.hasOwn(validators, request.operation)) {
    throw new Error("Network request operation is not supported by this build.");
  }
  const validatePayload = validators[request.operation];
  if (validatePayload === undefined)
    throw new Error("Network request operation is not supported by this build.");
  validatePayload(request.payload);
  return request as unknown as RecoveryNetworkRequest;
}
