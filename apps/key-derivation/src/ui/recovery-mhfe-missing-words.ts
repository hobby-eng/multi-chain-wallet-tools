// The search for the words of a container phrase typed as ?, when its repair words are lost, as
// `mhfe` asks it (mhfe src/bin/mhfe/container_search.rs). Every word the BIP39 checksum allows in
// place of a word marked ? makes a candidate, and what the person knows tells the right one: an
// address or the fingerprint of the container's own wallet (searchDecoy: no password, no Argon2, up
// to two missing words), an address or the fingerprint of their wallet of the original seed
// phrase, the original seed phrase's passphrase, or nothing (searchWallet: one full recovery a
// candidate, one missing word, the time said first). An address and a fingerprint are answers of
// their own, so that the field asks for one form only. A refusal, a search that finds nothing, a
// Cancel or "Not now" keep the person in the search with every answer given: the container phrase
// is typed once, and only its own edit leaves the search. Decrypt, Check, Change password and Hidden
// wallets host the block in a marked container's (MarkedContainer); the Repair tab hosts it alone.
//
// While the block is open its tab shows only what the chosen search needs (main.css, "a search for
// missing words"): the block sets `data-missing-search` on its tab's panel, "fast" before an answer
// and for the container's own wallet, "slow" for a search that recovers candidates, whose password
// and settings the tab lends to the block's work slot, above Search.
import type {
  MhfeClient,
  MhfeSearchProgress,
  MhfeSearchResult,
} from "@ckd/recovery-mhfe-wasm/core/client.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import {
  PasswordField,
  chosenAnswer,
  offerAnswer,
  type RecoverySettings,
} from "./recovery-mhfe-fields.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import { SearchReference, type ReferenceForm } from "./recovery-mhfe-search-reference.js";
import { timeRange } from "./recovery-mhfe-status.js";
import { MhfeAddressRefusal } from "./recovery-mhfe-address-refusal.js";
import type { MatcherRouteContext } from "./recovery-mhfe-matcher-route.js";
import { MhfeTask, type MhfeTaskOutcome, type MhfeWaiting } from "./recovery-mhfe-task.js";
import { JobClock, TickingLine } from "./recovery-progress.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";
import { FieldEdits } from "./field-edits.js";

// The texts of mhfe's search (src/bin/mhfe/container_search.rs). The one of no match in the
// container's own wallet says whose address or fingerprint it takes and where its fingerprint is.
const TWO_MISSING_EXPLAINED =
  "Two words are missing: only a fingerprint or an address of the container's own wallet finds them, without the password.";
const NO_OWN_CHECK_EXPLAINED = "A container as long as its seed phrase has no check of its own.";
const NOT_FOUND_IN_CONTAINER_WALLET =
  "No candidate's own wallet has this address or fingerprint. It must be one of the container " +
  "phrase's own wallet; its fingerprint is on the container's card, taken with no passphrase. A " +
  "wrong passphrase, too few addresses or another miscopied word also give no match.";
const NOT_FOUND_WITH_REFERENCE =
  "No candidate matches: the fingerprint or address, its passphrase, the password or a setting is wrong.";
const NOT_FOUND_BY_OWN_CHECKS =
  "No candidate passes a check of the original seed phrase: a 24-word one made without the phrase + " +
  "passphrase check has none, or the passphrase, the password or a setting is wrong. Try a " +
  "fingerprint or an address.";

/** Whose wallet an answer compares with: the container phrase's own, or the original seed phrase's. */
type Wallet = "container" | "original";
/**
 * What the person knows, as the answers of "No repair words: what do you know?"
 * (tooling/mhfe-choice-markup.mjs): a wallet with the form of its reference, or a check.
 */
type Known = `${Wallet}-${ReferenceForm}` | "passphrase" | "nothing";
/** The answers that compare with a wallet, each with its wallet and the form it asks for. */
const WALLET_ANSWERS: Readonly<Record<string, { wallet: Wallet; form: ReferenceForm }>> = {
  "container-address": { wallet: "container", form: "address" },
  "container-fingerprint": { wallet: "container", form: "fingerprint" },
  "original-address": { wallet: "original", form: "address" },
  "original-fingerprint": { wallet: "original", form: "fingerprint" },
};
/** Whose BIP39 passphrase a question and its field name. */
const CONTAINER_PHRASE = "the container phrase";
const ORIGINAL_SEED_PHRASE = "the original seed phrase";

/**
 * How long recovering every candidate takes, said before the search starts: `seconds` of one
 * recovery at PIM 0 (MhfeEngine.recoverySeconds), times PIM + 1, as in mhfe.
 */
export function searchTimeText(
  candidates: number,
  pim: number,
  seconds: readonly [number, number],
): string {
  const [low, high] = seconds;
  const scale = candidates * (pim + 1);
  return `${candidates} candidates, each a full recovery: about ${timeRange(low * scale, high * scale)} at these settings.`;
}

/** A container phrase that a search found, with each missing word and how it was told. */
export interface FoundContainer {
  readonly container: string;
  /** The master key fingerprint of the container's own words. */
  readonly containerFingerprint: string;
  readonly words: readonly { readonly position: number; readonly word: string }[];
  readonly how: string;
  /**
   * What the container's own wallet was matched by, for the list of a check's matches, such as
   * "the container's own wallet: address 3FWJ… at m/49'/0'/0'/0/9"; undefined for other searches.
   */
  readonly foundBy?: string;
}

export interface MissingWordsOptions {
  /**
   * The tab's password and settings, after its password review; left out where the block has a
   * password field of its own (Hidden wallets, whose passwords belong to the session).
   */
  readonly settings?: (run: MhfeRun) => Promise<RecoverySettings | MhfeWaiting>;
  /**
   * The tab's PIM, settled against the package's highest, `maxPim` (PimField.settled), for the
   * time a search with the owner's wallet takes and for the block's own password.
   */
  readonly pim: (maxPim: number) => number;
  /**
   * Shows a found container phrase, to be used only after the person says so. The block has closed
   * itself, and its tab still shows only the search's part until the host's hide() or release().
   */
  readonly found: (found: FoundContainer) => void;
}

export class MissingWordsSearch {
  readonly #engine: MhfeEngine;
  readonly #options: MissingWordsOptions;
  readonly #prefix: string;
  readonly #block: HTMLElement;
  /** The tab's panel, which shows only what the open search needs (data-missing-search). */
  readonly #panel: HTMLElement;
  readonly #candidatesLine: HTMLElement;
  readonly #limits: HTMLElement;
  readonly #reference: SearchReference;
  readonly #known: HTMLSelectElement;
  readonly #passphraseQuestion: HTMLElement;
  readonly #passphraseQuestionText: HTMLElement;
  /** The label of the address's coin, which names the wallet chosen. */
  readonly #coinLabel: HTMLElement;
  readonly #passphraseUsedAnswers: HTMLSelectElement;
  /** The answer "No", which names whose phrase alone opens the wallet. */
  readonly #passphraseAlone: HTMLElement;
  readonly #passphraseField: HTMLElement;
  readonly #passphraseLabel: HTMLElement;
  readonly #passphrase: PasswordField;
  /**
   * The slot of the fields a search that recovers candidates takes: Hidden wallets' own password,
   * the Repair tab's password and settings, and those the tab lends (#lend).
   */
  readonly #work: HTMLElement;
  /** The tab's fields lent to the work slot, each with the node it stood before in the panel. */
  #lent: { readonly field: HTMLElement; readonly next: ChildNode | null }[] = [];
  readonly #password: PasswordField | undefined;
  readonly #time: HTMLElement;
  readonly #run: HTMLButtonElement;
  readonly #stop: HTMLButtonElement;
  readonly #notNow: HTMLButtonElement;
  readonly #status: HTMLElement;
  /** A running search's line, with its time elapsed and left redrawn every second. */
  readonly #line = new TickingLine();
  readonly #task: MhfeTask;
  readonly #edits = new FieldEdits();
  #container = "";
  #candidates = 0;
  /** Whether a search with the owner's wallet applies: one missing word. */
  #offersWalletSearch = false;
  /** The time of a search that recovers every candidate was said: the next press starts it. */
  #longConfirmed = false;
  #revision = 0;
  #active: MhfeRun | undefined;

  /**
   * `prefix` names the fields, as in `#mhfe-{prefix}-missing`; `status` is the block's line;
   * `context` gives the job gate and, for an address MHFE refuses, the Wallet Matcher's reading of
   * it (MhfeAddressRefusal).
   */
  constructor(
    context: Pick<RecoveryFeatureContext, "jobs"> & MatcherRouteContext,
    engine: MhfeEngine,
    prefix: string,
    status: HTMLElement,
    options: MissingWordsOptions,
  ) {
    this.#engine = engine;
    this.#options = options;
    this.#prefix = `mhfe-${prefix}-missing`;
    this.#status = status;
    const id = (name: string): string => `#${this.#prefix}${name}`;
    this.#block = required<HTMLElement>(id(""));
    this.#panel = this.#block.closest<HTMLElement>("[data-operation-panel]") ?? this.#block;
    this.#candidatesLine = required<HTMLElement>(id("-candidates"));
    this.#limits = required<HTMLElement>(id("-limits"));
    this.#reference = new SearchReference(
      engine,
      this.#prefix,
      new MhfeAddressRefusal(engine, context),
    );
    this.#known = required<HTMLSelectElement>(id("-known"));
    this.#passphraseQuestion = required<HTMLElement>(id("-passphrase-question"));
    this.#passphraseQuestionText = required<HTMLElement>(id("-passphrase-question-text"));
    this.#coinLabel = required<HTMLElement>(id("-coin-label"));
    this.#passphraseUsedAnswers = required<HTMLSelectElement>(id("-passphrase-used"));
    this.#passphraseAlone = required<HTMLElement>(id("-passphrase-used-no"));
    this.#passphraseField = required<HTMLElement>(id("-passphrase-field"));
    this.#passphraseLabel = required<HTMLElement>(id("-passphrase-label"));
    this.#passphrase = new PasswordField(`${this.#prefix}-passphrase`, "BIP39 passphrase");
    this.#work = required<HTMLElement>(id("-work"));
    // Hidden wallets has no password of its own until its session is open.
    this.#password =
      options.settings === undefined
        ? new PasswordField(`${this.#prefix}-password`, "MHFE password of the wallet you look for")
        : undefined;
    this.#time = required<HTMLElement>(id("-time"));
    this.#run = required<HTMLButtonElement>(id("-run"));
    this.#stop = required<HTMLButtonElement>(id("-stop"));
    this.#notNow = required<HTMLButtonElement>(id("-not-now"));
    this.#task = new MhfeTask(context, engine, {
      status,
      cancel: this.#stop,
      name: "An MHFE search for missing words",
      failure: "The search failed.",
      inputs: this.#panel,
      onEdit: () => this.#forgetLongSearch(),
    });
    this.#run.addEventListener("click", () => {
      const revision = this.#revision;
      void this.#task.run(
        async (run) => {
          this.#active = run;
          try {
            await this.#search(run);
          } finally {
            this.#active = undefined;
          }
        },
        { current: () => revision === this.#revision },
      );
    });
    // "Not now" goes back to what the person knows.
    this.#notNow.addEventListener("click", () => {
      this.#revision += 1;
      this.#active?.cancel();
      this.#forgetLongSearch();
      this.#say("", false);
    });
    // A search said for other answers is not started: any change asks for the search again.
    for (const event of ["input", "change"])
      this.#block.addEventListener(event, (happened) => {
        if (!this.#edits.isNew(happened)) return;
        this.#forgetLongSearch();
        this.#sync();
      });
  }

  /** Offers the search for the words of `container` typed as ?. Throws for more than two. */
  async show(container: string): Promise<void> {
    this.hide();
    const revision = this.#revision;
    const client = await this.#engine.client();
    if (revision !== this.#revision) return;
    const search = await client.searchCandidates({ container });
    if (revision !== this.#revision) return;
    this.#container = container;
    this.#candidates = search.candidates;
    this.#offersWalletSearch = search.offersWalletSearch;
    this.#candidatesLine.textContent = `MHFE tries every word the checksum allows: ${search.candidates.toLocaleString("en-US")} candidates.`;
    // Which searches apply is the library's answer (ContainerSearch, as mhfe's Offered::of reads
    // it): two missing words leave the container's own wallet only, and a same-length container
    // has no check of its own.
    this.#offer("original-address", search.offersWalletSearch);
    this.#offer("original-fingerprint", search.offersWalletSearch);
    this.#offer("passphrase", search.offersOwnChecks);
    this.#offer("nothing", search.offersOwnChecks);
    this.#limits.textContent = !search.offersWalletSearch
      ? TWO_MISSING_EXPLAINED
      : search.offersOwnChecks
        ? ""
        : NO_OWN_CHECK_EXPLAINED;
    this.#limits.hidden = search.offersOwnChecks;
    this.#known.value = "";
    this.#passphraseUsedAnswers.value = "";
    this.#reference.reset();
    this.#passphrase.clear();
    this.#forgetLongSearch();
    this.#block.hidden = false;
    this.#sync();
  }

  /** Closes the block, and gives its tab back its whole form. */
  hide(): void {
    this.#close();
    this.release();
  }

  /**
   * Gives the tab back its whole form once the block has closed itself on a find, as a host that
   * shows the container phrase found outside the tab's own work does (the Repair tab). Unlike
   * hide(), it leaves the search's finished run as it is, so that nothing says it was dropped.
   */
  release(): void {
    this.#lend(false);
    delete this.#panel.dataset.missingSearch;
  }

  /**
   * Closes the block and drops what was typed in it; the tab keeps showing only the search's part
   * (a found container phrase waits there for the person's Use it).
   */
  #close(): void {
    this.#revision += 1;
    this.#edits.wipe();
    this.#block.hidden = true;
    this.#container = "";
    this.#password?.clear();
    this.#passphrase.clear();
    this.#reference.reset();
    this.#reference.hide();
    this.#forgetLongSearch();
    this.#lend(false);
    this.#panel.dataset.missingSearch = "fast";
    this.#task.retire();
  }

  /**
   * Lends the tab's own fields that a search recovering candidates takes, its direct children
   * marked `data-search-shows="slow"` (the password, PIM, memory level and mhfe command), to the
   * work slot while such a search is chosen, so that they stand above Search in the page's order
   * and the keyboard's; gives them back otherwise, each to its place.
   */
  #lend(slow: boolean): void {
    if (slow && this.#lent.length === 0) {
      const fields = this.#panel.querySelectorAll<HTMLElement>(
        ':scope > [data-search-shows="slow"]',
      );
      for (const field of fields) {
        this.#lent.push({ field, next: field.nextSibling });
        this.#work.append(field);
      }
    } else if (!slow) {
      // Last first, so that the node each one stood before is back in place already.
      for (const { field, next } of [...this.#lent].reverse())
        this.#panel.insertBefore(field, next);
      this.#lent = [];
    }
  }

  #offer(known: Known, offered: boolean): void {
    offerAnswer(this.#known, `#${this.#prefix}-known-${known}`, offered);
  }

  #knownAnswer(): Known | undefined {
    return chosenAnswer(this.#known) as Known | undefined;
  }

  /** Whether a BIP39 passphrase is said to be used with the wallet, or undefined while unanswered. */
  #passphraseUsed(): boolean | undefined {
    const answer = chosenAnswer(this.#passphraseUsedAnswers);
    return answer === undefined ? undefined : answer === "yes";
  }

  /**
   * Shows the fields the chosen answer takes, in mhfe's order, and the part of the tab's form that
   * its search takes: none before an answer or for the container's own wallet, which needs no
   * password, and the password with its settings for a search that recovers candidates.
   */
  #sync(): void {
    const known = this.#knownAnswer();
    const compared = known === undefined ? undefined : WALLET_ANSWERS[known];
    if (compared !== undefined)
      // An address of the container's own wallet asks how far its first account goes where the
      // owner's wallet cannot be searched: two missing words.
      this.#reference.show({
        gapAsked: compared.wallet === "container" && !this.#offersWalletSearch,
        form: compared.form,
        wallet: compared.wallet,
      });
    else this.#reference.hide();
    const whose = compared?.wallet === "container" ? CONTAINER_PHRASE : ORIGINAL_SEED_PHRASE;
    this.#passphraseQuestion.hidden = compared === undefined;
    this.#passphraseQuestionText.textContent = `Is a BIP39 passphrase used with ${whose}?`;
    this.#coinLabel.textContent =
      compared?.wallet === "container"
        ? "Coin of the container's address"
        : "Coin of your wallet's address";
    this.#passphraseAlone.textContent = `No, ${whose} alone`;
    this.#passphraseLabel.textContent = `BIP39 passphrase of ${whose}`;
    this.#passphraseField.hidden = !(
      (compared !== undefined && this.#passphraseUsed() === true) ||
      known === "passphrase"
    );
    const slow = known !== undefined && compared?.wallet !== "container";
    this.#work.hidden = !slow;
    if (this.#block.hidden) return;
    this.#lend(slow);
    this.#panel.dataset.missingSearch = slow ? "slow" : "fast";
  }

  #forgetLongSearch(): void {
    this.#longConfirmed = false;
    this.#time.hidden = true;
    this.#notNow.hidden = true;
    this.#run.textContent = "Search";
  }

  async #search(run: MhfeRun): Promise<MhfeTaskOutcome> {
    const known = this.#knownAnswer();
    if (known === undefined) throw new Error("Choose what you know.");
    const wallet = WALLET_ANSWERS[known]?.wallet;
    const passphrase = this.#passphraseFor(known, wallet);
    if (wallet === "container") return this.#searchContainerWallet(run, passphrase);
    if (this.#longConfirmed) return this.#searchWallet(run, wallet, passphrase);
    // A search that recovers every candidate says its time first; a second press starts it.
    if (wallet === "original") this.#reference.reference();
    this.#time.textContent = searchTimeText(
      this.#candidates,
      await this.#settledPim(run),
      this.#engine.recoverySeconds,
    );
    this.#time.hidden = false;
    this.#run.textContent = "Start the search";
    this.#notNow.hidden = false;
    this.#longConfirmed = true;
    this.#say("", false);
  }

  /**
   * The passphrase that goes with the answer, `wallet` that of an answer that compares with one;
   * "" for none. Throws while the question is open.
   */
  #passphraseFor(known: Known, wallet: Wallet | undefined): string {
    if (known === "passphrase") return this.#passphrase.value;
    if (wallet === undefined) return "";
    const used = this.#passphraseUsed();
    if (used === undefined)
      throw new Error(
        `Say whether a BIP39 passphrase is used with ${wallet === "container" ? CONTAINER_PHRASE : ORIGINAL_SEED_PHRASE}.`,
      );
    if (used && this.#passphrase.value === "")
      throw new Error("Type the BIP39 passphrase, or answer No.");
    return used ? this.#passphrase.value : "";
  }

  /** The container's own wallet, with exactly the passphrase given: no recovery, no password. */
  async #searchContainerWallet(run: MhfeRun, passphrase: string): Promise<void> {
    const reference = this.#reference.reference();
    const scanGap = this.#reference.scanGap();
    const client: MhfeClient = await run.step(() => this.#engine.client());
    const clock = new JobClock();
    const compared = (done: number, of: number) => (): string =>
      `Compared ${done.toLocaleString("en-US")} of ${of.toLocaleString("en-US")} · ${clock.times(done, of)}`;
    this.#running(compared(0, this.#candidates));
    const found = await this.#explained(
      run.step(() =>
        client.searchDecoy({
          container: this.#container,
          reference,
          passphrase,
          ...(scanGap === undefined ? {} : { scanGap }),
          onProgress: (progress) =>
            run.publish(() => this.#running(compared(progress.candidate, progress.candidates))),
        }),
      ),
    );
    if (!found.found) {
      this.#say(NOT_FOUND_IN_CONTAINER_WALLET, true);
      return;
    }
    const at = found.path === null ? "" : ` at ${found.path}`;
    this.#show(found, "with the container's own wallet", {
      foundBy: `the container's own wallet: ${this.#reference.shown()}${at}`,
    });
  }

  /**
   * The original seed phrase's wallet, `wallet` "original", or its own checks (undefined): a full
   * recovery a candidate.
   */
  async #searchWallet(
    run: MhfeRun,
    wallet: Wallet | undefined,
    passphrase: string,
  ): Promise<MhfeTaskOutcome> {
    const settings = await this.#settings(run);
    if ("wait" in settings) return settings;
    // The original seed phrase's passphrase adds the phrase + passphrase check to its built-in
    // check; an empty one leaves the built-in check alone, as "Nothing" does.
    const terms =
      wallet === "original"
        ? { reference: this.#reference.reference(), passphrase }
        : passphrase === ""
          ? { reference: { builtInCheck: true } as const }
          : { reference: { walletCheck: true } as const, passphrase };
    const client: MhfeClient = await run.step(() => this.#engine.client());
    const clock = new JobClock();
    this.#running(() => `Searching · ${clock.times(0, this.#candidates)}`);
    const found = await this.#explained(
      run.step(() =>
        client.searchWallet({
          container: this.#container,
          password: settings.password,
          passwordRepair: settings.passwordRepair,
          pim: settings.pim,
          ...terms,
          onProgress: (progress) => run.publish(() => this.#progress(progress, clock)),
        }),
      ),
    );
    this.#forgetLongSearch();
    const ownChecks = wallet !== "original";
    if (found.found) {
      this.#show(found, ownChecks ? "by the original seed phrase's own check" : "with your wallet");
      return;
    }
    this.#say(ownChecks ? NOT_FOUND_BY_OWN_CHECKS : NOT_FOUND_WITH_REFERENCE, true);
  }

  /** The host's password and settings, or the block's own password at the host's PIM. */
  async #settings(run: MhfeRun): Promise<RecoverySettings | MhfeWaiting> {
    if (this.#options.settings !== undefined) return this.#options.settings(run);
    return {
      password: this.#password?.value ?? "",
      passwordRepair: "asTyped",
      pim: await this.#settledPim(run),
    };
  }

  /** The host's PIM, refused before any work where its field holds no usable PIM. */
  async #settledPim(run: MhfeRun): Promise<number> {
    const { maxPim } = await run.step(() => this.#engine.coreParameters());
    return this.#options.pim(maxPim);
  }

  /**
   * The line of a search that recovers every candidate, at round `round` of candidate `candidate`
   * (both from 1): its time left from the rounds finished, every round of every candidate costing
   * the same.
   */
  #progress(progress: MhfeSearchProgress, clock: JobClock): void {
    const { candidate, candidates, round = 1, rounds = 1 } = progress;
    const at = progress.round === undefined ? "" : ` · round ${round} of ${rounds}`;
    const finished = (candidate - 1) * rounds + (round - 1);
    this.#running(
      () =>
        `Searching · candidate ${candidate.toLocaleString("en-US")} of ${candidates.toLocaleString("en-US")}${at} · ${clock.times(finished, candidates * rounds)}`,
    );
  }

  /** Shows a running search's line from `render`, redrawn every second (TickingLine). */
  #running(render: () => string): void {
    this.#status.classList.remove("warning");
    this.#line.show(this.#status, render);
  }

  /** `work`, with MHFE's refusal of the address typed said in plain words (SearchReference). */
  async #explained<Result>(work: Promise<Result>): Promise<Result> {
    try {
      return await work;
    } catch (cause) {
      throw await this.#reference.explain(cause);
    }
  }

  /** Closes the block and hands the container phrase found to the host. */
  #show(found: MhfeSearchResult, how: string, extra: { foundBy?: string } = {}): void {
    const { container, containerFingerprint, words } = found;
    if (container === null || containerFingerprint === null) return;
    this.#close();
    this.#say("", false);
    this.#options.found({ container, containerFingerprint, words, how, ...extra });
  }

  #say(text: string, warning: boolean): void {
    this.#status.textContent = text;
    this.#status.classList.toggle("warning", warning);
  }
}
