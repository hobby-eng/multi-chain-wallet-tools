import type { scanCandidates, candidateSummary } from "./candidate-scan.js";
import type { CandidateListImport } from "./candidate-list-import.js";
import type {
  createRecoverySeedInputs,
  recoveryScanConfig,
  wipeRecoverySeedInputs,
} from "./seed-scan-input.js";
import type {
  resolveWatchOnlyScanTargets,
  watchOnlyScanConfig,
  wipeWatchOnlyTargets,
} from "./watch-only-input.js";
import type { customScanPaths, parseCustomAccountRange } from "./coins/custom-path.js";
import type { describeCustomPath, editCustomPath } from "./custom-path-editor.js";
import type {
  assertWatchOnlyBatchInput,
  assertWatchOnlyMinimum,
  parseWatchOnlyLines,
  resolveWatchOnlyTargets,
} from "@ckd/recovery/watch-only.js";

export interface DiscoveryFeatureRuntime {
  readonly seedDiscovery: boolean;
  readonly watchOnlyDiscovery: boolean;
  readonly walletMatcher: boolean;
  readonly customPaths: boolean;
  readonly boundaryDescription: string;
  readonly scanCandidates?: typeof scanCandidates;
  readonly createRecoverySeedInputs?: typeof createRecoverySeedInputs;
  readonly recoveryScanConfig?: typeof recoveryScanConfig;
  readonly wipeRecoverySeedInputs?: typeof wipeRecoverySeedInputs;
  /** Opens a MnemoCode candidate list as the seed inputs of a scan. */
  readonly CandidateListImport?: typeof CandidateListImport;
  readonly resolveWatchOnlyScanTargets?: typeof resolveWatchOnlyScanTargets;
  readonly watchOnlyScanConfig?: typeof watchOnlyScanConfig;
  readonly wipeWatchOnlyTargets?: typeof wipeWatchOnlyTargets;
  readonly candidateSummary?: typeof candidateSummary;
  readonly customScanPaths?: typeof customScanPaths;
  readonly parseCustomAccountRange?: typeof parseCustomAccountRange;
  readonly describeCustomPath?: typeof describeCustomPath;
  readonly editCustomPath?: typeof editCustomPath;
  readonly assertWatchOnlyBatchInput?: typeof assertWatchOnlyBatchInput;
  readonly assertWatchOnlyMinimum?: typeof assertWatchOnlyMinimum;
  readonly parseWatchOnlyLines?: typeof parseWatchOnlyLines;
  readonly resolveWatchOnlyTargets?: typeof resolveWatchOnlyTargets;
}
