// The browser's default locale for a test: an outside input, which a test sets by making the
// default of BigInt's and Number's toLocaleString another locale's. Restore it with
// vi.restoreAllMocks().
import { vi } from "vitest";

/** Makes `locale` the default of BigInt's and Number's toLocaleString, as a browser in it has. */
export function useDefaultLocale(locale: string): void {
  const bigint = BigInt.prototype.toLocaleString;
  vi.spyOn(BigInt.prototype, "toLocaleString").mockImplementation(function (
    this: bigint,
    locales?: Intl.LocalesArgument,
    options?: BigIntToLocaleStringOptions,
  ) {
    return bigint.call(this, locales ?? locale, options);
  });
  // Counts and heights are numbers (R63 Viewer L-1).
  const number = Number.prototype.toLocaleString;
  vi.spyOn(Number.prototype, "toLocaleString").mockImplementation(function (
    this: number,
    locales?: Intl.LocalesArgument,
    options?: Intl.NumberFormatOptions,
  ) {
    return number.call(this, locales ?? locale, options);
  });
}
