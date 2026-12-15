// "Does the wallet have a BIP39 passphrase?", asked before a rekey as the command-line tool asks
// it, with why in its "?". MHFE encrypts the phrase, not the passphrase, so the answer decides
// whether the list of what to keep names the passphrase. Neither answer is preselected: a hurried
// press must not leave the passphrase out of that list. Encrypt asks nothing
// (recovery-mhfe-encode.ts).
import { chosenAnswer } from "./recovery-mhfe-fields.js";
import { required } from "./recovery-workspace-shared.js";

/** The refusal of a long job started before the question was answered. */
const UNANSWERED = "Say whether the wallet of this phrase has a BIP39 passphrase.";

export class WalletPassphraseQuestion {
  readonly #cell: HTMLElement;
  readonly #answers: HTMLSelectElement;

  /**
   * `prefix` names the fields: the question's cell `#mhfe-{prefix}-wallet-passphrase` and its list
   * `#mhfe-{prefix}-wallet-passphrase-answer`.
   */
  constructor(prefix: string) {
    this.#cell = required<HTMLElement>(`#mhfe-${prefix}-wallet-passphrase`);
    this.#answers = required<HTMLSelectElement>(`#mhfe-${prefix}-wallet-passphrase-answer`);
    this.reset();
  }

  /** True or false once answered; undefined while neither answer is chosen. */
  get answer(): boolean | undefined {
    const answer = chosenAnswer(this.#answers);
    return answer === undefined ? undefined : answer === "yes";
  }

  /** The answer, or an error that asks for it, before any long work starts. */
  required(): boolean {
    const answer = this.answer;
    if (answer === undefined) throw new Error(UNANSWERED);
    return answer;
  }

  set hidden(hidden: boolean) {
    this.#cell.hidden = hidden;
  }

  /** Calls `listener` when an answer is chosen. */
  onChange(listener: () => void): void {
    this.#answers.addEventListener("change", listener);
  }

  /** Clears the answer, which must be given again: the phrase or the page changed. */
  reset(): void {
    this.#answers.value = "";
  }
}
