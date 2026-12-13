// The Wallet Matcher's coin list: every coin of the build, the stablecoins included, in the Coin
// menu's order. The Matcher and the address references of the MHFE panel offer this one list.
import type { CoinFamily } from "@ckd/coins/registry-base.js";

/** One option per coin of `families`, its value the coin's id, made in `owner`'s document. */
export function matcherCoinOptions(
  owner: Document,
  families: readonly Pick<CoinFamily, "id" | "label">[],
): HTMLOptionElement[] {
  return families.map(({ id, label }) => {
    const option = owner.createElement("option");
    option.value = id;
    option.textContent = label;
    return option;
  });
}
