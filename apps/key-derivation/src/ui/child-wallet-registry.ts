import { CoinFamilyCatalog, type CoinAdapter, type CoinFamily } from "@ckd/coins/registry-base.js";

/**
 * The coins a BIP85 child wallet offers. Its wallet derives from BIP39's seed of the child phrase,
 * so it offers only the variants of BIP39's seed (not TON's phrase, nor Cardano's Icarus roots), and
 * each family's default among them. A token (USDT, USDC) keeps its entries on those variants, with
 * its Network picker, as in the original wallet. The controller applies it when it installs the
 * Child seeds block.
 */
export function childWalletRegistry(families: readonly CoinFamily[]): {
  coinFamilies: readonly CoinFamily[];
  getDefaultCoinAdapter(id: string): CoinAdapter;
} {
  const coinFamilies = families
    .map((family) => ({
      ...family,
      adapters: family.adapters.filter((adapter) => adapter.seedSource === undefined),
    }))
    .filter(({ adapters }) => adapters.length > 0);
  return {
    coinFamilies,
    getDefaultCoinAdapter: (id) => new CoinFamilyCatalog(coinFamilies).defaultAdapter(id),
  };
}
