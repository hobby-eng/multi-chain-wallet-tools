declare const __CKD_HAS_RECOVERY__: boolean;
import { ConcealedFields } from "@ckd/ui/concealed-fields.js";
import { BUILD_INFO } from "@ckd/build-info";
import { generateMnemonic, mnemonicToSeed } from "@ckd/core/bip39.js";
import type { CoinRegistry, PhraseSeedReaders } from "@ckd/coins/registry-base.js";
import { runBip39SelfTest } from "@ckd/bip39-self-test";
import { writeClipboard } from "@ckd/export/clipboard.js";
import { DropdownMenus } from "@ckd/ui/dropdown-menus.js";
import { HelpPopovers } from "@ckd/ui/help-popovers.js";
import { ThemeSwitch } from "@ckd/ui/theme-switch.js";
import { downloadBlob, downloadText } from "@ckd/export/download.js";
import { DerivationWorkerClient } from "../workers/derive-client.js";
import { createKeyDerivationController } from "./controller.js";
import { createKeyDerivationView } from "./view.js";
import { AddressSearch } from "./address-search-feature.js";
import { installChosenWordsFeature } from "./chosen-words-feature.js";
import type { WalletMatcherTargetDetector } from "@ckd/recovery/matcher-types.js";
import { installRecoveryWorkspace } from "./recovery-workspace.js";
import { runRecoveryBackupSelfTest } from "@ckd/recovery-backup/self-test.js";
import * as derivationFeatures from "./derivation-feature-selection.js";
import { installTopLevelModes } from "./top-level-modes.js";
import { installFullSelfTest } from "./full-self-test.js";
import { runStartupSelfTests } from "./startup-self-test.js";
import { RecoveryDeriverHandoff } from "./recovery-deriver-handoff.js";
import { ClearButtons } from "@ckd/ui/clear-buttons.js";

export function startKeyDerivationApp(
  registry: CoinRegistry,
  detectTargets: WalletMatcherTargetDetector,
): void {
  if (BUILD_INFO.profile !== "multi-chain" && BUILD_INFO.profile !== "dash-community") {
    throw new Error("Key Derivation requires an offline Secret Boundary profile.");
  }
  // Every concealed secret field holds dots only; the page keeps its text (AUD-036-SEC001).
  ConcealedFields.install(document);
  const getAdapterFamilyId = registry.getAdapterFamilyId.bind(registry);
  const getCoinFamily = registry.getCoinFamily.bind(registry);
  const getCoinAdapter = registry.getCoinAdapter.bind(registry);
  const getDefaultCoinAdapter = registry.getDefaultCoinAdapter.bind(registry);
  // The search for one known address under the results, for every derivation type with addresses.
  const addressSearch = new AddressSearch(detectTargets);
  const view = createKeyDerivationView(
    document,
    { COIN_FAMILIES: registry.COIN_FAMILIES, getAdapterFamilyId, getCoinFamily },
    addressSearch.createViewElements(document),
  );
  // Every "?" of the page, in Generate & Derive too, also in a build without Recover & Back Up.
  new HelpPopovers().install(document);
  // "Use in Recover & Back Up" and the child phrase's menu close on a click or focus elsewhere.
  new DropdownMenus().install(document);
  new ThemeSwitch().install(document);
  // Clear all in the top bar and each tab's Clear.
  ClearButtons.install(document);
  const modes = installTopLevelModes(() => recovery.shown());
  const handoff = new RecoveryDeriverHandoff(document, () => modes.setMode("derive"));
  // The seeds other than BIP39's that the build's variants read (Cardano's), for the Matcher too.
  const { phraseSeedReaders }: { phraseSeedReaders?: PhraseSeedReaders } = derivationFeatures;
  const recovery = __CKD_HAS_RECOVERY__
    ? installRecoveryWorkspace({
        registry,
        detectTargets,
        mnemonicToSeed,
        ...(phraseSeedReaders === undefined ? {} : { phraseSeedReaders }),
        writeClipboard,
        downloadText,
        useMnemonicInDeriver: handoff.use.bind(handoff),
      })
    : {
        useSource() {
          throw new Error("Recover & Back Up is not included in this build.");
        },
        offerSource() {},
        shown() {},
        setCryptoEnabled() {},
        jobs: undefined,
      };
  const createWorker = () => new DerivationWorkerClient();
  // The person's full self-test: the startup checks again with the slower vectors, then the
  // self-tests that the backup methods add. It is enabled with the other controls once the startup
  // checks pass, runs as a heavy job of Recover & Back Up, and a failure closes the controls.
  const fullSelfTest = installFullSelfTest(
    () =>
      runStartupSelfTests(
        { runBip39SelfTest, runRecoveryBackupSelfTest, createWorker, ...derivationFeatures },
        true,
      ),
    recovery.jobs,
  );
  const controller = createKeyDerivationController(view, {
    coinFamilies: registry.COIN_FAMILIES,
    getAdapterFamilyId,
    getCoinAdapter,
    getDefaultCoinAdapter,
    buildInfo: BUILD_INFO,
    generateMnemonic,
    chosenWords: installChosenWordsFeature(),
    mnemonicToSeed,
    runBip39SelfTest,
    runRecoveryBackupSelfTest,
    setRecoveryControlsEnabled(enabled) {
      recovery.setCryptoEnabled(enabled);
      fullSelfTest.enabled = enabled;
    },
    onFullSelfTestFailure: (listener) => {
      fullSelfTest.onFailure(listener);
      if ("onSelfTestFailure" in recovery) recovery.onSelfTestFailure(listener);
    },
    writeClipboard,
    downloadBlob,
    downloadText,
    addressSearch,
    createWorker,
    ...derivationFeatures,
    openRecoverySource(reference, target) {
      modes.setMode("recovery");
      recovery.useSource(reference, target);
    },
    offerRecoverySource(reference) {
      recovery.offerSource(reference);
    },
  });

  controller.start();
}
