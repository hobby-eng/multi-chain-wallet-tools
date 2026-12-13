import type { DisplayMode } from "@ckd/core/types.js";

/** A Basic/Advanced switch: a group whose two buttons name the mode they choose. */
const SWITCH = "[data-result-mode-switch]";
const SWITCH_BUTTON = `${SWITCH} [data-result-mode]`;

/**
 * The page's one Basic/Advanced display mode. Every switch of the page, a group marked
 * data-result-mode-switch whose buttons carry data-result-mode="basic" or "advanced", shows it and
 * sets it, made with the page or later; the body's class result-mode-basic or result-mode-advanced,
 * which shades the page, follows it; and each result area whose look depends on it listens.
 */
export class ResultMode {
  static readonly #pages = new WeakMap<Document, ResultMode>();
  readonly #document: Document;
  readonly #listeners = new Set<(mode: DisplayMode) => void>();
  #mode: DisplayMode = "basic";

  /** Use ResultMode.of, so that a page has one mode; this binds the page's switches. */
  constructor(document: Document) {
    this.#document = document;
    document.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLButtonElement>(SWITCH_BUTTON);
      const mode = button?.dataset.resultMode;
      if (button?.disabled === false && (mode === "basic" || mode === "advanced")) this.set(mode);
    });
  }

  /** The one mode of `document`. */
  static of(document: Document): ResultMode {
    const known = ResultMode.#pages.get(document);
    if (known !== undefined) return known;
    const created = new ResultMode(document);
    ResultMode.#pages.set(document, created);
    return created;
  }

  get mode(): DisplayMode {
    return this.#mode;
  }

  /** Calls `listener` with the mode after each change; the returned function stops that. */
  onChange(listener: (mode: DisplayMode) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Chooses `mode` for the whole page; listeners hear only a change. */
  set(mode: DisplayMode): void {
    const changed = mode !== this.#mode;
    this.#mode = mode;
    this.paint();
    if (changed) for (const listener of this.#listeners) listener(mode);
  }

  /**
   * A switch made by page code, labelled `label` for screen readers, showing the page's mode; the
   * page's own markup writes the same group with the same attributes.
   */
  switchElement(label: string): HTMLElement {
    const group = this.#document.createElement("div");
    group.className = "mode-toggle";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    group.dataset.resultModeSwitch = "";
    for (const [mode, text] of [
      ["basic", "Simple"],
      ["advanced", "Advanced"],
    ] as const) {
      const button = this.#document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.dataset.resultMode = mode;
      const active = mode === this.#mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
      group.append(button);
    }
    return group;
  }

  /** Shows the mode on every switch of the page and in the body's class, such as after a new switch. */
  paint(): void {
    const basic = this.#mode === "basic";
    this.#document.body.classList.toggle("result-mode-basic", basic);
    this.#document.body.classList.toggle("result-mode-advanced", !basic);
    for (const button of this.#document.querySelectorAll<HTMLButtonElement>(SWITCH_BUTTON)) {
      const active = button.dataset.resultMode === this.#mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }
}
