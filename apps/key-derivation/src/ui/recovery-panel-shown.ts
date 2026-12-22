// When a panel of Recover & Back Up comes into view: its tab opens, by a click, an arrow key or a
// page action, which all click it, or the workspace opens on the tab already selected, as the first
// one is before any click (AUD-044-UI002). Work that a panel starts then, such as MHFE's quick
// checks, waits while the workspace is hidden.

/** The event a panel gets each time it comes into view. */
const PANEL_SHOWN = "recovery-panel-shown";

/** Runs `shown` each time `panel` comes into view. */
export function onPanelShown(panel: HTMLElement, shown: () => void): void {
  panel.addEventListener(PANEL_SHOWN, shown);
}

/**
 * Tells the panel of each of `tabs` when its tab opens. Call the result when the workspace opens:
 * it tells the panel of the tab that is selected.
 */
export function announceShownPanels(tabs: readonly HTMLButtonElement[]): () => void {
  const announce = (tab: HTMLButtonElement | undefined): void => {
    const panel = tab?.getAttribute("aria-controls") ?? "";
    if (panel !== "") document.querySelector(`#${panel}`)?.dispatchEvent(new Event(PANEL_SHOWN));
  };
  for (const tab of tabs)
    tab.addEventListener("click", () => {
      if (!tab.disabled) announce(tab);
    });
  return () => announce(tabs.find((tab) => tab.getAttribute("aria-selected") === "true"));
}
