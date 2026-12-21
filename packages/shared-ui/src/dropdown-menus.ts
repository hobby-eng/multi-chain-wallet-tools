// The menus of the tools built on <details>, such as "Use in Recover & Back Up". An open menu closes
// when the pointer goes down outside it, when the keyboard focus moves outside it, or on an Escape
// that no other handler took, which also returns the focus to the menu's own summary.

const MENU_SELECTOR = ".recovery-source-menu";
const OPEN_MENU_SELECTOR = `${MENU_SELECTOR}[open]`;

/**
 * Closes the tools' `<details>` menus when the pointer goes down or the focus moves outside them,
 * or on an Escape that no other handler took. Install it once on the page's document.
 */
export class DropdownMenus {
  install(document: Document): void {
    document.addEventListener("pointerdown", (event) =>
      DropdownMenus.#closeOutside(document, event),
    );
    document.addEventListener("focusin", (event) => DropdownMenus.#closeOutside(document, event));
    document.addEventListener("keydown", (event) => {
      // A handler that already took this Escape, such as an open dialog's, keeps it.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      for (const menu of DropdownMenus.#openMenus(document)) {
        menu.open = false;
        menu.querySelector<HTMLElement>("summary")?.focus();
      }
    });
  }

  static #closeOutside(document: Document, event: Event): void {
    const target = event.target as Node | null;
    for (const menu of DropdownMenus.#openMenus(document))
      if (target === null || !menu.contains(target)) menu.open = false;
  }

  static #openMenus(document: Document): HTMLDetailsElement[] {
    return [...document.querySelectorAll<HTMLDetailsElement>(OPEN_MENU_SELECTOR)];
  }
}
