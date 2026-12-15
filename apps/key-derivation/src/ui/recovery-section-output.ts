// What one section of a Recover & Back Up panel shows from its inputs: the shares or records that
// Create made, or the phrase that Restore found. It belongs to the inputs as they were when it was
// made, so it is retired when they change: an edit in the section, a change of the panel's linked
// phrase in Generate & Derive, the workspace losing readiness, Clear, or leaving the page.
// Nothing shown next to the current phrase or shares then belongs to other ones (R63 M-1).
import { InputRevision } from "./recovery-input-revision.js";
import type { RecoveryJobGate } from "./recovery-job-gate.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import type { RecoverySourceTarget } from "./recovery-source-link.js";
import { RenderedSecrets } from "./secrets.js";

export interface SectionOutputOptions {
  /** The panel's linked phrase, for a section that reads it. */
  readonly source?: RecoverySourceTarget;
  /** The section's Show control for the output, concealed again when the output is retired. */
  readonly toggle?: HTMLElement;
  /** Empties the section's own fields on Clear and when the page is left. */
  readonly clearFields?: () => void;
  /** Fields outside the section that the output is also made from; their edits retire it too. */
  readonly fields?: readonly HTMLElement[];
  /** Wipes what the output holds beyond its text, such as the PNG of a hidden QR, when retired. */
  readonly onRetire?: () => void;
}

export class SectionOutput {
  readonly #jobs: RecoveryJobGate;
  readonly #result: HTMLElement;
  readonly #inputs: InputRevision;

  /** Every `input` or `change` inside `section` retires what `result` shows. */
  constructor(
    jobs: RecoveryJobGate,
    section: HTMLElement,
    result: HTMLElement,
    { source, toggle, clearFields, fields = [], onRetire }: SectionOutputOptions = {},
  ) {
    this.#jobs = jobs;
    this.#result = result;
    this.#inputs = new InputRevision(section, () => {
      if (toggle !== undefined) RecoverySecretLifecycle.concealControl(toggle);
      RenderedSecrets.replace(result);
      onRetire?.();
    });
    for (const field of fields) this.#inputs.watch(field);
    this.#inputs.bindPageLifetime(clearFields);
    if (source !== undefined)
      document.addEventListener("recovery-source-change", (event) => {
        if (event instanceof CustomEvent && event.detail === source) this.#inputs.revise();
      });
    jobs.onChange((change) => {
      if (change === "ready" && !jobs.ready) this.#inputs.revise();
    });
  }

  /**
   * Retires the output shown, for a new one made from the inputs as they are now. The check returns
   * true while that output is current: its inputs unchanged, the workspace ready, its result shown.
   */
  begin(): () => boolean {
    this.#inputs.revise();
    const inputs = this.#inputs.capture();
    const ready = this.#jobs.captureReadiness();
    return () => inputs() && ready() && this.#result.isConnected;
  }
}
