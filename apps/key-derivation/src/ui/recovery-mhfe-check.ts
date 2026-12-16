import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { MhfeCheckResult } from "@ckd/recovery-backup/mhfe-check-result.js";
// The Check tab of the MHFE panel: rehearses a recovery and compares it with the wallet without
// showing the phrase. It runs only when the user presses its button: a rehearsal takes as long as a
// recovery. Its verdict belongs to the fields it checked: an edit removes it, and a check whose
// fields changed while it ran shows no verdict. An address of a coin MHFE does not compare is
// compared by the Wallet Matcher's search once MHFE has recovered the phrase (#compareByMatcher).
import type {
  MhfeCandidate,
  MhfeClient,
  MhfeContainerFacts,
  MhfeNoLengthAnswer,
  MhfeReference,
} from "@ckd/recovery-mhfe-wasm/core/client.js";
import type {
  MhfeCheckEvidence,
  MhfeCheckOutcome,
} from "@ckd/recovery-backup/mhfe-check-result.js";
import { InputRevision } from "./recovery-input-revision.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import { showContainerFacts } from "./recovery-mhfe-decode.js";
import { MhfeContainerPreview } from "./recovery-mhfe-container-preview.js";
import { assertRunsHere, MemoryLevelField, MhfeCommandView } from "./recovery-mhfe-command.js";
import { CheckCommandSource } from "./recovery-mhfe-command-sources.js";
import {
  ContainerField,
  ContainerPassword,
  PhraseLengthChoice,
  type RecoverySettings,
} from "./recovery-mhfe-fields.js";
import { MarkedContainer } from "./recovery-mhfe-marked-container.js";
import { NoLengthQuestion } from "./recovery-mhfe-no-length.js";
import type { MhfeMatcherRoute } from "./recovery-mhfe-matcher-route.js";
import { mhfeMatcherRoute } from "./recovery-mhfe-matcher-route-selection.js";
import {
  WalletReferenceField,
  type AddressRoute,
  type ReferenceKind,
} from "./recovery-mhfe-reference.js";
import { MhfeRunStopped, type MhfeRun } from "./recovery-mhfe-run.js";
import {
  CHECK_STAGES,
  COMPARE_REPORT,
  progressCallback,
  type StageProgress,
} from "./recovery-mhfe-status.js";
import {
  MhfeTask,
  stopCoreAnd,
  SELF_TEST_FAILED_DURING_RUN,
  type MhfeTaskOutcome,
} from "./recovery-mhfe-task.js";
import { paragraph, required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";
import { RenderedSecrets } from "./secrets.js";

/**
 * What detection may not find in a check, beside its answer, as `mhfe check` says it
 * (src/bin/mhfe/check.rs, DETECTION_MISSES): a 24-word phrase has no built-in check, and the
 * phrase + passphrase check finds only one drawn with it.
 */
const DETECTION_MISSES = "24 words only by the passphrase check";

/** What a match of each kind does not prove, said under its list, from the command-line tool. */
const MATCH_LIMITS: Partial<Record<ReferenceKind, string>> = {
  fingerprint: "A fingerprint is a quick 32-bit check; an address is stronger.",
  builtInCheck: "It does not prove the wallet or its passphrase; an address does.",
  walletCheck: "It does not prove the wallet; an address does.",
};

/** What the same recovery also showed: the original seed phrase's own checks (check().evidence). */
export type CheckEvidence = MhfeCheckEvidence;

/** Shared presentation of the package's ordered check evidence. */
export const matchedLines = MhfeCheckResult.lines;

/** A check's answer as the tab shows it: from MHFE's check, or from the Wallet Matcher's search. */
interface CheckAnswer {
  readonly outcome: MhfeCheckOutcome;
  readonly evidence: MhfeCheckEvidence;
  readonly path: string | null;
  readonly withoutPassphrase: boolean;
}

/**
 * The original seed phrase's own checks of one reading of a recovery, as check() lists them with
 * its verdict.
 */
function readingEvidence(candidate: MhfeCandidate | undefined): MhfeCheckEvidence {
  return {
    builtInCheck: candidate?.verified === true ? candidate.words : null,
    otherLengths: candidate?.otherLengths ?? [],
    walletCheck: candidate?.walletCheck ?? null,
  };
}

/** The status line when the fields changed during a check: its verdict is not theirs. */
const INPUTS_CHANGED =
  "The fields changed while the check ran, so its result was dropped. Press Rehearse the recovery " +
  "to check them as they are now.";

/** Why it does not match, for each kind of reference. */
function noMatchHint(kind: ReferenceKind | undefined): string {
  if (kind === "builtInCheck")
    return "The password, a setting, the container or the word count is wrong.";
  if (kind === "walletCheck")
    return "If the phrase was drawn with this check, the password, a setting or the passphrase is wrong.";
  return "The password, a setting, the container, passphrase or reference is wrong.";
}

export class MhfeCheckTab {
  readonly #context: RecoveryFeatureContext;
  readonly #engine: MhfeEngine;
  readonly #status = required<HTMLElement>("#mhfe-check-status");
  readonly #readBack = required<HTMLElement>("#mhfe-check-read");
  readonly #result = required<HTMLElement>("#mhfe-check-result");
  readonly #container: ContainerField;
  readonly #password: ContainerPassword;
  readonly #length: PhraseLengthChoice;
  readonly #reference: WalletReferenceField;
  readonly #noLength: NoLengthQuestion;
  readonly #inputs: InputRevision;
  readonly #marked: MarkedContainer;
  readonly #task: MhfeTask;
  readonly #preview: MhfeContainerPreview;
  /** What a search for missing words matched the container's own wallet by, for the next result. */
  #foundBy: string | undefined;
  /** Whether the container read last has the phrase + passphrase check: 24 words. */
  #offersWalletCheck = false;
  readonly #commandSource: CheckCommandSource;
  readonly #command: MhfeCommandView;
  /** The Wallet Matcher's search of the coins MHFE does not compare; absent without the Matcher. */
  readonly #matcher: MhfeMatcherRoute | undefined;

  constructor(context: RecoveryFeatureContext, engine: MhfeEngine) {
    this.#context = context;
    this.#engine = engine;
    this.#matcher = mhfeMatcherRoute === undefined ? undefined : new mhfeMatcherRoute(context);
    this.#container = new ContainerField("mhfe-check-container");
    this.#password = new ContainerPassword(engine, "check", "MHFE password");
    this.#length = new PhraseLengthChoice(
      engine,
      required<HTMLSelectElement>("#mhfe-check-words"),
      {
        lengths: "builtIn",
        misses: DETECTION_MISSES,
      },
    );
    this.#reference = new WalletReferenceField(engine, "check", undefined, this.#matcher);
    this.#noLength = new NoLengthQuestion(engine, "check", this.#status, context);
    this.#commandSource = new CheckCommandSource(
      new MemoryLevelField("check"),
      this.#password.pim,
      this.#length,
      this.#reference,
    );
    this.#command = new MhfeCommandView(context, engine, this.#commandSource, {
      prefix: "check",
      panel: required<HTMLElement>("#mhfe-check-panel"),
      // The search for missing words is not closed at a level the browser cannot run: its
      // search by the container's own wallet takes none, and one that recovers candidates is
      // refused when it starts (MarkedContainerHost.guard).
      gated: [required<HTMLButtonElement>("#mhfe-check")],
    });
    // The coin chosen once the list loads, Dash at once in the Dash edition, goes into --coin.
    this.#reference.onCoinsLoaded(() => this.#command.refresh());
    this.#marked = new MarkedContainer(context, engine, {
      prefix: "check",
      field: this.#container,
      status: this.#status,
      recovery: this.#password,
      // Refused before the container is read: the package would work at level 0.
      guard: () => assertRunsHere(this.#commandSource),
      resume: (foundBy) => {
        this.#foundBy = foundBy;
        this.#start();
      },
    });
    this.#task = new MhfeTask(context, engine, {
      status: this.#status,
      cancel: required<HTMLButtonElement>("#mhfe-check-stop"),
      name: "MHFE check",
      failure: "The MHFE check failed.",
      // Cancel ends the Matcher's search too, whose worker holds the recovered phrase's seeds.
      stop: () => stopCoreAnd(engine, this.#matcher),
    });
    // A verdict and the words read back belong to the fields they came from; any edit removes them,
    // and ends the Wallet Matcher's search at once, whose worker holds the recovered phrase's seeds.
    this.#inputs = new InputRevision(required<HTMLElement>("#mhfe-check-panel"), () => {
      this.#matcher?.cancel();
      this.#clearOutcome();
    });
    this.#inputs.bindPageLifetime();
    // So does a failed known answer, and a check that ends after it shows nothing (R67 L-1).
    this.#inputs.bindReadiness(context.jobs);
    // The built-in check and the wallet check exist only in a 24-word container.
    this.#preview = new MhfeContainerPreview(engine, this.#container, this.#status, (facts) => {
      this.#length.adapt(facts);
      this.#reference.offer("builtInCheck", facts.builtInCheckLengths.length > 0);
      this.#offersWalletCheck = facts.offersWalletCheck;
      this.#offerWalletCheck();
      this.#command.refresh();
    });
    // As mhfe check offers it: the phrase + passphrase check only once a passphrase is typed.
    this.#reference.passphrase.input.addEventListener("input", () => this.#offerWalletCheck());
    this.#offerWalletCheck();
    // Detection takes the original seed phrase's passphrase, if it has one, as the wallet check does.
    this.#length.onChange(() => this.#reference.askPassphrase(this.#detects()));
    // A container phrase typed again was not found by that search.
    this.#container.textarea.addEventListener("input", () => {
      this.#foundBy = undefined;
    });
    required<HTMLButtonElement>("#mhfe-check").addEventListener("click", () => this.#start());
    // Clear forgets the container read last and what found it: a fresh tab knows none.
    WipeRegistry.of(document).register(this.#container.textarea, () => {
      this.#foundBy = undefined;
      this.#offersWalletCheck = false;
      this.#reference.offer("builtInCheck", true);
      this.#offerWalletCheck();
    });
  }

  #offerWalletCheck(): void {
    this.#reference.offer(
      "walletCheck",
      this.#offersWalletCheck && this.#reference.passphrase.value !== "",
    );
  }

  #detects(): boolean {
    try {
      return this.#reference.kind === "builtInCheck" && this.#length.value() === 0;
    } catch {
      return false;
    }
  }

  #clearOutcome(): void {
    RenderedSecrets.replace(this.#result);
    RenderedSecrets.replace(this.#readBack);
  }

  #start(): void {
    if (!this.#task.available) return;
    this.#preview.retire();
    const current = this.#inputs.capture();
    this.#clearOutcome();
    void this.#task.run((run) => this.#check(run, current), {
      current: () => this.#stillCurrent(current),
    });
  }

  /**
   * False, with the status line saying why, once the fields changed after the check started or a
   * self-test failed.
   */
  #stillCurrent(current: () => boolean): boolean {
    if (current()) return true;
    // After Clear the status line stays empty: the check was stopped, not outdated.
    if (!this.#task.cleared)
      this.#status.textContent = this.#context.jobs.ready
        ? INPUTS_CHANGED
        : SELF_TEST_FAILED_DURING_RUN;
    return false;
  }

  /** The reference the package compares with; the built-in check takes the length chosen. */
  #compared(): MhfeReference {
    if (this.#reference.kind !== "builtInCheck") return this.#reference.reference();
    return { words: this.#length.value() as 0 | 12 | 15 | 18 | 21 };
  }

  async #check(run: MhfeRun, current: () => boolean): Promise<MhfeTaskOutcome> {
    // The level first, as the other tabs refuse it: the reference is refused before the read too.
    assertRunsHere(this.#commandSource);
    const kind = this.#reference.kind;
    // An address goes to MHFE or to the Wallet Matcher's search, which admits it now.
    const route: AddressRoute | undefined =
      kind === "address" ? await run.step(() => this.#reference.addressRoute()) : undefined;
    const reference = route?.kind === "mhfe" ? route.reference : this.#compared();
    const read = await this.#marked.read(run);
    if (read === undefined) return;
    const { client, facts } = read;
    if (!this.#stillCurrent(current)) return;
    showContainerFacts(this.#readBack, this.#container.value, facts, this.#context.writeClipboard);
    const reviewed = await this.#password.reviewed(run);
    if ("wait" in reviewed) return reviewed;
    const { settings } = reviewed;
    // Minutes of work are not started for fields that have changed meanwhile.
    if (!this.#stillCurrent(current)) return;
    const passphraseField = this.#reference.passphrase;
    // The field is emptied once the work starts; whether one was given is said in the result.
    const passphrase = passphraseField.value;
    const detects = "words" in reference && reference.words === 0;
    const progress = await run.step(() => this.#engine.progress(CHECK_STAGES, settings.pim));
    const search = kind === "address" ? ` ${this.#reference.searchText}` : "";
    this.#status.textContent = `Starting.${search}`;
    if (route?.kind === "matcher") {
      const answer = await this.#compareByMatcher(run, current, {
        client,
        facts,
        settings,
        route,
        passphrase,
        progress,
      });
      await this.#finish(run, current, progress, "address", answer, passphrase !== "");
      return;
    }

    // A detection that found no length compares a 24-word phrase with the wallet given then.
    let comparedBy = kind;
    const askLength = async (): Promise<MhfeNoLengthAnswer | null> => {
      const answer = await this.#noLength.ask(run, passphrase);
      if (answer !== null && !("words" in answer))
        comparedBy = "address" in answer ? "address" : "fingerprint";
      return answer;
    };
    const outcome = await run.step(() =>
      client.check({
        container: facts.container,
        ...settings,
        reference,
        ...(kind === "address" || kind === "fingerprint" || kind === "walletCheck" || detects
          ? { passphrase }
          : {}),
        ...(detects ? { onNoLength: askLength } : {}),
        onProgress: progressCallback(
          run,
          progress,
          this.#status,
          this.#password.password.input,
          passphraseField.input,
        ),
      }),
    );
    await this.#finish(run, current, progress, comparedBy, outcome, passphrase !== "");
  }

  /** Says the verdict of a check that is still current, with the time it took. */
  async #finish(
    run: MhfeRun,
    current: () => boolean,
    progress: StageProgress,
    comparedBy: ReferenceKind | undefined,
    answer: CheckAnswer,
    passphraseTyped: boolean,
  ): Promise<void> {
    if (!this.#stillCurrent(current)) return;
    const foundBy = this.#foundBy;
    const { walletCheckBits } = await run.step(() => this.#engine.walletParameters());
    if (!this.#stillCurrent(current)) return;
    this.#status.textContent = `Check complete in ${progress.elapsed()}.`;
    this.#foundBy = undefined;
    this.#showOutcome(comparedBy, answer, passphraseTyped, foundBy, walletCheckBits);
  }

  /**
   * Recovers the phrase as Decrypt does, then compares each reading with the address by the Wallet
   * Matcher's search, with the BIP39 passphrase first and then without it, as mhfe check compares;
   * the first match answers. The phrase is never shown: the search wipes its copy and its seeds,
   * and the readings are dropped when the comparison ends, on every path.
   */
  async #compareByMatcher(
    run: MhfeRun,
    current: () => boolean,
    work: {
      readonly client: MhfeClient;
      readonly facts: MhfeContainerFacts;
      readonly settings: RecoverySettings;
      readonly route: Extract<AddressRoute, { kind: "matcher" }>;
      readonly passphrase: string;
      readonly progress: StageProgress;
    },
  ): Promise<CheckAnswer> {
    const { client, facts, settings, route, passphrase, progress } = work;
    const recovery = await run.step(() =>
      client.decrypt({
        container: facts.container,
        ...settings,
        passphrase,
        onProgress: progressCallback(
          run,
          progress,
          this.#status,
          this.#password.password.input,
          this.#reference.passphrase.input,
        ),
      }),
    );
    try {
      for (const candidate of recovery.candidates)
        for (const tried of passphrase === "" ? [""] : [passphrase, ""]) {
          if (!this.#stillCurrent(current)) throw new MhfeRunStopped();
          const found = await run.step(() =>
            route.matcher.search(
              route.search,
              candidate.phrase,
              tried,
              () => run.current,
              (line) =>
                run.publish(() => progress.show(this.#status, COMPARE_REPORT, ` · ${line}`)),
            ),
          );
          if (found.kind === "stopped") throw new MhfeRunStopped();
          if (found.kind === "matches")
            return {
              outcome: "matches",
              evidence: readingEvidence(candidate),
              path: `${found.path} · ${found.variant}`,
              withoutPassphrase: tried !== passphrase,
            };
        }
      return {
        outcome: "does not match",
        evidence: readingEvidence(recovery.candidates[0]),
        path: null,
        withoutPassphrase: false,
      };
    } finally {
      // The readings' strings cannot be wiped; none stays reachable from here.
      for (const candidate of recovery.candidates) candidate.phrase = "";
    }
  }

  #showOutcome(
    kind: ReferenceKind | undefined,
    outcome: CheckAnswer,
    passphraseTyped: boolean,
    foundBy: string | undefined,
    checkBits: number,
  ): void {
    // The wallet that matched, or else the one compared first, as mhfe check names it.
    const withPassphrase = passphraseTyped && !outcome.withoutPassphrase;
    const verdict = MhfeCheckResult.verdict(outcome.outcome);
    this.#result.append(
      paragraph(verdict.text, verdict.matched ? "success-callout" : "warning-callout"),
    );
    if (!verdict.matched) {
      if (outcome.outcome === "does not match")
        this.#result.append(paragraph(noMatchHint(kind), "field-note"));
      for (const line of matchedLines(
        kind ?? "builtInCheck",
        outcome.evidence,
        withPassphrase,
        foundBy,
        checkBits,
      ))
        this.#result.append(paragraph(line, "field-note"));
      return;
    }
    if (kind !== undefined) {
      const list = document.createElement("ul");
      list.className = "mhfe-check-evidence";
      for (const line of matchedLines(kind, outcome.evidence, withPassphrase, foundBy, checkBits)) {
        const item = document.createElement("li");
        item.textContent = `✓ ${line}`;
        list.append(item);
      }
      this.#result.append(list);
    }
    if (outcome.path !== null)
      this.#result.append(paragraph(`Found at ${outcome.path}.`, "field-note"));
    if (outcome.withoutPassphrase)
      this.#result.append(
        paragraph(
          MhfeCheckResult.passphraseNote(kind, outcome.evidence, checkBits),
          "warning-callout mhfe-passphrase-note",
        ),
      );
    const limit = kind === undefined ? undefined : MATCH_LIMITS[kind];
    if (limit !== undefined) this.#result.append(paragraph(limit, "field-note"));
  }
}
