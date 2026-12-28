// The self-test's place in a tool's release passport: a line of the Self-test cell for the startup
// checks, one for the full self-test where the tool has it, and a line under the grid that names
// the checks that failed. The page lists no check that passed; docs/dev/SELF_TESTS.md lists them all,
// written from the event that a passed stage sends (SELF_TEST_PASSED_EVENT).

/** The passport's texts of the self-test, in one place. */
export const SELF_TEST_TEXT = Object.freeze({
  /** The badge beside the passport's title, the same in every tool, once the startup checks end. */
  badgePassed: "Self-test passed",
  badgeFailed: "Self-test failed",
  /** Leads the full self-test's line of the Self-test cell. */
  fullLabel: "Full: ",
  notRun: "not run",
  running: "running…",
  failed: "failed",
  /** Leads the names of the checks that failed. */
  failedPrefix: "Failed: ",
  /** Joins the names of several failed checks, which may hold " · " themselves. */
  separator: "; ",
  /** The note under the full self-test's results of a tool that has no slower checks. */
  startupChecksOnly:
    "This build has no slower checks, so the full self-test runs its startup checks again.",
});

/** "450 ms" below a second, "9.0 s" from a second on. */
export function durationText(milliseconds: number): string {
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(1)} s`;
}

/** "191 passed · 1.7 s": the count of checks and the time they took, or "12 passed" without one. */
function summary(count: number, milliseconds?: number): string {
  const passed = `${count.toLocaleString("en-US")} passed`;
  return milliseconds === undefined ? passed : `${passed} · ${durationText(milliseconds)}`;
}

/** Every self-test message names its check after "self-test failed: " and ends with a full stop. */
const FAILED_CHECK = /self-test failed: (.+?)\.?$/isu;

/**
 * The name of the check that `cause` reports as failed: the part after "self-test failed: " of a
 * self-test's message, or the whole message of any other error.
 */
export function failedCheck(cause: unknown): string {
  const message = (cause instanceof Error ? cause.message : String(cause)).trim();
  return FAILED_CHECK.exec(message)?.[1] ?? message.replace(/\.$/u, "");
}

/** The event that a tool's document receives when a self-test stage passes, with the checks run. */
export const SELF_TEST_PASSED_EVENT = "ckd:self-test-passed";

/** What SELF_TEST_PASSED_EVENT carries: the stage and the names of its checks, in order. */
export interface SelfTestPassedDetail {
  readonly stage: "startup" | "full";
  readonly checks: readonly string[];
}

/**
 * Tells listeners of `document` which checks of `stage` passed. The names are public and stay off
 * the page; the browser checks and the generator of docs/dev/SELF_TESTS.md read them here.
 */
export function announceSelfTestPassed(
  document: Document,
  stage: SelfTestPassedDetail["stage"],
  checks: readonly string[],
): void {
  const detail: SelfTestPassedDetail = Object.freeze({ stage, checks: Object.freeze([...checks]) });
  document.dispatchEvent(new CustomEvent(SELF_TEST_PASSED_EVENT, { detail }));
}

/** One line of a passport cell with a check's result: a pass takes the theme's good colour, a failure its bad one. */
export class PassportSelfTest {
  readonly #line: HTMLElement;
  readonly #label: string;

  /** `label` leads the line, SELF_TEST_TEXT.fullLabel for the full self-test's. */
  constructor(line: HTMLElement, label = "") {
    this.#line = line;
    this.#label = label;
  }

  passed(count: number, milliseconds?: number): void {
    this.show(summary(count, milliseconds), false);
  }

  /** A labelled line says "failed"; the startup line names the checks that failed. */
  failed(checks: readonly string[] = []): void {
    this.show(
      this.#label !== "" || checks.length === 0
        ? SELF_TEST_TEXT.failed
        : `${SELF_TEST_TEXT.failedPrefix}${checks.join(SELF_TEST_TEXT.separator)}`,
      true,
    );
  }

  /** "Full: not run", before the person starts the full self-test. */
  notRun(): void {
    this.#neutral(SELF_TEST_TEXT.notRun);
  }

  /** "Full: running…", while a run goes, so that the last run's result does not stay. */
  running(): void {
    this.#neutral(SELF_TEST_TEXT.running);
  }

  /** Shows `text` after the label, neither a pass nor a failure. */
  #neutral(text: string): void {
    this.#line.textContent = `${this.#label}${text}`;
    this.#line.classList.remove("passed");
    this.#line.classList.remove("failed");
    this.#line.hidden = false;
  }

  /** Shows `text` after the label, as a pass or as a failure. */
  show(text: string, failed: boolean): void {
    this.#line.textContent = `${this.#label}${text}`;
    this.#line.classList.remove(failed ? "passed" : "failed");
    this.#line.classList.add(failed ? "failed" : "passed");
    this.#line.hidden = false;
  }
}

/**
 * The line under a passport's grid that names every check that has failed so far, from any stage,
 * in the theme's bad colour. A later failure adds its name; nothing clears it.
 */
export class SelfTestFailureLine {
  readonly #line: HTMLElement;
  readonly #checks: string[] = [];

  constructor(line: HTMLElement) {
    this.#line = line;
  }

  /** The names of the failed checks, in the order they failed. */
  get checks(): readonly string[] {
    return this.#checks;
  }

  /** Adds the check that `cause` reports and shows the line; returns that check's name. */
  add(cause: unknown): string {
    const check = failedCheck(cause);
    if (!this.#checks.includes(check)) this.#checks.push(check);
    this.#line.textContent = `${SELF_TEST_TEXT.failedPrefix}${this.#checks.join(SELF_TEST_TEXT.separator)}`;
    this.#line.classList.add("failed");
    this.#line.hidden = false;
    return check;
  }
}
