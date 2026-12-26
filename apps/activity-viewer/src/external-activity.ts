import { PublicExportSession } from "@ckd/export/public-export-session.js";
import { groupedCount } from "@ckd/export/amount-text.js";
import { downloadBlob } from "@ckd/export/download.js";
import { emptyRecoveryHistory } from "@ckd/network-boundary/recovery-history.js";
import { createPublicActivityExport, type PublicActivityExport } from "./export-public.js";
import type { PublicDataNetwork, RecoveryHistory } from "@ckd/public-data-providers/types.js";
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import { ProviderKeyField } from "@ckd/ui/provider-key-field.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { requireQueryElement } from "@ckd/ui/dom.js";
import type { FullSelfTestParts } from "@ckd/ui/full-self-test-control.js";
import { adapterSelfTests } from "./adapter-self-tests.js";
import { CANCELLED_DETAIL, stoppedDetail, type LookupDiagnostics } from "./diagnostics-panel.js";
import {
  assertBatchWithinLimit,
  assertLookupTextSize,
  distinctViewerBatchInputs,
  mapViewerBatchTasks,
  parseViewerConcurrency,
} from "./batch.js";
import { resultCard, transactionCard } from "./external-result-cards.js";
import {
  atCommonScale,
  completenessText,
  countedOnce,
  countedWhereRead,
  loadedNoun,
  loadedBalance,
  lookupProof,
  resultHelpText,
  summaryStats,
} from "./external-result-summary.js";
import { HistoryLimitField } from "./history-limit-field.js";
import { readLookupInput, type LookupForm } from "./lookup-input.js";
import type { QueryScope, ViewerQueryFields } from "./query-fields.js";

export interface ExternalActivityHostView {
  /** The lookup fields: in the page, or in the Orchard boundary of a build with Dash. */
  readonly fields: ViewerQueryFields;
  canStartQuery(): boolean;
  isQueryRunning(): boolean;
  setExternalRunning(value: boolean): void;
  /** Shows that the address checks passed, in the passport's Self-test cell. */
  showAddressChecksPassed(checks: readonly string[]): void;
  /** Shows the address check that failed, under the passport's grid and in its Self-test cell. */
  showAddressChecksFailed(cause: unknown): void;
  /** The parts of the page's full self-test, which the address checks join. */
  readonly fullSelfTestParts: FullSelfTestParts;
  /**
   * Gives Clear all to the external lookups while `owns()` holds; a host with a Clear of its own
   * leaves the page alone then.
   */
  handOverClear(owns: () => boolean): void;
  /** Retires the last query's results: the result panel, the batch's list and the diagnostics. */
  clearResults(): void;
  /** The diagnostics panel, as these lookups report to it: they count no requests. */
  readonly lookupDiagnostics: LookupDiagnostics;
}

export interface AddressResult {
  coin: string;
  address: string;
  /**
   * The current balance; null where its provider failed (a stablecoin's network read with others),
   * which the history's note explains and no total counts.
   */
  balanceAtomic: bigint | null;
  /**
   * The decimal places of this result's amounts where they are not its coin's (a stablecoin's on
   * its network, such as Stellar's 7 or the places an XRP Ledger amount needs); absent otherwise.
   */
  decimals?: number;
  /** Where the result is a stablecoin's on one of its networks: the network and the token's id. */
  token?: {
    readonly network: string;
    readonly networkName: string;
    readonly id: string;
    readonly feeCoin: string;
  };
  nonce: bigint | null;
  blockHeight: bigint | null;
  /**
   * Where the network numbers its accounts apart from the address (Hedera's 0.0.N): the accounts the
   * address found with their balances, which `balanceAtomic` sums; absent on other coins.
   */
  accounts?: readonly { readonly id: string; readonly balance: bigint }[];
  /** The deleted accounts the address found there, by number; absent where it found none. */
  deletedAccounts?: readonly string[];
  /** The count of native assets the address holds, where the coin has them (Cardano's). */
  assetCount?: number;
  /**
   * The native assets held, where the coin has them (Cardano's): each unit with its exact quantity
   * as decimal text, and whether the provider's list is whole. The JSON export's exact form of
   * them, since `details` is display text (0.1.5 Viewer review L-3).
   */
  assets?: {
    readonly complete: boolean;
    readonly held: readonly { readonly unit: string; readonly quantity: string }[];
  };
  /**
   * A stake account's withdrawable rewards in atomic units as decimal text, and the pool and the
   * DRep it delegates to, or null (a Cardano stake address); absent for other results.
   */
  stake?: {
    readonly withdrawableAtomic: string;
    readonly pool: string | null;
    readonly drep: string | null;
  };
  /**
   * The value whose lookup already counts this one's balance and totals, where one does (the stake
   * address that a Cardano address names): when both are loaded, the summary counts them once.
   * Absent where that lookup was loaded and read no balance (countedWhereRead).
   */
  includedIn?: string;
  /** The coin's own rows of the card, after the shared ones: Cardano's stake key and assets. */
  details?: readonly (readonly [string, string])[];
  /** The address's newest transactions, newest first, where the lookup read them (Cardano's). */
  transactions?: readonly PublicTransactionRecord[];
  history: RecoveryHistory;
}

/**
 * The result of `address` on `coin` whose read failed: its balance, nonce and height unknown, never
 * zero, so that no total counts it; `history` is unavailable, and its note says why.
 */
export function unreadResult(
  coin: string,
  address: string,
  history: RecoveryHistory,
): AddressResult {
  return { coin, address, balanceAtomic: null, nonce: null, blockHeight: null, history };
}

/** One transaction as the looked-up address saw it, its amounts in the coin's atomic unit. */
export interface PublicTransactionRecord {
  readonly hash: string;
  readonly height: number;
  /** The block's time, ISO 8601 in UTC. */
  readonly time: string;
  readonly direction: "received" | "sent" | "self" | "related";
  /** False for a transaction whose script failed, which took its collateral instead. */
  readonly valid: boolean;
  readonly receivedAtomic: string;
  readonly sentAtomic: string;
  /** receivedAtomic − sentAtomic, as signed decimal text. */
  readonly netAtomic: string;
  /** The transaction's fee where the address funded it; null otherwise. */
  readonly feeAtomic: string | null;
  /** How many native assets the transaction changed the address's holding of. */
  readonly assetsMoved: number;
}

/**
 * What a lookup passes to a coin's read besides the value: the history entries to load, and what
 * hears a wait of the coin's provider as the status the page shows.
 */
export interface QueryOptions {
  readonly historyLimit?: number;
  readonly onWait?: (status: string) => void;
}

/** How a lookup of a coin reads one checked value. */
type AddressQuery = Pick<ExternalActivityAdapter, "query" | "queryAll">;

/**
 * The person's own provider key that a coin's reads need (Cardano's Demeter API key): the page's
 * field for it (ProviderKeyField), shown while the coin is selected, with the notice of what the
 * person needs, and the query that reads with the key.
 */
export interface ProviderKeyNeed {
  /** The id of the field; its toggle is `${fieldId}-toggle` and its block `${fieldId}-block`. */
  readonly fieldId: string;
  /** What a person needs before a lookup can start, shown in `${fieldId}-notice`. */
  readonly notice: string;
  /**
   * The lookup's query with the key that `text` holds, read once at the start of a lookup; throws,
   * before any request, a refusal that does not repeat the text.
   */
  open(text: string): AddressQuery;
}

/** A coin of the Viewer besides Dash: its lookup check (LookupForm) and how it is read. */
export interface ExternalActivityAdapter extends LookupForm {
  label: string;
  asset: string;
  decimals: number;
  /** The networks the coin offers; Testnet is disabled for a coin without one. */
  networks: readonly PublicDataNetwork[];
  /** Whether address history is read; without it only the balance (and nonce) are loaded. */
  readsHistory: boolean;
  /** The label of the account's nonce or sequence line, where the coin's accounts have one. */
  nonceLabel?: string;
  /** What a person enters, where it is not a public address (NEAR's public key). */
  inputName?: string;
  /** The sentence added to a refusal of private-looking input, saying what to enter instead. */
  privateMaterialHint?: string;
  singlePlaceholder: string;
  batchPlaceholder: string;
  dedupeKey(value: string): string;
  query(
    address: string,
    network: PublicDataNetwork,
    signal: AbortSignal,
    options?: QueryOptions,
  ): Promise<AddressResult>;
  /**
   * Where one value reads as several results (a stablecoin's address on each of its networks that
   * takes it): all of them, which a lookup shows in place of `query`'s one.
   */
  queryAll?(
    address: string,
    network: PublicDataNetwork,
    signal: AbortSignal,
    options?: QueryOptions,
  ): Promise<readonly AddressResult[]>;
  /** What the input's help says a lookup loads, where the coin's own words say it better. */
  lookupHelp?: string;
  /** The known answers of the address checks, at startup; throws when one differs. */
  selfTest(): readonly string[];
  /**
   * What the page says when every lookup's history is complete, where the coin reads less than a
   * complete history (Cardano's lifetime totals with only an address's newest transactions).
   */
  completeHistoryText?: string;
  /**
   * The bounds of the page's "Newest history entries to load" field, where the coin reads that many
   * of an address's transactions (Cardano); the field shows them, and the note of what the limit
   * costs, while the coin is selected.
   */
  historyLimit?: {
    readonly minimum: number;
    readonly maximum: number;
    readonly defaultLimit: number;
    readonly note: string;
  };
  /** Where the coin's reads need the person's own provider key; its lookups then go through it. */
  providerKey?: ProviderKeyNeed;
}

/** What a lookup of `adapter` reads besides any history: the balance, and its nonce or sequence. */
function stateRead(adapter: Pick<ExternalActivityAdapter, "nonceLabel">): string {
  return adapter.nonceLabel === undefined
    ? "balance"
    : `balance and ${adapter.nonceLabel.toLowerCase()}`;
}

/** What a person enters for `adapter`: a public address, unless the coin names another form. */
function inputName(adapter: Pick<ExternalActivityAdapter, "inputName">): string {
  return adapter.inputName ?? "public address";
}

function required<T extends HTMLElement>(document: Document, selector: string): T {
  return requireQueryElement<T>(document, selector, "Activity Viewer template");
}

/** The page elements that the lookups of the coins besides Dash read and write. */
function externalElements(document: Document) {
  const element = <T extends HTMLElement = HTMLElement>(selector: string): T =>
    required<T>(document, selector);
  return {
    coin: element<HTMLSelectElement>("#viewer-coin"),
    network: element<HTMLSelectElement>("#viewer-network"),
    form: element<HTMLFormElement>("#viewer-form"),
    inputLabel: element<HTMLLabelElement>("#viewer-input-label"),
    inputHelp: element("#viewer-input-help"),
    scanLabel: element("#scan-button-label"),
    cancelButton: element<HTMLButtonElement>("#cancel-button"),
    status: element("#viewer-status"),
    error: element("#viewer-error"),
    results: element("#viewer-results"),
    resultsHeading: element("#viewer-results-heading"),
    resultsDescription: element("#viewer-results-description"),
    summary: element("#viewer-summary"),
    activity: element("#viewer-activity"),
    completeness: element("#viewer-completeness"),
    ledgerTitle: element("#viewer-ledger-title"),
    ledgerOrder: element("#viewer-ledger-order"),
    resultHelp: element("#viewer-result-help"),
    exportActions: element("#viewer-export-actions"),
    detectionTabs: element(".viewer-detection-tabs"),
    advancedModes: element("#viewer-advanced-modes"),
    capability: element("#viewer-capability-controls"),
    privacyChip: element("#viewer-privacy-chip"),
  };
}

type ExternalElements = ReturnType<typeof externalElements>;

/**
 * The fields read as the public input of `selected`, or, without one, as Dash's: the network menu,
 * the labels, help and button text of the coin, and the Dash controls shown or hidden. Dash starts
 * in Auto detection when `entered` from another coin; a network or input-mode change keeps the type
 * the person chose (AUD-042-UI004).
 */
function presentCoin(
  document: Document,
  elements: ExternalElements,
  host: Pick<ExternalActivityHostView, "fields" | "lookupDiagnostics">,
  selected: ExternalActivityAdapter | null,
  { batchMode, entered }: { readonly batchMode: boolean; readonly entered: boolean },
): void {
  const { fields } = host;
  const { network, privacyChip } = elements;
  const mainnet = network.options[0];
  const testnet = network.options[1];
  const privacyText = privacyChip.lastChild;
  if (mainnet === undefined || testnet === undefined || privacyText === null)
    throw new Error(
      "The Viewer page lost its Mainnet or Testnet option, or the privacy chip text.",
    );
  // The fields are read as the selected coin's public input; with Dash, as its selected type.
  fields.selectCoin(selected?.id ?? null, network.value as PublicDataNetwork);
  if (selected === null) {
    testnet.disabled = false;
    elements.detectionTabs.hidden = false;
    if (entered) document.querySelector<HTMLButtonElement>('[data-detection-mode="auto"]')?.click();
    fields.refresh();
    return;
  }
  elements.detectionTabs.hidden = true;
  elements.advancedModes.hidden = true;
  elements.capability.hidden = true;
  mainnet.textContent = "Mainnet";
  testnet.textContent = "Testnet";
  // Most EVM networks have no testnet here: Mainnet stays the only choice.
  testnet.disabled = !selected.networks.includes("testnet");
  if (testnet.disabled && network.value === "testnet") {
    network.value = "mainnet";
    fields.selectCoin(selected.id, "mainnet");
  }
  presentCoinInput(elements, fields, selected, batchMode);
  privacyText.textContent = " Public address lookup";
  host.lookupDiagnostics.setMode(selected.id, network.value);
}

/** The label, placeholders, help and button text of `selected`'s fields. */
function presentCoinInput(
  elements: ExternalElements,
  fields: ViewerQueryFields,
  selected: ExternalActivityAdapter,
  batchMode: boolean,
): void {
  const label = `${selected.label} ${inputName(selected)}`;
  elements.inputLabel.textContent = label;
  // The field in the Orchard boundary takes the same name for assistive technology.
  fields.setLabel(label);
  fields.setPlaceholders(selected.singlePlaceholder, selected.batchPlaceholder);
  elements.inputHelp.textContent =
    selected.lookupHelp ??
    (selected.readsHistory
      ? `Loads current ${selected.asset} balance and confirmed lifetime address history. Only public addresses are sent to fixed network providers.`
      : `Loads current ${selected.asset} ${stateRead(selected)}; ${selected.label} address history is not read. Only public values are sent to fixed network providers.`);
  elements.scanLabel.textContent = batchMode
    ? `Load ${selected.label} address batch`
    : `Load ${selected.label} address activity`;
}

/** Shows `loaded` lookups of `metadata`'s coin: the summary, the cards and the diagnostics. */
function renderResults(
  document: Document,
  elements: ExternalElements,
  diagnostics: LookupDiagnostics,
  metadata: ExternalActivityAdapter,
  loaded: readonly AddressResult[],
): void {
  // The summary adds amounts of one unit, written at the most decimal places any result has.
  const common = atCommonScale(metadata, loaded);
  const counted = countedOnce(common.loaded);
  const summed = loadedBalance(counted);
  const count = groupedCount(loaded.length);
  const [only] = loaded;
  elements.resultsHeading.textContent = `${metadata.label} address activity`;
  elements.resultsDescription.textContent =
    loaded.length === 1 && only !== undefined ? only.address : loadedNoun(loaded);
  elements.summary.replaceChildren(
    ...summaryStats(document, common.metadata, common.loaded, counted, summed.balance),
  );
  elements.ledgerTitle.textContent = "Address history summaries";
  elements.ledgerOrder.textContent = `${count} loaded`;
  elements.resultHelp.textContent = resultHelpText(loaded, summed, loaded.length - counted.length);
  elements.completeness.textContent = completenessText(metadata, loaded);
  elements.activity.replaceChildren(
    ...loaded.flatMap((item) => [
      resultCard(document, item, metadata),
      ...(item.transactions ?? []).map((record) => transactionCard(document, record, metadata)),
    ]),
  );
  diagnostics.finish(
    // A lookup that failed names no source.
    [
      ...new Set(loaded.map(({ history }) => history.source).filter((source) => source !== "")),
    ].join(" + "),
    lookupProof(metadata, loaded),
  );
  elements.status.textContent = `${metadata.label} activity loaded: ${loadedNoun(loaded)}.`;
}

/** What a lookup reads its values with: the network, its Cancel, its options, and how many at once. */
interface LookupRun {
  readonly network: PublicDataNetwork;
  readonly signal: AbortSignal;
  readonly options: QueryOptions;
  /** Whether the values are a batch's, which the page's "Inputs queried at once" bounds. */
  readonly batch: boolean;
  /** How many values are read at a time: the page's "Inputs queried at once" in a batch. */
  readonly concurrency: number;
}

/** The history of a value of `adapter`'s coin whose lookup failed with `cause`: unknown, not empty. */
function failedLookupHistory(adapter: ExternalActivityAdapter, cause: unknown): RecoveryHistory {
  const reason = cause instanceof Error ? cause.message : String(cause);
  return {
    ...emptyRecoveryHistory(adapter.asset, "", adapter.decimals),
    note: `The ${adapter.label} lookup failed (${reason}); the balance, received and sent totals, and dates are unknown.`,
  };
}

/**
 * Looks up each distinct account of `values` of `adapter`'s coin, `run.concurrency` at a time, and
 * gives their results in the order of `values`. In a batch, a lookup that fails leaves its value's
 * result unknown, with the reason, beside the others (AUD-042-UI005); a single lookup fails with
 * it. Once Cancel aborts `run.signal`, the whole lookup is refused as cancelled.
 */
async function loadAddresses(
  adapter: ExternalActivityAdapter,
  reader: AddressQuery,
  values: readonly string[],
  run: LookupRun,
): Promise<AddressResult[]> {
  const { network, signal, options } = run;
  const cancelled = (): DOMException => new DOMException("Query cancelled.", "AbortError");
  // An EVM account is its 20-byte address, independent of display casing.
  const unique = [...new Map(values.map((value) => [adapter.dedupeKey(value), value])).values()];
  const settled = await mapViewerBatchTasks(unique, run.concurrency, async (value) => {
    if (signal.aborted) throw cancelled();
    return reader.queryAll === undefined
      ? [await reader.query(value, network, signal, options)]
      : reader.queryAll(value, network, signal, options);
  });
  if (signal.aborted) throw cancelled();
  const failure = settled.find((result) => result.status === "rejected");
  if (!run.batch && failure?.status === "rejected") throw failure.reason;
  return unique.flatMap((value, index) => {
    const result = settled[index];
    return result?.status === "fulfilled"
      ? result.value
      : [unreadResult(adapter.id, value, failedLookupHistory(adapter, result?.reason))];
  });
}

/** The export of a coin's loaded results: its state, and its three buttons. */
class ExternalExport {
  readonly #session: PublicExportSession;
  readonly #elements: ExternalElements;
  readonly #buttons: readonly { format: "csv" | "xlsx" | "json"; button: HTMLButtonElement }[];
  #state: PublicActivityExport | null = null;
  #exporting = false;

  constructor(document: Document, host: ExternalActivityHostView, elements: ExternalElements) {
    this.#session = PublicExportSession.forHost(host);
    this.#elements = elements;
    this.#buttons = (["csv", "xlsx", "json"] as const).map((format) => ({
      format,
      button: required<HTMLButtonElement>(document, `#viewer-export-${format}`),
    }));
  }

  /** Offers `state` for export, or nothing; an export still running no longer holds the buttons. */
  replace(state: PublicActivityExport | null): void {
    this.#state = state;
    this.#session.replace(state);
    this.#setBusy(false);
    this.#elements.exportActions.hidden = state === null;
  }

  /** Takes the buttons' clicks while `active()`: while a coin besides Dash is selected. */
  install(active: () => boolean): void {
    for (const { format, button } of this.#buttons)
      button.addEventListener(
        "click",
        (event) => {
          if (!active()) return;
          event.stopImmediatePropagation();
          this.#export(format);
        },
        true,
      );
  }

  #setBusy(busy: boolean): void {
    this.#exporting = busy;
    this.#elements.exportActions.setAttribute("aria-busy", String(busy));
    for (const { button } of this.#buttons) button.disabled = busy || this.#state === null;
  }

  #export(format: "csv" | "xlsx" | "json"): void {
    const state = this.#state;
    if (state === null || this.#exporting) return;
    const ticket = this.#session.begin(state);
    if (ticket === null) return;
    this.#setBusy(true);
    const { status, error } = this.#elements;
    void createPublicActivityExport(state, format)
      .then((file) => {
        if (this.#state !== state || !this.#session.owns(ticket, state)) return;
        downloadBlob(file.blob, file.filename);
        status.textContent = `Exported ${file.filename}. Only loaded public data is included.`;
        status.hidden = false;
      })
      .catch((cause) => {
        // A failure of an export of results replaced meanwhile is not theirs (AUD-024-API004).
        if (this.#state !== state || !this.#session.owns(ticket, state)) return;
        error.textContent = `Export failed: ${cause instanceof Error ? cause.message : String(cause)}`;
        error.hidden = false;
      })
      .finally(() => {
        if (this.#session.finish(ticket, state)) this.#setBusy(false);
      });
  }
}

/** The lookup of a coin besides Dash: one at a time, its input, its requests and its results. */
class ExternalLookup {
  readonly #document: Document;
  readonly #host: ExternalActivityHostView;
  readonly #elements: ExternalElements;
  readonly #export: ExternalExport;
  readonly #keyFields: ReadonlyMap<string, ProviderKeyField>;
  /** Gives the selected coin's controls back after a run (the page's own rules reset them). */
  readonly #afterRun: () => void;
  #active: { controller: AbortController; cleared: boolean } | null = null;

  constructor(
    document: Document,
    host: ExternalActivityHostView,
    elements: ExternalElements,
    exports: ExternalExport,
    keyFields: ReadonlyMap<string, ProviderKeyField>,
    afterRun: () => void,
  ) {
    this.#document = document;
    this.#host = host;
    this.#elements = elements;
    this.#export = exports;
    this.#keyFields = keyFields;
    this.#afterRun = afterRun;
  }

  /** Whether a lookup's requests are running. */
  get running(): boolean {
    return this.#active !== null;
  }

  /** Retires the last query's outcome: its results, its export and its diagnostics. */
  retire(): void {
    this.#host.clearResults();
    this.#export.replace(null);
  }

  /** Looks up the fields of `selected`'s coin in `mode` on the selected network, and shows them. */
  async run(selected: ExternalActivityAdapter, mode: QueryScope): Promise<void> {
    if (this.#active !== null) return;
    // The lookup owns the page from here: a second submit while its input is read (a round trip
    // to the Orchard boundary in a build with Dash) starts nothing, and Clear or Cancel stops it.
    const operation = { controller: new AbortController(), cleared: false };
    this.#active = operation;
    try {
      await this.#load(selected, mode, operation);
    } finally {
      if (this.#active === operation) {
        this.#active = null;
        this.#host.setExternalRunning(false);
        this.#afterRun();
      }
    }
  }

  /** The body of run: reads the input and the key, then loads and shows the lookups. */
  async #load(
    selected: ExternalActivityAdapter,
    mode: QueryScope,
    operation: { controller: AbortController; cleared: boolean },
  ): Promise<void> {
    this.#elements.error.hidden = true;
    this.retire();
    const network = this.#elements.network.value as PublicDataNetwork;
    // The limit and the concurrency as submitted: the coin menu stays open while the input is read.
    const limitText =
      this.#document.querySelector<HTMLInputElement>("#viewer-history-limit")?.value;
    // A build without Dash drops the batch controls: with nothing chosen, its batches run one
    // lookup at a time, as they did before the choice applied to them (AUD-042-UI005).
    const concurrencyText =
      this.#document.querySelector<HTMLSelectElement>("#viewer-batch-concurrency")?.value ?? "1";
    const values = await this.#read(selected, network, mode, operation);
    if (values === null || operation.controller.signal.aborted) return;
    // Coin and Network stay open while the input is read: a change there ends this lookup, so that
    // the page never shows one coin's results under another selection.
    if (this.#elements.coin.value !== selected.id || this.#elements.network.value !== network)
      return;
    const limit = this.#options(selected, limitText);
    if (limit === null) return;
    const options: QueryOptions = {
      ...limit,
      onWait: (status) => {
        if (!operation.controller.signal.aborted) this.#elements.status.textContent = status;
      },
    };
    const reader = this.#reader(selected);
    if (reader === null) return;
    this.#host.setExternalRunning(true);
    this.#announce(selected, values.length);
    try {
      const loaded = countedWhereRead(
        await loadAddresses(selected, reader, values, {
          network,
          signal: operation.controller.signal,
          options,
          batch: mode === "batch",
          // A single lookup reads one value.
          concurrency: mode === "batch" ? parseViewerConcurrency(concurrencyText) : 1,
        }),
      );
      renderResults(this.#document, this.#elements, this.#host.lookupDiagnostics, selected, loaded);
      this.#export.replace({
        coin: selected.id,
        asset: selected.asset,
        decimals: selected.decimals,
        network,
        mode,
        results: loaded,
      });
      this.#elements.results.hidden = false;
    } catch (cause) {
      if (operation.cleared) return;
      if (operation.controller.signal.aborted) {
        this.#elements.status.textContent = "Query cancelled.";
        this.#host.lookupDiagnostics.fail(CANCELLED_DETAIL);
        return;
      }
      const message = cause instanceof Error ? cause.message : String(cause);
      this.#showError(message);
      this.#host.lookupDiagnostics.fail(stoppedDetail(message));
    }
  }

  /** Stops the running lookup's requests. */
  cancel(): void {
    this.#active?.controller.abort();
  }

  /** Stops the running lookup, empties the fields and hides its results and messages. */
  clear(): void {
    if (this.#active !== null) {
      this.#active.cleared = true;
      this.#active.controller.abort();
    }
    this.#host.fields.clear();
    this.retire();
    this.#elements.error.hidden = true;
    this.#elements.status.hidden = true;
  }

  /** Shows `message` as the lookup's error, in place of its status. */
  #showError(message: string): void {
    this.#elements.error.textContent = message;
    this.#elements.error.hidden = false;
    this.#elements.status.hidden = true;
  }

  /**
   * The values of a lookup of `selected`'s coin, screened and read as its public input; null when
   * the input is refused, after the refusal is shown and private material erased.
   */
  async #read(
    selected: ExternalActivityAdapter,
    network: PublicDataNetwork,
    mode: QueryScope,
    operation: { readonly controller: AbortController; readonly cleared: boolean },
  ): Promise<string[] | null> {
    // Clear, Cancel or another coin or network ends the lookup while its input is read: what the
    // read gives then belongs to no lookup on the page and shows nothing (AUD-035-API002).
    const ended = (): boolean =>
      operation.cleared ||
      operation.controller.signal.aborted ||
      this.#elements.coin.value !== selected.id ||
      this.#elements.network.value !== network;
    let values: string[];
    try {
      const input = await this.#host.fields.lookupText(network, mode);
      assertLookupTextSize(input, mode);
      values = readLookupInput(input, selected, network);
      // The limit counts the batch's distinct lines, as the Orchard boundary counts them.
      if (mode === "batch") assertBatchWithinLimit(distinctViewerBatchInputs(input).length);
    } catch (cause) {
      const privateMaterial = isPrivateMaterialError(cause);
      // Private material is erased from the fields even when the lookup has ended.
      if (privateMaterial) this.#host.fields.clear();
      if (ended()) return null;
      const hint =
        privateMaterial && selected.privateMaterialHint !== undefined
          ? ` ${selected.privateMaterialHint}`
          : "";
      this.#showError(
        `${cause instanceof Error ? cause.message : "Invalid public address input."}${hint}`,
      );
      return null;
    }
    if (values.length === 0) {
      if (ended()) return null;
      this.#elements.error.textContent = `Enter a ${selected.label} ${inputName(selected)}.`;
      this.#elements.error.hidden = false;
      return null;
    }
    return values;
  }

  /**
   * The history entries to load, `text` of the page's field, where `selected` reads them; null when
   * it is no whole number within the coin's bounds, after the refusal is shown.
   */
  #options(selected: ExternalActivityAdapter, text: string | undefined): QueryOptions | null {
    const bounds = selected.historyLimit;
    if (bounds === undefined) return {};
    const limit = Number(text);
    if (!Number.isSafeInteger(limit) || limit < bounds.minimum || limit > bounds.maximum) {
      this.#showError(
        `Newest history entries to load: enter a whole number from ${bounds.minimum} to ${bounds.maximum} for ${selected.label}.`,
      );
      return null;
    }
    return { historyLimit: limit };
  }

  /**
   * How the lookup reads `selected`'s values: with the provider key of its field, read once here,
   * where the coin needs one; null when the key is refused, after the refusal is shown.
   */
  #reader(selected: ExternalActivityAdapter): AddressQuery | null {
    const need = selected.providerKey;
    if (need === undefined) return selected;
    try {
      const field = this.#keyFields.get(need.fieldId);
      if (field === undefined) throw new Error("This page has no field for the provider key.");
      return field.read((text) => need.open(text));
    } catch (cause) {
      this.#showError(cause instanceof Error ? cause.message : "The provider key was refused.");
      return null;
    }
  }

  /** Says what the lookup of `count` values of `selected`'s coin loads, and starts its diagnostics. */
  #announce(selected: ExternalActivityAdapter, count: number): void {
    const { status } = this.#elements;
    status.textContent = `Loading ${groupedCount(count)} ${selected.label} address${count === 1 ? "" : "es"}…`;
    status.hidden = false;
    this.#host.lookupDiagnostics.start(
      selected.readsHistory
        ? "Validating public addresses and loading current state plus confirmed lifetime history."
        : `Validating public values and loading current ${stateRead(selected)}; address history is not read.`,
    );
  }
}

/**
 * Installs the lookups of the coins besides Dash on the Viewer's page: the coin menu, the submit,
 * Cancel and Clear handlers, and the export buttons, while such a coin is selected.
 */
export function installExternalActivity(
  document: Document,
  view: ExternalActivityHostView,
  adapters: readonly ExternalActivityAdapter[],
): void {
  const adapterById = new Map(adapters.map((adapter) => [adapter.id, adapter]));
  const elements = externalElements(document);
  let selfTest = adapterSelfTests(adapters);
  if ("failure" in selfTest) view.showAddressChecksFailed(selfTest.cause);
  else view.showAddressChecksPassed(selfTest.checks);
  // The full self-test runs the address checks again; a failure closes lookups as at startup.
  view.fullSelfTestParts.add(async () => {
    const rerun = adapterSelfTests(adapters);
    if (!("failure" in rerun)) return rerun.checks.map((name) => ({ name }));
    selfTest = rerun;
    throw rerun.cause;
  });
  const exports = new ExternalExport(document, view, elements);
  const keyFields = new Map(
    adapters.flatMap(({ providerKey }) =>
      providerKey === undefined
        ? []
        : [
            [
              providerKey.fieldId,
              ProviderKeyField.install(document, providerKey.fieldId, providerKey.notice),
            ] as const,
          ],
    ),
  );
  const history = new HistoryLimitField(document);
  const externalCoin = (): ExternalActivityAdapter | null =>
    adapterById.get(elements.coin.value) ?? null;
  const lookup = new ExternalLookup(document, view, elements, exports, keyFields, () =>
    history.present(externalCoin()),
  );
  const queryMode = (): QueryScope =>
    document.querySelector('[data-query-mode="batch"].active') === null ? "single" : "batch";
  // The coin the page was last presented for; none before the first presentation.
  let presentedCoin: string | null = null;
  // A coin, network or input mode changed: the last query's outcome goes with it, whichever coin
  // left it (AUD-042-API009, AUD-042-UI009).
  const configure = (): void => {
    if (view.isQueryRunning()) return;
    lookup.retire();
    const selected = externalCoin();
    // Before Dash's own presentation, which presentCoin applies when Dash is selected.
    history.present(selected);
    const coin = elements.coin.value;
    presentCoin(document, elements, view, selected, {
      batchMode: queryMode() === "batch",
      entered: coin !== presentedCoin,
    });
    presentedCoin = coin;
    // A coin's key field shows while it is selected; switching away keeps the value until Clear.
    for (const fieldId of keyFields.keys())
      required(document, `#${fieldId}-block`).hidden = selected?.providerKey?.fieldId !== fieldId;
  };
  exports.install(() => externalCoin() !== null);
  elements.form.addEventListener(
    "submit",
    (event) => {
      const selected = externalCoin();
      if (selected === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (lookup.running || !view.canStartQuery()) return;
      if ("failure" in selfTest) {
        elements.error.textContent = selfTest.failure;
        elements.error.hidden = false;
        return;
      }
      void lookup.run(selected, queryMode());
    },
    true,
  );
  elements.cancelButton.addEventListener(
    "click",
    (event) => {
      if (!lookup.running) return;
      event.stopImmediatePropagation();
      lookup.cancel();
    },
    true,
  );
  // Clear all (ClearButtons) empties the key fields whichever coin is selected, and clears the
  // lookup where it owns the page: while it runs, or while its coin is selected and no Dash query
  // runs. The owner is read from the running operation, even if script changes the disabled Coin
  // control; the host's own Clear stands aside while the lookup owns the page.
  const ownsPage = (): boolean =>
    lookup.running || (externalCoin() !== null && !view.isQueryRunning());
  view.handOverClear(ownsPage);
  WipeRegistry.of(document).register(document, () => {
    for (const field of keyFields.values()) field.clear();
    if (ownsPage()) lookup.clear();
  });
  elements.coin.addEventListener("change", () => queueMicrotask(configure));
  elements.network.addEventListener("change", () => queueMicrotask(configure));
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-query-mode]"))
    button.addEventListener("click", () => queueMicrotask(configure));
  queueMicrotask(configure);
}
