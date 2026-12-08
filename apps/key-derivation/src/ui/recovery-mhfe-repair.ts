// The Repair tab of the MHFE panel: repairs the words of a container phrase from its repair words
// (`mhfe repair`), and makes repair words for an existing container (`mhfe repair-words`). Both are
// quick: no Argon2 and no password. Without repair words, words marked ? are searched for as `mhfe
// repair` offers when its card is left empty: by Decode's search (MarkedContainer), whose slow
// kinds need the password and settings that Decode has.
import {
  containerHeading,
  factsList,
  fingerprintLine,
  repairCard,
  repairedContainer,
  whatWasRepaired,
} from "./recovery-mhfe-cards.js";
import type { MhfeDecodeTab } from "./recovery-mhfe-decode.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import type { MhfeRepair } from "@ckd/recovery-mhfe-wasm/repair/repair.js";
import { MhfeInputLifetime, MhfeInputText } from "@ckd/recovery-backup/mhfe-input-text.js";
import { InputRevision } from "./recovery-input-revision.js";
import { ContainerField, selectedRepairCount } from "./recovery-mhfe-fields.js";
import { describe, unreadableWords } from "./recovery-mhfe-status.js";
import {
  installSecretToggle,
  paragraph,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

/** The Decode tab's hand-overs that the Repair tab uses. */
export type DecodeHandover = Pick<MhfeDecodeTab, "useContainer" | "searchMissingWords">;

export class MhfeRepairTab {
  readonly #context: RecoveryFeatureContext;
  readonly #engine: MhfeEngine;
  readonly #decode: DecodeHandover;
  readonly #written = required<HTMLTextAreaElement>("#mhfe-repair-container");
  readonly #card = required<HTMLTextAreaElement>("#mhfe-repair-card");
  readonly #repairResult = required<HTMLElement>("#mhfe-repair-container-result");
  readonly #wordsResult = required<HTMLElement>("#mhfe-repair-words-result");
  readonly #container: ContainerField;
  readonly #inputs: InputRevision;
  readonly #inputLifetime = new MhfeInputLifetime();
  /** The offer's Search in Decode: closed while a long operation runs, as every heavy button is. */
  #search: HTMLButtonElement | undefined;

  constructor(context: RecoveryFeatureContext, engine: MhfeEngine, decode: DecodeHandover) {
    this.#context = context;
    this.#engine = engine;
    this.#decode = decode;
    installSecretToggle(
      "#toggle-mhfe-repair-container",
      "#mhfe-repair-container",
      "Show",
      "Hide",
      "container phrase",
    );
    installSecretToggle(
      "#toggle-mhfe-repair-card",
      "#mhfe-repair-card",
      "Show",
      "Hide",
      "repair words",
    );
    this.#container = new ContainerField("mhfe-repair-words-container", this.#wordsResult);
    this.#inputs = new InputRevision(required<HTMLElement>("#mhfe-repair-panel"), () => {
      this.#inputLifetime.wipe();
      this.#repairResult.replaceChildren();
      this.#wordsResult.replaceChildren();
    });
    this.#inputs.bindPageLifetime();
    const repairButton = required<HTMLButtonElement>("#mhfe-repair-container-run");
    repairButton.addEventListener("click", () =>
      this.#runQuick(repairButton, this.#repairResult, (current) => this.#repairContainer(current)),
    );
    const wordsButton = required<HTMLButtonElement>("#mhfe-repair-words-run");
    wordsButton.addEventListener("click", () =>
      this.#runQuick(wordsButton, this.#wordsResult, (current) => this.#makeRepairWords(current)),
    );
    context.jobs.onChange(() => this.#gateSearch());
  }

  #gateSearch(): void {
    if (this.#search !== undefined) this.#search.disabled = !this.#context.jobs.acceptsHeavyJob;
  }

  /**
   * A button that hands the container phrase to Decode, and the line that says Decode's refusal
   * while a long operation runs; the field there then stays as it is.
   */
  #handOver(
    text: string,
    className: string,
    action: () => void,
  ): { button: HTMLButtonElement; refused: HTMLElement } {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    const refused = paragraph("", "warning-callout");
    refused.hidden = true;
    button.addEventListener("click", () => {
      try {
        action();
        refused.hidden = true;
      } catch (cause) {
        refused.textContent = describe(cause, "Decode cannot take the container phrase now.");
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
    result.replaceChildren();
    operation(current)
      .catch((cause: unknown) => {
        if (!current()) return;
        result.replaceChildren(paragraph(describe(cause, "The repair failed."), "warning-callout"));
      })
      .finally(() => {
        button.disabled = false;
      });
  }

  async #repairContainer(current: () => boolean): Promise<void> {
    const repair = await this.#engine.repair();
    if (!current()) return;
    if (this.#card.value.trim() === "" && (await this.#offerSearch(repair, current))) return;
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
    const useInDecode = this.#handOver("Use in Decode", "secondary compact", () => {
      if (current()) this.#decode.useContainer(repaired.container);
    });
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
        "Correct your written container phrase, then rehearse the recovery in Decode or Check with the words " +
          "typed from it. Damage beyond the repair words' bound, or a card from another container phrase, can " +
          "give a wrong container that passes the checksum: a repair does not confirm your wallet.",
        "warning-callout",
      ),
    );
  }

  /**
   * The repair words are left empty and the container phrase marks words as ?: offers the search
   * for them in Decode instead of a refusal. True when it took over: the offer, or a run that is no
   * longer current.
   */
  async #offerSearch(repair: MhfeRepair, current: () => boolean): Promise<boolean> {
    const reading = await this.#inputLifetime.hold(new MhfeInputText(this.#written.value), (text) =>
      text.use((container) => repair.inspectContainer({ container })),
    );
    if (!current()) return true;
    if (reading.reading !== "marked") return false;
    const { said, them } = unreadableWords(reading.unreadable);
    const { button, refused } = this.#handOver("Search in Decode", "primary", () => {
      if (current()) this.#decode.searchMissingWords(this.#written.value);
    });
    // A heavy job: the gate's mark, and the gate's state followed while the offer is shown.
    button.dataset.heavyJob = "";
    this.#search = button;
    this.#gateSearch();
    const actions = document.createElement("div");
    actions.className = "actions";
    actions.append(button);
    this.#repairResult.append(
      paragraph(
        `${said} No repair words are typed: without them, MHFE can search for ${them} in Decode, ` +
          "which asks what you know of the wallet and takes your password and settings where a " +
          "search needs them.",
        "warning-callout",
      ),
      actions,
      refused,
    );
    return true;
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
