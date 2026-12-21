// What the Discovery Scanner page shows while a scan runs: each wallet's progress by stage, the bar
// of completed scans, and the findings found so far.
import type { RecoveryFinding, RecoveryProgress, RecoverySectionId } from "./types.js";

/** The most live findings drawn; later ones wait for the final result and export. */
const LIVE_FINDINGS_SHOWN = 200;

const progressSectionLabels: Record<RecoveryProgress["section"], string> = {
  prepare: "Preparing locally",
  core: "Dash Core · L1",
  legacyCore: "Legacy mobile Core",
  coinjoin: "Dash Mobile CoinJoin · DIP9",
  providerCollateral: "Masternode holdings",
  platform: "Platform addresses",
  identity: "Platform identities",
  shielded: "Orchard pool",
};

/** The state of one wallet's scan, as its progress row shows it. */
export type WalletProgressState = "queued" | "running" | "complete" | "failed";

/** One wallet's progress: its label, state and stage, and a message per section. */
export interface WalletProgressView {
  label: string;
  state: WalletProgressState;
  stage: string;
  message: string;
  sections: ReadonlyMap<RecoveryProgress["section"], string>;
}

/** The name the page gives a section of a scan. */
export function progressSectionLabel(section: RecoveryProgress["section"]): string {
  return progressSectionLabels[section];
}

/** The elements of the progress panel. */
export interface ProgressElements {
  readonly root: HTMLElement;
  readonly bar: HTMLElement;
  readonly text: HTMLElement;
}

/** Draws a row for each wallet's progress, and the bar and line of completed scans. */
export function renderWalletProgress(
  document: Document,
  { root, bar, text }: ProgressElements,
  walletProgress: ReadonlyMap<string, WalletProgressView>,
): void {
  root.replaceChildren();
  let completed = 0;
  for (const progress of walletProgress.values()) {
    const row = document.createElement("div");
    row.className = `wallet-progress-row ${progress.state}`;
    const label = document.createElement("strong");
    label.textContent = progress.label;
    const detail = document.createElement("span");
    detail.textContent =
      progress.sections.size === 0
        ? `${progress.stage} · ${progress.message}`
        : [...progress.sections.entries()]
            .map(([section, message]) => `${progressSectionLabels[section]}: ${message}`)
            .join(" · ");
    const state = document.createElement("i");
    state.textContent = progress.state;
    row.append(label, detail, state);
    root.append(row);
    if (progress.state === "complete" || progress.state === "failed") completed += 1;
  }
  const total = walletProgress.size;
  bar.style.width = total === 0 ? "0%" : `${(completed / total) * 100}%`;
  text.textContent =
    total === 0
      ? "Preparing…"
      : `Completed ${completed} of ${total} scan${total === 1 ? "" : "s"} · every active stage is shown below.`;
}

/** Where live findings go, and how a finding's card is drawn. */
export interface LiveFindingTarget {
  readonly resultsSection: HTMLElement;
  readonly resultList: HTMLElement;
  readonly findingCard: (finding: RecoveryFinding, live: boolean) => HTMLElement;
}

/**
 * Adds a finding of `inputId`'s `section` to the live list, the `findingCount`th of the scan; past
 * the limit, one note says that later findings wait for the final result.
 */
export function renderLiveFinding(
  document: Document,
  { resultsSection, resultList, findingCard }: LiveFindingTarget,
  inputId: string,
  section: RecoverySectionId,
  finding: RecoveryFinding,
  findingCount: number,
): void {
  resultsSection.hidden = false;
  let live = resultList.querySelector<HTMLElement>("#live-recovery-findings");
  if (live === null) {
    live = document.createElement("section");
    live.id = "live-recovery-findings";
    live.className = "live-findings";
    const label = document.createElement("p");
    label.textContent =
      "Found while scanning · final proof/state summary will replace this live list";
    live.append(label);
    resultList.prepend(live);
  }
  if (findingCount <= LIVE_FINDINGS_SHOWN) {
    live.append(
      findingCard({ ...finding, subtitle: `${inputId} · ${section} · ${finding.subtitle}` }, true),
    );
  } else if (findingCount === LIVE_FINDINGS_SHOWN + 1) {
    const note = document.createElement("p");
    note.textContent =
      "More than 200 live findings: further rows are retained for the final result and export without expanding the live DOM.";
    live.append(note);
  }
}
