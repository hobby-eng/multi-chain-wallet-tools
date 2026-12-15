// The length and the kinds of characters of a password of random characters, in Encrypt, Change
// password and the Password tab: `#{id}` holds the list `#{id}-length`, a checkbox
// `#{id}-{class}` for each kind and `#{id}-lookalikes` to avoid look-alike characters
// (tooling/mhfe-password-markup.mjs). The list offers only the lengths the recipe allows for the
// kinds ticked and the look-alike choice, and one kind always stays ticked.
import {
  CHARACTER_CLASSES,
  DEFAULT_PASSWORD_CHARACTERS,
  type CharacterClass,
} from "@ckd/core/character-password-values.js";
import { CharacterPasswordRecipe, type CharacterOptions } from "@ckd/core/character-password.js";
import { option } from "./recovery-mhfe-fields.js";
import { required } from "./recovery-workspace-shared.js";

/**
 * What a password made from `recipe` is, such as "13 characters (a–z, 0–9, no look-alikes), about
 * 65.5 bits".
 */
export function recipeSummary(recipe: CharacterPasswordRecipe): string {
  const names: string[] = CHARACTER_CLASSES.filter(({ id }) => recipe.classes.includes(id)).map(
    ({ name }) => name,
  );
  if (recipe.avoidsLookAlikes) names.push("no look-alikes");
  return `${recipe.length} characters (${names.join(", ")}), about ${recipe.bits.toFixed(1)} bits`;
}

/** The controls of one password of random characters; shown only while that kind is chosen. */
export class CharacterPasswordOptions {
  readonly #box: HTMLElement;
  readonly #length: HTMLSelectElement;
  readonly #ticks: ReadonlyMap<CharacterClass, HTMLInputElement>;
  readonly #avoidLookAlikes: HTMLInputElement;

  /**
   * `changed` runs after the person changes the length, a kind or the look-alike choice, not after
   * reset().
   */
  constructor(id: string, changed: () => void = () => undefined) {
    this.#box = required<HTMLElement>(`#${id}`);
    this.#length = required<HTMLSelectElement>(`#${id}-length`);
    this.#ticks = new Map(
      CHARACTER_CLASSES.map(({ id: kind }) => [kind, required<HTMLInputElement>(`#${id}-${kind}`)]),
    );
    this.#avoidLookAlikes = required<HTMLInputElement>(`#${id}-lookalikes`);
    for (const tick of [...this.#ticks.values(), this.#avoidLookAlikes])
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
    return new CharacterPasswordRecipe(this.#chosen(), Number(this.#length.value), this.#options());
  }

  /** Every kind ticked, look-alikes avoided and the default length, as the page starts. */
  reset(): void {
    for (const tick of [...this.#ticks.values(), this.#avoidLookAlikes]) tick.checked = true;
    this.#offer(DEFAULT_PASSWORD_CHARACTERS);
  }

  #options(): CharacterOptions {
    return { avoidLookAlikes: this.#avoidLookAlikes.checked };
  }

  #chosen(): CharacterClass[] {
    return [...this.#ticks].filter(([, tick]) => tick.checked).map(([kind]) => kind);
  }

  /**
   * Lists the lengths allowed for the kinds ticked and the look-alike choice. A length still
   * allowed stays chosen; one below
   * the least allowed moves up to it. The one kind left ticked cannot be unticked. `wanted` is
   * the length to keep, by default the one chosen.
   */
  #offer(wanted = Number(this.#length.value)): void {
    const chosen = this.#chosen();
    for (const [kind, tick] of this.#ticks)
      tick.disabled = chosen.length === 1 && chosen[0] === kind;
    const lengths = CharacterPasswordRecipe.lengths(chosen, this.#options());
    const kept = lengths.includes(wanted) ? wanted : Math.min(...lengths);
    this.#length.replaceChildren(
      ...lengths.map((length) => option(String(length), String(length))),
    );
    this.#length.value = String(kept);
  }
}
