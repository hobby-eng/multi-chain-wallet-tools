import { nonEmptyLines } from "@ckd/core/text-lines.js";
import { downloadText } from "@ckd/export/download.js";
import { createPaymentQrAction, paymentQrPayload } from "@ckd/ui/payment-qr.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { paymentAddressField } from "@ckd/core/types.js";
import {
  branchLabel,
  buildConcreteMultisigWallet,
  buildRangedWallet,
  type ConcreteMultisigWallet,
  type MultisigBranch,
  type RangedWallet,
} from "./multisig-wallet.js";
import { MultisigInput } from "./multisig-input.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import { PanelCopyButtons } from "./panel-copy-buttons.js";
import {
  required,
  selectedNetwork,
  syncNetworkChoice,
  textElement,
  typedWholeNumber,
} from "./ui-common.js";
import { defined } from "@ckd/core/defined.js";
import { maximumMultisigKeys } from "./consensus-limits.js";
import { ResultMode } from "@ckd/ui/result-mode.js";
import { installArrowKeys, markTab } from "@ckd/ui/tabs.js";

// oxlint-disable-next-line max-lines-per-function -- one closure holds the page's DOM and state; it is split into modules after 0.2.0
export function installMultisigWalletFeature(): void {
  const walletChain = required<HTMLSelectElement>("wallet-chain");
  const walletNetwork = required<HTMLSelectElement>("wallet-network");
  const walletWrapper = required<HTMLSelectElement>("wallet-wrapper");
  const walletOrder = required<HTMLSelectElement>("wallet-order");
  const walletRequired = required<HTMLInputElement>("wallet-required");
  const walletKeys = required<HTMLTextAreaElement>("wallet-keys");
  const walletStartIndex = required<HTMLInputElement>("wallet-start-index");
  const walletEndIndex = required<HTMLInputElement>("wallet-end-index");
  const walletReceiveBranch = required<HTMLInputElement>("wallet-receive-branch");
  const walletChangeBranch = required<HTMLInputElement>("wallet-change-branch");
  const buildWalletButton = required<HTMLButtonElement>("build-wallet");
  const walletError = required<HTMLDivElement>("wallet-error");
  const walletResults = required<HTMLElement>("wallet-results");
  const walletDescriptors = required<HTMLElement>("wallet-descriptors");
  const walletImportText = required<HTMLElement>("wallet-import-text");
  const walletImportJson = required<HTMLElement>("wallet-import-json");
  const walletDerivationDetails = required<HTMLElement>("wallet-derivation-details");
  const walletAddressRows = required<HTMLElement>("wallet-address-rows");
  // The page's one Basic/Advanced mode; the switch above the wallet's outputs sets it.
  const resultMode = ResultMode.of(document);
  const walletReceiveTab = required<HTMLButtonElement>("wallet-receive-tab");
  const walletChangeTab = required<HTMLButtonElement>("wallet-change-tab");
  const walletBranchTabs = required<HTMLElement>("wallet-branch-tabs");
  const walletAdvancedOutput = required<HTMLElement>("wallet-advanced-output");
  const walletSelectedCount = required<HTMLElement>("wallet-selected-count");
  const walletExportFormat = required<HTMLSelectElement>("wallet-export-format");
  const walletCopyAddresses = required<HTMLButtonElement>("wallet-copy-addresses");
  const walletCopyPublicKeys = required<HTMLButtonElement>("wallet-copy-public-keys");
  const walletCopySelected = required<HTMLButtonElement>("wallet-copy-selected");
  const walletCopyAllDisplayed = required<HTMLButtonElement>("wallet-copy-all-displayed");
  const walletDownloadSelected = required<HTMLButtonElement>("wallet-download-selected");
  const walletSelectAll = required<HTMLButtonElement>("wallet-select-all");
  const walletSelectNone = required<HTMLButtonElement>("wallet-select-none");
  const walletSelectInvert = required<HTMLButtonElement>("wallet-select-invert");
  type WalletBuild = ConcreteMultisigWallet | RangedWallet;
  let currentWallet: WalletBuild | null = null;
  let activeWalletBranch: MultisigBranch = 0;
  let selectedWalletRows = new Set<string>();
  let pendingWalletBuild: number | null = null;
  const panelCopies = new PanelCopyButtons("wallet-panel", showWalletError);

  function selectedWalletBranches(): MultisigBranch[] {
    const branches: MultisigBranch[] = [];
    if (walletReceiveBranch.checked) branches.push(0);
    if (walletChangeBranch.checked) branches.push(1);
    return branches;
  }

  function syncWalletControls(): void {
    // A coin without P2WSH keeps its legacy P2SH wrapper (inspector-coin.ts).
    const legacyOnly = !InspectorNetworkChoice.coin(walletChain.value).policyWrappers.includes(
      "p2wsh",
    );
    walletWrapper.disabled = legacyOnly;
    if (legacyOnly) walletWrapper.value = "p2sh";
    walletRequired.max = String(
      maximumMultisigKeys(walletWrapper.value === "p2sh" ? "p2sh" : "p2wsh"),
    );
  }

  /** The address's payment URI for its QR code, in the selected coin's scheme. */
  function paymentUri(address: string): string {
    const { paymentUriScheme } = InspectorNetworkChoice.coin(walletChain.value);
    const field = paymentAddressField(
      "multisigAddress",
      "Multisig address",
      address,
      paymentUriScheme,
    );
    return paymentQrPayload(field) ?? address;
  }

  function showWalletError(message: string): void {
    walletError.textContent = message;
    walletError.hidden = false;
  }

  // A result for keys that are no longer in the field is retired, as Clear does (R62 L-4).
  function retireWallet(): void {
    currentWallet = null;
    selectedWalletRows = new Set();
    walletResults.hidden = true;
    walletError.hidden = true;
    updateWalletBulkControls();
  }

  function buildWallet(): void {
    if (pendingWalletBuild !== null) {
      window.clearTimeout(pendingWalletBuild);
      pendingWalletBuild = null;
    }
    walletError.hidden = true;
    walletResults.hidden = true;
    try {
      const chain = InspectorNetworkChoice.chain(walletChain.value);
      const common = {
        chain,
        network: selectedNetwork(walletNetwork, chain),
        // Typed numbers are read exactly; a blank is refused, never read as 0 (AUD-041-FUN004).
        required: typedWholeNumber(walletRequired, "Enter how many signatures are required."),
        // The menus' values as they are: MultisigInput refuses one outside its list instead of
        // building another wallet (AUD-036-API002).
        keyOrder: MultisigInput.order(walletOrder.value),
        wrapper: MultisigInput.wrapper(chain, walletWrapper.value),
      };
      const inputs = nonEmptyLines(walletKeys.value);
      const kinds = inputs.map((input) => MultisigInput.keyKind(input));
      const childKeyCount = kinds.filter((kind) => kind === "child-key").length;
      const xpubCount = kinds.filter((kind) => kind === "account-xpub").length;
      if (inputs.length === 0)
        throw new Error("Enter compressed child public keys or account xpubs.");
      if (childKeyCount !== inputs.length && xpubCount !== inputs.length) {
        throw new Error(
          "Use either all compressed child public keys or all account xpubs. Do not mix fixed child keys with ranged xpub derivation in one wallet.",
        );
      }

      currentWallet =
        xpubCount === inputs.length
          ? buildRangedWallet({
              ...common,
              accountXpubs: inputs,
              branches: selectedWalletBranches(),
              startIndex: typedWholeNumber(walletStartIndex, "Enter a start index."),
              endIndex: typedWholeNumber(walletEndIndex, "Enter an end index."),
            })
          : buildConcreteMultisigWallet({
              ...common,
              publicKeys: inputs,
            });
      activeWalletBranch =
        "rows" in currentWallet && currentWallet.rows.some((row) => row.branch === 0) ? 0 : 1;
      selectedWalletRows = new Set(walletRowRecords(currentWallet).map((row) => row.id));
      renderWallet();
      walletResults.hidden = false;
    } catch (error) {
      showWalletError(error instanceof Error ? error.message : String(error));
    }
  }

  function scheduleWalletBuild(): void {
    if (pendingWalletBuild !== null) window.clearTimeout(pendingWalletBuild);
    // The shown wallet no longer matches the controls: it is hidden at once, so that its copies
    // and its saved file cannot hand out the previous wallet; only the rebuild waits
    // (R70 build-text L-2).
    retireWallet();
    pendingWalletBuild = window.setTimeout(() => {
      pendingWalletBuild = null;
      if (walletKeys.value.trim().length > 0) buildWallet();
    }, 250);
  }

  interface WalletDisplayRow {
    readonly id: string;
    /** Null for a wallet of keys supplied as they are, which has neither branch nor index. */
    readonly branch: MultisigBranch | null;
    readonly index: number | null;
    readonly path: string;
    readonly address: string;
    readonly publicKeys: readonly string[];
    readonly scriptPubKey: string;
    readonly redeemScript: string;
  }

  function walletRowRecords(wallet: WalletBuild): WalletDisplayRow[] {
    if ("rows" in wallet) {
      return wallet.rows.map((row) => ({
        id: `${row.branch}:${row.index}`,
        branch: row.branch,
        index: row.index,
        path: `${branchLabel(row.branch)} ${row.pathSuffix}`,
        address: row.address,
        publicKeys: row.publicKeys,
        scriptPubKey: row.scriptPubKey,
        redeemScript: row.redeemScript,
      }));
    }
    return [
      {
        id: "concrete",
        branch: null,
        index: null,
        path: "Concrete address; child public keys supplied directly",
        address: wallet.address,
        publicKeys: wallet.orderedPublicKeys,
        scriptPubKey: wallet.scriptPubKey,
        redeemScript: wallet.redeemScript,
      },
    ];
  }

  function visibleWalletRows(): WalletDisplayRow[] {
    if (currentWallet === null) return [];
    const rows = walletRowRecords(currentWallet);
    return "rows" in currentWallet ? rows.filter((row) => row.branch === activeWalletBranch) : rows;
  }

  function updateWalletBulkControls(): void {
    const total = currentWallet === null ? 0 : walletRowRecords(currentWallet).length;
    walletSelectedCount.textContent = `${selectedWalletRows.size.toLocaleString()} selected`;
    // The copies of the selection need a selected row; the selection transforms need only a
    // wallet, so Invert still works on an empty selection (AUD-034-UI004). The copy of the
    // displayed rows needs rows in view (AUD-041-UI009).
    const noSelection = currentWallet === null || selectedWalletRows.size === 0;
    for (const button of [
      walletCopyAddresses,
      walletCopyPublicKeys,
      walletCopySelected,
      walletDownloadSelected,
    ])
      button.disabled = noSelection;
    for (const button of [walletSelectAll, walletSelectNone, walletSelectInvert])
      button.disabled = currentWallet === null;
    walletCopyAllDisplayed.disabled = visibleWalletRows().length === 0;
    if (currentWallet !== null && selectedWalletRows.size === total)
      walletSelectedCount.textContent = `${total.toLocaleString()} selected`;
  }

  function walletFields(row: WalletDisplayRow): Array<readonly [string, string]> {
    const base: Array<readonly [string, string]> = [
      ["Path", row.path],
      ["Address", row.address],
    ];
    if (resultMode.mode === "advanced") {
      base.push(
        ["Public keys", row.publicKeys.join("\n")],
        ["scriptPubKey", row.scriptPubKey],
        // BIP174 keeps the two apart: a signer looks for P2WSH's script in the witnessScript field.
        [currentWallet?.wrapper === "p2wsh" ? "witnessScript" : "redeemScript", row.redeemScript],
      );
    }
    return base;
  }

  function walletExportRows(
    action: "addresses" | "publicKeys" | "selected" | "allDisplayed",
  ): string {
    // All displayed fields are the rows of the shown tab in the shown detail mode, whatever is
    // selected; the other actions copy the selection across both branches (R62 L-3).
    const rows =
      action === "allDisplayed"
        ? visibleWalletRows()
        : walletRowRecords(defined(currentWallet)).filter((row) => selectedWalletRows.has(row.id));
    const format = walletExportFormat.value;
    const fields = (row: WalletDisplayRow): Array<readonly [string, string]> => {
      if (action === "addresses") return [["Address", row.address]];
      if (action === "publicKeys") return [["Public keys", row.publicKeys.join("\n")]];
      return walletFields(row);
    };
    if (format === "plain") {
      return rows.flatMap((row) => fields(row).map(([, value]) => value)).join("\n");
    }
    if (format === "tsv") {
      const sampleFields = rows[0] === undefined ? [] : fields(rows[0]);
      const headers = [
        "Path",
        ...sampleFields.map(([label]) => label).filter((label) => label !== "Path"),
      ];
      return [
        headers.join("\t"),
        ...rows.map((row) =>
          headers
            .map((header) => {
              const match = (header === "Path" ? walletFields(row) : fields(row)).find(
                ([label]) => label === header,
              );
              return (match?.[1] ?? "").replace(/[\t\r\n]+/gu, " ");
            })
            .join("\t"),
        ),
      ].join("\n");
    }
    return rows
      .map((row) =>
        [
          ...(row.index === null ? [] : [`Index: ${row.index}`]),
          ...fields(row).map(([label, value]) => `${label}: ${value}`),
        ].join("\n"),
      )
      .join("\n\n");
  }

  function setWalletBranch(branch: MultisigBranch): void {
    activeWalletBranch = branch;
    renderWallet();
  }

  function renderWallet(): void {
    const wallet = currentWallet;
    if (wallet === null) return;
    updateWalletBulkControls();
    const descriptors =
      "descriptors" in wallet
        ? wallet.descriptors
        : [{ label: "concrete address", descriptor: wallet.descriptor }];
    walletDescriptors.replaceChildren(
      ...descriptors.map((descriptor) => {
        const row = document.createElement("div");
        row.className = "policy-row";
        row.append(
          textElement("span", "", descriptor.label),
          textElement("code", "scroll-code", descriptor.descriptor),
        );
        return row;
      }),
    );
    walletImportText.textContent = wallet.importText;
    walletImportJson.textContent = wallet.importJson;
    // A node without descriptor wallets has no import JSON (multisig-wallet.ts).
    const importJsonRow = walletImportJson.closest<HTMLElement>(".policy-row");
    if (importJsonRow !== null) importJsonRow.hidden = wallet.importJson === "";
    walletDerivationDetails.textContent = wallet.derivationDetails;
    walletAdvancedOutput.hidden = resultMode.mode !== "advanced";
    // The tabs choose between two branches, so a wallet of one branch shows its rows without them:
    // a change-only wallet offered an empty Receive tab (AUD-041-UI009).
    walletBranchTabs.hidden =
      !("rows" in wallet) || new Set(wallet.rows.map((row) => row.branch)).size < 2;
    // The two branches are tabs of one panel, the address rows, which names the tab it shows
    // (AUD-035-UI001).
    markTab(walletReceiveTab, activeWalletBranch === 0);
    markTab(walletChangeTab, activeWalletBranch === 1);
    // A wallet without branches takes neither tab's name.
    if ("rows" in wallet)
      walletAddressRows.setAttribute(
        "aria-labelledby",
        activeWalletBranch === 0 ? walletReceiveTab.id : walletChangeTab.id,
      );
    else walletAddressRows.removeAttribute("aria-labelledby");

    const table = document.createElement("div");
    table.className = "wallet-address-table";
    const rows = visibleWalletRows();
    if (resultMode.mode === "basic") {
      const htmlTable = document.createElement("table");
      htmlTable.className = "wallet-basic-table";
      const head = document.createElement("thead");
      const headRow = document.createElement("tr");
      for (const label of ["Use", "Path", "Address"]) headRow.append(textElement("th", "", label));
      head.append(headRow);
      const body = document.createElement("tbody");
      for (const row of rows) {
        const tr = document.createElement("tr");
        const use = document.createElement("td");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        // Each row's box says which address it selects (AUD-036-UI001).
        checkbox.setAttribute("aria-label", `Use ${row.path} · ${row.address}`);
        checkbox.checked = selectedWalletRows.has(row.id);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) selectedWalletRows.add(row.id);
          else selectedWalletRows.delete(row.id);
          updateWalletBulkControls();
        });
        use.append(checkbox);
        const path = textElement("td", "value", row.path);
        const address = document.createElement("td");
        const addressLine = document.createElement("div");
        addressLine.className = "wallet-inline-actions";
        addressLine.append(
          textElement("code", "wallet-inline-value", row.address),
          copyButton(row.address),
          createPaymentQrAction(document, paymentUri(row.address), "multisig address"),
        );
        address.append(addressLine);
        tr.append(use, path, address);
        body.append(tr);
      }
      htmlTable.append(head, body);
      table.append(htmlTable);
    } else {
      for (const row of rows) {
        const card = document.createElement("div");
        card.className = "wallet-advanced-card";
        for (const [label, value] of walletFields(row)) {
          const line = document.createElement("div");
          line.className = "policy-row";
          line.append(
            textElement("span", "", label),
            textElement("code", "scroll-code", value),
            copyButton(value),
          );
          card.append(line);
        }
        table.append(card);
      }
    }
    walletAddressRows.replaceChildren(table);
  }

  function copyButton(value: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.className = "secondary compact";
    button.type = "button";
    button.textContent = "Copy";
    button.addEventListener("click", () => panelCopies.copy(button, value));
    return button;
  }

  walletChain.addEventListener("change", syncWalletControls);
  walletWrapper.addEventListener("change", syncWalletControls);
  walletChain.addEventListener("change", () => syncNetworkChoice(walletChain, walletNetwork));
  syncNetworkChoice(walletChain, walletNetwork);
  buildWalletButton.addEventListener("click", buildWallet);
  for (const control of [
    walletChain,
    walletNetwork,
    walletWrapper,
    walletOrder,
    walletRequired,
    walletKeys,
    walletStartIndex,
    walletEndIndex,
    walletReceiveBranch,
    walletChangeBranch,
  ]) {
    control.addEventListener("input", scheduleWalletBuild);
    control.addEventListener("change", scheduleWalletBuild);
  }
  resultMode.onChange(() => renderWallet());
  resultMode.paint();
  walletReceiveTab.addEventListener("click", () => setWalletBranch(0));
  walletChangeTab.addEventListener("click", () => setWalletBranch(1));
  installArrowKeys([walletReceiveTab, walletChangeTab]);
  walletSelectAll.addEventListener("click", () => {
    if (currentWallet !== null)
      selectedWalletRows = new Set(walletRowRecords(currentWallet).map((row) => row.id));
    renderWallet();
  });
  walletSelectNone.addEventListener("click", () => {
    selectedWalletRows.clear();
    renderWallet();
  });
  walletSelectInvert.addEventListener("click", () => {
    if (currentWallet !== null) {
      const all = walletRowRecords(currentWallet);
      selectedWalletRows = new Set(
        all.filter((row) => !selectedWalletRows.has(row.id)).map((row) => row.id),
      );
    }
    renderWallet();
  });
  // The bulk and per-row copies report a refused clipboard as the panel's static ones do (R63 L-4).
  for (const [button, rows] of [
    [walletCopyAddresses, "addresses"],
    [walletCopyPublicKeys, "publicKeys"],
    [walletCopySelected, "selected"],
    [walletCopyAllDisplayed, "allDisplayed"],
  ] as const)
    button.addEventListener("click", () => panelCopies.copy(button, walletExportRows(rows)));
  walletDownloadSelected.addEventListener("click", () => {
    const extension = walletExportFormat.value === "tsv" ? "tsv" : "txt";
    downloadText(
      walletExportRows("selected"),
      `multisig-wallet-selected.${extension}`,
      walletExportFormat.value === "tsv" ? "text/tab-separated-values" : "text/plain",
    );
  });
  // The tab's Clear and Clear all (ClearButtons), after the tab's fields went back.
  WipeRegistry.of(document).register(walletResults, () => {
    if (pendingWalletBuild !== null) {
      window.clearTimeout(pendingWalletBuild);
      pendingWalletBuild = null;
    }
    walletKeys.value = "";
    retireWallet();
  });
  walletChain.addEventListener("change", () => syncNetworkChoice(walletChain, walletNetwork));
  syncNetworkChoice(walletChain, walletNetwork);
  syncWalletControls();
}
