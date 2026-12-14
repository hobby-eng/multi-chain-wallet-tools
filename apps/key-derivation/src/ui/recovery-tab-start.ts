/**
 * Opens each tab of `section` at the section's start: when a tab opens, by a click or by a page
 * action that clicks it (such as "Use in Recover & Back Up"), while the section's top has scrolled
 * above the window, the window goes back to that top. A tab then never opens at the scroll
 * position that a longer tab left; a section already in view does not move.
 */
export function openTabsAtStart(section: HTMLElement, buttonSelector: string): void {
  for (const button of section.querySelectorAll<HTMLButtonElement>(buttonSelector))
    button.addEventListener("click", () => {
      if (!button.disabled && section.getBoundingClientRect().top < 0)
        section.scrollIntoView({ block: "start" });
    });
}
