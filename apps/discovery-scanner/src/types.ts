import type { SeedLookupSettings, StandardEstimateSettings } from "./scan-estimate.js";
import type { NetworkName } from "@ckd/core/types.js";
import type { RecoveryTaskLimiter } from "./concurrency.js";
import type { RecoveryNetworkApi, RevealedOnRequest } from "@ckd/network-boundary/protocol.js";
import type { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type {
  DetectedWatchOnlyMaterial,
  RecoveryWatchOnlyInput,
  RecoveryWatchOnlyScanConfig,
} from "@ckd/recovery/watch-only/types.js";
export type {
  DetectedWatchOnlyMaterial,
  RecoveryWatchOnlyInput,
  RecoveryWatchOnlyScanConfig,
} from "@ckd/recovery/watch-only/types.js";

export type RecoveryNetwork = NetworkName;
export type RecoveryInputMode = "single" | "batch";
export type RecoverySourceMode = "seed" | "public";

export interface RecoverySeedInput {
  id: string;
  label: string;
  mnemonic: string;
  passphrase: string;
}

export type RecoverySectionId =
  "core" | "legacyCore" | "coinjoin" | "providerCollateral" | "platform" | "identity" | "shielded";
type RecoverySectionState = "complete" | "partial" | "skipped" | "failed";

export interface RecoveryScanConfig {
  network: RecoveryNetwork;
  account: number;
  scanCore: boolean;
  coreReceiveCount: number;
  coreChangeCount: number;
  scanCustomPath?: boolean;
  customPathTemplate?: string;
  customPathRangeEnd?: string;
  customPathFormat?: string;
  customPathCount?: number;
  scanLegacyCore: boolean;
  legacyCoreCount: number;
  scanCoinJoin: boolean;
  coinJoinExternalCount: number;
  coinJoinInternalCount: number;
  scanIdentityFunding: boolean;
  identityFundingCount: number;
  scanProviderCollateral: boolean;
  providerCollateralCount: number;
  scanPlatformAddresses: boolean;
  platformAddressCount: number;
  scanPlatformIdentities: boolean;
  identityStartIndex: number;
  identityGapLimit: number;
  identityScanLimit: number;
  includeUsedZeroBalance: boolean;
  scanShieldedPool: boolean;
  /**
   * The person's own keys to the providers of the chosen coins that read with one (Cardano's), by
   * coin id: read once from their fields at the start, and held only by the scan.
   */
  providerKeys?: ReadonlyMap<string, RevealedOnRequest>;
}

export interface RecoveryMetric {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "warning";
}

export interface RecoveryField {
  label: string;
  value: string;
  copyable?: boolean;
}

/** Exact, unit-aware history shared by every coin adapter and both input modes.
 * Null means unavailable, never zero. Completeness applies only to `scope`.
 */
export interface RecoveryAmountUnit {
  asset: string;
  atomicUnit: string;
  decimals: number;
}

export type RecoveryHistory = import("@ckd/network-boundary/data-types.js").RecoveryHistory;

export interface RecoveryFinding {
  id: string;
  title: string;
  subtitle: string;
  /** null means current balance cannot be established from this observation. */
  balanceAtomic: bigint | null;
  balanceLabel: string;
  balanceUnit?: RecoveryAmountUnit;
  fields: RecoveryField[];
  history?: RecoveryHistory;
}

export interface RecoverySection {
  id: RecoverySectionId;
  title: string;
  description: string;
  state: RecoverySectionState;
  balanceAvailable?: boolean;
  metrics: RecoveryMetric[];
  findings: RecoveryFinding[];
  scanned: number | bigint;
  source: string;
  proof: string;
  warning?: string;
}

export interface RecoveryWalletResult {
  inputId: string;
  label: string;
  coinId: string;
  coinLabel: string;
  network: RecoveryNetwork;
  startedAt: string;
  completedAt: string;
  /** Coin-specific, unit-safe aggregate values rendered above the sections. */
  overview: RecoveryMetric[];
  sections: RecoverySection[];
  warnings: string[];
}

export interface RecoveryProgress {
  inputId: string;
  section: RecoverySectionId | "prepare";
  message: string;
  completed: number;
  total: number | null;
}

export interface RecoveryScanContext {
  signal: AbortSignal;
  /** Narrow RPC client. Its implementation owns every network-capable dependency. */
  networkApi: RecoveryNetworkApi;
  networkLimiter?: RecoveryTaskLimiter;
  /** Per-run tripwire used to prevalidate public exports before secrets are discarded. */
  sessionSecretGuard?: SecretEgressGuard;
  /** Optional one-pass batch preparation, such as shared streaming Orchard scan. */
  preparedSections?: Promise<ReadonlyMap<string, RecoverySection>>;
  onProgress(progress: RecoveryProgress): void;
  onFinding(inputId: string, section: RecoverySectionId, finding: RecoveryFinding): void;
}

/**
 * What the standard seed-scan form (every coin but Dash, whose components have their own settings)
 * shows for a coin, and how it estimates a scan.
 */
export interface RecoveryStandardScan {
  /** The label of the receive-address minimum; none for a coin whose scan takes no minimum. */
  readonly receiveLabel?: string;
  /** The label of the change-address minimum, for a coin that scans change addresses. */
  readonly changeLabel?: string;
  /**
   * What a scan of the coin covers, in the "?" beside the Scan coverage heading: paths, gaps and
   * what stays outside the scan.
   */
  readonly note: string;
  /** The label of the start button. */
  readonly startLabel: string;
  /** The estimate line of a scan with the parsed `settings`, `requests` network requests at once. */
  estimate(settings: StandardEstimateSettings, requests: string): string;
}

/**
 * A coin read with the person's own key to its provider (Cardano's Demeter API key): the vault's
 * field for it, shown while the coin is chosen with the notice of what the person needs. Such a
 * coin is never chosen implicitly, since its scan cannot run without the key.
 */
export interface RecoveryProviderKeyNeed {
  /** The field's id; its toggle is `${fieldId}-toggle` and its block `${fieldId}-block`. */
  readonly fieldId: string;
  /** What the key is called where a check refuses an export that holds it. */
  readonly label: string;
  /** What a person needs before a scan can start, shown in `${fieldId}-notice`. */
  readonly notice: string;
  /** The key that `text` holds, checked before any request; a refusal never repeats the text. */
  open(text: string): RevealedOnRequest;
}

export interface RecoveryCoinAdapter {
  readonly id: string;
  readonly label: string;
  readonly networks: readonly RecoveryNetwork[];
  /** The coin menus' group that holds the coin, such as "EVM networks"; none for a coin alone. */
  readonly group?: string;
  /**
   * What the coin calls each section of its scans, such as "Dash Core · L1", where it has several;
   * a coin without them is named by its addresses (progressSectionLabel).
   */
  readonly sectionTitles?: Readonly<Partial<Record<RecoverySectionId, string>>>;
  /**
   * What the candidate picker's privacy warning adds for the coin's group, such as an operator that
   * runs the endpoints of several of its networks (groupPrivacyWarning).
   */
  readonly groupNote?: string;
  /** The standard seed-scan form of the coin; absent for Dash, whose components have their own. */
  readonly standardScan?: RecoveryStandardScan;
  /** The person's own provider key that the coin's scan reads with, where it needs one. */
  readonly providerKey?: RecoveryProviderKeyNeed;
  /** Native balance units, independent of optional history availability. */
  amountUnit?(section: RecoverySectionId): RecoveryAmountUnit;
  /** Optional public-resource enrichment. The common runner handles failures,
   * presentation and exports; future adapters only implement this capability.
   * Never accept seed phrases, extended keys or arbitrary URLs here. */
  getHistory?(
    finding: RecoveryFinding,
    section: RecoverySectionId,
    network: RecoveryNetwork,
    context: RecoveryScanContext,
  ): Promise<RecoveryHistory>;
  /**
   * The paths of the coin's optional CoinJoin chains for `account` on `network`, as its scan
   * derives them, for the preview beside their settings; only a coin with such chains (Dash) has
   * it. Throws for an account the scan refuses.
   */
  coinJoinPreview?(network: RecoveryNetwork, account: number): string;
  readonly customPath?: {
    /** What the coin's standard scan keeps besides the path, in the custom path's "?". */
    readonly description: string;
    readonly placeholder: string;
    readonly defaultTemplate?: (network: RecoveryNetwork) => string;
    readonly formats: ReadonlyArray<{ id: string; label: string }>;
  };
  /**
   * One pass shared by every phrase of a batch, such as Dash's Orchard pool stream: each phrase's
   * section, by input id, for `scan` to take as `preparedSections`. It reads every phrase before
   * its first await, so that a caller may clear the inputs as soon as it returns.
   */
  prepareBatch?(
    inputs: readonly RecoverySeedInput[],
    config: RecoveryScanConfig,
    context: Omit<RecoveryScanContext, "preparedSections">,
  ): Promise<ReadonlyMap<string, RecoverySection>>;
  scan(
    input: RecoverySeedInput,
    config: RecoveryScanConfig,
    context: RecoveryScanContext,
  ): Promise<RecoveryWalletResult>;
  /**
   * The fewest provider lookups that a seed scan of one phrase makes with `settings`, the scan's
   * parsed config, before post-use gaps extend a branch: for the time estimate and the large-scan
   * confirmation. Where that number depends on the phrase itself, which the settings do not carry,
   * this is the largest of them, so the confirmation is never skipped.
   */
  minimumSeedLookups?(settings: SeedLookupSettings): number;
  /**
   * Only where `minimumSeedLookups` depends on the phrase: the smallest of them, so the shown
   * estimate does not overstate a phrase that needs fewer (R64 L-1).
   */
  fewestSeedLookups?(settings: SeedLookupSettings): number;
  /**
   * Local, offline shape detection for one pasted watch-only line. Throws
   * `WatchOnlyNotRecognizedError` (see `../watch-only.js`) when this coin does
   * not own the input at all, so the caller can either try the next adapter
   * (Auto mode) or report a clear "not recognized"/conflict error (explicit
   * coin mode). Never performs a network request.
   */
  detectWatchOnly?(raw: string, mode: { auto: boolean }): DetectedWatchOnlyMaterial;
  /**
   * The fewest provider lookups that `scanWatchOnly` makes of `material` with `settings`, before
   * post-use gaps extend a branch: one for a key checked exactly, the batches of every branch that
   * an extended key derives. Throws for a key the scan refuses.
   */
  minimumWatchOnlyLookups?(
    material: DetectedWatchOnlyMaterial,
    settings: Pick<RecoveryWatchOnlyScanConfig, "network" | "minimumCount">,
  ): number;
  /**
   * Derives every candidate public address/hash locally from the already
   * public `input.value`, then queries only that public data. No extended or
   * viewing key ever reaches `context.networkApi`.
   */
  scanWatchOnly?(
    input: RecoveryWatchOnlyInput,
    config: RecoveryWatchOnlyScanConfig,
    context: RecoveryScanContext,
  ): Promise<RecoveryWalletResult>;
}

/**
 * Public projection of the report. These types are the enforced export
 * contract: anything absent here cannot reach a file without a deliberate
 * type change. Exact integers cross as decimal strings.
 */
interface RecoveryExportFinding {
  id: string;
  title: string;
  subtitle: string;
  balanceAtomic: string | null;
  balanceLabel: string;
  balanceUnit?: RecoveryAmountUnit;
  fields: RecoveryField[];
  history?: Omit<RecoveryHistory, "firstReceived" | "lastReceived" | "firstSpent" | "lastSpent">;
}

interface RecoveryExportSection {
  id: RecoverySectionId;
  title: string;
  description: string;
  state: RecoverySectionState;
  balanceAvailable?: boolean;
  scanned: string;
  source: string;
  proof: string;
  warning?: string;
  metrics: RecoveryMetric[];
  findings: RecoveryExportFinding[];
}

export interface RecoveryExportResult {
  inputId: string;
  label: string;
  coinId: string;
  coinLabel: string;
  network: RecoveryNetwork;
  startedAt: string;
  completedAt: string;
  overview: RecoveryMetric[];
  warnings: string[];
  sections: RecoveryExportSection[];
}

export interface RecoveryExportEnvelope {
  format: "wallet-discovery-report";
  version: 1;
  createdAt: string;
  containsSecrets: false;
  safetyNotice: string;
  results: RecoveryExportResult[];
}
