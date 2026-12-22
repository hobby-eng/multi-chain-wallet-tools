import { installArrowKeys, markTab } from "@ckd/ui/tabs.js";

declare const __CKD_HAS_RECOVERY__: boolean;

/**
 * The page's two modes, Generate & Derive first; `recoveryShown` runs each time Recover & Back Up
 * opens, once its panels are in view.
 */
export function installTopLevelModes(
  recoveryShown?: () => void,
): Readonly<{ setMode(mode: "derive" | "recovery"): void }> {
  const deriveTab = document.querySelector<HTMLButtonElement>("#derive-generate-mode");
  const recoveryTab = document.querySelector<HTMLButtonElement>("#recovery-backup-mode");
  const derivePanels = [...document.querySelectorAll<HTMLElement>(".derive-only")];
  const recoveryPanels = [...document.querySelectorAll<HTMLElement>(".recovery-only")];
  if (deriveTab === null || (__CKD_HAS_RECOVERY__ && recoveryTab === null))
    throw new Error("Key Derivation mode tabs are missing.");
  const setMode = (mode: "derive" | "recovery"): void => {
    const recovery = mode === "recovery";
    markTab(deriveTab, !recovery);
    if (recoveryTab !== null) markTab(recoveryTab, recovery);
    // The mode hides the Generate & Derive panels by their display and leaves their hidden state
    // to its owners: the results are shown and hidden by the derivation that runs on in Recover &
    // Back Up (KeyDerivationView.showResults, DerivationWorkspaceTabs.presentResults). A hidden
    // state kept and written back on return hid results that arrived meanwhile in Generate &
    // Derive, and showed them, private keys included when revealed, in Recover & Back Up (R68 M-1).
    for (const element of derivePanels) element.style.display = recovery ? "none" : "";
    for (const element of recoveryPanels) element.hidden = !recovery;
    document.body.dataset.walletMode = mode;
    if (recovery) recoveryShown?.();
  };
  setMode("derive");
  deriveTab.addEventListener("click", () => setMode("derive"));
  recoveryTab?.addEventListener("click", () => setMode("recovery"));
  installArrowKeys(recoveryTab === null ? [deriveTab] : [deriveTab, recoveryTab]);
  return { setMode };
}
