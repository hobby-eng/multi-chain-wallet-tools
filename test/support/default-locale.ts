// The browser's default locale for a test: an outside input, which a test sets by making the
// default of BigInt's toLocaleString another locale's. Restore it with vi.restoreAllMocks().
import { vi } from "vitest";

/** Makes `locale` the default locale of BigInt's toLocaleString, as a browser in it has. */
export function useDefaultLocale(locale: string): void {
  const original = BigInt.prototype.toLocaleString;
  vi.spyOn(BigInt.prototype, "toLocaleString").mockImplementation(function (
    this: bigint,
    locales?: Intl.LocalesArgument,
    options?: BigIntToLocaleStringOptions,
  ) {
    return original.call(this, locales ?? locale, options);
  });
}
