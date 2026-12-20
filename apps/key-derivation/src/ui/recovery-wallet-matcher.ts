import { WalletMatcherPlan, type MatcherSearchOutcome } from "@ckd/recovery/matcher-plan.js";
import { MatcherScope } from "@ckd/recovery/matcher-scope.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import { installNumberedInput, updateLineNumbers } from "@ckd/ui/dom.js";
import { MnemonicEntries } from "@ckd/core/mnemonic-entries.js";
import { textLines } from "@ckd/core/text-lines.js";
import { DerivationCancelledError } from "../workers/derive-client.js";
import { InputRevision } from "./recovery-input-revision.js";
import { RecoveryPanelRun } from "./recovery-panel-run.js";
import { MatcherResults } from "./matcher-results.js";
import { matcherCoinOptions } from "./matcher-coin-options.js";
import {
  installSecretToggle,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { IntegerInput } from "@ckd/core/validation.js";

/** The thin Matcher host owns current inputs, workers and the result it has published. */
export class WalletMatcher {
  readonly #context: RecoveryFeatureContext;
  readonly #root: HTMLElement;
  readonly #status: HTMLElement;
  readonly #button: HTMLButtonElement;
  readonly #cancel: HTMLButtonElement;
  readonly #seeds: HTMLTextAreaElement;
  readonly #passphrases: HTMLTextAreaElement;
  readonly #inputs: InputRevision;
  readonly #run: RecoveryPanelRun;
  #result: MatcherResults | undefined;
  /**
   * The plan of the search that is going, wiped as soon as its inputs are revoked: its loop waits
   * for a timer between phrases, which a page hidden into the back-forward cache never fires.
   */
  #searching: WalletMatcherPlan | undefined;

  /** Installs input/output adapters; WalletMatcherPlan owns admission and all computations. */
  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    this.#root = required("#wallet-matcher-results");
    this.#status = required("#wallet-matcher-status");
    this.#button = required("#run-wallet-matcher");
    this.#cancel = required("#cancel-wallet-matcher");
    this.#seeds = required("#matcher-seeds");
    this.#passphrases = required("#matcher-passphrases");
    this.#installFields();
    this.#inputs = new InputRevision(required("#wallet-matcher-panel"), () => this.#revoke());
    this.#inputs.bindPageLifetime();
    document.addEventListener("recovery-source-change", (event) => {
      if (event instanceof CustomEvent && event.detail === "matcher") this.#inputs.revise();
    });
    this.#run = new RecoveryPanelRun(context, this.#inputs, this.#button, this.#root);
    this.#button.addEventListener("click", () => void this.#search());
    this.#cancel.addEventListener("click", () => {
      this.#inputs.revise();
      this.#status.textContent = "Search cancelled.";
    });
  }

  #installFields(): void {
    installSecretToggle("#toggle-matcher-secrets", "#matcher-seeds, #matcher-passphrases", {
      subject: "seed phrases",
    });
    const coin = required<HTMLSelectElement>("#matcher-coin");
    const families = this.#context.registry.COIN_FAMILIES;
    coin.append(...matcherCoinOptions(coin.ownerDocument, families));
    const mainCoin = document.querySelector<HTMLSelectElement>("#coin")?.value;
    if (mainCoin !== undefined && families.some(({ id }) => id === mainCoin)) coin.value = mainCoin;
    const forceAll = required<HTMLInputElement>("#matcher-force-all");
    const change = required<HTMLInputElement>("#matcher-search-change");
    let preference = change.checked;
    change.addEventListener("change", () => {
      preference = change.checked;
    });
    // The note under the fields says what a token's search compares while a token is chosen; what
    // the search covers otherwise is in the "?" of the addresses.
    const scopeNote = required<HTMLElement>("#matcher-scope-note");
    // The addresses' label names a Dash Identity's HASH160 only while Dash is searched; a build
    // without Dash has no such part.
    const dashIdentity = document.querySelector<HTMLElement>("#matcher-dash-identity-label");
    const synchronize = (): void => {
      coin.disabled = forceAll.checked || families.length < 2;
      change.checked = forceAll.checked || preference;
      change.disabled = forceAll.checked;
      const tokenNote = forceAll.checked
        ? undefined
        : MatcherScope.tokenNote(this.#context.registry, coin.value);
      scopeNote.textContent = tokenNote ?? "";
      scopeNote.hidden = tokenNote === undefined;
      if (dashIdentity !== null) dashIdentity.hidden = !forceAll.checked && coin.value !== "dash";
    };
    forceAll.addEventListener("change", synchronize);
    coin.addEventListener("change", synchronize);
    synchronize();
    const gutter = required<HTMLElement>("#matcher-seed-lines");
    installNumberedInput(this.#seeds, gutter);
    installNumberedInput(this.#passphrases, required<HTMLElement>("#matcher-passphrase-lines"));
    installNumberedInput(
      required<HTMLTextAreaElement>("#matcher-addresses"),
      required<HTMLElement>("#matcher-address-lines"),
    );
    const normalize = (): void => {
      try {
        const entries = MnemonicEntries.parse(this.#seeds.value);
        if (entries.length === 0) return;
        // Compacting would move phrases away from the passphrases typed beside them: a search
        // refuses such a list instead.
        if (unpairedPhraseLine(this.#seeds.value, this.#passphrases.value) !== undefined) return;
        const normalized = entries.join("\n");
        if (normalized === this.#seeds.value) return;
        this.#seeds.value = normalized;
        updateLineNumbers(this.#seeds, gutter);
        this.#seeds.dispatchEvent(new Event("input", { bubbles: true }));
      } catch (cause) {
        this.#inputs.revise();
        this.#status.textContent =
          cause instanceof Error ? cause.message : "Mnemonic list parsing failed.";
      }
    };
    this.#seeds.addEventListener("blur", normalize);
    this.#seeds.addEventListener("paste", () => window.setTimeout(normalize, 0));
  }

  #plan(): WalletMatcherPlan {
    const linked = this.#context.linkedValue("matcher");
    if (linked === null) {
      const unpaired = unpairedPhraseLine(this.#seeds.value, this.#passphrases.value);
      if (unpaired !== undefined) throw new Error(unpaired);
    }
    // The plan refuses what is no whole number in its range, in its own words.
    const typed = (selector: string): number =>
      IntegerInput.wholeNumber(required<HTMLInputElement>(selector).value);
    return new WalletMatcherPlan(
      {
        source:
          linked === null
            ? { kind: "lists", phrases: this.#seeds.value, passphrases: this.#passphrases.value }
            : { kind: "linked", ...linked },
        targets: required<HTMLTextAreaElement>("#matcher-addresses").value,
        network: required<HTMLSelectElement>("#matcher-network").value,
        coin: required<HTMLSelectElement>("#matcher-coin").value,
        allCoins: required<HTMLInputElement>("#matcher-force-all").checked,
        change: required<HTMLInputElement>("#matcher-search-change").checked,
        accountStart: typed("#matcher-account-start"),
        accountEnd: typed("#matcher-account-end"),
        indexStart: typed("#matcher-index-start"),
        indexCount: typed("#matcher-index-count"),
      },
      this.#context,
    );
  }

  #revoke(): void {
    this.#run.revoke(new DerivationCancelledError("Wallet matcher cancelled."));
    this.#searching?.wipe();
    this.#searching = undefined;
    this.#result?.wipe();
    this.#result = undefined;
    this.#root.replaceChildren();
    this.#root.classList.remove("revealed");
    this.#status.textContent = "";
    this.#cancel.hidden = true;
  }

  async #search(): Promise<void> {
    const run = this.#run.begin();
    if (run === undefined) return;
    const { current } = run;
    this.#cancel.hidden = false;
    this.#status.textContent = "Validating recovery inputs…";
    try {
      using plan = this.#plan();
      if (!current()) return;
      this.#searching = plan;
      const outcome = await plan.search(
        run.worker(),
        current,
        (progress) => {
          if (current()) this.#status.textContent = WalletMatcherPlan.progressText(progress);
        },
        () => BrowserTurn.yield(),
      );
      if (!current() || outcome.kind === "stopped") return;
      const findings = outcome.findings;
      if (findings.length === 0)
        this.#root.textContent =
          "No supplied address was found in the selected account and index ranges.";
      else
        this.#result = new MatcherResults(
          this.#context,
          this.#root,
          this.#status,
          findings,
          current,
          () => this.#plan(),
        );
      if (outcome.unmatchedReceivers.length > 0) this.#root.append(unmatchedList(outcome));
      this.#status.textContent = `${findings.length} match${findings.length === 1 ? "" : "es"} found.`;
    } catch (cause) {
      if (current())
        this.#status.textContent = cause instanceof Error ? cause.message : "Wallet search failed.";
    } finally {
      this.#run.end(run);
      // A revoked run's plan was wiped and dropped by #revoke; a newer run may hold the field now.
      if (current()) {
        this.#searching = undefined;
        this.#cancel.hidden = true;
      }
    }
  }
}

/**
 * Why the passphrases cannot be paired with the phrases by numbered line, as the page promises, or
 * undefined. The plan pairs passphrase line N with the Nth phrase that MnemonicEntries reads, which
 * skips blank lines and joins a phrase wrapped over lines. So once a passphrase is typed, every
 * line up to the last phrase must hold one whole phrase, as in the multisig panel (R63 L-1).
 */
function unpairedPhraseLine(phrases: string, passphrases: string): string | undefined {
  if (textLines(passphrases).every((line) => line.length === 0)) return undefined;
  const words = (text: string): string => text.trim().split(/\s+/u).join(" ");
  const lines = textLines(phrases).map(words);
  while (lines.at(-1) === "") lines.pop();
  const entries = MnemonicEntries.parse(phrases);
  const place = lines.findIndex((line, index) => line !== words(entries[index] ?? ""));
  if (place === -1) return undefined;
  const problem = lines[place] === "" ? "is empty" : "does not hold one whole phrase";
  return `Phrase line ${place + 1} ${problem}. Each passphrase belongs to the phrase on its numbered line.`;
}

/**
 * The receivers of unified addresses with a finding that were not found, one line each: "Address 2:
 * its transparent receiver was not found in the searched accounts and index range."
 */
function unmatchedList(
  outcome: Extract<MatcherSearchOutcome, { kind: "complete" }>,
): HTMLUListElement {
  const list = document.createElement("ul");
  list.className = "matcher-unmatched-receivers";
  for (const { addressNumber, receiver } of outcome.unmatchedReceivers) {
    const item = document.createElement("li");
    item.textContent = `Address ${addressNumber}: its ${receiver} receiver was not found in the searched accounts and index range.`;
    list.append(item);
  }
  return list;
}

/** Matcher composition only; all operation state is owned by WalletMatcher. */
export const recoveryFeature: RecoveryFeature = {
  phraseSlot: {
    target: "matcher",
    panelId: "wallet-matcher-panel",
    phraseField: "#matcher-seeds",
    passphraseFields: ["#matcher-passphrases"],
    manualBlock: ".matcher-input-grid",
    linkedNote: "The matching BIP39 passphrase will be used when the search starts.",
  },
  install: (context) => {
    new WalletMatcher(context);
  },
};
