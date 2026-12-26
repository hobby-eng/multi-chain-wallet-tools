// "Use in Recover & Back Up" on the card of a new MHFE container, the one of Encrypt and the one of
// Change password. It sends the container phrase to another backup method of the page, such as
// MnemoCode, as a linked phrase: the same revocable in-memory reference that links the phrase of
// Generate & Derive or a BIP85 child (recovery-linked-sources.ts), never the clipboard.
// The menu opens once the container is verified, together with Copy, and works while the container
// is concealed, as the BIP85 child's menu does. When the card is retired, every link to the
// container ends. The build leaves a destination out of the page's template with its panel.
import { containerSourceTarget } from "@ckd/recovery/recovery-source.js";
import type { RecoverySourceReference, RecoverySourceTarget } from "./recovery-source-link.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** The page's menu, which the card copies (index.html). */
const TEMPLATE = "#mhfe-container-source-menu-template";

/** How the card of a linked phrase names a container and says where it comes from. */
const LABEL = "MHFE container phrase";
const ORIGIN =
  "Sent from MHFE: the encrypted container's words, not your wallet's phrase. A backup of them " +
  "opens the wallet only with the MHFE password.";

/** The part of the card's CopyHold the menu waits for. */
interface Release {
  readonly held: boolean;
  onRelease(listener: () => void): void;
}

/** What the menu uses of the host: the job gate, and the owner of linked phrases. */
type ContainerSourceAccess = Pick<RecoveryFeatureContext, "jobs" | "recoverySourceRetired">;

/** The page's menu; null in a build whose selection has no other backup method for a container. */
function menuTemplate(): HTMLDetailsElement | null {
  return required<HTMLTemplateElement>(TEMPLATE).content.querySelector<HTMLDetailsElement>(
    "details.recovery-source-menu",
  );
}

/** The menu of one container card. */
export class ContainerSourceMenu {
  /** Whether the page has the menu, which a build without any destination leaves out. */
  static offered(): boolean {
    return menuTemplate() !== null;
  }

  /** The menu, for the card's row of actions. */
  readonly element: HTMLDetailsElement;
  readonly #summary: HTMLElement;
  readonly #release: Release;
  readonly #access: ContainerSourceAccess;
  readonly #link: (reference: RecoverySourceReference, target: RecoverySourceTarget) => void;
  readonly #permitted: () => boolean;
  /** The container's words until the card is retired. */
  #container: string | undefined;
  /** Whether a panel was linked to the container, which must then hear of its retirement. */
  #linked = false;

  /** `link` is the host's owner of linked phrases (useRecoverySource); `release` opens the menu. */
  constructor(
    container: string,
    release: Release,
    access: ContainerSourceAccess,
    link: (reference: RecoverySourceReference, target: RecoverySourceTarget) => void,
  ) {
    this.#container = container;
    this.#release = release;
    this.#access = access;
    this.#link = link;
    this.#permitted = access.jobs.captureReadiness();
    const menu = menuTemplate();
    if (menu === null) throw new Error("The page has no menu for a container.");
    this.element = document.importNode(menu, true);
    const summary = this.element.querySelector<HTMLElement>("summary");
    if (summary === null) throw new Error("The page's menu for a container has no summary.");
    this.#summary = summary;
    // A closed menu stays closed: the summary does not open it.
    this.#summary.addEventListener("click", (event) => {
      if (!this.#open()) event.preventDefault();
    });
    this.element.addEventListener("click", (event) => this.#choose(event.target));
    release.onRelease(() => this.#render());
    this.#render();
  }

  /**
   * The card is retired or its container is not to be used: the menu closes for good, and every
   * panel linked to the container ends its link.
   */
  retire(): void {
    if (this.#container === undefined) return;
    this.#container = undefined;
    this.element.open = false;
    this.#render();
    if (this.#linked) this.#access.recoverySourceRetired?.();
  }

  #open(): boolean {
    return !this.#release.held && this.#container !== undefined && this.#permitted();
  }

  #render(): void {
    const open = this.#open();
    if (open) this.#summary.removeAttribute("aria-disabled");
    else this.#summary.setAttribute("aria-disabled", "true");
    for (const choice of this.#choices()) choice.disabled = !open;
  }

  #choices(): HTMLButtonElement[] {
    return [...this.element.querySelectorAll<HTMLButtonElement>("button[data-recovery-target]")];
  }

  #choose(clicked: EventTarget | null): void {
    const choice = this.#choices().find((button) => button === clicked);
    if (choice === undefined || !this.#open()) return;
    // The page's own markup names the destination; the library still admits it.
    const target = containerSourceTarget(choice.dataset.recoveryTarget);
    this.#link(this.#reference(), target);
    this.#linked = true;
    this.element.open = false;
  }

  /** A reference that reads the container until the card is retired, then nothing. */
  #reference(): RecoverySourceReference {
    return {
      label: LABEL,
      origin: ORIGIN,
      read: () =>
        this.#container === undefined ? null : { mnemonic: this.#container, passphrase: "" },
    };
  }
}
