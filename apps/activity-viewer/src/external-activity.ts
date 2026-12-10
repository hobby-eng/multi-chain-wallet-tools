import { PublicExportSession } from "@ckd/export/public-export-session.js";
import { downloadBlob } from "@ckd/export/download.js";
import { createPublicActivityExport, type PublicActivityExport } from "./export-public.js";
import type { PublicDataNetwork, RecoveryHistory } from "@ckd/public-data-providers/types.js";
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import { ProviderKeyField } from "@ckd/ui/provider-key-field.js";
import { runPublicInputGuardSelfTest } from "@ckd/secret-boundary/public-input-guard-self-test.js";
import {
  assertBatchWithinLimit,
  assertLookupTextSize,
  distinctViewerBatchInputs,
} from "./batch.js";
import { formatAtomic, resultCard, stat } from "./external-result-cards.js";
import { readLookupInput, type LookupForm } from "./lookup-input.js";
import type { QueryScope, ViewerQueryFields } from "./query-fields.js";

export interface ExternalActivityHostView {
  /** The lookup fields: in the page, or in the Orchard boundary of a build with Dash. */
  readonly fields: ViewerQueryFields;
  canStartQuery(): boolean;
  isQueryRunning(): boolean;
  setExternalRunning(value: boolean): void;
}

export interface AddressResult {
  coin: string;
  address: string;
  balanceAtomic: bigint;
  nonce: bigint | null;
  blockHeight: bigint | null;
  /**
   * Where the network numbers its accounts apart from the address (Hedera's 0.0.N): the accounts the
   * address found with their balances, which `balanceAtomic` sums; absent on other coins.
   */
  accounts?: readonly { readonly id: string; readonly balance: bigint }[];
  /** The count of native assets the address holds, where the coin has them (Cardano's). */
  assetCount?: number;
  /**
   * The value whose lookup already counts this one's balance and totals, where one does (the stake
   * address that a Cardano address names): when both are loaded, the summary counts them once.
   */
  includedIn?: string;
  /** The coin's own rows of the card, after the shared ones: Cardano's stake key and assets. */
  details?: readonly (readonly [string, string])[];
  history: RecoveryHistory;
}

/** How a lookup of a coin reads one checked value. */
type AddressQuery = Pick<ExternalActivityAdapter, "query">;

/**
 * The person's own provider key that a coin's reads need (Cardano's Blockfrost project ID): the
 * page's field for it (ProviderKeyField), shown while the coin is selected, and the query that
 * reads with the key.
 */
export interface ProviderKeyNeed {
  /** The id of the field; its toggle is `${fieldId}-toggle` and its block `${fieldId}-block`. */
  readonly fieldId: string;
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
  query(address: string, network: PublicDataNetwork, signal: AbortSignal): Promise<AddressResult>;
  /** The known answers of the address checks, at startup; throws when one differs. */
  selfTest(): readonly string[];
  /**
   * What the page says when every lookup's history is complete, where the coin reads less than a
   * complete history (Cardano's lifetime totals without dates or transactions).
   */
  completeHistoryText?: string;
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

/**
 * The proof line of `loaded` lookups: the heights the account reads named; without any, confirmed
 * history where it was read, else the provider's current state, which claims no history.
 */
function lookupProof(
  adapter: Pick<ExternalActivityAdapter, "readsHistory">,
  loaded: readonly Pick<AddressResult, "blockHeight">[],
): string {
  const heights = [
    ...new Set(
      loaded.flatMap(({ blockHeight }) => (blockHeight === null ? [] : [blockHeight.toString()])),
    ),
  ];
  if (heights.length > 0) return `Account query heights ${heights.join(", ")}`;
  return adapter.readsHistory
    ? "Confirmed history"
    : "Current provider state; the provider reports no height";
}

/**
 * The current balance of `loaded` lookups: their sum, except that an account two lookups reached
 * (a Hedera account by its number and by its key, say) counts once, with its latest balance read.
 * How many distinct accounts more than one loaded lookup reached comes with it.
 */
function loadedBalance(loaded: readonly Pick<AddressResult, "balanceAtomic" | "accounts">[]): {
  balance: bigint;
  repeated: number;
} {
  const accounts = new Map<string, bigint>();
  const repeats = new Set<string>();
  let balance = 0n;
  for (const result of loaded) {
    if (result.accounts === undefined) {
      balance += result.balanceAtomic;
      continue;
    }
    for (const { id, balance: held } of result.accounts) {
      if (accounts.has(id)) repeats.add(id);
      accounts.set(id, held);
    }
  }
  for (const held of accounts.values()) balance += held;
  return { balance, repeated: repeats.size };
}

/**
 * Runs the known answers of what screens and reads the addresses once, before any lookup: the
 * public-input guard that refuses secret material typed as an address (it runs here too because a
 * build without Dash has no other startup check of it), then every adapter's address checks. The
 * names of the checks that passed, or the reason that keeps lookups closed.
 */
function adapterSelfTests(
  adapters: readonly ExternalActivityAdapter[],
): { readonly checks: readonly string[] } | { readonly failure: string } {
  try {
    // Coins that share their address checks (the EVM networks) name them once.
    return {
      checks: [
        ...new Set([
          ...runPublicInputGuardSelfTest(),
          ...adapters.flatMap((adapter) => adapter.selfTest()),
        ]),
      ],
    };
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    return { failure: `${reason} Lookups stay closed: do not use this copy of the tool.` };
  }
}

function required<T extends HTMLElement>(document: Document, selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null)
    throw new Error(`Required Multi-Chain viewer element is missing: ${selector}`);
  return element;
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
    clearButton: element<HTMLButtonElement>("#clear-viewer"),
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
    diagnosticMode: element("#diagnostic-mode"),
    diagnosticSource: element("#diagnostic-source"),
    diagnosticRequests: element("#diagnostic-requests"),
    diagnosticProof: element("#diagnostic-proof"),
    diagnosticDetail: element("#diagnostic-detail"),
  };
}

type ExternalElements = ReturnType<typeof externalElements>;

/** Shows the address checks' startup result, where the page has a line for it. */
function showSelfTest(document: Document, selfTest: ReturnType<typeof adapterSelfTests>): void {
  const line = document.querySelector<HTMLElement>("#viewer-external-self-test");
  if (line === null) return;
  line.textContent =
    "failure" in selfTest
      ? selfTest.failure
      : `Address checks passed: ${selfTest.checks.join(" · ")}.`;
  line.hidden = false;
}

/**
 * The fields read as the public input of `selected`, or, without one, as Dash's: the network menu,
 * the labels, help and button text of the coin, and the Dash controls shown or hidden.
 */
function presentCoin(
  document: Document,
  elements: ExternalElements,
  fields: ViewerQueryFields,
  selected: ExternalActivityAdapter | null,
  batchMode: boolean,
): void {
  const { network, privacyChip } = elements;
  const networkLabel = network.previousElementSibling;
  const mainnet = network.options[0];
  const testnet = network.options[1];
  const privacyText = privacyChip.lastChild;
  if (
    networkLabel === null ||
    mainnet === undefined ||
    testnet === undefined ||
    privacyText === null
  )
    throw new Error(
      "The Viewer page lost the network label, its Mainnet or Testnet option, or the privacy chip text.",
    );
  // The fields are read as the selected coin's public input; with Dash, as its selected type.
  fields.selectCoin(selected?.id ?? null, network.value as PublicDataNetwork);
  if (selected === null) {
    testnet.disabled = false;
    elements.detectionTabs.hidden = false;
    document.querySelector<HTMLButtonElement>('[data-detection-mode="auto"]')?.click();
    networkLabel.textContent = "Dash network";
    fields.refresh();
    return;
  }
  elements.detectionTabs.hidden = true;
  elements.advancedModes.hidden = true;
  elements.capability.hidden = true;
  networkLabel.textContent = "Network";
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
  elements.diagnosticMode.textContent = `${selected.id} · ${network.value}`;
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
  elements.inputHelp.textContent = selected.readsHistory
    ? `Loads current ${selected.asset} balance and confirmed lifetime address history. Only public addresses are sent to fixed network providers.`
    : `Loads current ${selected.asset} ${stateRead(selected)}; ${selected.label} address history is not read. Only public values are sent to fixed network providers.`;
  elements.scanLabel.textContent = batchMode
    ? `Load ${selected.label} address batch`
    : `Load ${selected.label} address activity`;
}

/** The sum of `read` over `loaded` histories, or null when one of them is unknown. */
function knownTotal<Value extends string | number>(
  loaded: readonly AddressResult[],
  read: (history: RecoveryHistory) => Value | null,
): bigint | null {
  let total = 0n;
  for (const { history } of loaded) {
    const value = read(history);
    if (value === null) return null;
    total += BigInt(value);
  }
  return total;
}

/**
 * The lookups of `loaded` that the summary sums: all but those that another loaded lookup already
 * counts (includedIn), such as a Cardano address beside its stake address.
 */
function countedOnce(loaded: readonly AddressResult[]): AddressResult[] {
  const values = new Set(loaded.map(({ address }) => address));
  return loaded.filter(({ includedIn }) => includedIn === undefined || !values.has(includedIn));
}

/** The summary cards of `loaded` lookups of `metadata`'s coin, `counted` of them summed. */
function summaryStats(
  document: Document,
  metadata: ExternalActivityAdapter,
  loaded: readonly AddressResult[],
  counted: readonly AddressResult[],
  balance: bigint,
): HTMLElement[] {
  const { asset, decimals } = metadata;
  const transactions = knownTotal(counted, (history) => history.transactionCount);
  return [
    stat(document, "Current balance", formatAtomic(balance, asset, decimals), "◎", true),
    stat(
      document,
      "Total received",
      formatAtomic(
        knownTotal(counted, (history) => history.totalReceivedAtomic),
        asset,
        decimals,
      ),
      "↓",
    ),
    stat(
      document,
      "Total sent",
      formatAtomic(
        knownTotal(counted, (history) => history.totalSentAtomic),
        asset,
        decimals,
      ),
      "↑",
    ),
    stat(document, "Transactions", transactions?.toLocaleString() ?? "Unavailable", "≡"),
    stat(document, "Addresses", loaded.length.toLocaleString(), "◇"),
  ];
}

/** The notes of `loaded` lookups, and how many accounts more than one of them reached. */
function resultHelpText(
  loaded: readonly AddressResult[],
  repeated: number,
  included: number,
): string {
  return [
    ...new Set(loaded.map(({ history }) => history.note)),
    ...(repeated === 0
      ? []
      : [
          `${repeated.toLocaleString()} account${repeated === 1 ? " was" : "s were"} reached by more than one lookup and ${repeated === 1 ? "counts" : "count"} once in the current balance.`,
        ]),
    ...(included === 0
      ? []
      : [
          `${included.toLocaleString()} address${included === 1 ? " is" : "es are"} also counted in a stake address of this batch, so the summary counts ${included === 1 ? "it" : "them"} there only.`,
        ]),
  ].join(" ");
}

/** How complete the histories of `loaded` lookups are. */
function completenessText(
  metadata: Pick<ExternalActivityAdapter, "completeHistoryText">,
  loaded: readonly AddressResult[],
): string {
  if (loaded.every(({ history }) => history.status === "complete"))
    return metadata.completeHistoryText ?? "Complete provider history was read for every address.";
  if (loaded.every(({ history }) => history.status === "unsupported"))
    return "Address history is not read for this network; received and sent totals and dates are unknown, not zero.";
  return "At least one provider history reached its bounded pagination limit; unavailable lifetime dates or sums are not inferred.";
}

/** Shows `loaded` lookups of `metadata`'s coin: the summary, the cards and the diagnostics. */
function renderResults(
  document: Document,
  elements: ExternalElements,
  metadata: ExternalActivityAdapter,
  loaded: readonly AddressResult[],
): void {
  const counted = countedOnce(loaded);
  const { balance, repeated } = loadedBalance(counted);
  const count = loaded.length.toLocaleString();
  const [only] = loaded;
  elements.resultsHeading.textContent = `${metadata.label} address activity`;
  elements.resultsDescription.textContent =
    loaded.length === 1 && only !== undefined ? only.address : `${count} public addresses`;
  elements.summary.replaceChildren(...summaryStats(document, metadata, loaded, counted, balance));
  elements.ledgerTitle.textContent = "Address history summaries";
  elements.ledgerOrder.textContent = `${count} loaded`;
  elements.resultHelp.textContent = resultHelpText(
    loaded,
    repeated,
    loaded.length - counted.length,
  );
  elements.completeness.textContent = completenessText(metadata, loaded);
  elements.activity.replaceChildren(...loaded.map((item) => resultCard(document, item, metadata)));
  elements.diagnosticSource.textContent = [
    ...new Set(loaded.map(({ history }) => history.source)),
  ].join(" + ");
  elements.diagnosticRequests.textContent = "Bounded provider requests";
  elements.diagnosticProof.textContent = lookupProof(metadata, loaded);
  elements.status.textContent = `${metadata.label} activity loaded for ${count} address${loaded.length === 1 ? "" : "es"}.`;
}

/**
 * Looks up each distinct account of `values` of `adapter`'s coin in turn; refuses as cancelled once
 * `signal` aborts.
 */
async function loadAddresses(
  adapter: ExternalActivityAdapter,
  reader: AddressQuery,
  values: readonly string[],
  network: PublicDataNetwork,
  signal: AbortSignal,
): Promise<AddressResult[]> {
  const loaded: AddressResult[] = [];
  // An EVM account is its 20-byte address, independent of display casing.
  const unique = [...new Map(values.map((value) => [adapter.dedupeKey(value), value])).values()];
  for (const value of unique) {
    if (signal.aborted) throw new DOMException("Query cancelled.", "AbortError");
    const result = await reader.query(value, network, signal);
    if (signal.aborted) throw new DOMException("Query cancelled.", "AbortError");
    loaded.push(result);
  }
  return loaded;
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
  #active: { controller: AbortController; cleared: boolean } | null = null;

  constructor(
    document: Document,
    host: ExternalActivityHostView,
    elements: ExternalElements,
    exports: ExternalExport,
    keyFields: ReadonlyMap<string, ProviderKeyField>,
  ) {
    this.#document = document;
    this.#host = host;
    this.#elements = elements;
    this.#export = exports;
    this.#keyFields = keyFields;
  }

  /** Whether a lookup's requests are running. */
  get running(): boolean {
    return this.#active !== null;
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
    this.#elements.results.hidden = true;
    this.#export.replace(null);
    const network = this.#elements.network.value as PublicDataNetwork;
    const values = await this.#read(selected, network, mode);
    if (values === null || operation.controller.signal.aborted) return;
    const reader = this.#reader(selected);
    if (reader === null) return;
    this.#host.setExternalRunning(true);
    this.#announce(selected, values.length);
    try {
      const loaded = await loadAddresses(
        selected,
        reader,
        values,
        network,
        operation.controller.signal,
      );
      renderResults(this.#document, this.#elements, selected, loaded);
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
      if (operation.controller.signal.aborted)
        this.#elements.status.textContent = "Query cancelled.";
      else this.#showError(cause instanceof Error ? cause.message : String(cause));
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
    this.#export.replace(null);
    this.#elements.results.hidden = true;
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
  ): Promise<string[] | null> {
    let values: string[];
    try {
      const input = await this.#host.fields.lookupText(network, mode);
      assertLookupTextSize(input, mode);
      values = readLookupInput(input, selected, network);
      // The limit counts the batch's distinct lines, as the Orchard boundary counts them.
      if (mode === "batch") assertBatchWithinLimit(distinctViewerBatchInputs(input).length);
    } catch (cause) {
      const privateMaterial = isPrivateMaterialError(cause);
      if (privateMaterial) this.#host.fields.clear();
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
      this.#elements.error.textContent = `Enter a ${selected.label} ${inputName(selected)}.`;
      this.#elements.error.hidden = false;
      return null;
    }
    return values;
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

  /** Says what the lookup of `count` values of `selected`'s coin loads. */
  #announce(selected: ExternalActivityAdapter, count: number): void {
    const { status, diagnosticDetail } = this.#elements;
    status.textContent = `Loading ${count.toLocaleString()} ${selected.label} address${count === 1 ? "" : "es"}…`;
    status.hidden = false;
    diagnosticDetail.textContent = selected.readsHistory
      ? "Validating public addresses and loading current state plus confirmed lifetime history."
      : `Validating public values and loading current ${stateRead(selected)}; address history is not read.`;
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
  const selfTest = adapterSelfTests(adapters);
  showSelfTest(document, selfTest);
  const exports = new ExternalExport(document, view, elements);
  const keyFields = new Map(
    adapters.flatMap(({ providerKey }) =>
      providerKey === undefined
        ? []
        : [[providerKey.fieldId, ProviderKeyField.install(document, providerKey.fieldId)] as const],
    ),
  );
  const lookup = new ExternalLookup(document, view, elements, exports, keyFields);
  const externalCoin = (): ExternalActivityAdapter | null =>
    adapterById.get(elements.coin.value) ?? null;
  const queryMode = (): QueryScope =>
    document.querySelector('[data-query-mode="batch"].active') === null ? "single" : "batch";
  const configure = (): void => {
    if (view.isQueryRunning()) return;
    exports.replace(null);
    const selected = externalCoin();
    presentCoin(document, elements, view.fields, selected, queryMode() === "batch");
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
  // Clear empties the key fields whichever coin is selected; registered first, it runs before a
  // handler below stops the click.
  elements.clearButton.addEventListener(
    "click",
    () => {
      for (const field of keyFields.values()) field.clear();
    },
    true,
  );
  elements.clearButton.addEventListener(
    "click",
    (event) => {
      // Route by the operation owner, even if script changes the disabled Coin control.
      if (!lookup.running && (externalCoin() === null || view.isQueryRunning())) return;
      event.stopImmediatePropagation();
      lookup.clear();
    },
    true,
  );
  elements.coin.addEventListener("change", () => {
    if (!view.isQueryRunning()) exports.replace(null);
    queueMicrotask(configure);
  });
  elements.network.addEventListener("change", () => queueMicrotask(configure));
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-query-mode]"))
    button.addEventListener("click", () => queueMicrotask(configure));
  queueMicrotask(configure);
}
