// The tabs of a tab list (WAI-ARIA tabs pattern): the selected one is marked and is the only one
// Tab reaches; the arrows move to the neighbour, wrapping round, Home and End to the first and the
// last.

import { defined } from "@ckd/core/defined.js";

/** The keys a tab list answers. */
const TAB_KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/** Whether `key` moves between tabs. */
export function isTabKey(key: string): boolean {
  return TAB_KEYS.has(key);
}

/**
 * The index of the tab that `key` moves to from the tab at `current` among `count`; undefined for a
 * key that does not move between tabs.
 */
export function tabIndexAfter(key: string, current: number, count: number): number | undefined {
  if (!isTabKey(key) || count === 0) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return (current + (key === "ArrowRight" ? 1 : -1) + count) % count;
}

/** Marks a tab selected or not: its look, its ARIA state, and whether Tab reaches it. */
export function markTab(tab: HTMLElement, active: boolean): void {
  tab.classList.toggle("active", active);
  tab.setAttribute("aria-selected", String(active));
  tab.tabIndex = active ? 0 : -1;
}

/**
 * Marks one choice of a radio group (role="radio") checked or not: its look, its ARIA state, and
 * whether Tab reaches it. A choice that changes a setting is a radio; a choice that shows a panel is
 * a tab (markTab).
 */
export function markRadio(radio: HTMLElement, checked: boolean): void {
  radio.classList.toggle("active", checked);
  radio.setAttribute("aria-checked", String(checked));
  radio.tabIndex = checked ? 0 : -1;
}

/**
 * Whether a person can reach `item` of a tab list or a radio group: shown and not disabled. A
 * button says so by its property, any other element by its attribute.
 */
function reachable(item: HTMLElement): boolean {
  return (
    !item.hidden && Reflect.get(item, "disabled") !== true && item.getAttribute("disabled") === null
  );
}

/** A radio group also answers Up and Down (WAI-ARIA radio group pattern), as Left and Right. */
const RADIO_KEYS: Readonly<Record<string, string>> = {
  ArrowUp: "ArrowLeft",
  ArrowDown: "ArrowRight",
};

/**
 * The keys of a tab list or a radio group whose items already select on a click: the arrows move
 * to the reachable neighbour, wrapping round, Home and End to the first and the last, and the item
 * reached is clicked and focused.
 */
export function installArrowKeys(items: readonly HTMLElement[]): void {
  for (const item of items) {
    item.addEventListener("keydown", (event) => {
      const key =
        item.getAttribute("role") === "radio" ? (RADIO_KEYS[event.key] ?? event.key) : event.key;
      if (!isTabKey(key)) return;
      const live = items.filter(reachable);
      const next = tabIndexAfter(key, live.indexOf(item), live.length);
      if (next === undefined) return;
      event.preventDefault();
      const target = defined(live[next]);
      target.click();
      target.focus();
    });
  }
}

/**
 * The keys of a radio group that draws its choices again when one is taken, such as the derivation
 * types: heard on the group, so that they outlive a drawing. The reachable choice that the key moves
 * to is clicked, and the choice then checked takes the focus.
 */
export function installRadioGroupKeys(group: HTMLElement): void {
  group.addEventListener("keydown", (event) => {
    const live = [...group.querySelectorAll<HTMLElement>('[role="radio"]')].filter(reachable);
    const current = live.findIndex((radio) => radio === event.target);
    if (current < 0) return;
    const next = tabIndexAfter(RADIO_KEYS[event.key] ?? event.key, current, live.length);
    if (next === undefined) return;
    event.preventDefault();
    defined(live[next]).click();
    group.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
  });
}

function setTab(
  buttons: readonly HTMLButtonElement[],
  panels: readonly HTMLElement[],
  selected: number,
): void {
  buttons.forEach((button, index) => {
    const active = index === selected;
    markTab(button, active);
    const panel = panels[index];
    if (panel !== undefined) panel.hidden = !active;
  });
}

/**
 * The tabs of a tab list with their panels, such as the operation tabs of a recovery panel: each
 * button shows its panel and hides the others.
 * @help deriver-recovery-operation-tabs
 */
export function installTabs(root: ParentNode, buttonSelector: string, panelSelector: string): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>(buttonSelector)];
  const panels = [...root.querySelectorAll<HTMLElement>(panelSelector)];
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      if (!button.disabled) setTab(buttons, panels, index);
    });
  });
  installArrowKeys(buttons);
  setTab(
    buttons,
    panels,
    buttons.findIndex((button) => !button.disabled),
  );
}
