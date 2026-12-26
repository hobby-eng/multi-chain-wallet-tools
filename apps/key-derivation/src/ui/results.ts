// @help deriver-column-extended-keys
import {
  fieldColumns,
  isSigningAddressField,
  type DerivationResult,
  type DerivedRow,
  type DisplayMode,
  type ResultField,
  type ResultFieldGroup,
} from "@ckd/core/types.js";
import { createPaymentQrAction, paymentQrPayload } from "@ckd/ui/payment-qr.js";
import { ResultWindow } from "@ckd/ui/result-window.js";
import { ResultKeyTables, type KeyTable } from "./result-key-tables.js";
import { RenderedSecrets } from "./secrets.js";

/** The BIP38 value shown beside a row's address: a secret, revealed with the row's private keys. */
export function bip38EncryptedField(value: string): ResultField {
  return {
    key: "bip38EncryptedKey",
    label: "Encrypted private key · BIP38",
    value,
    secret: true,
  };
}

/** Display facts and owner-bound callbacks borrowed for one rendered result. */
export interface ResultsRenderOptions {
  mode: DisplayMode;
  /** The rows ticked, where the host takes a selection (onSelectionChange). */
  selected?: ReadonlySet<number>;
  secretsRevealed: boolean;
  windowStart: number;
  windowSize: number;
  onWindowChange(start: number): void;
  /**
   * Takes a row's tick for the host's own actions, such as an export of the selected rows. A host
   * without one offers no boxes to tick (AUD-044-UI005).
   */
  onSelectionChange?(index: number, selected: boolean): void;
  /** Whether the address field `addressKey` of the result's rows has a signing action. */
  canSignMessage(addressKey: string): boolean;
  onSignMessage(index: number, address: string, addressKey: string): void;
  /**
   * Saves the watch-only export of `rendered`, the result that drew the Save button; its owner
   * checks that it still shows that result (AUD-040-API001). A host without it offers no Save.
   */
  onSaveWatchOnly?(rendered: DerivationResult): void;
  encryptedBip38: ReadonlyMap<number, string>;
  rowLimit?: number;
}

/** The account fields that Simple mode shows: public, and enough to set up a watch-only wallet. */
const PUBLIC_ACCOUNT_KEYS: ReadonlySet<string> = new Set([
  "masterXpub",
  "accountPath",
  "masterFingerprint",
]);

/**
 * Account fields that hold no key: where the account is, what derived it, and DashPay's identities.
 * A card with these alone neither names public keys nor speaks of what they show (AUD-045-UI007).
 */
const KEYLESS_ACCOUNT_FIELDS: ReadonlySet<string> = new Set([
  "accountPath",
  "masterFingerprint",
  "derivation",
  "implementation",
  "ownIdentityId",
  "ownIdentityIdHex",
  "contactIdentityId",
  "contactIdentityIdHex",
]);

/**
 * Renders result fields, paging and disclosure controls through one composition entry.
 * @help deriver-column-path
 * @help deriver-column-address
 * @help deriver-column-public-key
 * @help deriver-column-private-key
 * @help deriver-message-signing-open
 */
export class ResultRendering {
  /** What the card without private keys says of its fields, and of those only Advanced shows. */
  static #publicCardNote(keys: boolean, advanced: boolean, result: DerivationResult): string {
    if (!keys)
      return advanced || result.summary.every((field) => PUBLIC_ACCOUNT_KEYS.has(field.key))
        ? "No keys on this card."
        : "No keys on this card. Advanced shows the account's other fields.";
    const shown =
      "No private keys. Anyone who has these keys can see this account's addresses and balance";
    return advanced || result.summary.every((field) => !field.secret)
      ? `${shown}.`
      : `${shown}; Advanced shows the private ones.`;
  }

  static #element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className !== undefined) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  static #iconButton(label: string, pathData: string): HTMLButtonElement {
    const button = ResultRendering.#element("button", "copy icon-action");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.dataset.iconButton = "true";
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", pathData);
    svg.append(path);
    button.append(svg);
    return button;
  }

  static #valueElement<K extends "span" | "div">(
    tag: K,
    field: ResultField,
    revealed: boolean,
  ): HTMLElementTagNameMap[K] {
    const element = ResultRendering.#element(tag, `value${field.secret ? " secret-value" : ""}`);
    if (field.secret) new RenderedSecrets(element, field.value, revealed);
    else element.textContent = field.value;
    return element;
  }

  /** Saves the result's watch-only export, the text of `field`, as a file through `onSave`. */
  static #saveButton(field: ResultField, onSave: () => void): HTMLButtonElement {
    const save = ResultRendering.#element("button", "secondary compact", "Save");
    save.type = "button";
    save.dataset.saveWatchOnly = "";
    save.setAttribute("aria-label", `Save ${field.label} as a file`);
    save.addEventListener("click", onSave);
    return save;
  }

  static #copyButton(
    field: ResultField,
    locator: { scope: "summary" | "row"; row?: number },
    secretsRevealed: boolean,
  ): HTMLButtonElement {
    const copy = ResultRendering.#iconButton(
      `Copy ${field.label}`,
      "M8 7V3h13v13h-4v5H3V7h5zm2 0h7v7h2V5h-9v2zm5 2H5v10h10V9z",
    );
    copy.dataset.copyScope = locator.scope;
    copy.dataset.copyField = field.key;
    if (locator.row !== undefined) copy.dataset.copyRow = String(locator.row);
    copy.dataset.secret = String(field.secret);
    copy.disabled = field.secret && !secretsRevealed;
    copy.title = copy.disabled ? "Press Show private keys before copying." : `Copy ${field.label}`;
    return copy;
  }

  static #signButton(
    index: number,
    field: ResultField,
    onSign: ResultsRenderOptions["onSignMessage"],
  ): HTMLButtonElement {
    const address = field.value;
    const sign = ResultRendering.#iconButton(
      "Sign or verify a message with this address",
      "M4 20h4l11-11-4-4L4 16v4zm12-16 4 4 1-1a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0l-1 1z",
    );
    sign.dataset.signMessage = String(index);
    sign.dataset.signAddress = address;
    sign.addEventListener("click", () => onSign(index, address, field.key));
    return sign;
  }

  static #fieldRow(
    field: ResultField,
    locator: { scope: "summary" | "row"; row?: number },
    options: ResultsRenderOptions,
  ): HTMLElement {
    const row = ResultRendering.#element("div", "row");
    const label = ResultRendering.#element("div", "row-label", field.label);
    if (field.description !== undefined) {
      label.title = field.description;
      label.classList.add("has-description");
    }
    const value = ResultRendering.#valueElement("div", field, options.secretsRevealed);
    const copy = ResultRendering.#copyButton(field, locator, options.secretsRevealed);
    const actions = ResultRendering.#element("div", "field-actions");
    actions.append(copy);
    const qrPayload = paymentQrPayload(field);
    if (qrPayload !== undefined)
      actions.append(createPaymentQrAction(document, qrPayload, field.label));
    if (
      locator.row !== undefined &&
      isSigningAddressField(field) &&
      options.canSignMessage(field.key)
    ) {
      actions.append(
        ResultRendering.#signButton(locator.row, field, options.onSignMessage.bind(options)),
      );
    }
    row.append(label, value, actions);
    return row;
  }

  static #basicFieldCell(
    field: ResultField | undefined,
    rowIndex: number,
    options: ResultsRenderOptions,
  ): HTMLTableCellElement {
    const highlight = field?.key === "address" || field?.key.endsWith("PublicKeyHash") === true;
    const cell = ResultRendering.#element("td", highlight ? "basic-address-cell" : undefined);
    if (field === undefined) {
      cell.append(ResultRendering.#element("span", "table-empty", "—"));
      return cell;
    }
    const content = ResultRendering.#element("div", "table-value-wrap");
    const value = ResultRendering.#valueElement("span", field, options.secretsRevealed);
    const copy = ResultRendering.#copyButton(
      field,
      { scope: "row", row: rowIndex },
      options.secretsRevealed,
    );
    content.append(value, copy);
    const qrPayload = paymentQrPayload(field);
    if (qrPayload !== undefined)
      content.append(createPaymentQrAction(document, qrPayload, field.label));
    if (isSigningAddressField(field) && options.canSignMessage(field.key)) {
      content.append(
        ResultRendering.#signButton(rowIndex, field, options.onSignMessage.bind(options)),
      );
    }
    cell.append(content);
    return cell;
  }

  /** The box that selects a row, in a host that takes a selection; none in another. */
  static #selectionBoxes(
    derivedIndex: number,
    options: ResultsRenderOptions,
    label = `Select result ${derivedIndex}`,
  ): readonly HTMLInputElement[] {
    const select = options.onSelectionChange?.bind(options);
    if (select === undefined) return [];
    const checkbox = ResultRendering.#element("input");
    checkbox.type = "checkbox";
    checkbox.checked = options.selected?.has(derivedIndex) === true;
    checkbox.dataset.selectRow = String(derivedIndex);
    checkbox.setAttribute("aria-label", label);
    checkbox.addEventListener("change", () => select(derivedIndex, checkbox.checked));
    return [checkbox];
  }

  /** A card's box with its label: a row with key groups is selected with all of its keys. */
  static #rowSelection(
    derived: DerivedRow,
    options: ResultsRenderOptions,
  ): readonly HTMLLabelElement[] {
    const label =
      derived.groups === undefined
        ? `Select result ${derived.index}`
        : `Select ${derived.title} and all of its keys`;
    return ResultRendering.#selectionBoxes(derived.index, options, label).map((checkbox) => {
      const selection = ResultRendering.#element("label", "row-selection");
      selection.append(checkbox, document.createTextNode(" Select this result"));
      return selection;
    });
  }

  /**
   * The badge of a row with key groups. It counts the keys and names no profile: the groups are
   * an identity's key slots, a masternode's keys or a multisig wallet's cosigners.
   */
  static #groupsBadge(groups: readonly ResultFieldGroup[]): HTMLDivElement {
    const count = `${groups.length} key${groups.length === 1 ? "" : "s"}`;
    return ResultRendering.#element("div", "identity-profile-badge", count);
  }

  /** The heading of a column of `field`, with its description as the heading's tooltip. */
  static #columnHeader(field: ResultField): HTMLTableCellElement {
    const header = ResultRendering.#element("th", undefined, field.label);
    if (field.description !== undefined) {
      header.title = field.description;
      header.classList.add("has-description");
    }
    return header;
  }

  /**
   * The cells of a row's fields under the table's columns, with the BIP38 one beside an address;
   * displayedResult (derivation-result-panel.ts) gives Copy and Save the same order.
   */
  static #appendFieldCells(
    row: HTMLTableRowElement,
    derived: DerivedRow,
    fieldKeys: readonly string[],
    options: ResultsRenderOptions,
  ): void {
    for (const key of fieldKeys) {
      row.append(
        ResultRendering.#basicFieldCell(
          derived.basic.find((field) => field.key === key),
          derived.index,
          options,
        ),
      );
      if (key === "address" && options.encryptedBip38.size > 0) {
        const encryptedKey = options.encryptedBip38.get(derived.index);
        row.append(
          ResultRendering.#basicFieldCell(
            encryptedKey === undefined ? undefined : bip38EncryptedField(encryptedKey),
            derived.index,
            options,
          ),
        );
      }
    }
  }

  static #appendBasicRows(
    body: HTMLTableSectionElement,
    rows: readonly DerivedRow[],
    fieldKeys: readonly string[],
    options: ResultsRenderOptions,
  ): void {
    const fragment = document.createDocumentFragment();
    for (const derived of rows) {
      const row = ResultRendering.#element("tr");
      for (const checkbox of ResultRendering.#selectionBoxes(derived.index, options)) {
        const selectionCell = ResultRendering.#element("td", "select-column");
        selectionCell.append(checkbox);
        row.append(selectionCell);
      }
      const pathCell = ResultRendering.#element("td", "path-column value", derived.path);
      pathCell.title = derived.path;
      pathCell.setAttribute("aria-label", `Derivation path ${derived.path}`);
      row.append(pathCell);
      ResultRendering.#appendFieldCells(row, derived, fieldKeys, options);
      fragment.append(row);
    }
    body.append(fragment);
  }

  static #cardHead(derived: DerivedRow): { head: HTMLDivElement; identity: HTMLDivElement } {
    const head = ResultRendering.#element("div", "card-head");
    const identity = ResultRendering.#element("div");
    identity.append(
      ResultRendering.#element("h3", undefined, derived.title),
      ResultRendering.#element("div", "card-index", derived.path),
    );
    return { head, identity };
  }

  /** One key table of a row: each group's role, then its values under their own headings. */
  static #keyTable(table: KeyTable, rowIndex: number, options: ResultsRenderOptions): HTMLElement {
    const headerRow = ResultRendering.#element("tr");
    headerRow.append(ResultRendering.#element("th", "identity-key-role-column", "Key"));
    for (const field of table.columns) headerRow.append(ResultRendering.#columnHeader(field));
    const tableHead = ResultRendering.#element("thead");
    tableHead.append(headerRow);
    const tableBody = ResultRendering.#element("tbody");
    for (const { group, cells } of table.rows) {
      const row = ResultRendering.#element("tr");
      const role = ResultRendering.#element("td", "identity-key-role-column");
      const title = ResultRendering.#element("strong", undefined, group.title);
      if (group.description !== undefined) {
        title.title = group.description;
        title.classList.add("has-description");
      }
      role.append(title);
      row.append(role);
      for (const field of cells)
        row.append(ResultRendering.#basicFieldCell(field, rowIndex, options));
      tableBody.append(row);
    }
    const element = ResultRendering.#element("table", "identity-key-table");
    element.append(tableHead, tableBody);
    const wrapper = ResultRendering.#element("div", "identity-key-table-wrap");
    wrapper.append(element);
    return wrapper;
  }

  static #groupedBasicCard(derived: DerivedRow, options: ResultsRenderOptions): HTMLElement {
    const card = ResultRendering.#element("article", "address-card grouped-result-card");
    const { head, identity } = ResultRendering.#cardHead(derived);
    const right = ResultRendering.#element("div", "card-right");
    right.append(
      ResultRendering.#groupsBadge(derived.groups ?? []),
      ...ResultRendering.#rowSelection(derived, options),
    );
    head.append(identity, right);

    const body = ResultRendering.#element("div", "grouped-basic-body");
    for (const field of derived.basic) {
      body.append(ResultRendering.#fieldRow(field, { scope: "row", row: derived.index }, options));
    }
    const tables = ResultKeyTables.of(derived.groups ?? []).map((table) =>
      ResultRendering.#keyTable(table, derived.index, options),
    );
    if (tables.length > 1) {
      // Tables of unrelated keys stand apart, as the groups of an Advanced card do.
      const stack = ResultRendering.#element("div", "field-groups");
      stack.append(...tables);
      body.append(stack);
    } else body.append(...tables);

    card.append(head, body);
    return card;
  }

  static #advancedCard(derived: DerivedRow, options: ResultsRenderOptions): HTMLElement {
    const card = ResultRendering.#element(
      "article",
      `address-card${derived.groups === undefined ? "" : " grouped-result-card"}`,
    );
    const { head, identity } = ResultRendering.#cardHead(derived);
    const address = derived.basic.find((field) => field.key === "address" && !field.secret);
    const right = ResultRendering.#element("div", "card-right");
    if (address !== undefined)
      right.append(ResultRendering.#element("div", "address", address.value));
    if (derived.groups !== undefined) right.append(ResultRendering.#groupsBadge(derived.groups));
    right.append(...ResultRendering.#rowSelection(derived, options));
    head.append(identity, right);

    const body = ResultRendering.#element("div", "address-body");
    for (const field of derived.basic) {
      body.append(ResultRendering.#fieldRow(field, { scope: "row", row: derived.index }, options));
    }
    // The BIP38 value after the Basic fields, in the order displayedResult gives Copy and Save.
    const encryptedKey = options.encryptedBip38.get(derived.index);
    if (encryptedKey !== undefined) {
      body.append(
        ResultRendering.#fieldRow(
          bip38EncryptedField(encryptedKey),
          { scope: "row", row: derived.index },
          options,
        ),
      );
    }
    if (derived.advanced.length > 0) {
      const detailRows = ResultRendering.#element("div", "advanced-field-rows");
      for (const field of derived.advanced) {
        detailRows.append(
          ResultRendering.#fieldRow(field, { scope: "row", row: derived.index }, options),
        );
      }
      body.append(detailRows);
    }
    if (derived.groups !== undefined) {
      const groups = ResultRendering.#element("div", "field-groups");
      for (const group of derived.groups) {
        const section = ResultRendering.#element("section", "field-group");
        const groupHead = ResultRendering.#element("div", "field-group-head");
        groupHead.append(ResultRendering.#element("h4", undefined, group.title));
        if (group.description !== undefined) {
          groupHead.append(ResultRendering.#element("p", undefined, group.description));
        }
        section.append(groupHead);
        const fields = ResultRendering.#element("div", "field-group-rows");
        for (const field of [...group.basic, ...group.advanced]) {
          fields.append(
            ResultRendering.#fieldRow(field, { scope: "row", row: derived.index }, options),
          );
        }
        section.append(fields);
        groups.append(section);
      }
      body.append(groups);
    }
    card.append(head, body);
    return card;
  }

  static #resultWindowControls(
    total: number,
    window: ResultWindow,
    options: ResultsRenderOptions,
  ): HTMLElement {
    const navigation = ResultRendering.#element("nav", "result-window-controls");
    navigation.setAttribute("aria-label", "Displayed result window");
    const page = total === 0 ? 0 : Math.floor(window.start / window.size) + 1;
    const pages = total === 0 ? 0 : Math.ceil(total / window.size);
    const range = ResultRendering.#element(
      "span",
      "result-window-range",
      total === 0
        ? "No generated results"
        : `Showing ${window.start + 1}–${window.end} of ${total.toLocaleString()} · page ${page} of ${pages}`,
    );
    const note = ResultRendering.#element(
      "small",
      "result-window-note",
      "Only this visible window is kept in the page DOM.",
    );
    const copy = ResultRendering.#element("div", "result-window-copy");
    copy.append(range, note);

    const actions = ResultRendering.#element("div", "mini-actions");
    const previous = ResultRendering.#element("button", "secondary compact", "Previous");
    const next = ResultRendering.#element("button", "secondary compact", "Next");
    previous.type = "button";
    next.type = "button";
    previous.disabled = window.start === 0;
    next.disabled = window.end >= total;
    previous.addEventListener("click", () =>
      options.onWindowChange(Math.max(0, window.start - window.size)),
    );
    next.addEventListener("click", () => options.onWindowChange(window.start + window.size));
    actions.append(previous, next);
    navigation.append(copy, actions);
    return navigation;
  }

  /** Render a borrowed result without retaining another wallet-result owner. */
  static render(
    summaryRoot: HTMLElement,
    listRoot: HTMLElement,
    noticesRoot: HTMLElement,
    result: DerivationResult,
    options: ResultsRenderOptions,
  ): void {
    RenderedSecrets.clear(summaryRoot);
    RenderedSecrets.clear(listRoot);
    noticesRoot.replaceChildren();

    // Advanced shows every account field in the gold card with its warning. Simple shows only the
    // public ones (PUBLIC_ACCOUNT_KEYS and the result's own Simple fields) in a plain card.
    const advanced = options.mode === "advanced";
    const accountFields = advanced
      ? [...result.basicSummary, ...result.summary]
      : [
          ...result.basicSummary,
          ...result.summary.filter((field) => !field.secret && PUBLIC_ACCOUNT_KEYS.has(field.key)),
        ];
    if (accountFields.length > 0) {
      // The gold card and its warning mark private keys; a card without any is a plain public one.
      const secret = accountFields.some((field) => field.secret);
      const keys = accountFields.some((field) => !KEYLESS_ACCOUNT_FIELDS.has(field.key));
      const card = ResultRendering.#element(
        "article",
        secret
          ? "key-card summary-card root-material-card"
          : "key-card summary-card public-account-card",
      );
      card.append(
        secret
          ? ResultRendering.#element("div", "root-card-kicker", "ACCOUNT-SCOPED MATERIAL")
          : ResultRendering.#element(
              "div",
              "public-card-kicker",
              keys ? "ACCOUNT · PUBLIC KEYS" : "ACCOUNT",
            ),
        ResultRendering.#element(
          "h3",
          undefined,
          secret
            ? "Account / root details — source of all results below"
            : "Account details — source of all results below",
        ),
        ResultRendering.#element("div", "path", `${result.pathTemplate} · ${result.networkLabel}`),
        secret
          ? ResultRendering.#element(
              "div",
              "root-warning",
              "Critical: revealing or copying root/account secrets can compromise every address derived from this account, not only one row.",
            )
          : ResultRendering.#element(
              "p",
              "field-note public-card-note",
              ResultRendering.#publicCardNote(keys, advanced, result),
            ),
      );
      // The field that the watch-only export repeats takes its Save beside its Copy, bound to
      // this result, so that no other panel's Save handler reads its own result instead.
      const save = options.onSaveWatchOnly?.bind(options);
      for (const field of accountFields) {
        const row = ResultRendering.#fieldRow(field, { scope: "summary" }, options);
        if (field.key === result.watchOnly?.fieldKey && save !== undefined)
          row
            .querySelector(".field-actions")
            ?.append(ResultRendering.#saveButton(field, () => save(result)));
        card.append(row);
      }
      summaryRoot.append(card);
    }

    // The notices of one result share one band, a paragraph each, instead of a stack of bands.
    if (result.notices.length > 0) {
      const band = ResultRendering.#element("div", "result-help");
      for (const notice of result.notices)
        band.append(ResultRendering.#element("p", undefined, notice));
      noticesRoot.append(band);
    }

    const renderedRows =
      options.rowLimit === undefined ? result.rows : result.rows.slice(0, options.rowLimit);
    const window = new ResultWindow(renderedRows.length, options.windowStart, options.windowSize);
    const visibleRows = renderedRows.slice(window.start, window.end);
    listRoot.append(ResultRendering.#resultWindowControls(renderedRows.length, window, options));

    if (options.mode === "basic") {
      // Any row with key groups, so that the first row alone does not decide how rows are shown.
      if (renderedRows.some(({ groups }) => (groups?.length ?? 0) > 0)) {
        const groupedResults = ResultRendering.#element("div", "grouped-basic-results");
        for (const derived of visibleRows)
          groupedResults.append(ResultRendering.#groupedBasicCard(derived, options));
        listRoot.append(groupedResults);
        return;
      }
      // Every row's fields, so that neither the first row nor the page in view decides the columns.
      const columns = fieldColumns(
        renderedRows.map(({ basic }) => basic),
        ({ key }) => key,
      );
      const wrapper = ResultRendering.#element("div", "basic-table-wrap");
      const table = ResultRendering.#element("table", "basic-results-table");
      const head = ResultRendering.#element("thead");
      const headerRow = ResultRendering.#element("tr");
      if (options.onSelectionChange !== undefined)
        headerRow.append(ResultRendering.#element("th", "select-column", "Use"));
      headerRow.append(ResultRendering.#element("th", "path-column", "Path"));
      for (const field of columns) {
        const header = ResultRendering.#columnHeader(field);
        header.dataset.fieldKey = field.key;
        headerRow.append(header);
        if (field.key === "address" && options.encryptedBip38.size > 0) {
          headerRow.append(
            ResultRendering.#element("th", undefined, "Encrypted private key · BIP38"),
          );
        }
      }
      head.append(headerRow);
      const body = ResultRendering.#element("tbody");
      const fieldKeys = columns.map(({ key }) => key);
      ResultRendering.#appendBasicRows(body, visibleRows, fieldKeys, options);
      table.append(head, body);
      wrapper.append(table);
      listRoot.append(wrapper);
      return;
    }

    for (const derived of visibleRows) {
      listRoot.append(ResultRendering.#advancedCard(derived, options));
    }
  }

  /** Update disclosure controls of the supplied result root. */
  static setSecretsVisible(results: HTMLElement, revealed: boolean): void {
    RenderedSecrets.setVisible(results, revealed);
    results.classList.toggle("revealed", revealed);
    for (const button of results.querySelectorAll<HTMLButtonElement>('[data-secret="true"]')) {
      button.disabled = !revealed;
      button.title = revealed
        ? "Copy this sensitive value."
        : "Press Show private keys before copying.";
    }
  }
}

/** Compatibility entry for existing result-table callers. */
export const renderResults = ResultRendering.render.bind(ResultRendering);

/** Compatibility entry for existing disclosure controls. */
export const updateSecretVisibility = ResultRendering.setSecretsVisible.bind(ResultRendering);
