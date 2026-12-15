// Text that belongs to some coins only. In a panel with a coin menu, an element marked with the coins
// it describes, data-coins="dash" or data-coins="bitcoin litecoin", shows only while one of them is
// selected; text without the mark is common to every coin. Each coin's own text names its coin, so
// no text is hidden by naming the coins it is not for. A build without a coin drops that coin's text
// already (tooling/profile-template.mjs).

/** Whether an element marked with the coin ids `coins`, separated by spaces, shows for `coin`. */
export function shownForCoin(coins: string, coin: string): boolean {
  return coins.split(" ").includes(coin);
}

/**
 * The placeholder of `coin` in `placeholders`, written "id=text;id=text" as the build writes a
 * field's data-coin-placeholders; null where it names no such coin.
 */
export function placeholderForCoin(placeholders: string, coin: string): string | null {
  for (const entry of placeholders.split(";")) {
    const separator = entry.indexOf("=");
    if (separator > 0 && entry.slice(0, separator) === coin) return entry.slice(separator + 1);
  }
  return null;
}

/** Shows each panel's coin-scoped text for the coin its menu selects, now and on every change. */
export class CoinScopedText {
  readonly #root: ParentNode;

  constructor(root: ParentNode) {
    this.#root = root;
  }

  /** Binds every coin menu of a panel (an id ending in -chain) to that panel's scoped text. */
  install(): void {
    for (const menu of this.#root.querySelectorAll<HTMLSelectElement>('select[id$="-chain"]')) {
      const panel = menu.closest('section[id$="-panel"]');
      if (panel === null) continue;
      const show = (): void => {
        for (const element of panel.querySelectorAll<HTMLElement>("[data-coins]"))
          element.hidden = !shownForCoin(element.dataset.coins ?? "", menu.value);
        // A field's example follows the selected coin where the build gives each coin its own.
        for (const field of panel.querySelectorAll<HTMLInputElement>("[data-coin-placeholders]")) {
          const placeholder = placeholderForCoin(field.dataset.coinPlaceholders ?? "", menu.value);
          if (placeholder !== null) field.placeholder = placeholder;
        }
      };
      menu.addEventListener("change", show);
      show();
    }
  }
}
