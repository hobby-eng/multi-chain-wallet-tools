import type { BUILD_INFO } from "@ckd/build-info";
import type { ExternalActivityHostView } from "./external-activity.js";
import { DomQueryFields } from "./query-fields.js";
import {
  PassportSelfTest,
  SELF_TEST_TEXT,
  SelfTestFailureLine,
  announceSelfTestPassed,
} from "@ckd/ui/passport-self-test.js";
import { FullSelfTestControl, FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";

function required<T extends HTMLElement>(document: Document, selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null)
    throw new Error(`Required Activity Viewer element is missing: ${selector}.`);
  return element;
}

/** Minimal host UI for public-address builds without Dash: Bitcoin and the EVM networks. */
export function createPublicAddressActivityView(
  document: Document,
  buildInfo: typeof BUILD_INFO,
): ExternalActivityHostView {
  const scan = required<HTMLButtonElement>(document, "#scan-button");
  const cancel = required<HTMLButtonElement>(document, "#cancel-button");
  const clear = required<HTMLButtonElement>(document, "#clear-viewer");
  const coin = required<HTMLSelectElement>(document, "#viewer-coin");
  const network = required<HTMLSelectElement>(document, "#viewer-network");
  const fields = new DomQueryFields(
    required<HTMLInputElement>(document, "#full-viewing-key"),
    required<HTMLTextAreaElement>(document, "#viewer-batch-input"),
  );
  const singlePanel = required<HTMLElement>(document, "#viewer-single-input-panel");
  const batchPanel = required<HTMLElement>(document, "#viewer-batch-input-panel");
  const queryButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-query-mode]")];
  // Without Dash the address checks are the build's whole startup self-test: they take the
  // Self-test cell's first line, and the badge says whether they passed.
  const badge = required<HTMLElement>(document, "#viewer-crypto-self-test-status");
  const summary = new PassportSelfTest(
    required<HTMLElement>(document, "#viewer-self-test-summary"),
  );
  const failure = new SelfTestFailureLine(
    required<HTMLElement>(document, "#viewer-crypto-self-test-details"),
  );
  // The full self-test runs the address checks again, the part that installExternalActivity adds.
  const fullSelfTestParts = new FullSelfTestParts();
  fullSelfTestParts.note(SELF_TEST_TEXT.startupChecksOnly);
  const fullSelfTest = FullSelfTestControl.install(document, "viewer-", fullSelfTestParts);
  let checksPassed = false;
  let running = false;
  /** The full self-test opens while a lookup may start, and a lookup waits while it runs. */
  const refreshSelfTest = (): void => {
    fullSelfTest.enabled = checksPassed && !running;
    scan.disabled = running || fullSelfTest.running;
  };
  const showFailure = (cause: unknown): string => {
    checksPassed = false;
    badge.className = "self-test-badge failed";
    badge.textContent = "Address checks failed";
    refreshSelfTest();
    return failure.add(cause);
  };
  fullSelfTest.onRunningChange(refreshSelfTest);
  fullSelfTest.onFailure(showFailure);
  required<HTMLElement>(document, "#viewer-history-field").hidden = true;
  scan.disabled = false;

  for (const button of queryButtons) {
    button.addEventListener("click", () => {
      const batchMode = button.dataset.queryMode === "batch";
      singlePanel.hidden = batchMode;
      batchPanel.hidden = !batchMode;
      for (const candidate of queryButtons) {
        const active = candidate === button;
        candidate.classList.toggle("active", active);
        candidate.setAttribute("aria-pressed", String(active));
      }
    });
  }

  required<HTMLElement>(document, "#viewer-build-version").textContent = buildInfo.version;
  required<HTMLElement>(document, "#viewer-build-date").textContent = buildInfo.releaseDate;
  required<HTMLElement>(document, "#viewer-build-edition").textContent = buildInfo.edition;
  required<HTMLElement>(document, "#viewer-build-profile").textContent = buildInfo.profile;
  required<HTMLElement>(document, "#viewer-build-fingerprint").textContent = buildInfo.fingerprint;
  required<HTMLElement>(document, "#viewer-artifact-checksum-file").textContent =
    buildInfo.checksumFile;
  required<HTMLElement>(document, "#viewer-build-footer").textContent =
    `v${buildInfo.version} · ${buildInfo.fingerprint.slice(0, 16)}…`;

  return {
    fields,
    fullSelfTestParts,
    canStartQuery: () => !running && !fullSelfTest.running,
    showAddressChecksPassed(checks: readonly string[]): void {
      summary.passed(checks.length);
      announceSelfTestPassed(document, "startup", checks);
      checksPassed = true;
      refreshSelfTest();
    },
    showAddressChecksFailed(cause: unknown): void {
      summary.failed([showFailure(cause)]);
    },
    isQueryRunning: () => running,
    setExternalRunning(value: boolean): void {
      running = value;
      document.body.classList.toggle("viewer-is-scanning", value);
      refreshSelfTest();
      cancel.disabled = !value;
      clear.disabled = value;
      coin.disabled = value;
      network.disabled = value;
      fields.setDisabled(value);
      for (const button of queryButtons) button.disabled = value;
    },
  };
}
