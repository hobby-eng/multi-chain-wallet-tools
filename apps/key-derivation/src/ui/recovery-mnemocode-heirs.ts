// "Instructions for heirs" in Encode's pipeline: MnemoCode's sheet that tells heirs how to restore
// the backup, through this page. The words and the layout are MnemoCode's and the route through
// the page is recovery-mnemocode-heir-route.ts'; the facts of the backup come from the pipeline's
// choices by themselves (MnemoCodeBackupPlan): one encoded copy, Shamir shares, a cross-stitch
// pattern or its share patterns, the Seedshift, the dates' count and the phrase's length. The sheet
// holds no secret, and it is an extra of the Encode button, saved apart from the shares.
import { BUILD_INFO } from "@ckd/build-info";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { shareFormatHasCards } from "@ckd/recovery-backup/mnemocode-cards.js";
import { MnemoCodeHeirSheets, type HeirSheetSize } from "@ckd/recovery-backup/mnemocode-heirs.js";
import { mnemoCodeDatesFor } from "@ckd/recovery-backup/mnemocode.js";
import { Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import type { MnemoCodeBackupPlan } from "./recovery-mnemocode-backup-plan.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import { deriverHeirRoute } from "./recovery-mnemocode-heir-route.js";
import { readBackupPlan } from "./recovery-mnemocode-pipeline.js";
import { mnemoCodeSelfTest } from "./recovery-mnemocode-self-test.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

class MnemoCodeHeirsSection {
  readonly #context: RecoveryFeatureContext;
  readonly #sheets = new MnemoCodeHeirSheets(deriverHeirRoute(BUILD_INFO));
  readonly #wanted = required<HTMLInputElement>("#mnemocode-heirs");
  readonly #fields = required<HTMLElement>("#mnemocode-heirs-fields");
  readonly #size = required<HTMLSelectElement>("#mnemocode-heirs-size");
  /** What the sheet will say the backup is, as the choices above make it. */
  readonly #line = required<HTMLElement>("#mnemocode-heirs-line");

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    const panel = required<HTMLElement>("#mnemocode-create-panel");
    for (const type of ["input", "change"]) panel.addEventListener(type, () => this.#show());
    document.addEventListener("recovery-source-change", () => this.#show());
    this.#show();
    backupSteps.register({
      name: "heirs",
      role: "extra",
      applies: () => this.#wanted.checked,
      summary: () => "+ heirs sheet",
      run: (plan, files) => this.#render(plan, files),
      // The sheet holds no secret, and its file goes with the backup's files.
      forget: () => undefined,
    });
  }

  /** Shows the size and the live line while the sheet is wanted. */
  #show(): void {
    this.#fields.hidden = !this.#wanted.checked;
    if (this.#fields.hidden) return;
    try {
      this.#line.textContent = readBackupPlan(this.#context).heirsLine;
    } catch (cause) {
      this.#line.textContent = cause instanceof Error ? cause.message : "";
    }
  }

  /** The dates' count, never the dates: the sheet says how many there are. */
  #dates(plan: MnemoCodeBackupPlan): number {
    const typed = mnemoCodeDatesFor(
      plan.mode,
      required<HTMLTextAreaElement>("#mnemocode-encode-dates").value,
    );
    return typed === undefined
      ? 0
      : typed
          .trim()
          .split(/[\s,;]+/u)
          .filter(Boolean).length;
  }

  /**
   * The codes of one share on its cards, before the decoys, from the split just made where its
   * form prints as cards; none for any other backup.
   */
  #shareCardCodes(plan: MnemoCodeBackupPlan): number | undefined {
    const form = plan.shareForm;
    if (plan.embroidery || form === undefined || !shareFormatHasCards(form)) return undefined;
    const held = latestShares.shares;
    const record = held?.records[0];
    if (
      held?.origin !== "split" ||
      record === undefined ||
      held.masked !== Masking.of(plan.mode).masked
    )
      throw new Error("The split of this backup is not there to name its own codes.");
    return mnemocode().ownShareCards(record, form);
  }

  async #render(plan: MnemoCodeBackupPlan, files: BackupFiles): Promise<boolean> {
    const jobs = this.#context.jobs;
    if (!jobs.ready || jobs.runningJob !== null) return false;
    return jobs.runHeavy("MnemoCode instructions for heirs", () => {
      const facts = plan.heirFacts(this.#dates(plan), this.#shareCardCodes(plan));
      const sheet = this.#sheets.render(facts, this.#size.value as HeirSheetSize);
      try {
        files.add(sheet.fileName, "instructions for heirs (PDF)", "application/pdf", sheet.bytes);
      } finally {
        sheet.bytes.fill(0);
      }
      return Promise.resolve(true);
    });
  }
}

export const recoveryFeature: RecoveryFeature = {
  install: (context) => {
    new MnemoCodeHeirsSection(context);
    // The sheet's known answers are the cards part's, which joins MnemoCode's self-test.
    mnemoCodeSelfTest.addCards();
  },
};
