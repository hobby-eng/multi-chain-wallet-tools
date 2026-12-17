import { ConcealedFields } from "@ckd/ui/concealed-fields.js";
import { BUILD_INFO } from "@ckd/build-info";
import { mapRecoveryTasks, RecoveryConcurrencyLimiter } from "./concurrency.js";
import { createDiscoveryScannerController } from "./controller.js";
import { requestRecoveryExport } from "./download-client.js";
import { requestPublicCopy } from "./copy-client.js";
import { describeUnknownError } from "@ckd/core/error-handling.js";
import { createRecoveryExport } from "./export.js";
import {
  installNetworkBoundaryListener,
  recoveryNetworkApi,
} from "@ckd/network-boundary/client.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoverySelfTestReport } from "./recovery-self-test.js";
import type { RecoveryCoinRegistry } from "./coins/registry.js";
import { createDiscoveryScannerView } from "./view.js";
import { ClearButtons } from "@ckd/ui/clear-buttons.js";
import { HelpPopovers } from "@ckd/ui/help-popovers.js";
import { ThemeSwitch } from "@ckd/ui/theme-switch.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import type { WatchOnlyAdapterLike } from "@ckd/recovery/watch-only/types.js";
import type { DiscoveryFeatureRuntime } from "./feature-selection.js";
import { assertDiscoveryFeatureRuntime } from "./feature-runtime-validation.js";

export function startDiscoveryScanner(
  registry: RecoveryCoinRegistry,
  runRecoverySelfTest: () => Promise<RecoverySelfTestReport>,
  assertValidMnemonic: typeof import("@ckd/core/bip39.js").assertValidMnemonic,
  features: DiscoveryFeatureRuntime,
  watchOnlyProfile?: {
    prefixCoins: Readonly<Record<string, string>>;
    multiChain: boolean;
    networklessAdapterIds?: readonly string[];
    supportedDepths?: (adapterId: string) => readonly number[];
    singleChainCoinId?: string;
  },
): void {
  assertDiscoveryFeatureRuntime(features);
  // Every concealed secret field holds dots only; the page keeps its text (AUD-036-SEC001).
  ConcealedFields.install(document);
  // Install explicitly so merely importing the client cannot mutate global browser state.
  installNetworkBoundaryListener();
  // The scan and the detection shown under the keys read them with this edition's profile alike:
  // without it, the detection took a Bitcoin account xpub of the Multi-Chain Edition for an
  // unsupported depth while the scan read it.
  const resolveWatchOnlyTargets =
    features.resolveWatchOnlyTargets === undefined
      ? undefined
      : (
          (resolveTargets) => (raw: string, adapters: readonly WatchOnlyAdapterLike[]) =>
            resolveTargets(
              raw,
              adapters,
              watchOnlyProfile?.prefixCoins,
              watchOnlyProfile?.multiChain ?? false,
              watchOnlyProfile?.networklessAdapterIds ?? [],
              watchOnlyProfile?.supportedDepths,
              watchOnlyProfile?.singleChainCoinId ?? "dash",
            )
        )(features.resolveWatchOnlyTargets);
  const view = createDiscoveryScannerView(
    document,
    BUILD_INFO,
    requestPublicCopy,
    resolveWatchOnlyTargets === undefined ? features : { ...features, resolveWatchOnlyTargets },
  );
  new ThemeSwitch().install(document);
  // The "?" beside a short note opens its explanation, as in the other tools.
  new HelpPopovers().install(document);
  const controller = createDiscoveryScannerController(view, {
    RecoveryConcurrencyLimiter,
    SecretEgressGuard,
    assertValidMnemonic,
    ...(features.assertWatchOnlyBatchInput === undefined
      ? {}
      : { assertWatchOnlyBatchInput: features.assertWatchOnlyBatchInput }),
    ...(features.assertWatchOnlyMinimum === undefined
      ? {}
      : { assertWatchOnlyMinimum: features.assertWatchOnlyMinimum }),
    ...(features.parseWatchOnlyLines === undefined
      ? {}
      : { parseWatchOnlyLines: features.parseWatchOnlyLines }),
    ...(features.scanCandidates === undefined ? {} : { scanCandidates: features.scanCandidates }),
    ...(features.createRecoverySeedInputs === undefined
      ? {}
      : { createRecoverySeedInputs: features.createRecoverySeedInputs }),
    ...(features.recoveryScanConfig === undefined
      ? {}
      : { recoveryScanConfig: features.recoveryScanConfig }),
    ...(features.wipeRecoverySeedInputs === undefined
      ? {}
      : { wipeRecoverySeedInputs: features.wipeRecoverySeedInputs }),
    ...(features.resolveWatchOnlyScanTargets === undefined
      ? {}
      : { resolveWatchOnlyScanTargets: features.resolveWatchOnlyScanTargets }),
    ...(features.watchOnlyScanConfig === undefined
      ? {}
      : { watchOnlyScanConfig: features.watchOnlyScanConfig }),
    ...(features.wipeWatchOnlyTargets === undefined
      ? {}
      : { wipeWatchOnlyTargets: features.wipeWatchOnlyTargets }),
    ...(features.customScanPaths === undefined
      ? {}
      : { customScanPaths: features.customScanPaths }),
    ...(resolveWatchOnlyTargets === undefined ? {} : { resolveWatchOnlyTargets }),
    createRecoveryExport,
    describeUnknownError,
    getRecoveryCoin: registry.getRecoveryCoin,
    listRecoveryCoins: registry.listRecoveryCoins,
    mapRecoveryTasks,
    recoveryNetworkApi,
    requestRecoveryExport,
    runRecoverySelfTest,
  });

  // Clear all, which the controller's own wipe empties. Start is a plain button: a scan it starts
  // makes the line old news.
  WipeRegistry.of(document).register(document, controller.clear);
  const clearButtons = ClearButtons.install(document, { clearAll: "#clear-recovery" });
  view.startButton.addEventListener("click", () => clearButtons.forget());
  controller.start();
}
