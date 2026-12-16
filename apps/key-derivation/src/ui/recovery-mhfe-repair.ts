// The Repair tab of the MHFE panel: repairs the words of a container phrase from its repair words
// (`mhfe repair`), and makes repair words for an existing container (`mhfe repair-words`). Both are
// quick: no Argon2 and no password. Without repair words, the words marked ? are searched for in
// this tab, as `mhfe repair` searches when its card is left empty (mhfe
// src/bin/mhfe/container_repair.rs and container_search.rs): what the person knows, then the
// password and settings only where the chosen search recovers candidates. The result is the
// container phrase found, never a seed phrase, with Use in Decrypt to restore it there. Decrypt,
// Check, Change password and Hidden wallets search the same way in their marked container's block:
// both host MissingWordsSearch, each with its own fields.
import { RenderedSecrets } from "./secrets.js";
import {
  containerHeading,
  factsList,
  fingerprintLine,
  foundContainer,
  repairCard,
  repairedContainer,
  whatWasRepaired,
} from "./recovery-mhfe-cards.js";
import { assertRunsHere, MemoryLevelField, MhfeCommandView } from "./recovery-mhfe-command.js";
import { RepairCommandSource } from "./recovery-mhfe-command-sources.js";
import type { MhfeDecodeTab } from "./recovery-mhfe-decode.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import type { MhfeRepair } from "@ckd/recovery-mhfe-wasm/repair/repair.js";
import { MhfeInputLifetime, MhfeInputText } from "@ckd/recovery-backup/mhfe-input-text.js";
import { InputRevision } from "./recovery-input-revision.js";
import { ContainerField, ContainerPassword, selectedRepairCount } from "./recovery-mhfe-fields.js";
import { MissingWordsSearch, type FoundContainer } from "./recovery-mhfe-missing-words.js";
import { describe, unreadableWords } from "./recovery-mhfe-status.js";
import {
  installSecretToggle,
  paragraph,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

/** The Decrypt tab's hand-over that the Repair tab uses. */
export type DecodeHandover = Pick<MhfeDecodeTab, "useContainer">;

export class MhfeRepairTab {
  readonly #context: RecoveryFeatureContext;
  readonly #engine: MhfeEngine;
  readonly #decode: DecodeHandover;
  readonly #written = required<HTMLTextAreaElement>("#mhfe-repair-container");
  readonly #card = required<HTMLTextAreaElement>("#mhfe-repair-card");
  readonly #repairResult = required<HTMLElement>("#mhfe-repair-container-result");
  readonly #wordsResult = required<HTMLElement>("#mhfe-repair-words-result");
  /** Which words cannot be read, above the search while it is open. */
  readonly #reading = required<HTMLElement>("#mhfe-repair-reading");
  readonly #container: ContainerField;
  readonly #inputs: InputRevision;
  /** Counts the retirements of the results: a hand-over belongs to the results of its count. */
  #generation = 0;
  readonly #inputLifetime = new MhfeInputLifetime();
  readonly #search: MissingWordsSearch;
  /** The password of a search that recovers candidates, with its check word review and PIM. */
  readonly #password: ContainerPassword;
  /** Whether the search for the words marked ? is open: Repair without repair words keeps it. */
  #searching = false;

  constructor(context: RecoveryFeatureContext, engine: MhfeEngine, decode: DecodeHandover) {
    this.#context = context;
    this.#engine = engine;
    this.#decode = decode;
    installSecretToggle("#toggle-mhfe-repair-container", "#mhfe-repair-container", {
      subject: "container phrase",
      short: true,
    });
    installSecretToggle("#toggle-mhfe-repair-card", "#mhfe-repair-card", {
      subject: "repair words",
      short: true,
    });
    this.#container = new ContainerField("mhfe-repair-words-container");
    this.#password = new ContainerPassword(engine, "repair", "MHFE password");
    this.#search = this.#searchWithOwnFields(context, engine);
    // The fields of the repair and of the repair words; the search's own questions are the
    // search's (MissingWordsSearch), whose answers change no result here.
    this.#inputs = new InputRevision(this.#written, () => this.#retire());
    for (const field of [this.#card, this.#container.textarea, "#mhfe-repair-words-count"])
      this.#inputs.watch(typeof field === "string" ? required<HTMLElement>(field) : field);
    this.#inputs.bindPageLifetime();
    const repairButton = required<HTMLButtonElement>("#mhfe-repair-container-run");
    repairButton.addEventListener("click", () => {
      // The search is open for these very words: a press again would only ask everything anew.
      if (this.#searching && this.#card.value.trim() === "") return;
      this.#runQuick(repairButton, this.#repairResult, (current) => this.#repairContainer(current));
    });
    const wordsButton = required<HTMLButtonElement>("#mhfe-repair-words-run");
    wordsButton.addEventListener("click", () =>
      this.#runQuick(wordsButton, this.#wordsResult, (current) => this.#makeRepairWords(current)),
    );
  }

  /**
   * The search for the words marked ?, with this tab's own password, PIM and memory level for a
   * search that recovers candidates (`#mhfe-repair-missing-work`), and their mhfe command. A level
   * the browser cannot run is refused before such a search, as Decrypt refuses it; a search with the
   * container's own wallet needs none of them.
   */
  #searchWithOwnFields(context: RecoveryFeatureContext, engine: MhfeEngine): MissingWordsSearch {
    const password = this.#password;
    const source = new RepairCommandSource(new MemoryLevelField("repair"), password.pim);
    new MhfeCommandView(context, engine, source, {
      prefix: "repair",
      panel: required<HTMLElement>("#mhfe-repair-panel"),
      // Search serves the container's own wallet too, which takes no level: the search that
      // recovers candidates refuses a level above the browser's instead.
      gated: [],
    });
    return new MissingWordsSearch(context, engine, "repair", required("#mhfe-repair-status"), {
      settings: async (run) => {
        assertRunsHere(source);
        return password.settings(run);
      },
      pim: (maxPim) => {
        assertRunsHere(source);
        return password.pim.settled(maxPim);
      },
      found: (found) => this.#showFound(found),
    });
  }

  /**
   * The fields changed, or the page is cleared or left: what they gave goes, the search and the
   * password it took too.
   */
  #retire(): void {
    this.#generation += 1;
    this.#inputLifetime.wipe();
    // Clearing the field sends no input, so the review that the password's edit would end is reset
    // with it: its answers are variants of the password.
    this.#password.password.clear();
    this.#password.review.reset();
    this.#closeSearch();
    // A found container phrase is owned private text: its owner empties it, even where a reference
    // outlives the page's copy (AUD-037-SEC003, the variant of the repair results).
    try {
      RenderedSecrets.clear(this.#repairResult);
    } finally {
      RenderedSecrets.clear(this.#wordsResult);
    }
  }

  #closeSearch(): void {
    this.#searching = false;
    this.#search.hide();
    this.#reading.hidden = true;
    this.#reading.textContent = "";
  }

  /**
   * A button that hands the container phrase to Decrypt while the fields are those it came from
   * (`current`), and the line that says Decrypt's refusal while a long operation runs; the field
   * there then stays as it is.
   */
  #handOver(
    container: string,
    current: () => boolean,
  ): { button: HTMLButtonElement; refused: HTMLElement } {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary compact";
    button.textContent = "Use in Decrypt";
    const refused = paragraph("", "warning-callout");
    refused.hidden = true;
    const generation = this.#generation;
    button.addEventListener("click", () => {
      try {
        // A button kept after its result was retired, put back in the page or not, hands nothing
        // over (AUD-037-SEC004, review R4-SEC-05).
        if (current() && generation === this.#generation && button.isConnected)
          this.#decode.useContainer(container);
        refused.hidden = true;
      } catch (cause) {
        refused.textContent = describe(cause, "Decrypt cannot take the container phrase now.");
        refused.hidden = false;
      }
    });
    return { button, refused };
  }

  /** A quick call disables only its own button while it runs; there is nothing to cancel. */
  #runQuick(
    button: HTMLButtonElement,
    result: HTMLElement,
    operation: (current: () => boolean) => Promise<void>,
  ): void {
    if (button.disabled) return;
    this.#inputLifetime.wipe();
    const current = this.#inputs.capture();
    button.disabled = true;
    RenderedSecrets.replace(result);
    operation(current)
      .catch((cause: unknown) => {
        if (!current()) return;
        RenderedSecrets.replace(
          result,
          paragraph(describe(cause, "The repair failed."), "warning-callout"),
        );
      })
      .finally(() => {
        button.disabled = false;
      });
  }

  async #repairContainer(current: () => boolean): Promise<void> {
    this.#closeSearch();
    const repair = await this.#engine.repair();
    if (!current()) return;
    if (this.#card.value.trim() === "" && (await this.#openSearch(repair, current))) return;
    const repaired = await this.#inputLifetime.hold(
      new MhfeInputText(this.#written.value),
      (container) =>
        this.#inputLifetime.hold(new MhfeInputText(this.#card.value), (card) =>
          container.use((text) =>
            card.use((repairWords) =>
              repair.repairContainer({ container: text, card: repairWords }),
            ),
          ),
        ),
    );
    if (!current()) return;
    if (repaired.unchanged) {
      this.#repairResult.append(paragraph(whatWasRepaired(repaired), "success-callout"));
      return;
    }
    const { said, output, actions, changes } = repairedContainer(repaired, this.#context);
    const useInDecode = this.#handOver(repaired.container, current);
    actions.append(useInDecode.button);
    this.#repairResult.append(
      containerHeading("Repaired container", repaired.container),
      said,
      output,
      actions,
      useInDecode.refused,
      changes,
      paragraph(fingerprintLine(repaired.containerFingerprint, "container"), "field-note"),
      paragraph(
        "Correct your written container phrase, then rehearse the recovery in Decrypt or Check with the words " +
          "typed from it. Damage beyond the repair words' bound, or a card from another container phrase, can " +
          "give a wrong container that passes the checksum: a repair does not confirm your wallet.",
        "warning-callout",
      ),
    );
  }

  /**
   * The repair words are left empty and the container phrase marks words as ?: the search for
   * them opens under a line that says which words cannot be read, as mhfe repair searches when
   * its card is left empty. True when it took over: the search, or a run that is no longer
   * current; false for words that mark none, which the repair then refuses without repair words.
   */
  async #openSearch(repair: MhfeRepair, current: () => boolean): Promise<boolean> {
    const reading = await this.#inputLifetime.hold(new MhfeInputText(this.#written.value), (text) =>
      text.use((container) => repair.inspectContainer({ container })),
    );
    if (!current()) return true;
    if (reading.reading !== "marked") return false;
    await this.#inputLifetime.hold(new MhfeInputText(this.#written.value), (text) =>
      text.use((container) => this.#search.show(container)),
    );
    if (!current()) {
      this.#closeSearch();
      return true;
    }
    this.#reading.textContent = unreadableWords(reading.unreadable).said;
    this.#reading.hidden = false;
    this.#searching = true;
    return true;
  }

  /**
   * The container phrase found, as mhfe repair shows it: the phrase with each word found, and no
   * seed phrase; Decrypt restores it. The search has closed itself; the tab's whole form returns,
   * and the password the search took is dropped.
   */
  #showFound(found: FoundContainer): void {
    this.#searching = false;
    this.#search.release();
    this.#password.password.clear();
    this.#reading.hidden = true;
    this.#reading.textContent = "";
    const { output, actions, places } = foundContainer(found, this.#context);
    // The search ran on the fields as they are now: any edit since would have dropped it.
    const useInDecode = this.#handOver(found.container, this.#inputs.capture());
    actions.append(useInDecode.button);
    RenderedSecrets.replace(
      this.#repairResult,
      containerHeading("Found container phrase", found.container),
      output,
      actions,
      useInDecode.refused,
      places,
      paragraph(fingerprintLine(found.containerFingerprint, "container"), "field-note"),
      paragraph(
        "Write the found words on your copy of the container phrase, then restore it in Decrypt, or rehearse " +
          "the recovery in Check, with the words typed from it.",
        "warning-callout",
      ),
    );
  }

  async #makeRepairWords(current: () => boolean): Promise<void> {
    const repair = await this.#engine.repair();
    const parameters = await repair.parameters();
    if (!current()) return;
    const count = selectedRepairCount("mhfe-repair-words-count", parameters, "required");
    const card = await this.#inputLifetime.hold(
      new MhfeInputText(this.#container.value),
      (container) => container.use((text) => repair.repairWords({ container: text, count })),
    );
    if (!current()) return;
    this.#wordsResult.append(
      repairCard(card.words, card.profile, this.#context),
      factsList([
        ["Repairs", `${card.repairsUnreadable} unreadable or ${card.repairsWrong} wrong words`],
        ["Keep", "the repair words on a card, apart from the container phrase"],
      ]),
      paragraph(
        "These words fit only this container. A new password or new settings give a new container, which " +
          "needs a new card. Make them from a container whose recovery you have rehearsed: words made from a " +
          "miscopied container repair a container phrase into the miscopied one.",
        "field-note",
      ),
    );
  }
}
