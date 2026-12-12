import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { UiEventScope } from "@ckd/ui/ui-event-scope.js";
import { copyPlainText, required } from "./ui-common.js";

const COPY_FAILED = "Clipboard access failed.";

/**
 * The static Copy buttons of one panel: each copies the current text of the element its
 * `data-copy` names. Every feature binds its own panel, so a build that leaves other features out
 * still binds the buttons it shows (AUD-034-UI002). A refused clipboard write is reported through
 * `showError` instead of becoming an unhandled rejection.
 */
export class PanelCopyButtons implements Disposable {
  readonly #events: UiEventScope;
  readonly #feedback = new CopyFeedback(window);

  constructor(panelId: string, showError: (message: string) => void) {
    this.#events = new UiEventScope(() => showError(COPY_FAILED));
    for (const button of document.querySelectorAll<HTMLButtonElement>(`#${panelId} [data-copy]`))
      this.#events.listen(button, "click", () => {
        const source = required<HTMLElement>(button.dataset.copy ?? "");
        copyPlainText(source.textContent ?? "").then(
          () => this.#feedback.flash(button),
          () => showError(COPY_FAILED),
        );
      });
  }

  /** Removes the panel's copy listeners. */
  [Symbol.dispose](): void {
    this.#events.dispose();
  }
}
