// The confirmation of a copy, the same in every tool: the button takes the class "copied", which the
// shared styles draw as a check mark in place of an icon, and a text button says "Copied ✓", both
// for about a second, and a screen reader hears "Copied" from one polite live region of the page.
// It shows only after the clipboard write succeeded. A refused write shows nothing through after(),
// whose caller reports the refusal; attempt() reports it on the button itself.

const COPY_FEEDBACK_MS = 1000;
/** What a text button says while its copy is confirmed. */
const COPIED_TEXT = "Copied ✓";
/** What an icon button's title says, and a screen reader hears, while a copy is confirmed. */
const COPIED = "Copied";
/** What a button says, and a screen reader hears, when the browser refused the copy. */
const COPY_REFUSED = "Copy failed";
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
   * Waits for `write` and then confirms the copy on `button`, answering true. A refused write is
   * passed on unchanged and shows nothing, so that the caller reports it as before. An outcome that
   * comes after the button left the page, on Clear or a new result, shows nothing, is not passed on
   * and answers false, as attempt() does (AUD-037-API005).
   */
  static async after(button: HTMLButtonElement, write: Promise<void>): Promise<boolean> {
    try {
      await write;
    } catch (cause) {
      if (!button.isConnected) return false;
      throw cause;
    }
    if (!button.isConnected) return false;
    CopyFeedback.of(button.ownerDocument).flash(button);
    return true;
  }

  /**
   * For a button with no status line of its own: waits for `write` and confirms the copy, or says
   * "Copy failed" on the button when the browser refused it; it never rejects. An outcome that
   * comes after the button left the page, on Clear or a new result, shows and says nothing
   * (AUD-035-API003).
   */
  static async attempt(button: HTMLButtonElement, write: Promise<void>): Promise<void> {
    let outcome: "copied" | "refused" = "copied";
    try {
      await write;
    } catch {
      outcome = "refused";
    }
    if (button.isConnected) CopyFeedback.of(button.ownerDocument).flash(button, outcome);
  }

  /** Show the outcome until the final timer settles; availability and disclosure stay with the caller. */
  flash(button: HTMLButtonElement, outcome: "copied" | "refused" = "copied"): void {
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
    const copied = outcome === "copied";
    button.classList.toggle("copied", copied);
    if (icon) button.title = copied ? COPIED : COPY_REFUSED;
    else button.textContent = copied ? COPIED_TEXT : COPY_REFUSED;
    this.#announcer?.announce(copied ? COPIED : COPY_REFUSED);
  }
}
