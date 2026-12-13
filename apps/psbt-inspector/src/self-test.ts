// The Inspector's self-test: the known answers of the features in this build. The quick ones run
// at every start, before any workflow opens; the person's full self-test adds the slower ones
// (scrypt, the BIP-322 library). A failure at start keeps every workflow closed.
import type { InspectorCheck } from "./self-test-checks.js";
import {
  PassportSelfTest,
  SelfTestFailureLine,
  announceSelfTestPassed,
  failedCheck,
} from "@ckd/ui/passport-self-test.js";
import { FullSelfTestReport, type SelfTestRow } from "@ckd/ui/full-self-test-report.js";
import { required } from "./ui-common.js";

/** The checks of the features built in: quick ones at start, slower ones in the full self-test. */
export interface SelectedSelfTests {
  readonly startup: readonly InspectorCheck[];
  readonly full: readonly InspectorCheck[];
}

async function runChecks(checks: readonly InspectorCheck[]): Promise<number> {
  const started = performance.now();
  for (const check of checks) await check.run();
  return Math.round(performance.now() - started);
}

export class InspectorSelfTest {
  readonly #checks: SelectedSelfTests;
  readonly #badge = required<HTMLElement>("psbt-self-test-status");
  readonly #failure = new SelfTestFailureLine(required<HTMLElement>("psbt-self-test-details"));
  readonly #button = required<HTMLButtonElement>("psbt-full-self-test");
  /** The startup checks' line in the passport's Self-test cell. */
  readonly #summary = new PassportSelfTest(required<HTMLElement>("psbt-self-test-summary"));
  readonly #report = new FullSelfTestReport({
    status: required<HTMLElement>("psbt-full-self-test-status"),
    summary: required<HTMLElement>("psbt-full-self-test-summary"),
    results: required<HTMLDetailsElement>("psbt-full-self-test-results"),
    resultsTitle: required<HTMLElement>("psbt-full-self-test-results-title"),
    result: required<HTMLElement>("psbt-full-self-test-result"),
  });

  constructor(checks: SelectedSelfTests) {
    this.#checks = checks;
    this.#button.addEventListener("click", () => void this.#runFull());
  }

  /** The startup checks; true when every one passed. */
  async start(): Promise<boolean> {
    try {
      const milliseconds = await runChecks(this.#checks.startup);
      this.#badge.className = "self-test-badge passed";
      this.#badge.textContent = "Self-test passed";
      this.#summary.passed(this.#checks.startup.length, milliseconds);
      announceSelfTestPassed(
        document,
        "startup",
        this.#checks.startup.map((check) => check.name),
      );
      this.#button.disabled = false;
      return true;
    } catch (cause) {
      this.#badge.className = "self-test-badge failed";
      this.#badge.textContent = "Self-test failed";
      this.#summary.failed([this.#failure.add(cause)]);
      return false;
    }
  }

  async #runFull(): Promise<void> {
    this.#button.disabled = true;
    this.#report.start();
    const rows: SelfTestRow[] = [];
    const runStarted = performance.now();
    try {
      for (const check of [...this.#checks.startup, ...this.#checks.full]) {
        const started = performance.now();
        await check.run();
        rows.push({ name: check.name, milliseconds: performance.now() - started });
      }
      this.#report.passed(rows, performance.now() - runStarted);
    } catch (cause) {
      // The rows that passed stay above the failed one, so that it is clear where it stopped.
      this.#report.failed(rows, failedCheck(cause));
    } finally {
      this.#button.disabled = false;
    }
  }
}
