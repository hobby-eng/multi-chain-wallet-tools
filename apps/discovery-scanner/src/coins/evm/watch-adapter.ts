import type { EvmNetworkFacts } from "@ckd/public-data-providers/evm-network-facts.js";
import type { TokenScan } from "../token-scan.js";
import { evmWatchOnlyDetector } from "@ckd/recovery/watch-only/evm.js";
import type { RecoveryCoinAdapter } from "../../types.js";
import { watchOnlyAdapter, type RecoveryCoinFacts, type WatchOnlyScans } from "../registry.js";
import { evmCoinFacts, type EvmCoinOptions } from "./coin.js";
import { evmWatchOnlyLookups, evmWatchOnlyScan } from "./watch-only.js";

/**
 * The watch-only half of the EVM network `facts` with the scan of the stablecoins of its network
 * (`tokens`), reported as the coin `coin`.
 */
export function evmWatchOnlyScans(
  facts: EvmNetworkFacts,
  coin: RecoveryCoinFacts,
  tokens?: TokenScan,
): WatchOnlyScans {
  return {
    detectWatchOnly: evmWatchOnlyDetector(facts),
    minimumWatchOnlyLookups: evmWatchOnlyLookups(facts, tokens),
    scanWatchOnly: evmWatchOnlyScan(facts, coin, tokens),
  };
}

/** The adapter of a build that scans the EVM network `facts` from watch-only keys only. */
export function createEvmWatchOnlyRecoveryAdapter(
  facts: EvmNetworkFacts,
  options: EvmCoinOptions = {},
): RecoveryCoinAdapter {
  const coin = evmCoinFacts(facts, options);
  return watchOnlyAdapter(coin, evmWatchOnlyScans(facts, coin, options.tokens));
}
