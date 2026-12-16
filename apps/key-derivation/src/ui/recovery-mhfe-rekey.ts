// The Change password tab of the MHFE panel (`mhfe rekey`): recovers the old container, confirms
// the phrase and encrypts it into a new container under a new password or settings. The new
// password and settings are taken before the recovery, so that a refusal comes before any work. An
// address of a coin MHFE does not compare confirms through the owner's step of the package, which
// hands this page the recovered phrase: the Wallet Matcher's search compares it, and its answer is
// the owner's (MatcherConfirmation).
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import {
  MhfeError,
  type MhfeContainerFacts,
  type MhfeRekeyConfirmation,
  type WordCount,
} from "@ckd/recovery-mhfe-wasm/core/client.js";
import { NewContainerResult } from "./recovery-mhfe-cards.js";
import { showContainerFacts } from "./recovery-mhfe-decode.js";
import { MhfeContainerPreview } from "./recovery-mhfe-container-preview.js";
import { assertRunsHere, MemoryLevelField, MhfeCommandView } from "./recovery-mhfe-command.js";
import { RekeyCommandSource } from "./recovery-mhfe-command-sources.js";
import { weakPasswordText } from "./recovery-mhfe-encode.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import {
  ContainerField,
  ContainerPassword,
  PasswordField,
  PasswordReview,
  PhraseLengthChoice,
  PimField,
  StrengthNote,
  selectedRepairCount,
} from "./recovery-mhfe-fields.js";
import { MarkedContainer } from "./recovery-mhfe-marked-container.js";
import { ConfirmAgainPrompt } from "./recovery-mhfe-confirm-again.js";
import { OwnerPhraseCheck } from "./recovery-mhfe-owner-check.js";
import type { PhraseAddressSearch } from "@ckd/recovery/phrase-address-search.js";
import { MatcherConfirmation, type MatcherOwner } from "./recovery-mhfe-matcher-confirmation.js";
import { mhfeMatcherRoute } from "./recovery-mhfe-matcher-route-selection.js";
import { WalletReferenceField } from "./recovery-mhfe-reference.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import { WalletPassphraseQuestion } from "./recovery-mhfe-wallet-passphrase.js";
import {
  COMPARE_REPORT,
  REKEY_STAGES,
  progressCallback,
  rekeyPassesWalletCheck,
  StageProgress,
} from "./recovery-mhfe-status.js";
import { NewPasswordChoice } from "./recovery-mhfe-new-password.js";
import { MhfeTask, stopCoreAnd, type MhfeTaskOutcome } from "./recovery-mhfe-task.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";
import { RenderedSecrets } from "./secrets.js";

/**
 * What detection asks for in a rekey, beside its answer, as `mhfe rekey` says it
 * (src/bin/mhfe/rekey.rs, DETECTION_MISSES): a 24-word phrase has no built-in check, so an
 * address, the fingerprint or the phrase shown confirms it.
 */
const DETECTION_MISSES = "then an address or the phrase confirms";

/**
 * The warning about the wallets other passwords open on the old container, as mhfe words it
 * (src/bin/mhfe/rekey.rs): one sentence, with a PIM that
 * is not 0 named in its list. Every user is warned and asked nothing; a browser has memory level 0
 * only, which is never named.
 */
/** mhfe's wording: what the old container still opens, and that nothing of it goes yet. */
export const KEEP_FOR_OTHER_WALLETS =
  "Wallets that other passwords open on the old container do not move to the new one: keep the old " +
  "container, its passwords and its settings until you have moved their funds.";

/** The refusals after which a rekey needs an address, the fingerprint or the owner. */
const REFERENCE_CODES: ReadonlySet<MhfeError["code"]> = new Set([
  "AMBIGUOUS_LENGTH",
  "LENGTH_DIFFERS",
  "REFERENCE_REQUIRED",
]);

export class MhfeRekeyTab {
  readonly #context: RecoveryFeatureContext;
  readonly #engine: MhfeEngine;
  readonly #status = required<HTMLElement>("#mhfe-rekey-status");
  readonly #readBack = required<HTMLElement>("#mhfe-rekey-read");
  readonly #ownerCheck = new OwnerPhraseCheck(
    required<HTMLElement>("#mhfe-rekey-owner"),
    this.#status,
  );
  readonly #length: PhraseLengthChoice;
  readonly #container: ContainerField;
  readonly #old: ContainerPassword;
  readonly #newPasswords = PasswordField.pair(
    "mhfe-rekey-new-password",
    "both new password fields",
  );
  readonly #newPassword = this.#newPasswords.password;
  readonly #newRepeat = this.#newPasswords.repeat;
  readonly #newPim = new PimField("rekey-new");
  readonly #newReview: PasswordReview;
  readonly #walletPassphrase = new WalletPassphraseQuestion("rekey");
  readonly #reference: WalletReferenceField;
  readonly #marked: MarkedContainer;
  readonly #newPasswordChoice: NewPasswordChoice;
  readonly #result: NewContainerResult;
  readonly #task: MhfeTask;
  readonly #preview: MhfeContainerPreview;
  #confirmationFor: MhfeContainerFacts["confirmationFor"] | undefined;
  /**
   * Set when the package refused to confirm by the built-in check alone (several lengths pass, or
   * the check contradicts the length): the page then asks for an address, the fingerprint or the
   * owner until another container is read.
   */
  #referenceRequired = false;
  /** The answer about the wallet's passphrase given with the first confirmation. */
  #walletHasPassphrase = false;
  readonly #confirmAgain: ConfirmAgainPrompt;
  readonly #commandSource: RekeyCommandSource;
  readonly #command: MhfeCommandView;
  /** The Wallet Matcher's confirmation of an address MHFE does not compare; absent without it. */
  readonly #matcher: MatcherConfirmation | undefined;

  constructor(context: RecoveryFeatureContext, engine: MhfeEngine) {
    this.#context = context;
    this.#engine = engine;
    this.#matcher =
      mhfeMatcherRoute === undefined
        ? undefined
        : new MatcherConfirmation(new mhfeMatcherRoute(context));
    this.#container = new ContainerField("mhfe-rekey-container");
    this.#length = new PhraseLengthChoice(
      engine,
      required<HTMLSelectElement>("#mhfe-rekey-words"),
      {
        lengths: "all",
        misses: DETECTION_MISSES,
      },
    );
    this.#old = new ContainerPassword(engine, "rekey", "old container password");
    this.#newReview = new PasswordReview(engine, "mhfe-rekey-new-password-review", [
      this.#newPassword,
      this.#newRepeat,
    ]);
    new StrengthNote(
      engine,
      this.#newPassword.input,
      required<HTMLElement>("#mhfe-rekey-new-strength"),
      weakPasswordText,
    );
    this.#newPasswordChoice = new NewPasswordChoice(
      engine,
      "rekey-new",
      { password: this.#newPassword, repeat: this.#newRepeat },
      this.#status,
      context.jobs,
      // Read only once the person chooses a kind, after the settings below exist.
      () => this.#commandSource.runsHere(),
    );
    this.#reference = new WalletReferenceField(
      engine,
      "rekey",
      this.#walletPassphrase,
      this.#matcher?.route,
    );
    this.#commandSource = this.#commandSettings();
    this.#command = new MhfeCommandView(context, engine, this.#commandSource, {
      prefix: "rekey",
      panel: required<HTMLElement>("#mhfe-rekey-panel"),
      // The search for missing words is not closed at a level the browser cannot run: its
      // search by the container's own wallet takes none, and one that recovers candidates is
      // refused when it starts (MarkedContainerHost.guard).
      gated: [required<HTMLButtonElement>("#mhfe-rekey")],
    });
    this.#confirmAgain = new ConfirmAgainPrompt({
      host: required<HTMLElement>("#mhfe-rekey-owner"),
      status: this.#status,
      reference: this.#reference,
      ownerCheck: this.#ownerCheck,
      choice: [
        required<HTMLElement>("#mhfe-rekey-reference"),
        required<HTMLElement>("#mhfe-rekey-reference-fields"),
      ],
      marked: [required<HTMLElement>("#mhfe-rekey-coin-field")],
      walletHasPassphrase: () => this.#walletHasPassphrase,
      ...(this.#matcher === undefined ? {} : { matcher: this.#matcher }),
    });
    this.#marked = new MarkedContainer(context, engine, {
      prefix: "rekey",
      field: this.#container,
      status: this.#status,
      recovery: this.#old,
      // Refused before the container is read: the package would work at level 0.
      guard: () => assertRunsHere(this.#commandSource),
      resume: () => this.#start(),
    });
    this.#result = new NewContainerResult(
      required<HTMLElement>("#mhfe-rekey-result"),
      engine,
      context,
      "New MHFE container",
    );
    this.#task = new MhfeTask(context, engine, {
      status: this.#status,
      cancel: required<HTMLButtonElement>("#mhfe-rekey-stop"),
      name: "MHFE password change",
      failure: "The password change failed.",
      // Cancel ends the Matcher's search too, whose worker holds the recovered phrase's seeds.
      stop: () => stopCoreAnd(engine, this.#matcher),
      inputs: required<HTMLElement>("#mhfe-rekey-panel"),
      onEdit: () => {
        RenderedSecrets.replace(this.#readBack);
        this.#result.reset();
        this.#ownerCheck.dispose();
      },
    });
    this.#preview = new MhfeContainerPreview(engine, this.#container, this.#status, (facts) => {
      this.#confirmationFor = facts.confirmationFor;
      this.#referenceRequired = false;
      this.#length.adapt(facts);
      this.#showConfirmation();
    });
    this.#length.onChange(() => this.#showConfirmation());
    // Clear forgets the container read last: a fresh tab knows none.
    WipeRegistry.of(document).register(this.#container.textarea, () => {
      this.#confirmationFor = undefined;
      this.#referenceRequired = false;
      this.#showConfirmation();
    });
    this.#reference.onKindChange(() => this.#showConfirmation());
    required<HTMLElement>("#mhfe-rekey-keep-old").textContent = KEEP_FOR_OTHER_WALLETS;
    // The answers that must be given every time are cleared when the page comes back, too.
    window.addEventListener("pageshow", () => this.#clearAnswers(true));
    // A phrase shown to its owner never stays in a page kept in the back-forward cache. The job is
    // cancelled first, so that it ends as stopped rather than as a phrase the owner refused.
    window.addEventListener("pagehide", () => {
      if (this.#ownerCheck.open) this.#engine.cancelCore();
      this.#confirmAgain.dispose();
      this.#ownerCheck.dispose();
    });
    this.#clearAnswers(true);
    required<HTMLButtonElement>("#mhfe-rekey").addEventListener("click", () => this.#start());
  }

  /**
   * The settings that `mhfe rekey` takes, read from the tab's choices. A level the browser cannot
   * run, on either side, puts a password made away, and level 0 brings it back.
   */
  #commandSettings(): RekeyCommandSource {
    const oldLevel = new MemoryLevelField("rekey");
    const newLevel = new MemoryLevelField("rekey-new");
    for (const level of [oldLevel, newLevel])
      level.onChange(() => this.#newPasswordChoice.reconsider());
    return new RekeyCommandSource({
      oldLevel,
      newLevel,
      oldPim: this.#old.pim,
      newPim: this.#newPim,
      length: this.#length,
      confirmation: () =>
        this.#confirmationKind() === "builtInCheck" ? undefined : this.#reference.kind,
      reference: this.#reference,
      searchesOnePath: () => this.#reference.searchesOnePath(),
      newPassword: this.#newPasswordChoice,
    });
  }

  /** The confirmation is asked again on a new page. */
  #clearAnswers(withConfirmation: boolean): void {
    if (withConfirmation) this.#reference.reset();
    this.#showConfirmation();
  }

  /**
   * What confirms the recovery at the chosen length, as the container's facts say: its built-in
   * check, or the wallet or its owner, also where the length is detected. After the package refused
   * the built-in check alone, the wallet or its owner.
   */
  #confirmationKind(): "builtInCheck" | "walletOrOwner" | undefined {
    const words = this.#chosenLength();
    if (words === undefined) return undefined;
    if (this.#referenceRequired) return "walletOrOwner";
    return this.#confirmationFor?.[`${words}`];
  }

  #chosenLength(): 0 | WordCount | undefined {
    try {
      return this.#length.value();
    } catch {
      return undefined;
    }
  }

  #showConfirmation(): void {
    const kind = this.#confirmationKind();
    const builtIn = kind === "builtInCheck";
    required<HTMLElement>("#mhfe-rekey-builtin-note").hidden = kind !== "builtInCheck";
    // A reference chosen before the container showed a built-in check is not asked for then.
    for (const block of ["#mhfe-rekey-reference", "#mhfe-rekey-reference-fields"])
      required<HTMLElement>(block).hidden = builtIn;
    this.#reference.offered = !builtIn;
    // The question about the passphrase follows the choice of how to confirm, as in the
    // command-line tool; the built-in check needs no choice before it.
    this.#walletPassphrase.hidden = !builtIn && this.#reference.kind === undefined;
    this.#command.refresh();
  }

  #start(): void {
    if (!this.#task.available) return;
    this.#preview.retire();
    RenderedSecrets.replace(this.#readBack);
    this.#result.reset();
    this.#ownerCheck.dispose();
    // What an earlier run confirmed or missed says nothing of this one.
    this.#ownerCheck.forget();
    this.#matcher?.forget();
    void this.#task
      .run((run) => this.#rekey(run), { failed: (cause) => this.#fail(cause) })
      .finally(() => {
        // Success, failure, Cancel and a refused start all close the owner's questions.
        this.#confirmAgain.dispose();
        this.#ownerCheck.dispose();
        this.#clearAnswers(false);
      });
  }

  async #rekey(run: MhfeRun): Promise<MhfeTaskOutcome> {
    const read = await this.#marked.read(run);
    if (read === undefined) return;
    const { client, facts } = read;
    this.#confirmationFor = facts.confirmationFor;
    this.#length.adapt(facts);
    showContainerFacts(this.#readBack, this.#container.value, facts, this.#context.writeClipboard);
    const words = this.#length.value();
    // The Wallet Matcher's search says its progress on the status line of the change, which starts
    // once the settings are reviewed.
    let progress: StageProgress | undefined;
    const show = (line: string): void =>
      run.publish(() => progress?.show(this.#status, COMPARE_REPORT, ` · ${line}`));
    const matcher = this.#matcher;
    const matcherOwner =
      matcher === undefined
        ? undefined
        : (search: PhraseAddressSearch, passphrase: string) =>
            matcher.owner(run, search, passphrase, show);
    const terms = await this.#confirmationTerms(run, matcherOwner);
    const parameters = await run.step(() => this.#engine.coreParameters());
    const repairWordCount = selectedRepairCount("mhfe-rekey-repair-count", parameters);
    // Both PIMs are settled before any review or work, each named for its container.
    const newPim = this.#newPim.settled(parameters.maxPim, "New container: ");
    const old = await this.#old.reviewed(run, "Old container: ");
    if ("wait" in old) return old;
    required<HTMLElement>("#mhfe-rekey-keep-old").textContent = KEEP_FOR_OTHER_WALLETS;
    const typed = this.#newPasswordChoice.passwords();
    const fresh = await this.#newReview.choose(run, typed.password, typed.repeat);
    if ("wait" in fresh) return fresh;
    // The new password's review came after the old one's.
    this.#old.review.assertCurrent(old.choice);
    // The first stage opens the old container, at its PIM.
    const stages = new StageProgress(REKEY_STAGES, parameters.rounds).expectStage(
      this.#engine.stageSeconds(old.settings.pim),
    );
    progress = stages;
    this.#old.review.assertCurrent(old.choice);
    this.#newReview.assertCurrent(fresh);

    const sealed = await run.step(() =>
      client.rekey({
        container: facts.container,
        words,
        ...old.settings,
        newPassword: typed.password,
        newPasswordRepeat: typed.repeat,
        newPasswordRepair: fresh.repair,
        newPim,
        repairWordCount,
        ...terms,
        onProgress: progressCallback(
          run,
          stages,
          this.#status,
          this.#old.password.input,
          ...this.#newPasswordChoice.inputs(),
          this.#reference.passphrase.input,
        ),
        onUnverified: (result) => run.publish(() => this.#result.unverified(result)),
        // After AMBIGUOUS_LENGTH or LENGTH_DIFFERS: confirm again on the same recovery. The
        // built-in check alone does not confirm it, so the choice of a reference stays shown when
        // a kind is chosen, as after such a refusal, until another container is read.
        onConfirmAgain: ({ error, ownerLengths }) => {
          this.#referenceRequired = true;
          this.#showConfirmation();
          return this.#confirmAgain.ask(error, ownerLengths, matcherOwner);
        },
      }),
    );
    // The 16-bit wallet check of a recovered 24-word reading, said only when it passes, as mhfe
    // rekey says it; it never confirmed the change.
    const { walletCheckBits } = await run.step(() => this.#engine.walletParameters());
    await this.#result.seal(
      sealed,
      {
        verified: "Checked: the new container turns back into the recovered phrase.",
        oldBackup: "the old container phrase still opens the wallet with the old password",
        ...(sealed.walletCheck === true
          ? { recovered: rekeyPassesWalletCheck(walletCheckBits) }
          : {}),
        next: "rehearse the new container phrase in Decrypt or Check, best on another day",
        ...(typed.made === undefined ? {} : { password: typed.made }),
      },
      run,
    );
    this.#newPasswordChoice.forget();
    // Without a built-in check, the rehearsal compares the new container with the phrase the owner
    // or the Wallet Matcher's search confirmed: its fingerprint, kept from the comparison.
    const confirmed = sealed.builtInCheck
      ? undefined
      : (this.#ownerCheck.confirmedFingerprint ?? this.#matcher?.confirmedFingerprint);
    this.#status.textContent =
      `Password changed in ${stages.elapsed()}.` +
      (confirmed === undefined
        ? ""
        : ` Rehearse the new container phrase: its recovery must show fingerprint ${confirmed}.`);
  }

  /**
   * The built-in check where the container has one at this length, otherwise the user's choice,
   * with the answer about the wallet's BIP39 passphrase. Only an address or a fingerprint takes
   * the passphrase itself, and only from a wallet said to have one: the package's
   * MhfeRekeyConfirmation. An address MHFE does not compare is admitted for the Wallet Matcher's
   * search now, before any work, which confirms in the owner's place with the same passphrase.
   */
  async #confirmationTerms(
    run: MhfeRun,
    matcherOwner: MatcherOwner | undefined,
  ): Promise<MhfeRekeyConfirmation> {
    const walletHasPassphrase = this.#walletPassphrase.required();
    this.#walletHasPassphrase = walletHasPassphrase;
    if (this.#confirmationKind() === "builtInCheck")
      return { confirmation: { builtInCheck: true }, walletHasPassphrase };
    if (this.#reference.kind === "owner")
      return {
        confirmation: { owner: (check) => this.#ownerCheck.ask(check) },
        walletHasPassphrase,
      };
    const route =
      this.#reference.kind === "address"
        ? await run.step(() => this.#reference.addressRoute())
        : undefined;
    const passphrase = walletHasPassphrase ? this.#reference.passphrase.value : "";
    // An empty one would compare the wallet without a passphrase, which the answer rules out.
    if (walletHasPassphrase && passphrase === "")
      throw new Error("Type the wallet's BIP39 passphrase, or answer that it has none.");
    if (route?.kind === "matcher" && matcherOwner !== undefined)
      return {
        confirmation: { owner: matcherOwner(route.search, passphrase) },
        walletHasPassphrase,
      };
    const confirmation =
      route?.kind === "mhfe" ? route.reference : this.#reference.walletReference();
    if (!walletHasPassphrase) return { confirmation, walletHasPassphrase };
    return { confirmation, passphrase, walletHasPassphrase };
  }

  #fail(cause: unknown): void {
    this.#result.failed(cause);
    // The Wallet Matcher's search answered in the owner's place: its miss is said as a check's.
    const missed = this.#matcher?.missed(cause);
    if (missed !== undefined) {
      this.#status.textContent = missed;
      return;
    }
    // The built-in check alone does not confirm this recovery: several lengths pass, the check
    // contradicts the length given, or the length is detected. The page asks for an address, the
    // fingerprint or the owner, and the person presses again.
    if (cause instanceof MhfeError && REFERENCE_CODES.has(cause.code)) {
      this.#referenceRequired = true;
      this.#reference.reset();
      this.#showConfirmation();
    }
  }
}
