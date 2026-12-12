import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { CoinAdapter } from "@ckd/coins/registry.js";
import { LargeRequestPolicy } from "../src/ui/large-request-policy.js";
import type { DerivationControlValues } from "../src/ui/inputs.js";

const adapter = {
  id: "bitcoin-bip44",
  batchSize: 50,
  addressBranches: { receive: 0, change: 1 },
} as unknown as CoinAdapter;

function input(count: number, includeChange = false): DerivationControlValues {
  return {
    network: "mainnet",
    account: 0,
    branch: 0,
    start: 0,
    count,
    includeChange,
    includeCoinJoin: false,
  };
}

describe("large request policy", () => {
  it("allows remembered ranges below the large-request threshold to run automatically", () => {
    const showStatus = vi.fn();
    const policy = new LargeRequestPolicy({
      adapter: () => adapter,
      activeFeatureTab: () => null,
      showConfirmation: vi.fn(),
      showStatus,
    });

    expect(policy.authorize(input(1000, true), true)).toBe(true);
    expect(showStatus).not.toHaveBeenCalled();
  });

  it("keeps the explicit two-step confirmation for extreme automatic requests", () => {
    const showConfirmation = vi.fn();
    const showStatus = vi.fn();
    const policy = new LargeRequestPolicy({
      adapter: () => adapter,
      activeFeatureTab: () => null,
      showConfirmation,
      showStatus,
    });
    const request = input(5000, true);

    expect(policy.authorize(request, true)).toBe(false);
    expect(showConfirmation).not.toHaveBeenCalled();
    expect(showStatus).toHaveBeenCalledWith(expect.stringContaining("10,000 results"));
    expect(policy.authorize(request, false)).toBe(false);
    expect(showConfirmation).toHaveBeenCalledOnce();
    expect(policy.authorize(request, false)).toBe(true);
  });

  it("does what the automatic-derivation help says, below and at the threshold over one and two branches (AUD-034-DOC003)", () => {
    const template = readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
    const note = /<p class="field-note auto-derive-note[^"]*">([^<]*)<\/p>/u.exec(template)?.[1];
    expect(note?.replace(/\s+/gu, " ").trim()).toBe(
      "Generating or pasting a complete phrase, changing its BIP39 passphrase, coin, or derivation tab automatically derives the selected result count. Large selections require manual confirmation. Requests run in visible batches and can consume substantial CPU, memory, and browser time.",
    );
    // "Large" is 10,000 results or more across the branches; the receive and change branches count twice.
    for (const [below, large, includeChange] of [
      [9_999, 10_000, false],
      [4_999, 5_000, true],
    ] as const) {
      const showConfirmation = vi.fn();
      const policy = new LargeRequestPolicy({
        adapter: () => adapter,
        activeFeatureTab: () => null,
        showConfirmation,
        showStatus: vi.fn(),
      });
      expect(policy.authorize(input(below, includeChange), true)).toBe(true);
      expect(policy.authorize(input(large, includeChange), true)).toBe(false);
      expect(showConfirmation).not.toHaveBeenCalled();
      expect(policy.authorize(input(large, includeChange), false)).toBe(false);
      expect(showConfirmation).toHaveBeenCalledOnce();
      expect(policy.authorize(input(large, includeChange), false)).toBe(true);
    }
  });
});
