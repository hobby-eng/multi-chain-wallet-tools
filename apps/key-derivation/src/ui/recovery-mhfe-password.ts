// The Password tab of the MHFE panel (`mhfe password`): makes a password of words from the EFF list
// or of words with a check word, from the browser's random generator inside the package's worker or
// from real dice, or of random characters of the length and kinds chosen, which the page makes
// itself with the browser's generator (CharacterPasswordRecipe). A quick call: nothing to cancel.
import { concealedValue } from "./recovery-mhfe-cards.js";
import { RenderedSecrets } from "./secrets.js";
import { CharacterPasswordOptions, recipeSummary } from "./recovery-mhfe-character-options.js";
import type { MhfePasswordsParameters } from "@ckd/recovery-mhfe-wasm/passwords/passwords.js";
import { InputRevision } from "./recovery-input-revision.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import { chosenAnswer } from "./recovery-mhfe-fields.js";
import { IntegerInput } from "@ckd/core/validation.js";
import { describe } from "./recovery-mhfe-status.js";
import {
  installSecretToggle,
  paragraph,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

type PasswordKind = "words" | "checkWord" | "characters";

/** Only the package and startup services that the password page consumes. */
export interface MhfePasswordEngine extends Pick<MhfeEngine, "whenPassed" | "passwordParameters"> {
  passwords(): Promise<Pick<Awaited<ReturnType<MhfeEngine["passwords"]>>, "make">>;
}

/** The line under a password of words: how many and how strong. */
function strengthLine(kind: "words" | "checkWord", count: number, bits: number): string {
  const rounded = bits.toFixed(1);
  if (kind === "checkWord")
    return (
      `${count} words from the EFF list and a check word, about ${rounded} bits. The last word is ` +
      "the check word; it adds no strength and is just as secret."
    );
  return `${count} words from the EFF list, about ${rounded} bits.`;
}

export class MhfePasswordTab {
  readonly #context: Pick<RecoveryFeatureContext, "jobs" | "writeClipboard">;
  readonly #engine: MhfePasswordEngine;
  readonly #count = required<HTMLInputElement>("#mhfe-password-count");
  readonly #countLabel = required<HTMLElement>("#mhfe-password-count-label");
  readonly #dice = required<HTMLInputElement>("#mhfe-password-dice");
  readonly #rolls = required<HTMLTextAreaElement>("#mhfe-password-rolls");
  readonly #result = required<HTMLElement>("#mhfe-password-result");
  readonly #make = required<HTMLButtonElement>("#mhfe-password-make");
  readonly #characters = new CharacterPasswordOptions("mhfe-password-chars");
  readonly #inputs: InputRevision;
  #parameters: MhfePasswordsParameters | undefined;
  #running = false;

  constructor(
    context: Pick<RecoveryFeatureContext, "jobs" | "writeClipboard">,
    engine: MhfePasswordEngine,
  ) {
    this.#context = context;
    this.#engine = engine;
    // Every replacement of the result goes through RenderedSecrets, which empties the old
    // password's field too, a detached one included (AUD-036-SEC002).
    this.#inputs = new InputRevision(required<HTMLElement>("#mhfe-password-panel"), () =>
      RenderedSecrets.replace(this.#result),
    );
    // Clear goes back to the kinds and length of characters the tab starts with.
    this.#inputs.bindPageLifetime(() => this.#characters.reset());
    engine.whenPassed(() => {
      void engine
        .passwordParameters()
        .then((parameters) => {
          this.#parameters = parameters;
          // The package's count is the field's default, to which Clear returns (field-defaults.ts).
          this.#count.defaultValue = String(parameters.defaultWords);
          this.#showKind();
        })
        .catch((cause) =>
          RenderedSecrets.replace(
            this.#result,
            paragraph(
              describe(cause, "Password parameters could not be loaded."),
              "warning-callout",
            ),
          ),
        );
    });
    installSecretToggle("#toggle-mhfe-password-rolls", "#mhfe-password-rolls", {
      subject: "dice rolls",
      short: true,
    });
    required<HTMLSelectElement>("#mhfe-password-kind").addEventListener("change", () => {
      RenderedSecrets.replace(this.#result);
      this.#showKind();
    });
    this.#dice.addEventListener("change", () => this.#showKind());
    this.#make.addEventListener("click", () => this.#makePassword());
    this.#showKind();
  }

  #kind(): PasswordKind {
    return (chosenAnswer(required<HTMLSelectElement>("#mhfe-password-kind")) ??
      "words") as PasswordKind;
  }

  /**
   * The count of words shows for dice words only: a check-word password has none, and random
   * characters have their length and kinds instead; the tab's "?" stays on the count's row. Dice
   * make words only.
   */
  #showKind(): void {
    const kind = this.#kind();
    this.#countLabel.hidden = kind !== "words";
    this.#count.hidden = kind !== "words";
    this.#characters.hidden = kind !== "characters";
    const parameters = this.#parameters;
    if (parameters !== undefined) {
      this.#count.max = String(parameters.mostWords);
      if (document.activeElement !== this.#count)
        this.#count.value = String(parameters.defaultWords);
    }
    this.#dice.disabled = kind === "characters";
    if (kind === "characters") this.#dice.checked = false;
    required<HTMLElement>("#mhfe-password-rolls-field").hidden = !this.#dice.checked;
  }

  #makePassword(): void {
    if (this.#running || this.#make.disabled || !this.#context.jobs.ready) return;
    // A password shown with Show stays shown when another one replaces it.
    const shown = [...this.#result.querySelectorAll(".share-secret")].some(
      (output) => !output.classList.contains("concealed"),
    );
    RenderedSecrets.replace(this.#result);
    const kind = this.#kind();
    if (kind === "characters") this.#makeCharacters(shown);
    else this.#makeWords(kind, shown);
  }

  /** Random characters, made at once by the page; their owner is wiped once they are shown. */
  #makeCharacters(shown: boolean): void {
    try {
      const recipe = this.#characters.recipe();
      using password = recipe.make();
      this.#show(password.value, `${recipeSummary(recipe)}.`, shown);
    } catch (cause) {
      this.#refuse(cause);
    }
  }

  /** Words, with or without a check word, made by MHFE in its worker or from the dice typed. */
  #makeWords(kind: "words" | "checkWord", shown: boolean): void {
    const inputsCurrent = this.#inputs.capture();
    const ready = this.#context.jobs.captureReadiness();
    const current = (): boolean => inputsCurrent() && ready();
    this.#running = true;
    this.#make.disabled = true;
    const count = IntegerInput.wholeNumber(this.#count.value);
    const dice = this.#dice.checked ? { dice: this.#rolls.value } : {};
    void this.#engine
      .passwords()
      .then((passwords) => {
        if (!current()) return undefined;
        // A check-word password always has five words and takes no count, as `mhfe password
        // --check-word` refuses --words.
        return passwords.make(kind === "checkWord" ? { kind, ...dice } : { kind, count, ...dice });
      })
      .then(
        (made) => {
          if (made === undefined || !current()) return;
          this.#rolls.value = "";
          if (made.weak)
            this.#result.append(
              paragraph(
                `MHFE rates this password as weak: about ${made.bits.toFixed(1)} bits. Increase the count or use the module's recommended default.`,
                "warning-callout",
              ),
            );
          const words = made.password.trim().split(/\s+/u).length - Number(kind === "checkWord");
          this.#show(made.password, strengthLine(kind, words, made.bits), shown);
        },
        (cause: unknown) => {
          if (current()) this.#refuse(cause);
        },
      )
      .finally(() => {
        this.#running = false;
        this.#make.disabled = !this.#context.jobs.ready;
      });
  }

  /**
   * The password made, concealed unless the one it replaces was shown (`shown`), with `strength`
   * under it and the note that it is not stored.
   */
  #show(password: string, strength: string, shown: boolean): void {
    // No Copy: typing the password from the written copy into Encrypt, twice, also tests the copy,
    // and the clipboard keeps nothing.
    const { output, actions } = concealedValue(
      password,
      { subject: "password" },
      this.#context,
      false,
    );
    this.#result.append(
      output,
      actions,
      paragraph(strength, "field-note"),
      paragraph(
        "Not stored: write it down, apart from the container. It disappears when you make another one or " +
          "leave the page.",
        "field-note",
      ),
    );
    // Show acts only on a field on the page.
    if (shown) actions.querySelector("button")?.click();
    this.#make.textContent = "Make another";
  }

  #refuse(cause: unknown): void {
    this.#result.append(paragraph(describe(cause, "No password was made."), "warning-callout"));
  }
}
