// The self-test's place in a tool's release passport: a line of the Self-test cell for the startup
// checks, and one for the full self-test where the tool has it. The list of checks and the cause of
// a failure stand in the passport's folded notes, which open on a failure so that the cause shows
// without a click.

/** "191 passed · 1.7 s": the count of checks and the time they took, or "12 passed" without one. */
function summary(count: number, milliseconds?: number): string {
  const passed = `${count.toLocaleString("en-US")} passed`;
  if (milliseconds === undefined) return passed;
  const time =
    milliseconds < 1000
      ? `${Math.round(milliseconds)} ms`
      : `${(milliseconds / 1000).toFixed(1)} s`;
  return `${passed} · ${time}`;
}

/** One line of a passport cell with a check's result: a pass takes the theme's good colour, a failure its bad one. */
export class PassportSelfTest {
  readonly #line: HTMLElement;
  readonly #label: string;

  /** `label` leads the line, "Full: " for the full self-test's. */
  constructor(line: HTMLElement, label = "") {
    this.#line = line;
    this.#label = label;
  }

  passed(count: number, milliseconds?: number): void {
    this.show(summary(count, milliseconds), false);
  }

  failed(): void {
    this.show(this.#label === "" ? "Failed" : "failed", true);
  }

  /** Opens the folded notes that hold `cause`, the paragraph that says why a self-test failed. */
  static reveal(cause: Element): void {
    cause.closest("details")?.setAttribute("open", "");
  }

  /** Shows `text` after the label, as a pass or as a failure. */
  show(text: string, failed: boolean): void {
    this.#line.textContent = `${this.#label}${text}`;
    this.#line.classList.remove(failed ? "passed" : "failed");
    this.#line.classList.add(failed ? "failed" : "passed");
    this.#line.hidden = false;
  }
}
