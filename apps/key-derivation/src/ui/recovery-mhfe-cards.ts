import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { RenderedSecrets } from "./secrets.js";
// Result cards of the MHFE panel: a new container with its state, what to keep and its repair card;
// a repaired container phrase with every change; a recovered or new phrase with its fingerprint;
// and the lines that say what a fingerprint is of.
import { MhfeError, type MhfeSealed } from "@ckd/recovery-mhfe-wasm/core/client.js";
import type { MhfeRepaired } from "@ckd/recovery-mhfe-wasm/repair/repair.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { ContainerSourceMenu } from "./recovery-mhfe-container-source.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import type { FoundContainer } from "./recovery-mhfe-missing-words.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import { keepLine, listed, sealedNotes } from "./recovery-mhfe-status.js";
import {
  paragraph,
  renderRecoveredMnemonic,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

/** What a master key fingerprint is of; the page shows each kind openly, with this note. */
export type FingerprintOf = "container" | "withoutPassphrase" | "withPassphrase" | "noPassphrase";

/** The two host permissions used by a secret result card. */
type SecretAccess = Pick<RecoveryFeatureContext, "jobs" | "writeClipboard">;

/** What the card of a new container uses besides: the owner of linked phrases. */
type ContainerAccess = SecretAccess &
  Pick<RecoveryFeatureContext, "useRecoverySource" | "recoverySourceRetired">;

const FINGERPRINT_NOTES: Record<FingerprintOf, string> = {
  container: "of the container itself, not your wallet",
  withoutPassphrase: "if the wallet has no BIP39 passphrase",
  withPassphrase: "with your BIP39 passphrase",
  noPassphrase: "no BIP39 passphrase",
};

export function fingerprintLine(fingerprint: string, of: FingerprintOf): string {
  return `Master key fingerprint ${fingerprint} (${FINGERPRINT_NOTES[of]}). It does not reveal the phrase.`;
}

/** A list of labelled facts, the page form of the command-line tool's summary lines. */
export function factsList(facts: readonly (readonly [string, string])[]): HTMLDListElement {
  const list = document.createElement("dl");
  list.className = "result-facts";
  for (const [label, value] of facts) {
    const term = document.createElement("dt");
    term.textContent = label;
    const detail = document.createElement("dd");
    detail.textContent = value;
    list.append(term, detail);
  }
  return list;
}

/**
 * Holds back the copies of a secret that may not leave the page yet: Copy, a copy from its field
 * and "Use in Recover & Back Up", for a new container until its check has passed, as mhfe hands
 * only a checked container to a file or another program. Show stays, so that writing the
 * container down can overlap the check. Released once, never held again.
 */
export class CopyHold {
  #held = true;
  readonly #listeners: (() => void)[] = [];

  get held(): boolean {
    return this.#held;
  }

  /** Everything held becomes available. */
  release(): void {
    if (!this.#held) return;
    this.#held = false;
    for (const listener of this.#listeners.splice(0)) listener();
  }

  onRelease(listener: () => void): void {
    if (this.#held) this.#listeners.push(listener);
    else listener();
  }
}

/**
 * Show and Copy (only while shown; left out when `copyEnabled` is false) for a secret shown in
 * `concealed`, which carries the "concealed" class until Show. `copied` is the text Copy gives; a
 * `hold` keeps Copy closed until it is released. A copy or cut from the field itself, by the
 * keyboard or a menu, follows the same rule as Copy. MHFE's secrets offer no QR code.
 */
function secretActions(
  concealed: HTMLElement,
  copied: string,
  labels: { subject: string },
  access: SecretAccess,
  copyEnabled = true,
  hold?: CopyHold,
): HTMLElement {
  const reveal = document.createElement("button");
  reveal.type = "button";
  reveal.className = "secret-toggle";
  SecretToggle.present(reveal, false, { subject: labels.subject });
  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "secret-action compact";
  copyButton.textContent = "Copy";
  copyButton.setAttribute("aria-label", `Copy ${labels.subject}`);
  copyButton.disabled = true;
  const permitted = access.jobs.captureReadiness();
  // Only while the shown text still has its owner: Copy and Show kept from a retired card, put back
  // in the page or not, act on nothing (review R4-SEC-05).
  const current = (): boolean =>
    permitted() && concealed.isConnected && RenderedSecrets.holds(concealed);
  const revealed = (): boolean => current() && !concealed.classList.contains("concealed");
  const released = (): boolean => hold?.held !== true;
  const show = (visible: boolean): void => {
    // Owned text: while concealed the page holds none of it (AUD-035-SEC001).
    RenderedSecrets.present(concealed, visible);
    SecretToggle.present(reveal, visible, { subject: labels.subject });
    copyButton.disabled = !visible || !released();
  };
  reveal.addEventListener("click", () => {
    if (current()) show(!revealed());
  });
  RecoverySecretLifecycle.register(reveal, () => show(false));
  copyButton.addEventListener("click", () => {
    if (revealed() && released())
      void CopyFeedback.attempt(copyButton, access.writeClipboard(copied));
  });
  for (const type of ["copy", "cut"])
    concealed.addEventListener(type, (event) => {
      if (!revealed() || !released()) event.preventDefault();
    });
  const actions = document.createElement("div");
  actions.className = "share-secret-actions";
  actions.append(reveal);
  if (copyEnabled) actions.append(copyButton);
  hold?.onRelease(() => {
    copyButton.disabled = !revealed();
  });
  return actions;
}

/**
 * Concealed with `output`: shown and hidden with it by the first button of `actions`, its Show.
 * For what shows words of a secret beside it, such as the words a repair changed.
 */
export function concealedWith(
  element: HTMLElement,
  output: HTMLElement,
  actions: HTMLElement,
): void {
  element.classList.add("concealed");
  const reveal = actions.querySelector("button");
  const synchronize = (): void => {
    RenderedSecrets.present(element, !output.classList.contains("concealed"));
  };
  reveal?.addEventListener("click", synchronize);
  if (reveal !== null) RecoverySecretLifecycle.onConceal(reveal, synchronize);
}

/**
 * A secret in a concealed field with Show and optional Copy; Copy waits for `hold` when one is
 * given. Access ends when the host gate closes or the field leaves the page.
 */
export function concealedValue(
  value: string,
  labels: { subject: string },
  access: SecretAccess,
  copyEnabled = true,
  hold?: CopyHold,
): { output: HTMLTextAreaElement; actions: HTMLElement } {
  const output = document.createElement("textarea");
  output.rows = 4;
  output.readOnly = true;
  output.className = "concealed share-secret";
  new RenderedSecrets(output, value, false);
  return { output, actions: secretActions(output, value, labels, access, copyEnabled, hold) };
}

/** The words of a container phrase, which the package always writes out one space apart. */
function wordCount(container: string): number {
  return container.split(" ").length;
}

/**
 * A container phrase in its concealed field, with Show and Copy; Copy waits for `hold` when one is
 * given. No plain-text QR code of its words: a new container goes to another backup through "Use in
 * Recover & Back Up" on its card (ContainerSourceMenu).
 */
export function concealedContainer(
  container: string,
  access: SecretAccess,
  hold?: CopyHold,
): { output: HTMLTextAreaElement; actions: HTMLElement } {
  return concealedValue(container, { subject: "container" }, access, true, hold);
}

/**
 * The card of a new container. It appears as soon as the first 12 rounds are done, so that writing
 * the container down overlaps the check, and its state line says clearly that it is not verified
 * until the check ends. Repair words and what to keep follow only once the check has passed, and so
 * do the ways the container leaves the card: Copy, a copy from its field and "Use in Recover &
 * Back Up". A wrong or unfinished container leaves the page by none of them.
 */
export class ContainerCard {
  readonly #card: HTMLElement;
  readonly #state: HTMLElement;
  readonly #access: SecretAccess;
  /** Copy, the field's copy and the menu of the container, held until its check has passed. */
  readonly #hold = new CopyHold();
  /** "Use in Recover & Back Up", in a host that links phrases between its panels. */
  readonly #source: ContainerSourceMenu | undefined;

  constructor(
    target: HTMLElement,
    result: { container: string; containerFingerprint: string },
    access: ContainerAccess,
    title = "Encrypted MHFE container",
  ) {
    this.#access = access;
    this.#card = document.createElement("article");
    const heading = document.createElement("strong");
    heading.textContent = `${title}, ${wordCount(result.container)} words`;
    this.#state = document.createElement("div");
    // One line while the check runs; why it runs, and what unlocks after it, is behind its "?".
    this.#state.className = "note-with-help";
    const host = access.useRecoverySource;
    const link = host !== undefined && ContainerSourceMenu.offered() ? host : undefined;
    this.#state.replaceChildren(
      paragraph(
        link === undefined
          ? "Checking the container… Copy unlocks once it is verified."
          : "Checking the container… Copy and “Use in Recover & Back Up” unlock once it is verified.",
        "field-note warning",
      ),
      helpMark("#mhfe-unverified-help-template"),
    );
    const { output, actions } = concealedContainer(result.container, access, this.#hold);
    if (link !== undefined) {
      this.#source = new ContainerSourceMenu(result.container, this.#hold, access, link);
      actions.append(this.#source.element);
    }
    // A container is itself a BIP39 phrase; its fingerprint lets Decrypt catch a miscopied word
    // before the long recovery starts.
    const fingerprint = paragraph(
      `${fingerprintLine(result.containerFingerprint, "container")} Note it with the container: Decrypt ` +
        "shows the fingerprint of the words you type before the recovery starts, so a miscopied word is " +
        "caught at once.",
      "field-note",
    );
    this.#card.append(heading, this.#state, output, actions, fingerprint);
    RenderedSecrets.replace(target, this.#card);
  }

  /**
   * The check passed: what to keep, the repair card, and what comes next. `oldBackup` says what the
   * old container still does after a change of password; `sameLength` whether the container is as
   * long as its phrase.
   */
  seal(sealed: MhfeSealed, texts: SealTexts, sameLength: boolean): void {
    this.#show("success-callout", texts.verified);
    this.#hold.release();
    this.#card.append(
      factsList([
        ["Format", sealed.suiteId],
        ["Keep", keepLine(sealed.keep)],
        // How a password made by MHFE was made, never its words.
        ...(texts.password === undefined ? [] : [["Password", texts.password] as const]),
        ...(texts.oldBackup === undefined ? [] : [["Old backup", texts.oldBackup] as const]),
        ...(texts.recovered === undefined ? [] : [["Recovered phrase", texts.recovered] as const]),
        ["Next", texts.next],
      ]),
      ...sealedNotes(sealed, sameLength).map((note) => paragraph(note, "field-note")),
    );
    if (sealed.repairWords !== null && sealed.repairProfile !== null)
      this.#card.append(repairCard(sealed.repairWords, sealed.repairProfile, this.#access));
  }

  /** The card leaves the page: no panel keeps the container. */
  retire(): void {
    this.#source?.retire();
  }

  /** The check found that the container does not turn back into the phrase. */
  markWrong(): void {
    this.#source?.retire();
    this.#show(
      "warning-callout",
      "This container is WRONG: it did not turn back into your phrase. Do not use it; cross it out if you " +
        "wrote it down, and encrypt again.",
    );
  }

  /** The check stopped before it ended, by Cancel or an error. */
  markUnfinished(): void {
    this.#source?.retire();
    this.#show(
      "warning-callout",
      "The check did not finish: this container is NOT verified. Do not rely on it; encrypt again.",
    );
  }

  #show(className: string, text: string): void {
    this.#state.className = className;
    this.#state.textContent = text;
  }
}

/**
 * Repair words as a card is written: a grid of "i/k word" cells, concealed until shown. Copy gives
 * the written form on one line, which the Repair tab reads back; the words are written on a card by
 * hand, so they offer no QR code.
 */
export function repairCard(words: string, profile: string, access: SecretAccess): HTMLElement {
  const list = words.split(" ");
  const cells = list.map((word, index) => `${index + 1}/${list.length} ${word}`);
  const written = `${profile} ${cells.join(" ")}`;
  const card = document.createElement("section");
  card.className = "mhfe-repair-card";
  const heading = document.createElement("strong");
  heading.textContent = `Repair card ${profile}`;
  const grid = document.createElement("div");
  grid.className = "mhfe-repair-grid concealed share-secret";
  for (const cell of cells) {
    const element = document.createElement("span");
    new RenderedSecrets(element, cell, false);
    grid.append(element);
  }
  const actions = secretActions(grid, written, { subject: "repair words" }, access);
  card.append(
    heading,
    grid,
    actions,
    paragraph(
      "Write it on a card as shown, and keep the card apart from the container phrase.",
      "field-note",
    ),
  );
  return card;
}

/** What the card of a sealed container says, besides what the package's result gives. */
export interface SealTexts {
  readonly verified: string;
  readonly next: string;
  readonly oldBackup?: string;
  /** What a password change says of the phrase it recovered, such as its wallet check. */
  readonly recovered?: string;
  /** How a password made by MHFE was made, never its words. */
  readonly password?: string;
}

/**
 * The result of an operation that makes a container (Encrypt, Change password): its
 * card appears with the unverified container (the package's onUnverified), is sealed once the
 * check passed, and is marked wrong or unfinished when the operation fails.
 */
export class NewContainerResult {
  readonly #target: HTMLElement;
  readonly #engine: MhfeEngine;
  readonly #access: ContainerAccess;
  readonly #title: string | undefined;
  #card: ContainerCard | undefined;

  constructor(target: HTMLElement, engine: MhfeEngine, access: ContainerAccess, title?: string) {
    this.#target = target;
    this.#engine = engine;
    this.#access = access;
    this.#title = title;
  }

  /** Removes the card of an earlier operation, which no panel keeps linked. */
  reset(): void {
    this.#card?.retire();
    this.#card = undefined;
    RenderedSecrets.replace(this.#target);
  }

  /** The package's onUnverified: the container is shown before its check ends. */
  readonly unverified = (result: { container: string; containerFingerprint: string }): void => {
    this.#card = this.#cardFor(result);
  };

  /** The check passed: the card says what to keep and what comes next. */
  async seal(sealed: MhfeSealed, texts: SealTexts, run: MhfeRun): Promise<void> {
    const { sameLengthSuiteId } = await run.step(() => this.#engine.coreParameters());
    this.#card ??= this.#cardFor(sealed);
    this.#card.seal(sealed, texts, sealed.suiteId === sameLengthSuiteId);
  }

  /** The operation failed: a container shown before its check is wrong or not verified. */
  failed(cause: unknown): void {
    if (cause instanceof MhfeError && cause.code === "VERIFICATION_FAILED") this.#card?.markWrong();
    else this.#card?.markUnfinished();
  }

  /** A new card in place of any earlier one, which is retired first. */
  #cardFor(result: { container: string; containerFingerprint: string }): ContainerCard {
    this.#card?.retire();
    return new ContainerCard(this.#target, result, this.#access, this.#title);
  }
}

/** "word 3" or "words 3, 5 and 17" of `where`, as the command-line tool names repaired words. */
function repairedWords(positions: readonly number[], where: string): string {
  return `${positions.length === 1 ? "word" : "words"} ${listed(positions)} of ${where}`;
}

/** What was repaired, as the command-line tool's `what_was_repaired` says it. */
export function whatWasRepaired(repaired: MhfeRepaired): string {
  if (repaired.unchanged)
    return "The container phrase and its repair words agree: nothing to repair.";
  const parts: string[] = [];
  if (repaired.containerWords.length > 0)
    parts.push(repairedWords(repaired.containerWords, "the container phrase"));
  if (repaired.cardWords.length > 0) parts.push(repairedWords(repaired.cardWords, "the card"));
  return `Repaired ${parts.join(" and ")}.`;
}

/**
 * A repaired container phrase as the Repair tab and a marked container show it: what was
 * repaired, the container concealed with Show and Copy, and every repaired word with what was
 * read there, container phrase first, concealed with the container: a repair is never silent.
 */
export function repairedContainer(
  repaired: MhfeRepaired,
  access: SecretAccess,
): { said: HTMLElement; output: HTMLTextAreaElement; actions: HTMLElement; changes: HTMLElement } {
  const { output, actions } = concealedContainer(repaired.container, access);
  const changes = document.createElement("ul");
  changes.className = "mhfe-changes";
  for (const change of repaired.changes) {
    const item = document.createElement("li");
    const where = change.onCard ? "Card" : "Container phrase";
    new RenderedSecrets(
      item,
      `${where} word ${change.position} · ${change.read ?? "unreadable"} → ${change.word}`,
      false,
    );
    changes.append(item);
  }
  concealedWith(changes, output, actions);
  return {
    said: paragraph(whatWasRepaired(repaired), "success-callout"),
    output,
    actions,
    changes,
  };
}

/**
 * A container phrase that a search for missing words found, as a marked container and the Repair
 * tab show it: the container concealed with Show and Copy, and each word found with how it was
 * told, concealed with it, as mhfe shows them on its private screen: the words found are words of
 * the container, never shown in a summary.
 */
export function foundContainer(
  found: Pick<FoundContainer, "container" | "words" | "how">,
  access: SecretAccess,
): { output: HTMLTextAreaElement; actions: HTMLElement; places: HTMLElement } {
  const { output, actions } = concealedContainer(found.container, access);
  const places = RenderedSecrets.paragraph(
    `Found ${found.words.map(({ position, word }) => `word ${position}: ${word}`).join(", ")}, ${found.how}.`,
    "success-callout",
  );
  concealedWith(places, output, actions);
  return { output, actions, places };
}

/** The heading of a container phrase shown as a result: "Repaired container phrase, 24 words". */
export function containerHeading(title: string, container: string): HTMLHeadingElement {
  const heading = document.createElement("h3");
  heading.textContent = `${title}, ${wordCount(container)} words`;
  return heading;
}

/** A recovered or new phrase with its fingerprint line above it. */
export function renderPhrase(
  target: HTMLElement,
  phrase: string,
  fingerprint: string,
  of: FingerprintOf,
  context: RecoveryFeatureContext,
  options: { passphrase?: string; copy?: boolean } = {},
): void {
  target.append(paragraph(fingerprintLine(fingerprint, of), "field-note mhfe-fingerprint"));
  renderRecoveredMnemonic(
    target,
    phrase,
    options.copy === false ? undefined : context.writeClipboard,
    (value) => context.useMnemonicInDeriver(value, options.passphrase),
    context.mnemonicToSeed,
    options.passphrase ?? "",
  );
}

/** A copy of the "?" in `template`, which the build gives its More link. */
function helpMark(template: string): Node {
  return required<HTMLTemplateElement>(template).content.cloneNode(true);
}
