// The length and the kinds of characters of a password of random characters, in Encode, Change
// password and the Password tab: `#{id}` holds the list `#{id}-length` and a checkbox
// `#{id}-{class}` for each kind (tooling/mhfe-password-markup.mjs). The list offers only the
// lengths the recipe allows for the kinds ticked, and one kind always stays ticked.
import {
  CHARACTER_CLASSES,
  DEFAULT_PASSWORD_CHARACTERS,
  type CharacterClass,
} from "@ckd/core/character-password-values.js";
import { CharacterPasswordRecipe } from "@ckd/core/character-password.js";
import { option } from "./recovery-mhfe-fields.js";
import { required } from "./recovery-workspace-shared.js";

/** What a password made from `recipe` is, such as "20 characters (a–z, 0–9), about 67.2 bits". */
export function recipeSummary(recipe: CharacterPasswordRecipe): string {
  const names = CHARACTER_CLASSES.filter(({ id }) => recipe.classes.includes(id)).map(
    ({ name }) => name,
  );
  return `${recipe.length} characters (${names.join(", ")}), about ${recipe.bits.toFixed(1)} bits`;
}

/** The controls of one password of random characters; shown only while that kind is chosen. */
export class CharacterPasswordOptions {
  readonly #box: HTMLElement;
  readonly #length: HTMLSelectElement;
  readonly #ticks: ReadonlyMap<CharacterClass, HTMLInputElement>;

  /** `changed` runs after the person changes the length or a kind, not after reset(). */
  constructor(id: string, changed: () => void = () => undefined) {
    this.#box = required<HTMLElement>(`#${id}`);
    this.#length = required<HTMLSelectElement>(`#${id}-length`);
    this.#ticks = new Map(
      CHARACTER_CLASSES.map(({ id: kind }) => [kind, required<HTMLInputElement>(`#${id}-${kind}`)]),
    );
    for (const tick of this.#ticks.values())
      tick.addEventListener("change", () => {
        this.#offer();
        changed();
      });
    this.#length.addEventListener("change", changed);
    this.reset();
  }

  set hidden(hidden: boolean) {
    this.#box.hidden = hidden;
  }

  /**
   * The recipe chosen. Refuses a length the list does not offer, as a changed page could hold
   * (CharacterPasswordRecipe).
   */
  recipe(): CharacterPasswordRecipe {
    return new CharacterPasswordRecipe(this.#chosen(), Number(this.#length.value));
  }

  /** Every kind ticked and the default length, as the page starts. */
  reset(): void {
    for (const tick of this.#ticks.values()) tick.checked = true;
    this.#offer(DEFAULT_PASSWORD_CHARACTERS);
  }

  #chosen(): CharacterClass[] {
    return [...this.#ticks].filter(([, tick]) => tick.checked).map(([kind]) => kind);
  }

  /**
   * Lists the lengths allowed for the kinds ticked. A length still allowed stays chosen; one below
   * the least allowed moves up to it. The one kind left ticked cannot be unticked. `wanted` is
   * the length to keep, by default the one chosen.
   */
  #offer(wanted = Number(this.#length.value)): void {
    const chosen = this.#chosen();
    for (const [kind, tick] of this.#ticks)
      tick.disabled = chosen.length === 1 && chosen[0] === kind;
    const lengths = CharacterPasswordRecipe.lengths(chosen);
    const kept = lengths.includes(wanted) ? wanted : Math.min(...lengths);
    this.#length.replaceChildren(
      ...lengths.map((length) => option(String(length), String(length))),
    );
    this.#length.value = String(kept);
  }
}
