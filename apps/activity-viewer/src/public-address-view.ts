import { ClearButtons } from "@ckd/ui/clear-buttons.js";
import { ReleasePassport } from "@ckd/ui/release-passport.js";
import { requireQueryElement } from "@ckd/ui/dom.js";
import { installArrowKeys, markRadio } from "@ckd/ui/tabs.js";
import type { BUILD_INFO } from "@ckd/build-info";
import { createDiagnostics } from "./diagnostics-panel.js";
import type { ExternalActivityHostView } from "./external-activity.js";
import { DomQueryFields } from "./query-fields.js";
import { ResultPanel } from "./result-panel.js";
import {
  PassportSelfTest,
  SELF_TEST_TEXT,
  SelfTestFailureLine,
  announceSelfTestPassed,
} from "@ckd/ui/passport-self-test.js";
import { FullSelfTestControl, FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";

function required<T extends HTMLElement>(document: Document, selector: string): T {
  return requireQueryElement<T>(document, selector, "Activity Viewer template");
}

/** Minimal host UI for public-address builds without Dash: Bitcoin and the EVM networks. */
export function createPublicAddressActivityView(
  document: Document,
  buildInfo: typeof BUILD_INFO,
): ExternalActivityHostView {
  const scan = required<HTMLButtonElement>(document, "#scan-button");
  const cancel = required<HTMLButtonElement>(document, "#cancel-button");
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
    badge.textContent = SELF_TEST_TEXT.badgeFailed;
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
      for (const candidate of queryButtons) markRadio(candidate, candidate === button);
    });
  }
  installArrowKeys(queryButtons);
  // Clear all; the external lookups register what it wipes (installExternalActivity).
  ClearButtons.install(document, { clearAll: "#clear-viewer" });

  new ReleasePassport(document, "viewer-").populate(buildInfo);
  const diagnostics = createDiagnostics(document);
  const results = new ResultPanel(document, diagnostics.reset);

  return {
    fields,
    fullSelfTestParts,
    clearResults: () => results.clear(),
    lookupDiagnostics: diagnostics.lookups,
    // Without Dash the external lookups are the page's only Clear: nothing to hand over.
    handOverClear: () => undefined,
    canStartQuery: () => !running && !fullSelfTest.running,
    showAddressChecksPassed(checks: readonly string[]): void {
      badge.className = "self-test-badge passed";
      badge.textContent = SELF_TEST_TEXT.badgePassed;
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
      coin.disabled = value;
      network.disabled = value;
      fields.setDisabled(value);
      for (const button of queryButtons) button.disabled = value;
    },
  };
}
