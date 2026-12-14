// The package owns numerical limits and repair choices; the page renders its parameters only.
import type { MhfeParameters } from "@ckd/recovery-mhfe-wasm/core/client.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import { option } from "./recovery-mhfe-fields.js";
import { timeRange } from "./recovery-mhfe-status.js";

/** Renders the producer's numerical bounds and repair choices without a second host policy. */
export class MhfePanelParameters {
  readonly #panel: HTMLElement;
  /** Seconds of one recovery at PIM 0 in this page's mode (MhfeEngine.recoverySeconds). */
  readonly #recoverySeconds: readonly [number, number];

  constructor(panel: HTMLElement, engine: MhfeEngine) {
    this.#panel = panel;
    this.#recoverySeconds = engine.recoverySeconds;
    engine.whenPassed(() => void this.#load(engine));
  }

  async #load(engine: MhfeEngine): Promise<void> {
    try {
      this.apply(await engine.coreParameters());
    } catch {
      // Empty choices refuse a start before secrets reach the long operation.
      for (const select of this.#repairChoices())
        select.replaceChildren(
          option("", "MHFE parameters could not be loaded. Reload the page before continuing."),
        );
    }
  }

  /** Fills the PIM limits, their time note and the repair choices; all limits come from the producer. */
  apply(parameters: MhfeParameters): void {
    for (const input of this.#panel.querySelectorAll<HTMLInputElement>('input[id$="-pim"]'))
      input.max = String(parameters.maxPim);
    // A PIM multiplies the time of a recovery by PIM + 1, as mhfe estimates it.
    const [low, high] = this.#recoverySeconds;
    const factor = parameters.maxPim + 1;
    for (const note of this.#panel.querySelectorAll<HTMLElement>("[data-mhfe-pim-time]"))
      note.textContent = `At PIM ${parameters.maxPim}, the highest, a recovery in this page takes about ${timeRange(low * factor, high * factor)}.`;
    // From none, where a tab may make a container without repair words, up to the most words. A
    // container starts without repair words; making repair words starts at the package's
    // recommended count.
    const counts = [...parameters.repairWordCounts].sort((a, b) => a - b);
    for (const select of this.#repairChoices()) {
      const allowNone = select.dataset.mhfeAllowNone !== undefined;
      const start = String(allowNone ? 0 : parameters.recommendedRepairWords);
      const choices = (allowNone ? [0, ...counts] : counts).map((count) =>
        option(String(count), this.#text(count, parameters)),
      );
      // Marked as the markup marks a default, so that Clear chooses it again (field-defaults.ts).
      for (const choice of choices) choice.defaultSelected = choice.value === start;
      select.replaceChildren(...choices);
      select.value = start;
    }
  }

  #repairChoices(): HTMLSelectElement[] {
    return [...this.#panel.querySelectorAll<HTMLSelectElement>("[data-mhfe-repair-choices]")];
  }

  /** "4 words · 4 unreadable, 2 wrong": a count with what it repairs, short enough for its row. */
  #text(count: number, parameters: MhfeParameters): string {
    if (count === 0) return "No repair words";
    const capacity = parameters.repairCapacities.find((item) => item.count === count);
    return capacity === undefined
      ? `${count} words`
      : `${count} words · ${capacity.unreadable} unreadable, ${capacity.wrong} wrong`;
  }
}
