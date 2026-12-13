import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import { englishList } from "@ckd/core/listing.js";
import {
  isTokenFamily,
  resolveCoinProtocol,
  tokenNetworksOn,
  type CoinAdapter,
  type CoinFamily,
  type CoinRegistry,
} from "@ckd/coins/registry-base.js";
import type { NetworkName } from "@ckd/core/types.js";
import type { WalletMatcherTarget, WalletMatcherTargetDetector } from "./matcher-types.js";

const ERRORS = new ErrorCatalog("wallet.matcher-scope", {
  coin: (place: number, label: string) =>
    `Target ${place} does not belong to ${label}. Select its coin or enable searching every supported coin.`,
  profiles: () => "No compatible search profiles are available for the selected coin.",
  several: () => "Several coins use this form of address. Choose the coin of the address.",
});

/** The coin of the Coin menu that `adapterId` belongs to, or undefined for none of this build's. */
function familyOf(registry: CoinRegistry, adapterId: string): string | undefined {
  const adapter = resolveCoinProtocol(registry, adapterId);
  return adapter === undefined ? undefined : registry.getAdapterFamilyId(adapter);
}

/**
 * The entries of a token family that a search tries, one per host variant (the first in the
 * family's order): the entries on one variant derive the same addresses, so one search of it
 * answers for every network of the token on it.
 */
function entriesByHost(family: CoinFamily): Map<string, string> {
  const entries = new Map<string, string>();
  for (const { id, token } of family.adapters)
    if (token !== undefined && !entries.has(token.hostAdapterId))
      entries.set(token.hostAdapterId, id);
  return entries;
}

/** Coin/profile and receive/change admission shared by Matcher hosts. */
export class MatcherScope {
  /**
   * Scope the detector's build-compatible address profiles to the selected coin. A token (USDT,
   * USDC) has no addresses of its own: a target belongs to it when one of its networks' coins reads
   * it, and is searched with the token's entry on each such coin's variant.
   */
  static targets(
    input: string,
    network: NetworkName,
    detector: WalletMatcherTargetDetector,
    registry: CoinRegistry,
    coinId: string,
    allCoins: boolean,
  ): WalletMatcherTarget[] {
    const familyFor = (adapterId: string): string | undefined => familyOf(registry, adapterId);
    // One reading of the lines, every profile tried; the selected coin is checked against the
    // adapters of the coin that read each address (coinAdapterIds).
    const detected = detector(input, network, true);
    const family = allCoins ? undefined : registry.getCoinFamily(coinId);
    if (family !== undefined && isTokenFamily(family))
      return MatcherScope.#tokenTargets(detected, family);
    if (family !== undefined) {
      for (const target of detected) {
        const own = target.coinAdapterIds ?? target.adapterIds;
        if (!own.some((id) => familyFor(id) === coinId)) {
          throw ERRORS.create("coin", [target.line, family.label]);
        }
      }
    }
    return detected.map((target) => {
      const adapterIds = target.adapterIds.filter((id) => {
        const own = familyFor(id);
        return own !== undefined && (allCoins || own === coinId);
      });
      if (adapterIds.length === 0) throw ERRORS.create("profiles", []);
      return { ...target, adapterIds };
    });
  }

  /**
   * The one coin of the Coin menu that reads the address `input`, for a search that leaves the coin
   * to the address. Refused when several coins read it, such as a 0x address, and when none does
   * (the detector's refusal).
   */
  static coinOf(
    input: string,
    network: NetworkName,
    detector: WalletMatcherTargetDetector,
    registry: CoinRegistry,
  ): string {
    const coins = new Set(
      detector(input, network, false).flatMap(({ adapterIds }) =>
        adapterIds.flatMap((id) => familyOf(registry, id) ?? []),
      ),
    );
    const [coin, ...others] = coins;
    if (coin === undefined) throw ERRORS.create("profiles", []);
    if (others.length > 0) throw ERRORS.create("several", []);
    return coin;
  }

  /** Whether `cause` is coinOf()'s refusal of an address that several coins read. */
  static refusedAsSeveral(cause: unknown): boolean {
    return ERRORS.matches(cause, ["several"]);
  }

  /**
   * The targets of a token family: each its token's entries on the coins that read it. A 0x address
   * is searched under each coin whose rows show it (Ethereum, Avalanche's C-Chain, BNB Smart Chain,
   * Polygon), although they derive it at the same path: deliberately, so that each finding names
   * its coin and the token's networks on it, and its reveal and signing are that coin's.
   */
  static #tokenTargets(
    detected: readonly WalletMatcherTarget[],
    family: CoinFamily,
  ): WalletMatcherTarget[] {
    const entries = entriesByHost(family);
    return detected.map((target) => {
      const own = target.coinAdapterIds ?? target.adapterIds;
      const adapterIds = own.flatMap((id) => {
        const entry = entries.get(id);
        return entry === undefined ? [] : [entry];
      });
      if (adapterIds.length === 0) throw ERRORS.create("coin", [target.line, family.label]);
      return { ...target, adapterIds };
    });
  }

  /**
   * What a match of `adapter` is called: the adapter's label, or for a token's entry the token, every
   * network of it on the entry's host variant and that variant, such as "USDC on Ethereum, Arbitrum
   * One, OP Mainnet, Base · Ethereum EOA · BIP44".
   */
  static label(registry: CoinRegistry, adapter: CoinAdapter): string {
    const token = adapter.token;
    if (token === undefined) return adapter.label;
    const family = registry.getCoinFamily(registry.getAdapterFamilyId(adapter));
    const host = registry.getCoinAdapter(token.hostAdapterId);
    return `${family.label} on ${tokenNetworksOn(family, token.hostAdapterId).join(", ")} · ${host.label}`;
  }

  /**
   * What the page says while the token `coinId` is selected: why its addresses are its networks'
   * coins', and which coins are searched; undefined for a coin.
   */
  static tokenNote(registry: CoinRegistry, coinId: string): string | undefined {
    const family = registry.getCoinFamily(coinId);
    if (!isTokenFamily(family)) return undefined;
    const coins = [
      ...new Set(
        family.adapters.flatMap(({ token }) =>
          token === undefined ? [] : [registry.getCoinAdapter(token.hostAdapterId).group],
        ),
      ),
    ];
    return `${family.label} has no addresses of its own; it is received at addresses of its networks' coins. The search compares your ${englishList(coins)} addresses, and each match names the networks where that address can hold the token.`;
  }

  /** Only address adapters with explicit receive/change metadata gain a change branch.
   * Other branch options (for example Ethereum alternate paths) retain their existing scope.
   */
  static branches(
    adapter: CoinAdapter,
    includeChange: boolean,
    allCoins = false,
  ): readonly number[] {
    const searchChange = includeChange || allCoins;
    if (adapter.addressBranches !== undefined) {
      const { receive, change } = adapter.addressBranches;
      return searchChange ? [receive, change] : [receive];
    }
    if (adapter.branchControl?.options !== undefined)
      return adapter.branchControl.options.map(({ value }) => value);
    return [adapter.defaults.branch];
  }

  /**
   * The branches to search under `adapter`, each with the targets its rows can show: a target's own
   * branches when it names them (Cardano's roles: its change ones only with change addresses, as
   * branches() admits a change branch), or else every branch the adapter searches.
   */
  static targetBranches(
    adapter: CoinAdapter,
    targets: readonly WalletMatcherTarget[],
    includeChange: boolean,
    allCoins = false,
  ): ReadonlyMap<number, readonly WalletMatcherTarget[]> {
    const searchChange = includeChange || allCoins;
    const byBranch = new Map<number, WalletMatcherTarget[]>();
    for (const target of targets) {
      const own = target.branches;
      const branches =
        own === undefined
          ? MatcherScope.branches(adapter, includeChange, allCoins)
          : [...own.receive, ...(searchChange ? own.change : [])];
      for (const branch of branches)
        byBranch.set(branch, [...(byBranch.get(branch) ?? []), target]);
    }
    return byBranch;
  }
}
