import { ADDRESS_DISCOVERY_GAP } from "./address-gap.js";
import { SCANNER_NETWORK_CONCURRENCY } from "./concurrency-parameters.js";
import {
  RECOVERY_CORE_ADDRESS_BATCH,
  RECOVERY_PLATFORM_ADDRESS_BATCH,
} from "@ckd/network-boundary/protocol.js";
import { customScanPaths } from "./coins/custom-path.js";
import type {
  RecoveryCoinAdapter,
  RecoveryInputMode,
  RecoveryNetwork,
  RecoveryScanConfig,
} from "./types.js";
import type { RecoveryInputSnapshot } from "./view.js";

export function estimateInteger(value: string, minimum: number): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < minimum) throw new Error("Invalid estimate input.");
  return number;
}

function estimateConcurrency(value: string): number {
  return SCANNER_NETWORK_CONCURRENCY.parse(value, "Estimate concurrency");
}

/**
 * The parsed settings of a seed scan that decide its minimum provider lookups: a part of the
 * scan's own config (seed-scan-input.ts, recoveryScanConfig), so that the estimate counts what the
 * scan reads and refuses what it refuses (AUD-042-FUN006).
 */
export type SeedLookupSettings = Pick<
  RecoveryScanConfig,
  | "network"
  | "scanCore"
  | "coreReceiveCount"
  | "coreChangeCount"
  | "scanCustomPath"
  | "customPathTemplate"
  | "customPathRangeEnd"
  | "customPathCount"
  | "scanLegacyCore"
  | "legacyCoreCount"
  | "scanCoinJoin"
  | "coinJoinExternalCount"
  | "coinJoinInternalCount"
  | "scanProviderCollateral"
  | "providerCollateralCount"
  | "scanPlatformAddresses"
  | "platformAddressCount"
  | "scanPlatformIdentities"
  | "identityGapLimit"
  | "identityScanLimit"
>;

/** The parsed settings of a standard seed scan that its estimate line names. */
export type StandardEstimateSettings = Pick<
  RecoveryScanConfig,
  | "coreReceiveCount"
  | "coreChangeCount"
  | "scanCustomPath"
  | "customPathRangeEnd"
  | "includeUsedZeroBalance"
>;

/** What the estimate line of a standard scan adds for its custom paths: a path or a range. */
function customPathText(settings: StandardEstimateSettings): string {
  if (settings.scanCustomPath !== true) return "";
  return settings.customPathRangeEnd === undefined ? " + custom path" : " + custom account range";
}

export function bitcoinScanEstimate(settings: StandardEstimateSettings, requests: string): string {
  const perFamily = settings.coreReceiveCount + settings.coreChangeCount;
  return `Bitcoin · 4 standard address families${customPathText(settings)} · ${(perFamily * 4).toLocaleString()} standard minimum addresses + 20-address post-use gaps · ${estimateConcurrency(requests)} network requests at once${settings.includeUsedZeroBalance ? " · zero-balance history enabled" : ""}`;
}

/** The estimate line of an EVM network's seed scan (`label` names the network). */
export function evmScanEstimate(
  label: string,
  profiles: number,
  settings: StandardEstimateSettings,
  requests: string,
): string {
  return `${label} EOA · ${profiles} standard wallet profiles${customPathText(settings)} · ${settings.coreReceiveCount.toLocaleString()} minimum derivations per profile + 20-address post-use gaps · ${estimateConcurrency(requests)} network requests at once${settings.includeUsedZeroBalance ? " · used zero-balance accounts enabled" : ""}`;
}

/** The estimate line of an account coin's seed scan (`label` names the coin). */
export function accountScanEstimate(
  label: string,
  profiles: number,
  settings: StandardEstimateSettings,
  requests: string,
): string {
  return `${label} · ${profiles} wallet path profile${profiles === 1 ? "" : "s"} · ${settings.coreReceiveCount.toLocaleString()} minimum addresses per profile + ${ADDRESS_DISCOVERY_GAP}-address post-use gaps · ${estimateConcurrency(requests)} network requests at once${settings.includeUsedZeroBalance ? " · used zero-balance accounts enabled" : ""}`;
}

/** The parsed settings of a Dash seed scan that its estimate line names. */
type DashEstimateSettings = SeedLookupSettings &
  Pick<RecoveryScanConfig, "scanIdentityFunding" | "includeUsedZeroBalance" | "scanShieldedPool">;

/**
 * Minimum Dash provider calls for one seed phrase, before post-use gaps extend any branch, and the
 * most identity calls the scan may make.
 */
function dashMinimumLookups(settings: SeedLookupSettings): {
  readonly addressBatches: number;
  readonly identityCalls: number;
  readonly mostIdentityCalls: number;
} {
  // Each Core branch is its own scan with its own batches (core-scanner.ts, the family scans), so
  // each one rounds up on its own: receive 1 and change 1 are two lookups, not one (AUD-034-FUN002).
  const coreBranches = [
    ...(settings.scanCore ? [settings.coreReceiveCount, settings.coreChangeCount] : []),
    // Legacy mobile scans its receive and its change chain, each to the same count.
    ...(settings.scanCore && settings.scanLegacyCore
      ? [settings.legacyCoreCount, settings.legacyCoreCount]
      : []),
    ...(settings.scanCore && settings.scanCoinJoin
      ? [settings.coinJoinExternalCount, settings.coinJoinInternalCount]
      : []),
    ...(settings.scanCore && settings.scanProviderCollateral
      ? [settings.providerCollateralCount]
      : []),
  ];
  // The custom paths are branches of the Core section too, with or without the BIP44 ones.
  const coreBatches =
    coreBranches.reduce(
      (sum, count) => sum + lookupBatches(count, RECOVERY_CORE_ADDRESS_BATCH),
      0,
    ) + customPathLookups(settings, RECOVERY_CORE_ADDRESS_BATCH);
  // The receive and the internal DIP-17 chain, each in its own batches.
  const platformBatches = settings.scanPlatformAddresses
    ? 2 * lookupBatches(settings.platformAddressCount, RECOVERY_PLATFORM_ADDRESS_BATCH)
    : 0;
  const addressBatches = coreBatches + platformBatches;
  if (!settings.scanPlatformIdentities)
    return { addressBatches, identityCalls: 0, mostIdentityCalls: 0 };
  // One call per identity index: a scan that finds none stops after the gap's empty indexes, and
  // none goes past the maximum (identity-scanner.ts, AUD-042-UI008).
  return {
    addressBatches,
    identityCalls: Math.min(settings.identityGapLimit, settings.identityScanLimit),
    mostIdentityCalls: settings.identityScanLimit,
  };
}

/** The estimate line of a Dash seed scan with `settings`, `requestConcurrency` requests at once. */
export function dashScanEstimate(
  settings: DashEstimateSettings,
  requestConcurrency: string,
): string {
  const { addressBatches, identityCalls, mostIdentityCalls } = dashMinimumLookups(settings);
  const identities =
    identityCalls === mostIdentityCalls
      ? identityCalls.toLocaleString()
      : `${identityCalls.toLocaleString()} to ${mostIdentityCalls.toLocaleString()}`;
  const requests = estimateConcurrency(requestConcurrency);
  const optionalFamilies = [
    settings.scanCore && settings.scanLegacyCore,
    settings.scanCore && settings.scanCoinJoin,
    settings.scanPlatformIdentities && settings.scanIdentityFunding,
    settings.scanCore && settings.scanProviderCollateral,
  ].filter(Boolean).length;
  return `${settings.scanCore ? "Dash Core BIP44 selected" : "Dash Core skipped"}${settings.scanCustomPath === true ? " · custom path selected" : ""} · ${optionalFamilies} optional coverage item${optionalFamilies === 1 ? "" : "s"} · ${addressBatches.toLocaleString()} minimum address batches${addressBatches > 0 ? " + gap 20" : ""} · ${identities} identity proof calls per seed phrase · ${requests} network request${requests === 1 ? "" : "s"} at once${settings.includeUsedZeroBalance ? " · zero-balance history enabled" : ""}${settings.scanShieldedPool ? " · complete Orchard pool" : ""}`;
}

/** Above this many minimum provider lookups a seed scan needs an explicit confirmation. */
export const LARGE_SCAN_LOOKUPS = 1_000;
/** Assumed time of one public-provider lookup; used only for the displayed estimate. */
const ESTIMATED_SECONDS_PER_LOOKUP = 1;

/** The provider lookups of `count` addresses, `batchSize` to a lookup. */
export function lookupBatches(count: number, batchSize: number): number {
  return Math.ceil(count / batchSize);
}

/**
 * The provider lookups of a scan's custom paths, `batchSize` addresses to a lookup: each path is a
 * branch of its own, looked up in its own batches from its minimum (with a range's margin). A range
 * is counted from its length, without listing its paths.
 */
export function customPathLookups(
  settings: Pick<
    RecoveryScanConfig,
    "scanCustomPath" | "customPathTemplate" | "customPathRangeEnd" | "customPathCount"
  >,
  batchSize: number,
): number {
  const paths = customScanPaths(settings);
  return paths.length * lookupBatches(paths.minimum, batchSize);
}

/** Minimum Dash provider lookups for one seed phrase with these settings, before post-use gaps. */
export function dashSeedLookups(settings: SeedLookupSettings): number {
  const dash = dashMinimumLookups(settings);
  return dash.addressBatches + dash.identityCalls;
}

/**
 * The coins of a scan across several that have `network`. It reports each other one as not
 * supported and asks no provider about it, so the estimate counts none for it (AUD-047-UI011).
 */
export function coinsOn<Coin extends Pick<RecoveryCoinAdapter, "networks">>(
  coins: readonly Coin[],
  network: RecoveryNetwork,
): Coin[] {
  return coins.filter(({ networks }) => networks.includes(network));
}

type LookupCoin = Pick<RecoveryCoinAdapter, "id" | "minimumSeedLookups" | "fewestSeedLookups">;

function phraseLookups(
  coins: readonly LookupCoin[],
  settings: SeedLookupSettings,
  fewest: boolean,
): number {
  let lookups = 0;
  for (const coin of coins) {
    // A new coin adapter must state its lookups, or the estimate would silently drop it.
    if (coin.minimumSeedLookups === undefined)
      throw new Error(`No lookup estimate for coin ${coin.id}.`);
    const counted = coin.minimumSeedLookups(settings);
    lookups += fewest ? (coin.fewestSeedLookups?.(settings) ?? counted) : counted;
  }
  return lookups;
}

/**
 * Minimum provider lookups for one seed phrase across the given coins, before post-use gaps, as the
 * large-scan confirmation counts them. Each coin counts its own (RecoveryCoinAdapter
 * .minimumSeedLookups), so that an edition holds the code of its own coins only.
 */
export function seedLookupsPerPhrase(
  coins: readonly LookupCoin[],
  settings: SeedLookupSettings,
): number {
  return phraseLookups(coins, settings, false);
}

/**
 * Counts the lines that hold text, like the scan does when it pairs line N with phrase N. It walks
 * the characters instead of splitting, so no extra copies of the phrases are made.
 */
export function countCandidateLines(text: string): number {
  let count = 0;
  let lineHasText = false;
  for (const character of text) {
    if (character === "\n") {
      if (lineHasText) count += 1;
      lineHasText = false;
    } else if (character.trim() !== "") lineHasText = true;
  }
  return lineHasText ? count + 1 : count;
}

export interface LookupEstimate {
  /** The minimum lookups as the large-scan confirmation counts them. */
  readonly lookups: number;
  /**
   * The fewest lookups the phrases may need: below `lookups` when a coin's minimum depends on the
   * phrase itself, such as its word count (R64 L-1).
   */
  readonly fewestLookups: number;
  readonly seconds: number;
}

export function seedLookupEstimate(
  phrases: number,
  lookupsPerPhrase: number,
  requestConcurrency: string,
  fewestPerPhrase = lookupsPerPhrase,
): LookupEstimate {
  const lookups = phrases * lookupsPerPhrase;
  const seconds = Math.ceil(
    (lookups * ESTIMATED_SECONDS_PER_LOOKUP) / estimateConcurrency(requestConcurrency),
  );
  return { lookups, fewestLookups: phrases * fewestPerPhrase, seconds };
}

/** The estimate of a seed scan of `phrases` phrases: what the page shows and the confirmation checks. */
export function seedScanLookupEstimate(
  phrases: number,
  coins: readonly LookupCoin[],
  settings: SeedLookupSettings,
  requestConcurrency: string,
): LookupEstimate {
  return seedLookupEstimate(
    phrases,
    seedLookupsPerPhrase(coins, settings),
    requestConcurrency,
    phraseLookups(coins, settings, true),
  );
}

export function needsLargeScanConfirmation(estimate: LookupEstimate): boolean {
  return estimate.lookups > LARGE_SCAN_LOOKUPS;
}

/** Refuses a scan above the large-scan limit unless the person confirmed the warning. */
export function assertEstimateConfirmed(
  estimate: LookupEstimate,
  confirmed: boolean | undefined,
): void {
  if (needsLargeScanConfirmation(estimate) && confirmed !== true)
    throw new Error(
      `This scan needs ${lookupCountText(estimate)} provider lookups. Confirm the warning above the Start button first.`,
    );
}

/**
 * Refuses a seed scan with `settings`, the scan's parsed config, above the large-scan limit unless
 * the person confirmed the warning. The same rule as the view's estimate: one phrase in single
 * mode, one per non-empty line in batch mode.
 */
export function assertLargeScanConfirmed(
  snapshot: Pick<
    RecoveryInputSnapshot,
    "candidateList" | "batchMnemonics" | "requestConcurrency" | "largeScanConfirmed"
  >,
  settings: SeedLookupSettings,
  coins: readonly LookupCoin[],
  inputMode: RecoveryInputMode,
): void {
  const phrases =
    inputMode === "single"
      ? 1
      : (snapshot.candidateList?.count ?? countCandidateLines(snapshot.batchMnemonics));
  assertEstimateConfirmed(
    seedScanLookupEstimate(phrases, coins, settings, snapshot.requestConcurrency),
    snapshot.largeScanConfirmed,
  );
}

/**
 * The shown count of minimum lookups, "at least N", or "at least F to N" when the phrases' own
 * minimums lie between F and N: N alone would overstate a phrase that needs fewer (R64 L-1).
 */
export function lookupCountText(estimate: LookupEstimate): string {
  const counted = estimate.lookups.toLocaleString();
  return estimate.fewestLookups === estimate.lookups
    ? `at least ${counted}`
    : `at least ${estimate.fewestLookups.toLocaleString()} to ${counted}`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return "under a minute";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `about ${hours} h` : `about ${hours} h ${rest} min`;
}

/** The minimum lookups of a scan and the time they take, as its estimate line ends. */
export function lookupLoadText(estimate: LookupEstimate): string {
  return `${lookupCountText(estimate)} provider lookup${estimate.lookups === 1 ? "" : "s"} · ${formatDuration(estimate.seconds)}`;
}

export function formatLookupEstimate(phrases: number, estimate: LookupEstimate): string {
  return `${phrases.toLocaleString()} phrase${phrases === 1 ? "" : "s"} · ${lookupLoadText(estimate)}`;
}
