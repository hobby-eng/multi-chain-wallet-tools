/** Rejects arrays and null at untrusted JSON/structured-clone boundaries. */
export function requireRecord(value: unknown, malformedMessage: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(malformedMessage);
  }
  return value as Record<string, unknown>;
}

/**
 * Whether `value` is a plain record with exactly the keys and values of `expected`, no more and no
 * fewer: a provider's documented answer, such as its 404 for a resource it has never seen. An
 * answer that carries the documented field beside others, such as a route's or a proxy's error,
 * is not that answer (AUD-035-FUN003).
 */
export function isExactRecord(
  value: unknown,
  expected: Readonly<Record<string, string | number>>,
): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return false;
  const keys = Object.keys(value);
  const wanted = Object.keys(expected);
  return (
    keys.length === wanted.length &&
    wanted.every(
      (key) =>
        Object.hasOwn(value, key) && (value as Record<string, unknown>)[key] === expected[key],
    )
  );
}
