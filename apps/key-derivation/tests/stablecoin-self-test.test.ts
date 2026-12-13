// The startup check of the stablecoin entries: every network of the full build is checked against
// its host coin's known first address, and a wrong address or a network without one fails it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COIN_ADAPTERS } from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import HOST_ADDRESSES from "../src/workers/stablecoin-self-test-addresses.json";
import { stablecoinSelfTest } from "../src/workers/stablecoin-self-test.js";

describe("stablecoin self-test", () => {
  it("checks each token on each network through its host coin's default variant", async () => {
    const report = await stablecoinSelfTest(
      COIN_ADAPTERS,
      HOST_ADDRESSES,
    )({ getRuntimeCoinAdapter });
    expect(report.passed).toBe(true);
    expect(report.checks).toHaveLength(20);
    expect(report.checks).toContain("USDT (Tether) on Tron · Tron BIP44 address");
    expect(report.checks).toContain("USDC on Base · Ethereum EOA · BIP44 address");
    expect(report.checks).toContain(
      "USDT (Tether) on TON · TON Trust Wallet · m/44'/607'/i' address",
    );
    expect(report.checks).toContain(
      "USDT (Tether) on Avalanche C-Chain · Avalanche C-Chain · coin type 60 address",
    );
    expect(report.checks).toContain(
      "USDC on BNB Smart Chain · Binance-Peg (bridged by Binance) · BNB Smart Chain BIP44 · coin type 60 address",
    );
  });

  it("fails on a host address that the entry does not derive", async () => {
    const wrong = { ...HOST_ADDRESSES, tron: { adapterId: "tron", address: "T-not-this" } };
    await expect(
      stablecoinSelfTest(COIN_ADAPTERS, wrong)({ getRuntimeCoinAdapter }),
    ).rejects.toThrow(/USDT on Tron/u);
  });

  it("fails when a network of the build has no known address", async () => {
    const { xrp: _left, ...partial } = HOST_ADDRESSES;
    await expect(
      stablecoinSelfTest(COIN_ADAPTERS, partial)({ getRuntimeCoinAdapter }),
    ).rejects.toThrow(/USDC on XRP Ledger not checked/u);
  });

  it("takes each host address from that coin's own derivation self-test", () => {
    for (const [coin, { adapterId, address }] of Object.entries(HOST_ADDRESSES)) {
      const source = readFileSync(
        new URL(
          `../../../packages/verification/src/derivation-self-test-${coin}.ts`,
          import.meta.url,
        ),
        "utf8",
      );
      expect(source).toContain(`"${address}"`);
      if (adapterId !== coin) expect(source).toContain(`adapterId: "${adapterId}"`);
    }
  });
});
