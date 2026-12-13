// The confirmation of a copy, the same in every tool: the button takes the class "copied", which the
// shared styles draw as a check mark in place of an icon, and a text button says "Copied ✓", both
// for about a second, and a screen reader hears "Copied" from one polite live region of the page.
// It shows only after the clipboard write succeeded; a refused write shows nothing here, and its
// caller reports the refusal as before.

const COPY_FEEDBACK_MS = 1000;
/** What a text button says while its copy is confirmed. */
const COPIED_TEXT = "Copied ✓";
/** What an icon button's title says, and a screen reader hears, while a copy is confirmed. */
const COPIED = "Copied";
/** Ends a live message that repeats the one before, so that it is announced again. */
const REPEAT_MARK = "\u00a0";

interface CopyFeedbackClock {
  setTimeout(callback: () => void, delayMs: number): number;
  clearTimeout(id: number): void;
}

/** Says a short message to screen readers, and takes it back so that the next one is said again. */
export interface CopyAnnouncer {
  announce(message: string): void;
  clear(): void;
}

interface CopyButtonState {
  readonly icon: boolean;
  readonly text: string | null;
  readonly title: string;
  readonly timer: number;
}

/**
 * The page's one polite live region for copies, made when the first copy is confirmed: a status
 * line out of sight, as the pages' other status lines are announced (role="status").
 */
class CopyLiveRegion implements CopyAnnouncer {
  readonly #document: Document;
  #element: HTMLElement | undefined;

  constructor(document: Document) {
    this.#document = document;
  }

  announce(message: string): void {
    if (this.#element === undefined) {
      const element = this.#document.createElement("p");
      element.className = "visually-hidden";
      element.setAttribute("role", "status");
      element.setAttribute("aria-live", "polite");
      element.dataset.copyAnnouncer = "";
      this.#document.body.append(element);
      this.#element = element;
    }
    // A polite region that already says `message` would stay silent, so a repeated message
    // alternates with a trailing no-break space, which a screen reader hears as new text.
    this.#element.textContent =
      this.#element.textContent === message ? `${message}${REPEAT_MARK}` : message;
  }

  clear(): void {
    if (this.#element !== undefined) this.#element.textContent = "";
  }
}

/** Owns temporary native copy feedback; repeated successes keep the original label and title. */
export class CopyFeedback {
  static readonly #pages = new WeakMap<Document, CopyFeedback>();
  readonly #timers: CopyFeedbackClock;
  readonly #announcer: CopyAnnouncer | undefined;
  readonly #active = new WeakMap<HTMLButtonElement, CopyButtonState>();

  /** The host supplies its window's native timers; tests may advance the same clock boundary. */
  constructor(timers: CopyFeedbackClock, announcer?: CopyAnnouncer) {
    this.#timers = timers;
    this.#announcer = announcer;
  }

  /** The one feedback of `document`: the page's timers and its one live region. */
  static of(document: Document): CopyFeedback {
    const known = CopyFeedback.#pages.get(document);
    if (known !== undefined) return known;
    // Each tool is one page in one window, whose timers are the global ones.
    const feedback = new CopyFeedback(globalThis, new CopyLiveRegion(document));
    CopyFeedback.#pages.set(document, feedback);
    return feedback;
  }

  /**
   * Waits for `write` and then confirms the copy on `button`. A refused write is passed on
   * unchanged and shows nothing, so that the caller reports it as before.
   */
  static async after(button: HTMLButtonElement, write: Promise<void>): Promise<void> {
    await write;
    CopyFeedback.of(button.ownerDocument).flash(button);
  }

  /** Show success until the final timer settles; availability and disclosure stay with the caller. */
  flash(button: HTMLButtonElement): void {
    const previous = this.#active.get(button);
    if (previous !== undefined) this.#timers.clearTimeout(previous.timer);
    const icon = previous?.icon ?? button.dataset.iconButton === "true";
    const text = previous === undefined ? button.textContent : previous.text;
    const title = previous?.title ?? button.title;
    const state: CopyButtonState = {
      icon,
      text,
      title,
      timer: this.#timers.setTimeout(() => {
        if (this.#active.get(button) !== state) return;
        this.#active.delete(button);
        this.#announcer?.clear();
        button.classList.remove("copied");
        if (icon) button.title = title;
        else button.textContent = text;
      }, COPY_FEEDBACK_MS),
    };
    this.#active.set(button, state);
    button.classList.add("copied");
    if (icon) button.title = COPIED;
    else button.textContent = COPIED_TEXT;
    this.#announcer?.announce(COPIED);
  }
}
