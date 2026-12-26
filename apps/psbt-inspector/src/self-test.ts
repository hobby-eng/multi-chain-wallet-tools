// The Inspector's self-test: the known answers of the features in this build. The quick ones run
// at every start, before any workflow opens; the person's full self-test, the passport's shared
// FullSelfTestControl, runs them again with the slower ones (scrypt, the BIP-322 library), each
// check a row with its time. A failure at start keeps every workflow closed.
import type { InspectorCheck } from "./self-test-checks.js";
import {
  PassportSelfTest,
  SELF_TEST_TEXT,
  SelfTestFailureLine,
  announceSelfTestPassed,
} from "@ckd/ui/passport-self-test.js";
import { FullSelfTestControl, FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";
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

/** The full self-test's parts: every check of the build, one row each with its time. */
function fullSelfTestParts(checks: SelectedSelfTests): FullSelfTestParts {
  const parts = new FullSelfTestParts();
  for (const check of [...checks.startup, ...checks.full])
    parts.add(async () => {
      const started = performance.now();
      await check.run();
      return [{ name: check.name, milliseconds: performance.now() - started }];
    });
  return parts;
}

export class InspectorSelfTest {
  readonly #checks: SelectedSelfTests;
  readonly #badge = required<HTMLElement>("psbt-self-test-status");
  readonly #failure = new SelfTestFailureLine(required<HTMLElement>("psbt-self-test-details"));
  /** The startup checks' line in the passport's Self-test cell. */
  readonly #summary = new PassportSelfTest(required<HTMLElement>("psbt-self-test-summary"));
  readonly #full: FullSelfTestControl;

  constructor(checks: SelectedSelfTests) {
    this.#checks = checks;
    this.#full = FullSelfTestControl.install(document, "psbt-", fullSelfTestParts(checks));
  }

  /** The startup checks; true when every one passed. */
  async start(): Promise<boolean> {
    try {
      // The composition gives every build a startup check; without one nothing was tested.
      if (this.#checks.startup.length === 0) throw new Error("This build has no startup check.");
      const milliseconds = await runChecks(this.#checks.startup);
      this.#badge.className = "self-test-badge passed";
      this.#badge.textContent = SELF_TEST_TEXT.badgePassed;
      this.#summary.passed(this.#checks.startup.length, milliseconds);
      announceSelfTestPassed(
        document,
        "startup",
        this.#checks.startup.map((check) => check.name),
      );
      this.#full.enabled = true;
      return true;
    } catch (cause) {
      this.#badge.className = "self-test-badge failed";
      this.#badge.textContent = SELF_TEST_TEXT.badgeFailed;
      this.#summary.failed([this.#failure.add(cause)]);
      return false;
    }
  }
}
