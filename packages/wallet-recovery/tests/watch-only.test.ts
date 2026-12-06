import { describe, expect, it } from "vitest";
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import {
  assertWatchOnlyBatchInput,
  assertWatchOnlyMinimum,
  parseWatchOnlyLines,
} from "../src/watch-only.js";
import { detectBitcoinWatchOnly } from "../src/watch-only/bitcoin.js";
import { detectDashWatchOnly } from "../src/watch-only/dash.js";

const PUBLIC_KEY = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
// The private key 1 as a compressed WIF, a public test value.
const WIF = "KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn";
const SIZE_REFUSAL =
  "The public-key field takes at most 200 lines and 65,536 characters. Scan the keys in several parts.";

/** The refusal `check` throws, or undefined. */
function refusal(check: () => void): unknown {
  try {
    check();
    return undefined;
  } catch (cause) {
    return cause;
  }
}

describe("shared watch-only boundary", () => {
  it("parses batches and rejects private material before detection", () => {
    expect(parseWatchOnlyLines("public-key: " + PUBLIC_KEY + "\n\n")).toEqual([
      "public-key: " + PUBLIC_KEY,
    ]);
    expect(() => assertWatchOnlyBatchInput("ab".repeat(32))).toThrow();
  });

  it("refuses a text longer than the screen reads before the screen, which runs at every keystroke", () => {
    // The same public key on 200 non-empty lines, blank lines between them, is at the limit.
    const lines = (count: number): string =>
      Array.from({ length: count }, () => `public-key: ${PUBLIC_KEY}`).join("\n\n");
    expect(() => assertWatchOnlyBatchInput(lines(200))).not.toThrow();
    expect(() => assertWatchOnlyBatchInput(lines(201))).toThrow(SIZE_REFUSAL);
    const padded = `public-key: ${PUBLIC_KEY}`.padEnd(65_536, "\n");
    expect(() => assertWatchOnlyBatchInput(padded)).not.toThrow();
    expect(() => assertWatchOnlyBatchInput(`${padded}\n`)).toThrow(SIZE_REFUSAL);
    // A longer text that holds a key is refused by its size, not as private material: the screen
    // never read it, and the message repeats none of it.
    const withKey = refusal(() => assertWatchOnlyBatchInput(`${lines(200)}\n${WIF}`));
    expect(withKey).toBeInstanceOf(Error);
    expect(isPrivateMaterialError(withKey)).toBe(false);
    expect((withKey as Error).message).toBe(SIZE_REFUSAL);
  });

  it("keeps the address minimum bounded to the BIP32 index range", () => {
    expect(() => assertWatchOnlyMinimum(0)).toThrow();
    expect(() => assertWatchOnlyMinimum(1)).not.toThrow();
  });

  it("detects the same public SEC1 key for Bitcoin and Dash only when explicitly selected", () => {
    expect(detectBitcoinWatchOnly("public-key: " + PUBLIC_KEY, { auto: false })).toMatchObject({
      coinId: "bitcoin",
      kind: "public-key",
      value: PUBLIC_KEY,
    });
    expect(detectDashWatchOnly("public-key: " + PUBLIC_KEY, { auto: false })).toMatchObject({
      coinId: "dash",
      kind: "public-key",
      value: PUBLIC_KEY,
    });
    expect(() => detectBitcoinWatchOnly(PUBLIC_KEY, { auto: true })).toThrow();
    expect(() => detectDashWatchOnly(PUBLIC_KEY, { auto: true })).toThrow();
  });
});
