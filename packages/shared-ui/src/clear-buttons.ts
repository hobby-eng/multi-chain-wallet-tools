// The Clear buttons of a tool: Clear all in the top bar, and on a page with tabs one Clear tab at
// the right end of each tab's heading line, which clears that tab alone. A tab is every element
// that carries its name in data-clear-scope (wipe-registry.ts). A tab's Clear first puts the tab's
// fields back as the page's markup writes them, then runs the wipes the tab's parts registered:
// results, linked phrases, imports, shown secrets and running jobs. Clear all does so for every
// tab, the parts outside every tab included. The line #clear-status says what was cleared.
import { restoreFieldDefaults } from "./field-defaults.js";
import { requireQueryElement } from "./dom.js";
import { WipeRegistry, clearScopeOf, clearScopeRoots } from "./wipe-registry.js";

const TAB_CLEAR = "[data-clear-tab]";
const STATUS = "#clear-status";
/** A click on one of these shows another part of the page, after which the line is old news. */
const OTHER_VIEW = '[role="tab"], [role="radio"]';
const NOT_CLEARED = "Part of the page could not be cleared. Reload the page to clear it.";

/** Where a tool's Clear all is. */
export interface ClearButtonsOptions {
  /** The selector of Clear all; `#clear-all` when absent. */
  readonly clearAll?: string;
}

/** A page's Clear all and Clear tab buttons and the line that reports them. */
export class ClearButtons {
  readonly #document: Document;
  readonly #wipes: WipeRegistry;
  readonly #status: HTMLElement;

  private constructor(document: Document) {
    this.#document = document;
    this.#wipes = WipeRegistry.of(document);
    this.#status = requireQueryElement<HTMLElement>(document, STATUS);
  }

  /**
   * Binds the buttons of `document`, whose tabs, buttons and line its markup holds. The parts of
   * the page register their wipes with `WipeRegistry.of(document)`, before or after this call.
   */
  static install(document: Document, options: ClearButtonsOptions = {}): ClearButtons {
    const buttons = new ClearButtons(document);
    const tabClears = [...document.querySelectorAll<HTMLButtonElement>(TAB_CLEAR)];
    const clearedAll = tabClears.length > 0 ? "Cleared every tab." : "Cleared the page.";
    requireQueryElement<HTMLButtonElement>(
      document,
      options.clearAll ?? "#clear-all",
    ).addEventListener("click", () => buttons.#clear(clearedAll));
    for (const button of tabClears) {
      const scope = clearScopeOf(button);
      if (scope === undefined) throw new Error("A tab's Clear button lies outside every tab.");
      button.setAttribute("aria-label", `Clear tab: the ${scope} tab`);
      button.addEventListener("click", () => buttons.#clear(`Cleared the ${scope} tab.`, scope));
    }
    // The line speaks of the last Clear only: the next edit, a new run or another tab or choice
    // makes it old news. A form's submit is heard in the capture phase, before a handler of the
    // form can stop it.
    document.addEventListener("input", () => buttons.forget());
    document.addEventListener("submit", () => buttons.forget(), true);
    document.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest(OTHER_VIEW) !== null)
        buttons.forget();
    });
    return buttons;
  }

  /**
   * Empties the line: what it said is old news. The page calls it for what the document's own
   * events do not show, such as an edit in a field inside a frame or a run started by a button.
   */
  forget(): void {
    this.#say("");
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
