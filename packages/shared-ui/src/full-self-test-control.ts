// The button of a tool's full self-test and its run, the same in every tool's release passport:
// the button works once the startup checks have passed and while nothing else that the tool runs
// alone is running; a press runs the tool's parts in order, and FullSelfTestReport shows each row
// that passed, or the rows up to the check that failed. The tool and its installed features add
// the parts (FullSelfTestParts); a tool whose checks are all quick runs its startup checks again
// and says so in a note under the results (SELF_TEST_TEXT.startupChecksOnly).
import { requireQueryElement } from "./dom.js";
import { FullSelfTestReport, type SelfTestRow } from "./full-self-test-report.js";
import { failedCheck } from "./passport-self-test.js";

/** A part of a full self-test: it runs its checks and returns their rows, or throws at a failure. */
export type SelfTestPart = () => Promise<readonly SelfTestRow[]>;

/** What a full self-test runs: its parts in order, and the notes that follow its results. */
export interface FullSelfTestPlan {
  readonly parts: readonly SelfTestPart[];
  readonly notes: readonly string[];
}

/** The parts and notes that a tool and its installed features add, in the order they add them. */
export class FullSelfTestParts implements FullSelfTestPlan {
  readonly #parts: SelfTestPart[] = [];
  readonly #notes: string[] = [];

  add(part: SelfTestPart): void {
    this.#parts.push(part);
  }

  note(text: string): void {
    this.#notes.push(text);
  }

  get parts(): readonly SelfTestPart[] {
    return this.#parts;
  }

  get notes(): readonly string[] {
    return this.#notes;
  }
}

/**
 * A page's rule of one heavy job at a time, such as the Deriver's RecoveryJobGate: the full
 * self-test then runs as one of them, and waits while another runs.
 */
export interface HeavyJobs {
  readonly runningJob: string | null;
  runHeavy<T>(name: string, job: () => Promise<T>): Promise<T>;
  onChange(listener: () => void): void;
}

/** The name a job gate shows while the full self-test runs. */
const FULL_SELF_TEST_JOB = "The full self-test";

/** The ids of a full self-test's elements, after the tool's prefix (none in the Deriver). */
const ELEMENT_IDS = Object.freeze({
  button: "full-self-test",
  status: "full-self-test-status",
  summary: "full-self-test-summary",
  results: "full-self-test-results",
  resultsTitle: "full-self-test-results-title",
  result: "full-self-test-result",
});

/**
 * The button and report of a tool's full self-test. The button works only once the startup checks
 * have passed and no other heavy job runs; a failed run is passed to the onFailure listeners.
 */
export class FullSelfTestControl {
  readonly #button: HTMLButtonElement;
  readonly #report: FullSelfTestReport;
  readonly #plan: FullSelfTestPlan;
  readonly #jobs: HeavyJobs | undefined;
  readonly #failureListeners: ((cause: unknown) => void)[] = [];
  readonly #runningListeners: (() => void)[] = [];
  #ready = false;
  #running = false;

  /**
   * The full self-test of `document`'s passport, whose elements carry the ids of ELEMENT_IDS after
   * `prefix`, such as "psbt-full-self-test"; it runs `plan`, as one of `jobs` where given.
   */
  static install(
    document: Document,
    prefix: string,
    plan: FullSelfTestPlan,
    jobs?: HeavyJobs,
  ): FullSelfTestControl {
    const element = <T extends HTMLElement>(name: keyof typeof ELEMENT_IDS): T =>
      requireQueryElement<T>(document, `#${prefix}${ELEMENT_IDS[name]}`);
    const report = new FullSelfTestReport({
      status: element("status"),
      summary: element("summary"),
      results: element<HTMLDetailsElement>("results"),
      resultsTitle: element("resultsTitle"),
      result: element("result"),
    });
    return new FullSelfTestControl(element<HTMLButtonElement>("button"), report, plan, jobs);
  }

  constructor(
    button: HTMLButtonElement,
    report: FullSelfTestReport,
    plan: FullSelfTestPlan,
    jobs?: HeavyJobs,
  ) {
    this.#button = button;
    this.#report = report;
    this.#plan = plan;
    this.#jobs = jobs;
    this.#button.addEventListener("click", () => void this.#run());
    jobs?.onChange(() => this.#refreshButton());
    this.#refreshButton();
  }

  /** The button works when the startup checks have passed and the tool may run it now. */
  set enabled(enabled: boolean) {
    this.#ready = enabled;
    this.#refreshButton();
  }

  /** Whether a run is going on, during which the tool starts nothing that this would race. */
  get running(): boolean {
    return this.#running;
  }

  /** Called with the cause when a run fails, so that the page closes its controls. */
  onFailure(listener: (cause: unknown) => void): void {
    this.#failureListeners.push(listener);
  }

  /** Called when a run starts and when it ends. */
  onRunningChange(listener: () => void): void {
    this.#runningListeners.push(listener);
  }

  #refreshButton(): void {
    const busy = this.#running || (this.#jobs?.runningJob ?? null) !== null;
    this.#button.disabled = !this.#ready || busy;
  }

  #setRunning(running: boolean): void {
    this.#running = running;
    this.#refreshButton();
    for (const listener of this.#runningListeners) listener();
  }

  async #run(): Promise<void> {
    if (this.#running || !this.#ready) return;
    const otherJob = this.#jobs?.runningJob ?? null;
    if (otherJob !== null) {
      this.#report.wait(`${otherJob} is running. Run the full self-test when it ends.`);
      return;
    }
    this.#setRunning(true);
    this.#report.start();
    const rows: SelfTestRow[] = [];
    const started = performance.now();
    try {
      const checks = () => this.#runParts(rows);
      await (this.#jobs === undefined ? checks() : this.#jobs.runHeavy(FULL_SELF_TEST_JOB, checks));
      this.#report.passed(rows, performance.now() - started, this.#plan.notes);
    } catch (cause) {
      // The rows that passed stay above the failed one, so that it is clear where it stopped.
      this.#report.failed(rows, failedCheck(cause));
      for (const listener of this.#failureListeners) listener(cause);
    } finally {
      this.#setRunning(false);
    }
  }

  async #runParts(rows: SelfTestRow[]): Promise<void> {
    for (const part of this.#plan.parts) rows.push(...(await part()));
  }
}
