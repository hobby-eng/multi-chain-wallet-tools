// Every discovery feature on, with the library code each needs: the runtime the controller tests
// start from. A build composes its own from its selection (tooling/discovery-composition.mjs).
import { scanCandidates, candidateSummary } from "../src/candidate-scan.js";
import { CandidateListImport } from "../src/candidate-list-import.js";
import {
  createRecoverySeedInputs,
  recoveryScanConfig,
  wipeRecoverySeedInputs,
} from "../src/seed-scan-input.js";
import {
  resolveWatchOnlyScanTargets,
  watchOnlyScanConfig,
  wipeWatchOnlyTargets,
} from "../src/watch-only-input.js";
import { customScanPaths, parseCustomAccountRange } from "../src/coins/custom-path.js";
import { describeCustomPath, editCustomPath } from "../src/custom-path-editor.js";
import {
  assertWatchOnlyBatchInput,
  assertWatchOnlyMinimum,
  parseWatchOnlyLines,
  resolveWatchOnlyTargets,
} from "@ckd/recovery/watch-only.js";

import type { DiscoveryFeatureRuntime } from "../src/feature-selection.js";

export const ALL_DISCOVERY_FEATURES: DiscoveryFeatureRuntime = {
  seedDiscovery: true,
  watchOnlyDiscovery: true,
  walletMatcher: true,
  customPaths: true,
  boundaryDescription:
    "Opaque-origin Secret Vault · connect-src/worker-src 'none' · isolated network worker · scan-end export tripwire · secret candidates discarded before download · shell export broker · max 5 requests",
  scanCandidates,
  candidateSummary,
  createRecoverySeedInputs,
  recoveryScanConfig,
  wipeRecoverySeedInputs,
  CandidateListImport,
  resolveWatchOnlyScanTargets,
  watchOnlyScanConfig,
  wipeWatchOnlyTargets,
  customScanPaths,
  parseCustomAccountRange,
  describeCustomPath,
  editCustomPath,
  assertWatchOnlyBatchInput,
  assertWatchOnlyMinimum,
  parseWatchOnlyLines,
  resolveWatchOnlyTargets,
};
