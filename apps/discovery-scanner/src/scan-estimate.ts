import { ADDRESS_DISCOVERY_GAP } from "./address-gap.js";
import { SCANNER_NETWORK_CONCURRENCY } from "./concurrency-parameters.js";
import {
  RECOVERY_CORE_ADDRESS_BATCH,
  RECOVERY_PLATFORM_ADDRESS_BATCH,
} from "@ckd/network-boundary/protocol.js";
import type { RecoveryCoinAdapter, RecoveryInputMode } from "./types.js";
import type { RecoveryInputSnapshot } from "./view.js";

const COINJOIN_COIN_TYPE: Record<"mainnet" | "testnet", number> = { mainnet: 5, testnet: 1 };

export function coinJoinPathPattern(network: string): string {
  const coinType =
    COINJOIN_COIN_TYPE[network as "mainnet" | "testnet"] ?? COINJOIN_COIN_TYPE.mainnet;
  return `external m/9'/${coinType}'/4'/0'/0/i · internal m/9'/${coinType}'/4'/0'/1/i`;
}

export function estimateInteger(value: string, minimum: number): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < minimum) throw new Error("Invalid estimate input.");
  return number;
}

function estimateConcurrency(value: string): number {
  return SCANNER_NETWORK_CONCURRENCY.parse(value, "Estimate concurrency");
}

/** The settings of a standard seed scan that its estimate line names. */
export interface StandardEstimateOptions {
  readonly customPath: boolean;
  readonly customRange: boolean;
  readonly requests: string;
  readonly includeUsedZero: boolean;
}

export function bitcoinScanEstimate(
  receiveCount: string,
  changeCount: string,
  options: StandardEstimateOptions,
): string {
  const perFamily = estimateInteger(receiveCount, 0) + estimateInteger(changeCount, 0);
  return `Bitcoin · 4 standard address families${options.customPath ? (options.customRange ? " + custom account range" : " + custom path") : ""} · ${(perFamily * 4).toLocaleString()} standard minimum addresses + 20-address post-use gaps · ${estimateConcurrency(options.requests)} network requests at once${options.includeUsedZero ? " · zero-balance history enabled" : ""}`;
}

/** The estimate line of an EVM network's seed scan (`label` names the network). */
export function evmScanEstimate(
  label: string,
  profiles: number,
  receiveCount: string,
  options: StandardEstimateOptions,
): string {
  return `${label} EOA · ${profiles} standard wallet profiles${options.customPath ? (options.customRange ? " + custom account range" : " + custom path") : ""} · ${estimateInteger(receiveCount, 1).toLocaleString()} minimum derivations per profile + 20-address post-use gaps · ${estimateConcurrency(options.requests)} network requests at once${options.includeUsedZero ? " · used zero-balance accounts enabled" : ""}`;
}

/** The estimate line of an account coin's seed scan (`label` names the coin). */
export function accountScanEstimate(
  label: string,
  profiles: number,
  receiveCount: string,
  options: StandardEstimateOptions,
): string {
  return `${label} · ${profiles} wallet path profile${profiles === 1 ? "" : "s"} · ${estimateInteger(receiveCount, 1).toLocaleString()} minimum addresses per profile + ${ADDRESS_DISCOVERY_GAP}-address post-use gaps · ${estimateConcurrency(options.requests)} network requests at once${options.includeUsedZero ? " · used zero-balance accounts enabled" : ""}`;
}

interface DashScanEstimateInput {
  readonly scanCore: boolean;
  readonly receiveCount: string;
  readonly changeCount: string;
  readonly customPath: boolean;
  readonly scanLegacyCore: boolean;
  readonly legacyCoreCount: string;
  readonly scanCoinJoin: boolean;
  readonly coinJoinExternalCount: string;
  readonly coinJoinInternalCount: string;
  readonly scanIdentityFunding: boolean;
  readonly scanProviderCollateral: boolean;
  readonly providerCollateralCount: string;
  readonly scanPlatformAddresses: boolean;
  readonly platformCount: string;
  readonly scanPlatformIdentities: boolean;
  readonly identityLimit: string;
  readonly requestConcurrency: string;
  readonly includeUsedZero: boolean;
  readonly scanShielded: boolean;
}

/** Minimum Dash provider calls for one seed phrase, before post-use gaps extend any branch. */
function dashMinimumLookups(input: DashScanEstimateInput): {
  readonly addressBatches: number;
  readonly identityCalls: number;
} {
  // Each Core branch is its own scan with its own batches (core-scanner.ts, the family scans), so
  // each one rounds up on its own: receive 1 and change 1 are two lookups, not one (AUD-034-FUN002).
  const coreBranches = [
    ...(input.scanCore ? [input.receiveCount, input.changeCount] : []),
    // Legacy mobile scans its receive and its change chain, each to the same count.
    ...(input.scanCore && input.scanLegacyCore
      ? [input.legacyCoreCount, input.legacyCoreCount]
      : []),
    ...(input.scanCore && input.scanCoinJoin
      ? [input.coinJoinExternalCount, input.coinJoinInternalCount]
      : []),
    ...(input.scanCore && input.scanProviderCollateral ? [input.providerCollateralCount] : []),
  ];
  const coreBatches = coreBranches.reduce(
    (sum, count) => sum + lookupBatches(count, RECOVERY_CORE_ADDRESS_BATCH),
    0,
  );
  // The receive and the internal DIP-17 chain, each in its own batches.
  const platformBatches = input.scanPlatformAddresses
    ? 2 * lookupBatches(input.platformCount, RECOVERY_PLATFORM_ADDRESS_BATCH)
    : 0;
  const identityCalls = input.scanPlatformIdentities ? estimateInteger(input.identityLimit, 1) : 0;
  return { addressBatches: coreBatches + platformBatches, identityCalls };
}

export function dashScanEstimate(input: DashScanEstimateInput): string {
  const { addressBatches: totalBatches, identityCalls: identities } = dashMinimumLookups(input);
  const requests = estimateConcurrency(input.requestConcurrency);
  const optionalFamilies = [
    input.scanCore && input.scanLegacyCore,
    input.scanCore && input.scanCoinJoin,
    input.scanPlatformIdentities && input.scanIdentityFunding,
    input.scanCore && input.scanProviderCollateral,
  ].filter(Boolean).length;
  return `${input.scanCore ? "Dash Core BIP44 selected" : "Dash Core skipped"}${input.customPath ? " · custom path selected" : ""} · ${optionalFamilies} optional coverage item${optionalFamilies === 1 ? "" : "s"} · ${totalBatches.toLocaleString()} minimum address batches${totalBatches > 0 ? " + gap 20" : ""} · about ${identities.toLocaleString()} identity proof calls per seed phrase · ${requests} network request${requests === 1 ? "" : "s"} at once${input.includeUsedZero ? " · zero-balance history enabled" : ""}${input.scanShielded ? " · complete Orchard pool" : ""}`;
}

/** Above this many minimum provider lookups a seed scan needs an explicit confirmation. */
export const LARGE_SCAN_LOOKUPS = 1_000;
/** Assumed time of one public-provider lookup; used only for the displayed estimate. */
const ESTIMATED_SECONDS_PER_LOOKUP = 1;

/** The scan settings that decide how many provider lookups one seed phrase needs. */
export interface SeedLookupSettings {
  readonly coreReceiveCount: string;
  readonly coreChangeCount: string;
  readonly scanCore: boolean;
  readonly scanLegacyCore: boolean;
  readonly legacyCoreCount: string;
  readonly scanCoinJoin: boolean;
  readonly coinJoinExternalCount: string;
  readonly coinJoinInternalCount: string;
  readonly scanIdentityFunding: boolean;
  readonly scanProviderCollateral: boolean;
  readonly providerCollateralCount: string;
  readonly scanPlatformAddresses: boolean;
  readonly platformAddressCount: string;
  readonly scanPlatformIdentities: boolean;
  readonly identityScanLimit: string;
  readonly requestConcurrency: string;
  readonly includeUsedZeroBalance: boolean;
  readonly scanShieldedPool: boolean;
}

/** The provider lookups of `count` addresses, `batchSize` to a lookup. */
export function lookupBatches(count: string, batchSize: number): number {
  return Math.ceil(estimateInteger(count, 0) / batchSize);
}

/** Minimum Dash provider lookups for one seed phrase with these settings, before post-use gaps. */
export function dashSeedLookups(settings: SeedLookupSettings): number {
  const dash = dashMinimumLookups({
    scanCore: settings.scanCore,
    receiveCount: settings.coreReceiveCount,
    changeCount: settings.coreChangeCount,
    customPath: false,
    scanLegacyCore: settings.scanLegacyCore,
    legacyCoreCount: settings.legacyCoreCount,
    scanCoinJoin: settings.scanCoinJoin,
    coinJoinExternalCount: settings.coinJoinExternalCount,
    coinJoinInternalCount: settings.coinJoinInternalCount,
    scanIdentityFunding: settings.scanIdentityFunding,
    scanProviderCollateral: settings.scanProviderCollateral,
    providerCollateralCount: settings.providerCollateralCount,
    scanPlatformAddresses: settings.scanPlatformAddresses,
    platformCount: settings.platformAddressCount,
    scanPlatformIdentities: settings.scanPlatformIdentities,
    identityLimit: settings.identityScanLimit,
    requestConcurrency: settings.requestConcurrency,
    includeUsedZero: settings.includeUsedZeroBalance,
    scanShielded: settings.scanShieldedPool,
  });
  return dash.addressBatches + dash.identityCalls;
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

/**
 * Refuses a seed scan above the large-scan limit unless the person confirmed the warning. The same
 * rule as the view's estimate: one phrase in single mode, one per non-empty line in batch mode.
 */
export function assertLargeScanConfirmed(
  snapshot: RecoveryInputSnapshot,
  coins: readonly LookupCoin[],
  inputMode: RecoveryInputMode,
): void {
  const phrases =
    inputMode === "single"
      ? 1
      : (snapshot.candidateList?.count ?? countCandidateLines(snapshot.batchMnemonics));
  const estimate = seedScanLookupEstimate(phrases, coins, snapshot, snapshot.requestConcurrency);
  if (needsLargeScanConfirmation(estimate) && snapshot.largeScanConfirmed !== true)
    throw new Error(
      `This scan needs ${lookupCountText(estimate)} provider lookups. Confirm the warning above the Start button first.`,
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

export function formatLookupEstimate(phrases: number, estimate: LookupEstimate): string {
  return `${phrases.toLocaleString()} phrase${phrases === 1 ? "" : "s"} · ${lookupCountText(estimate)} provider lookup${estimate.lookups === 1 ? "" : "s"} · ${formatDuration(estimate.seconds)}`;
}
