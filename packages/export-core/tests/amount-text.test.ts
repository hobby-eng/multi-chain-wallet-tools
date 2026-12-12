// The shown amount of a coin: grouped with "," and a "." fraction in every locale (0.1.5 Viewer
// review M-1), here in German, whose grouping is ".".
import { afterEach, describe, expect, it, vi } from "vitest";
import { groupedAmount, groupedCount } from "../src/amount-text.js";
import { useDefaultLocale } from "../../../test/support/default-locale.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("shown amounts", () => {
  it("groups the whole part with commas before a dot fraction, even where the locale groups with dots", () => {
    useDefaultLocale("de-DE");
    // The default is now German: 1.234 would mean 1234.
    expect(1234n.toLocaleString()).toBe("1.234");
    expect(groupedAmount(1_234_000_000n, 6)).toBe("1,234");
    expect(groupedAmount(1_234_000n, 6)).toBe("1.234");
    expect(groupedAmount(123_456_789_012n, 8)).toBe("1,234.56789012");
    expect(groupedAmount(1_234_500_000_000_000_000_000n, 18)).toBe("1,234.5");
    expect(groupedAmount(1_000n, 0)).toBe("1,000");
  });

  it("groups counts and heights like the amounts beside them, even where the locale groups with dots", () => {
    // R63 Viewer L-1.
    useDefaultLocale("de-DE");
    expect((1234).toLocaleString()).toBe("1.234");
    expect(groupedCount(1234)).toBe("1,234");
    expect(groupedCount(12_345_678n)).toBe("12,345,678");
    expect(groupedCount(999)).toBe("999");
    expect(groupedCount(0)).toBe("0");
  });

  it("keeps any size exact and marks the sign as asked", () => {
    expect(groupedAmount(9_007_199_254_740_993n, 0)).toBe("9,007,199,254,740,993");
    expect(groupedAmount(-2_000_000n, 6, { negativeSign: "−" })).toBe("−2");
    expect(groupedAmount(1n, 8, { signed: true })).toBe("+0.00000001");
    expect(groupedAmount(0n, 6)).toBe("0");
    expect(() => groupedAmount(1n, 31)).toThrow(/decimals must be an integer from 0 to 30/u);
  });
});
