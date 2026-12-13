// The colour theme switch of the tools' top bars: three buttons, Default, Dark and Light, that set
// data-theme on the root element for the rest of the page's life. Nothing is stored, and the
// system's light or dark preference is not followed: every page opens with Default, the theme of
// the stylesheets' :root blocks, until a button is pressed.

/** The themes, in the switch's order; each is a stylesheet (packages/shared-ui/styles/theme-*.css). */
export const THEMES = ["default", "dark", "light"] as const;

/** One of THEMES: the value of data-theme on the root element. */
export type Theme = (typeof THEMES)[number];

const THEME_NAMES: Readonly<Record<Theme, string>> = {
  default: "Default",
  dark: "Dark",
  light: "Light",
};
const SWITCH_LABEL = "Colour theme";
/** The element of a top bar that holds its badge and takes the switch after it. */
const HOST_SELECTOR = ".topbar-actions";

function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value);
}

/** The theme a page shows while nobody chose one: the stylesheets' :root blocks. */
export const DEFAULT_THEME: Theme = "default";

/**
 * The switch of one page: it owns data-theme on the page's root element.
 * @help deriver-theme-switch
 */
export class ThemeSwitch {
  readonly #buttons = new Map<Theme, HTMLButtonElement>();
  #root: HTMLElement | undefined;
  #onChoose: ((theme: Theme) => void) | undefined;

  /**
   * Adds the switch to the page's top bar; refuses a page without one. `onChoose` hears each
   * choice, for a frame of the page that must take the theme too.
   */
  install(document: Document, onChoose?: (theme: Theme) => void): void {
    const host = document.querySelector(HOST_SELECTOR);
    if (host === null) throw new Error(`The page has no ${HOST_SELECTOR} for its theme switch.`);
    this.#root = document.documentElement;
    this.#onChoose = onChoose;
    const group = document.createElement("div");
    group.className = "theme-switch";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", SWITCH_LABEL);
    for (const theme of THEMES) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = THEME_NAMES[theme];
      button.addEventListener("click", () => this.choose(theme));
      this.#buttons.set(theme, button);
      group.append(button);
    }
    host.append(group);
    this.#show();
  }

  /** The theme the page shows: the one chosen, or Default. */
  get theme(): Theme {
    const chosen = this.#root?.dataset.theme;
    return isTheme(chosen) ? chosen : DEFAULT_THEME;
  }

  /** Shows `theme` until the page is closed or another is chosen. */
  choose(theme: Theme): void {
    if (this.#root === undefined) throw new Error("The theme switch is not installed.");
    this.#root.dataset.theme = theme;
    this.#show();
    this.#onChoose?.(theme);
  }

  #show(): void {
    const current = this.theme;
    for (const [theme, button] of this.#buttons)
      button.setAttribute("aria-pressed", String(theme === current));
  }
}
