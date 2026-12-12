import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { UiEventScope } from "@ckd/ui/ui-event-scope.js";
import { copyPlainText, required } from "./ui-common.js";

const COPY_FAILED = "Clipboard access failed.";

/**
 * The Copy buttons of one panel. Each static button copies the current text of the element its
 * `data-copy` names; every feature binds its own panel, so a build that leaves other features out
 * still binds the buttons it shows (AUD-034-UI002). Buttons that copy a computed text call `copy`.
 * A refused clipboard write is reported through `showError` instead of becoming an unhandled
 * rejection.
 */
export class PanelCopyButtons implements Disposable {
  readonly #events: UiEventScope;
  readonly #feedback = new CopyFeedback(window);
  readonly #showError: (message: string) => void;

  constructor(panelId: string, showError: (message: string) => void) {
    this.#showError = showError;
    this.#events = new UiEventScope(() => showError(COPY_FAILED));
    for (const button of document.querySelectorAll<HTMLButtonElement>(`#${panelId} [data-copy]`))
      this.#events.listen(button, "click", () => {
        this.copy(button, required<HTMLElement>(button.dataset.copy ?? "").textContent ?? "");
      });
  }

  /** Copies `text` for `button` with the panel's feedback and refusal (R63 L-4). */
  copy(button: HTMLButtonElement, text: string): void {
    copyPlainText(text).then(
      () => this.#feedback.flash(button),
      () => this.#showError(COPY_FAILED),
    );
  }

  /** Removes the panel's copy listeners. */
  [Symbol.dispose](): void {
    this.#events.dispose();
  }
}
