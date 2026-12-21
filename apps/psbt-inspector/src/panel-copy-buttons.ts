import { ClipboardWriteError } from "@ckd/export/clipboard.js";
import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { UiEventScope } from "@ckd/ui/ui-event-scope.js";
import { copyPlainText, required } from "./ui-common.js";

/** What a failed copy reports: the clipboard's own refusal, such as nothing to copy, or its failure. */
function copyFailure(cause: unknown): string {
  return (cause instanceof ClipboardWriteError ? cause : new ClipboardWriteError("clipboard.write"))
    .message;
}

/**
 * The Copy buttons of one panel. Each static button copies the current text of the element its
 * `data-copy` names; every feature binds its own panel, so a build that leaves other features out
 * still binds the buttons it shows (AUD-034-UI002). Buttons that copy a computed text call `copy`.
 * A refused clipboard write is reported through `showError` instead of becoming an unhandled
 * rejection.
 */
export class PanelCopyButtons implements Disposable {
  readonly #events: UiEventScope;
  readonly #showError: (message: string) => void;

  constructor(panelId: string, showError: (message: string) => void) {
    this.#showError = showError;
    this.#events = new UiEventScope((cause) => showError(copyFailure(cause)));
    for (const button of document.querySelectorAll<HTMLButtonElement>(`#${panelId} [data-copy]`))
      this.#events.listen(button, "click", () => {
        this.copy(button, required<HTMLElement>(button.dataset.copy ?? "").textContent ?? "");
      });
  }

  /**
   * Copies `text` for `button` with the panel's feedback and refusal (R63 L-4); empty text is
   * refused with "There is nothing to copy." and leaves the clipboard as it was.
   */
  copy(button: HTMLButtonElement, text: string): void {
    CopyFeedback.after(button, copyPlainText(text)).catch((cause: unknown) =>
      this.#showError(copyFailure(cause)),
    );
  }

  /** Removes the panel's copy listeners. */
  [Symbol.dispose](): void {
    this.#events.dispose();
  }
}
