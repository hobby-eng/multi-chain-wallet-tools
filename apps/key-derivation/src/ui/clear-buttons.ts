// The Clear buttons of the Deriver: Clear all in the top bar, in every mode, and one Clear page at
// the right end of each tab's heading line, which clears that tab alone. A tab is every element that carries its name in
// data-clear-scope: the panel of a Recover & Back Up method, or the form, results and signing
// dialog of Generate & Derive. A tab's Clear first puts the tab's fields back as the page's markup
// writes them, then runs the wipes the tab's parts registered (WipeRegistry): results, linked
// phrases, imports, shown secrets and running jobs. Clear all does so for every tab, the parts
// outside every tab included. A line under the mode tabs says what was cleared.
import { restoreFieldDefaults } from "@ckd/ui/field-defaults.js";
import { requireQueryElement } from "@ckd/ui/dom.js";
import { WipeRegistry, clearScopeOf, clearScopeRoots } from "@ckd/ui/wipe-registry.js";

const CLEAR_ALL = "#clear-all";
const TAB_CLEAR = "[data-clear-tab]";
const STATUS = "#clear-status";
const CLEARED_ALL = "Cleared every tab.";
const NOT_CLEARED = "Part of the page could not be cleared. Reload the page to clear it.";

/** The page's Clear all and Clear buttons and the line that reports them. */
export class ClearButtons {
  readonly #document: Document;
  readonly #wipes: WipeRegistry;
  readonly #status: HTMLElement;

  private constructor(document: Document) {
    this.#document = document;
    this.#wipes = WipeRegistry.of(document);
    this.#status = requireQueryElement<HTMLElement>(document, STATUS);
  }

  /** Binds the buttons of `document`, whose tabs and buttons its markup holds. */
  static install(document: Document): void {
    const buttons = new ClearButtons(document);
    requireQueryElement<HTMLButtonElement>(document, CLEAR_ALL).addEventListener("click", () =>
      buttons.#clear(CLEARED_ALL),
    );
    for (const button of document.querySelectorAll<HTMLButtonElement>(TAB_CLEAR)) {
      const scope = clearScopeOf(button);
      if (scope === undefined) throw new Error("A tab's Clear button lies outside every tab.");
      button.setAttribute("aria-label", `Clear page: the ${scope} tab`);
      button.addEventListener("click", () => buttons.#clear(`Cleared the ${scope} tab.`, scope));
    }
    // The line speaks of the last Clear only: the next edit or another tab makes it old news.
    document.addEventListener("input", () => buttons.#say(""));
    document.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest('[role="tab"]') !== null)
        buttons.#say("");
    });
  }

  /** Clears the tab named `scope`, or every tab without one, and says `cleared`. */
  #clear(cleared: string, scope?: string): void {
    try {
      // The fields go back first, so that the wipes of the parts have the last word.
      for (const root of clearScopeRoots(this.#document, scope)) restoreFieldDefaults(root);
      if (scope === undefined) this.#wipes.wipeAll();
      else this.#wipes.wipeScope(scope);
    } catch (cause) {
      this.#say(NOT_CLEARED);
      throw cause;
    }
    this.#say(cleared);
  }

  /**
   * Writes the line, which stays rendered so that screen readers hear each change; emptied first,
   * so that the same words again are a change too.
   */
  #say(text: string): void {
    this.#status.textContent = "";
    this.#status.textContent = text;
  }
}
