// The live line of Restore and its start without a press: after a pause in typing, the line says
// how many of the shares a set needs are there (MnemoCode's own reading of each share,
// typedShareFacts), and once complete shares of one set are enough, the restore starts by itself,
// with its running status and Cancel. It waits for what the shares do not tell: the Seedshift
// question answered, and with a Seedshift its dates typed and left. Shares or dates marked with
// ?, * or |, and the last word, wait for Restore phrase: their search is the person's choice. The
// same answers never start it twice, pressed or not; Clear and leaving the page end the wait.
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import {
  shareCountLine,
  sharesComplete,
  typedShareFacts,
} from "@ckd/recovery-backup/mnemocode-share-facts.js";
import { required } from "./recovery-workspace-shared.js";

/** The pause after the last change of the shares before they are read again, in milliseconds. */
const PAUSE_MS = 400;

/** What the Restore tab lends the live line. */
export interface RestoreStart {
  /** The shares' field. */
  readonly input: HTMLTextAreaElement;
  /** The Seedshift question, answered once it holds a mode. */
  readonly mode: HTMLSelectElement;
  /** The fields read when the person leaves them: the dates. */
  readonly left: readonly HTMLElement[];
  /** Whether the answers besides the shares let a restore start. */
  readonly answered: () => boolean;
  /** Whether no other job holds the panel. */
  readonly free: () => boolean;
  readonly start: () => void;
}

/** Restore's line of the shares that are there, and its start once they are enough. */
export class RestoreLiveLine {
  readonly #line = required<HTMLElement>("#mnemocode-restore-count");
  readonly #tab: RestoreStart;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the answers given; a restore started for one count is not started again for it. */
  #edits = 0;
  #started = -1;

  constructor(tab: RestoreStart) {
    this.#tab = tab;
    // The shares as they are typed or pasted; a field's change on leaving it repeats that edit.
    tab.input.addEventListener("input", () => this.#edited(PAUSE_MS));
    // An answer chosen, or dates left, counts after the same pause: arrowing through a closed
    // select changes it once a step.
    for (const field of [tab.mode, ...tab.left])
      field.addEventListener("change", () => this.#edited(PAUSE_MS));
    const end = (): void => this.#end();
    window.addEventListener("pagehide", end);
    WipeRegistry.of(document).register(tab.input, end);
  }

  /** Notes a restore that Restore phrase started, so that the same answers do not start it again. */
  pressed(): void {
    this.#started = this.#edits;
  }

  #edited(pause: number): void {
    this.#edits += 1;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#read(), pause);
  }

  /** Stops the wait, so that nothing starts for answers that are gone. */
  #end(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#started = this.#edits;
  }

  #read(): void {
    this.#timer = undefined;
    let facts;
    try {
      facts = typedShareFacts(this.#tab.input.value);
    } catch (cause) {
      // MnemoCode not loaded yet, or an answer over the input limit: the restore says it.
      this.#say(cause instanceof Error ? cause.message : "");
      return;
    }
    this.#say(shareCountLine(facts));
    if (!sharesComplete(facts) || this.#started === this.#edits) return;
    if (this.#tab.mode.value === "" || !this.#tab.answered() || !this.#tab.free()) return;
    this.#started = this.#edits;
    this.#tab.start();
  }

  #say(text: string): void {
    this.#line.textContent = text;
    this.#line.hidden = text === "";
  }
}
