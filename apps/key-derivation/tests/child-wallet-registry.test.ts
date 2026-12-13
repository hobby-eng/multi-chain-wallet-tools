// The coins of a BIP85 child wallet: those of BIP39's seed, the stablecoins' entries included, so
// that the child wallet offers USDT and USDC with their Network picker as the main panel does.
import { describe, expect, it } from "vitest";
import { COIN_FAMILIES } from "@ckd/coins/registry.js";
import { isTokenFamily, tokenNetworks } from "@ckd/coins/registry-base.js";
import { childWalletRegistry } from "../src/ui/child-wallet-registry.js";

describe("the child wallet's coins", () => {
  const child = childWalletRegistry(COIN_FAMILIES);
  const family = (id: string) => child.coinFamilies.find((candidate) => candidate.id === id);

  it("keep USDT and USDC on every network, each on the variants of BIP39's seed", () => {
    expect(child.coinFamilies.filter(isTokenFamily).map(({ id }) => id)).toEqual([
      "usdc",
      "usdt-tether",
    ]);
    const usdt = family("usdt-tether");
    if (usdt === undefined) throw new Error("USDT is missing.");
    expect(tokenNetworks(usdt).map(({ network }) => network)).toEqual([
      "ethereum",
      "avalanche",
      "tron",
      "solana",
      "near",
      "ton",
      "bnb-chain",
    ]);
    // TON's Telegram wallet reads a TON phrase, which a child's BIP39 phrase is not.
    expect(
      usdt.adapters.filter(({ token }) => token?.network === "ton").map(({ id }) => id),
    ).toEqual(["usdt.ton.ton-trust", "usdt.ton.ton-ledger"]);
    expect(usdt.adapters.every(({ seedSource }) => seedSource === undefined)).toBe(true);
    expect(child.getDefaultCoinAdapter("usdt-tether").id).toBe("usdt.ethereum.ethereum");
  });

  it("offer the new EVM coins and Avalanche's three chains", () => {
    expect(family("avalanche")?.adapters.map(({ id }) => id)).toEqual([
      "avalanche-c-chain",
      "avalanche-x-chain",
      "avalanche-p-chain",
    ]);
    expect(family("bnb-smart-chain")?.adapters).toHaveLength(1);
    expect(family("polygon")?.adapters).toHaveLength(1);
    expect(family("cardano")?.adapters.map(({ id }) => id)).toEqual(["cardano-ledger"]);
  });
});
