// The Inspector's coin table of the page's menus (psbt-inspector-coins.mjs) against each coin's
// facts (apps/psbt-inspector/src/coins/): the menus offer what the library admits.
import { describe, expect, it } from "vitest";
import { PSBT_INSPECTOR_COINS, psbtFeatureCoins } from "./psbt-inspector-coins.mjs";
import { INSPECTOR_COINS } from "../apps/psbt-inspector/src/inspector-coins.ts";

describe("the page's coin table follows the coins' facts", () => {
  it("lists every coin, in menu order, with the menus and forms its facts allow", () => {
    expect(PSBT_INSPECTOR_COINS.map(({ id, name }) => [id, name])).toEqual(
      INSPECTOR_COINS.map(({ id, name }) => [id, name]),
    );
    for (const entry of PSBT_INSPECTOR_COINS) {
      const coin = INSPECTOR_COINS.find(({ id }) => id === entry.id);
      expect(entry.wrappers, entry.id).toEqual(coin.policyWrappers);
      expect(entry.bip38, entry.id).toBe(coin.bip38);
      expect(entry.descriptors, entry.id).toBe(coin.descriptorScope !== null);
      expect(entry.wallet, entry.id).toBe(coin.descriptorScope !== null);
      expect(entry.regtest, entry.id).toBe(coin.networks.regtest !== undefined);
    }
  });

  it("names the coins each coin-specific feature serves", () => {
    // BIP38 hashes each coin's own P2PKH address, so every coin with one is served.
    expect(psbtFeatureCoins("bip38-decrypt")).toEqual([
      "bitcoin",
      "bitcoin-cash",
      "dash",
      "dogecoin",
      "litecoin",
    ]);
    expect(psbtFeatureCoins("multisig-wallet")).toEqual([
      "bitcoin",
      "bitcoin-cash",
      "dash",
      "litecoin",
    ]);
    expect(psbtFeatureCoins("psbt-decoder")).toHaveLength(5);
  });
});
