// What a tool's full self-test shows in its release passport: a status line under its button with
// the summary or the failed check, the "Full:" line of the Self-test cell, and the table of every
// check in its own closed "Full self-test results (n)" details, which open by themselves on a
// failure. The Deriver and the PSBT Inspector both use it, and selfTestTable draws the tables of the
// Deriver's other self-tests (MHFE, MnemoCode) the same way.
import {
  PassportSelfTest,
  SELF_TEST_TEXT,
  announceSelfTestPassed,
  durationText,
} from "./passport-self-test.js";

/** One row of the result: what was checked, and how long it took where that is known. */
export interface SelfTestRow {
  readonly name: string;
  readonly detail?: string;
  readonly milliseconds?: number;
  /** "✓" for a pass unless given: "!" a pass with a limit, "–" not available here or not run. */
  readonly mark?: string;
}

/** The mark of the row of the check that failed. */
const FAILED_MARK = "✗";

/** The page elements of a full self-test, found by their ids. */
export interface FullSelfTestElements {
  /** The status line under the button. */
  readonly status: HTMLElement;
  /** The full self-test's line of the Self-test cell. */
  readonly summary: HTMLElement;
  /** The closed details that hold the table, hidden until a first run. */
  readonly results: HTMLDetailsElement;
  /** The details' summary line, which counts the checks. */
  readonly resultsTitle: HTMLElement;
  /** Where the table and any notes go. */
  readonly result: HTMLElement;
}

export class FullSelfTestReport {
  readonly #elements: FullSelfTestElements;
  readonly #summary: PassportSelfTest;

  constructor(elements: FullSelfTestElements) {
    this.#elements = elements;
    this.#summary = new PassportSelfTest(elements.summary, SELF_TEST_TEXT.fullLabel);
    this.#summary.notRun();
  }

  /** Clears the last run, its "Full:" line too, and says that a new one runs. */
  start(): void {
    const { status, result, results } = this.#elements;
    result.replaceChildren();
    results.hidden = true;
    results.removeAttribute("open");
    status.classList.remove("warning");
    status.textContent = "Running the full self-test…";
    this.#summary.running();
  }

  /** Says why the run waits, such as another long job. */
  wait(reason: string): void {
    this.#elements.status.classList.add("warning");
    this.#elements.status.textContent = reason;
  }

  /** Every row passed in `milliseconds`; `notes` follow the table. */
  passed(rows: readonly SelfTestRow[], milliseconds: number, notes: readonly string[] = []): void {
    const { status } = this.#elements;
    const checks = `${rows.length.toLocaleString("en-US")} check${rows.length === 1 ? "" : "s"}`;
    status.textContent = `Every check passed: ${checks} in ${durationText(milliseconds)}`;
    this.#summary.passed(rows.length, milliseconds);
    this.#showRows(rows, notes, rows.length.toLocaleString("en-US"));
    announceSelfTestPassed(
      status.ownerDocument,
      "full",
      rows.map(({ name }) => name),
    );
  }

  /** The run stopped at `check` after `rows` passed; the details open on the rows and the failure. */
  failed(rows: readonly SelfTestRow[], check: string): void {
    const { status, results } = this.#elements;
    status.classList.add("warning");
    status.textContent = `${SELF_TEST_TEXT.failedPrefix}${check}`;
    this.#summary.failed();
    const count = `${rows.length.toLocaleString("en-US")} passed, 1 failed`;
    this.#showRows([...rows, { name: check, mark: FAILED_MARK }], [], count);
    results.setAttribute("open", "");
  }

  /** `count` says in the details' summary line how many checks passed and failed. */
  #showRows(rows: readonly SelfTestRow[], notes: readonly string[], count: string): void {
    const { result, results, resultsTitle } = this.#elements;
    resultsTitle.textContent = `Full self-test results (${count})`;
    result.replaceChildren(selfTestTable(rows), ...notes.map(note));
    results.hidden = false;
  }
}

/** The column headings of a self-test table; "Time" only where a row has a time. */
const COLUMNS = Object.freeze({ check: "Check", detail: "Detail", time: "Time" });

/**
 * A self-test's table: a heading row, then one row per check with its mark and name, its detail,
 * and its time where any row has one. A failed row takes the theme's bad colour.
 */
export function selfTestTable(rows: readonly SelfTestRow[]): HTMLTableElement {
  const element = document.createElement("table");
  element.className = "self-test-table";
  const timed = rows.some((row) => row.milliseconds !== undefined);
  const headings = [COLUMNS.check, COLUMNS.detail, ...(timed ? [COLUMNS.time] : [])];
  const heading = element.createTHead().insertRow();
  for (const text of headings) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = text;
    heading.append(cell);
  }
  const body = element.createTBody();
  for (const row of rows) {
    const line = body.insertRow();
    if (row.mark === FAILED_MARK) line.className = "failed";
    const name = line.insertCell();
    name.className = "check-name";
    name.textContent = `${row.mark ?? "✓"} ${row.name}`;
    const detail = line.insertCell();
    detail.className = "check-detail";
    detail.textContent = row.detail ?? "";
    if (timed) {
      const time = line.insertCell();
      time.className = "check-time";
      time.textContent = row.milliseconds === undefined ? "" : `${Math.round(row.milliseconds)} ms`;
    }
  }
  return element;
}

function note(text: string): HTMLParagraphElement {
  const element = document.createElement("p");
  element.className = "field-note";
  element.textContent = text;
  return element;
}
