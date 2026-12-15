// What Clear and Clear all empty. Every part of a page that keeps what a person typed or imported,
// a result, a shown secret or a running job registers how to wipe it, under the tab that shows it:
// the nearest element around the part that carries data-clear-scope names the tab. A tab's Clear
// runs the wipes of its tab; Clear all runs every wipe, also those of parts outside every tab.

/** The attribute on the root elements of a tab, with the tab's name: `data-clear-scope="MHFE"`. */
export const CLEAR_SCOPE_ATTRIBUTE = "data-clear-scope";
const SCOPE_SELECTOR = `[${CLEAR_SCOPE_ATTRIBUTE}]`;

interface Registration {
  /** The tab's name, or undefined for a part outside every tab. */
  readonly scope: string | undefined;
  readonly wipe: () => void;
}

/** The name of the tab around `owner`, or undefined for anything outside every tab. */
export function clearScopeOf(owner: EventTarget): string | undefined {
  // A unit test's page may have no Element at all; it has no tabs then.
  if (typeof Element === "undefined" || !(owner instanceof Element)) return undefined;
  return owner.closest(SCOPE_SELECTOR)?.getAttribute(CLEAR_SCOPE_ATTRIBUTE) ?? undefined;
}

/** The root elements of the tab named `scope` in `page`, or of every tab without a name. */
export function clearScopeRoots(page: ParentNode, scope?: string): HTMLElement[] {
  return [...page.querySelectorAll<HTMLElement>(SCOPE_SELECTOR)].filter(
    (root) => scope === undefined || root.getAttribute(CLEAR_SCOPE_ATTRIBUTE) === scope,
  );
}

/** One or more wipes threw; the others still ran. `errors` holds what each failed wipe threw. */
export class WipeError extends AggregateError {
  readonly code = "ui.wipe.failed";
  constructor(errors: readonly unknown[]) {
    super(errors, `${errors.length} of the page's wipes failed.`);
    this.name = "WipeError";
  }
}

/**
 * The wipes of one page. Wipes run in the order they were registered, so that a part registered
 * after another one it builds on is wiped after it, as the listeners of the old Clear button ran.
 * A wipe that throws does not stop the others: the errors are thrown together once all have run.
 */
export class WipeRegistry {
  static readonly #pages = new WeakMap<Document, WipeRegistry>();
  readonly #registrations: Registration[] = [];

  /** The registry of `document`, made on first use. */
  static of(document: Document): WipeRegistry {
    let registry = this.#pages.get(document);
    if (registry === undefined) {
      registry = new WipeRegistry();
      this.#pages.set(document, registry);
    }
    return registry;
  }

  /**
   * Registers `wipe` under the tab around `owner`, read now: a part keeps its tab when it later
   * leaves the page. Anything else than an element inside a tab, such as the document, is wiped by
   * Clear all alone. A part that ends before the page does disposes the result, which takes its
   * wipe off the list.
   */
  register(owner: EventTarget, wipe: () => void): Disposable {
    const registration: Registration = { scope: clearScopeOf(owner), wipe };
    this.#registrations.push(registration);
    return {
      [Symbol.dispose]: () => {
        const index = this.#registrations.indexOf(registration);
        if (index !== -1) this.#registrations.splice(index, 1);
      },
    };
  }

  /** Runs every wipe of the tab named `scope`. Throws a WipeError once all ran if any failed. */
  wipeScope(scope: string): void {
    this.#run((registration) => registration.scope === scope);
  }

  /** Runs every wipe of the page. Throws a WipeError once all ran if any failed. */
  wipeAll(): void {
    this.#run(() => true);
  }

  #run(selected: (registration: Registration) => boolean): void {
    const failures: unknown[] = [];
    // A wipe may register a part it makes anew; that part is empty and waits for the next Clear.
    for (const registration of this.#registrations.slice()) {
      if (!selected(registration)) continue;
      try {
        registration.wipe();
      } catch (cause) {
        failures.push(cause);
      }
    }
    if (failures.length > 0) throw new WipeError(failures);
  }
}
