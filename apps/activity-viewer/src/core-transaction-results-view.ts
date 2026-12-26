// The result of a transaction or masternode lookup on the page: the transaction's summary, its
// special payload, the masternode it registers, its inputs and outputs, and the newest
// transactions of the masternode's addresses. What DashScan does not report stays marked as such.
import { formatDashDuffs } from "@ckd/core/dash-units.js";
import {
  coreTransactionTypeLabel,
  type CoreSpecialField,
  type CoreTransactionDetail,
  type CoreTransactionOutputView,
} from "@ckd/dash-network/core-transaction-detail.js";
import type { CoreTransactionLookupSnapshot } from "@ckd/dash-network/core-transaction-lookup.js";
import type {
  MasternodeActivity,
  MasternodeSnapshot,
  MasternodeState,
} from "@ckd/dash-network/dashscan-masternode.js";
import { formatDate, type createActivityRenderers } from "./activity-renderers.js";
import type { ActivityResultsViewOptions } from "./activity-results-view.js";
import { CoreActivityState, NOT_REPORTED } from "./core-activity-state.js";

/** The most inputs or outputs listed on the page; exports hold every one. */
const MAX_LISTED_ROWS = 200;

const RESULT_HELP =
  "Transaction data comes from the DashScan index after its synchronization and latest block are checked; it carries no proof. The fee is shown only when every input amount is reported. A masternode's state comes from DashScan's copy of the current masternode list. Its activity holds the newest transactions of its payout, owner, voting and collateral addresses; the amount is the net for the payout address. A coinbase row is a masternode payment, possibly to another masternode that shares the address.";

type Rows = [string, string][];

function text(value: string | number | null): string {
  if (value === null) return NOT_REPORTED;
  return typeof value === "number" ? value.toLocaleString() : value;
}

function fieldText(field: CoreSpecialField): string {
  return typeof field.value === "bigint" ? formatDashDuffs(field.value) : field.value;
}

function overviewRows(transaction: CoreTransactionDetail): Rows {
  const confirmation = CoreActivityState.confirmationText(transaction);
  return [
    ["Date / time", formatDate(transaction.timestampMs)],
    ["Block height", confirmation.height],
    [
      "Block hash",
      transaction.blockHash ??
        (CoreActivityState.confirmationStatus(transaction) === "confirmed"
          ? NOT_REPORTED
          : "Unconfirmed"),
    ],
    ["Confirmations", confirmation.count],
    ["Dash lock status", CoreActivityState.lockText(transaction)],
    [
      "Input total",
      transaction.inputTotalDuffs === null
        ? NOT_REPORTED
        : formatDashDuffs(transaction.inputTotalDuffs),
    ],
    ["Output total", formatDashDuffs(transaction.outputTotalDuffs)],
    ["Fee", transaction.feeDuffs === null ? "Unavailable" : formatDashDuffs(transaction.feeDuffs)],
    [
      "Size",
      transaction.sizeBytes === null
        ? NOT_REPORTED
        : `${transaction.sizeBytes.toLocaleString()} bytes`,
    ],
    ["CoinJoin", transaction.coinjoin ? "Yes" : "No"],
  ];
}

function inputRows(transaction: CoreTransactionDetail): Rows {
  const rows: Rows = transaction.inputs
    .slice(0, MAX_LISTED_ROWS)
    .map((input, at) => [
      `Input ${at + 1}`,
      input.previousTxid === null
        ? "New coins (coinbase)"
        : `${input.address ?? "No address"} · ${input.amountDuffs === null ? "amount not reported" : formatDashDuffs(input.amountDuffs)} · spends ${input.previousTxid}:${text(input.previousIndex)}`,
    ]);
  if (transaction.inputs.length === 0) rows.push(["Inputs", "None (special transaction)"]);
  return withOmitted(rows, transaction.inputs.length, "inputs");
}

function outputPayee({ address, sharedAddresses, scriptType }: CoreTransactionOutputView): string {
  if (sharedAddresses.length > 0) return `shared by ${sharedAddresses.join(", ")}`;
  return address ?? scriptType ?? "No address";
}

function outputRows(transaction: CoreTransactionDetail): Rows {
  const rows: Rows = transaction.outputs
    .slice(0, MAX_LISTED_ROWS)
    .map((output) => [
      `Output ${output.index}`,
      `${outputPayee(output)} · ${formatDashDuffs(output.valueDuffs)} · ${output.spentByTxid === null ? "unspent or spend not reported" : `spent by ${output.spentByTxid}`}`,
    ]);
  return withOmitted(rows, transaction.outputs.length, "outputs");
}

function withOmitted(rows: Rows, total: number, noun: string): Rows {
  if (total > MAX_LISTED_ROWS)
    rows.push([
      "Not listed",
      `${(total - MAX_LISTED_ROWS).toLocaleString()} more ${noun}; exports hold all`,
    ]);
  return rows;
}

function masternodeRows(state: MasternodeState): Rows {
  return [
    ["Status", text(state.status)],
    ["Type", text(state.type)],
    ["PoSe penalty score", text(state.posPenaltyScore)],
    ["Service address", text(state.serviceAddress)],
    ["Payout address", text(state.payoutAddress)],
    ["Owner address", text(state.ownerAddress)],
    ["Voting address", text(state.votingAddress)],
    ["Collateral address", text(state.collateralAddress)],
    ["Collateral outpoint", text(state.collateralOutpoint)],
    ["Operator public key", text(state.operatorPublicKey)],
    ["Platform node ID", text(state.platformNodeId)],
    ["Last paid block", state.lastPaidBlock?.toLocaleString() ?? "No payment reported"],
    [
      "Last paid time",
      state.lastPaidTimeMs === null ? "No payment reported" : formatDate(state.lastPaidTimeMs),
    ],
    ["Consecutive payments", text(state.consecutivePayments)],
    ["List entry updated", formatDate(state.indexUpdatedMs)],
  ];
}

function masternodeCompleteness(masternode: MasternodeSnapshot): string {
  if (masternode.state === null)
    return " DashScan's current masternode list has no entry for this registration: it may be revoked, its collateral spent, or not indexed yet.";
  if (masternode.activity.length < masternode.activityTotal)
    return ` The newest ${masternode.activity.length.toLocaleString()} of ${masternode.activityTotal.toLocaleString()} transactions of the masternode's addresses are listed (history limit ${masternode.historyLimit.toLocaleString()}).`;
  return ` All ${masternode.activityTotal.toLocaleString()} transactions of the masternode's addresses are listed.`;
}

type DetailsCard = ReturnType<typeof createActivityRenderers>["detailsCard"];

/** Why the net for `payoutAddress` is unknown: no such address, a shared output or an input amount. */
function netUnavailable(received: bigint | null, payoutAddress: string | null): string {
  if (payoutAddress === null) return "Not reported: the list names no payout address";
  return received === null
    ? "Unavailable: an output names the payout address beside others"
    : "Unavailable: an input amount is not reported";
}

/** One transaction of a masternode's addresses, with its net effect on the payout address. */
function activityCard(
  detailsCard: DetailsCard,
  activity: MasternodeActivity,
  payoutAddress: string | null,
): HTMLElement {
  const net = activity.payoutNetDuffs;
  const sign = net === null || net === 0n ? 0 : net > 0n ? 1 : -1;
  const received = activity.payoutReceivedDuffs;
  const confirmation = CoreActivityState.confirmationText(activity);
  return detailsCard(
    sign > 0 ? "direction-received" : sign < 0 ? "direction-sent" : "direction-neutral",
    coreTransactionTypeLabel(activity.type),
    activity.txid,
    net === null ? NOT_REPORTED : formatDashDuffs(net, true),
    [
      ["Date / time", formatDate(activity.timestampMs)],
      ["Block height", confirmation.height],
      ["Confirmations", confirmation.count],
      ["Received by payout address", received === null ? NOT_REPORTED : formatDashDuffs(received)],
      [
        "Net for payout address",
        net === null ? netUnavailable(received, payoutAddress) : formatDashDuffs(net, true),
      ],
    ],
    sign > 0 ? "positive" : sign < 0 ? "negative" : "",
  );
}

/** The cards of a found transaction: overview, payload, masternode, inputs, outputs, activity. */
function transactionCards(
  detailsCard: DetailsCard,
  snapshot: CoreTransactionLookupSnapshot,
  transaction: CoreTransactionDetail,
): HTMLElement[] {
  const type = coreTransactionTypeLabel(transaction.type);
  const cards = [
    detailsCard(
      "direction-neutral",
      type,
      transaction.txid,
      formatDashDuffs(transaction.outputTotalDuffs),
      overviewRows(transaction),
    ),
  ];
  const special: Rows = transaction.special.map((field) => [field.label, fieldText(field)]);
  if (transaction.proTxHash !== null && transaction.proTxHash !== transaction.txid)
    special.unshift(["Masternode (ProTx hash)", transaction.proTxHash]);
  if (special.length > 0)
    cards.push(
      detailsCard(
        "direction-neutral",
        "Special transaction payload",
        transaction.type,
        "",
        special,
      ),
    );
  const masternode = snapshot.masternode;
  if (snapshot.masternodeError !== null)
    cards.push(
      detailsCard("direction-neutral", "Masternode", snapshot.hash, "Not read", [
        ["DashScan masternode list", snapshot.masternodeError],
      ]),
    );
  if (masternode !== null)
    cards.push(
      masternode.state === null
        ? detailsCard("direction-neutral", "Masternode", snapshot.hash, "Not listed", [
            ["Current list", "No entry in DashScan's masternode list"],
          ])
        : detailsCard(
            "direction-self",
            "Masternode",
            snapshot.hash,
            text(masternode.state.status),
            masternodeRows(masternode.state),
          ),
    );
  cards.push(
    detailsCard(
      "direction-sent",
      "Inputs",
      `${transaction.inputs.length.toLocaleString()} input(s)`,
      "",
      inputRows(transaction),
    ),
    detailsCard(
      "direction-received",
      "Outputs",
      `${transaction.outputs.length.toLocaleString()} output(s)`,
      "",
      outputRows(transaction),
    ),
  );
  const state = masternode?.state ?? null;
  if (masternode !== null && state !== null)
    cards.push(
      ...masternode.activity.map((activity) =>
        activityCard(detailsCard, activity, state.payoutAddress),
      ),
    );
  return cards;
}

/** The transaction and masternode results of the Viewer's page. */
export function createCoreTransactionResultsView(options: ActivityResultsViewOptions) {
  const { document, renderers } = options;
  const { stat, detailsCard } = renderers;

  const emptyNote = (message: string): HTMLParagraphElement => {
    const empty = document.createElement("p");
    empty.className = "viewer-empty";
    empty.textContent = message;
    return empty;
  };

  return {
    renderTransaction(snapshot: CoreTransactionLookupSnapshot): void {
      const { transaction, masternode } = snapshot;
      options.results.hidden = false;
      options.resultsHeading.textContent =
        masternode === null ? "Dash Core transaction" : "Dash masternode";
      options.resultsDescription.textContent = snapshot.hash;
      options.ledgerTitle.textContent = "Transaction details";
      options.ledgerOrder.textContent =
        transaction === null
          ? "Not found"
          : `${transaction.inputs.length.toLocaleString()} in · ${transaction.outputs.length.toLocaleString()} out`;
      options.resultHelp.textContent = RESULT_HELP;
      const indexed = `DashScan index synchronized at Core height ${snapshot.indexedHeight.toLocaleString()}.`;
      if (transaction === null) {
        options.completeness.classList.remove("viewer-completeness-warning");
        options.summary.replaceChildren(stat("Transaction", "Not found", "◇", true));
        options.completeness.textContent = `${indexed} It holds no transaction with this hash: check the network, or retry once the transaction is relayed.`;
        options.activityList.replaceChildren(emptyNote("No transaction with this hash was found."));
        return;
      }
      const confirmations = CoreActivityState.confirmationText(transaction).count;
      options.summary.replaceChildren(
        stat("Output total", formatDashDuffs(transaction.outputTotalDuffs), "◎", true),
        stat(
          "Fee",
          transaction.feeDuffs === null ? "Unavailable" : formatDashDuffs(transaction.feeDuffs),
          "−",
        ),
        stat("Confirmations", confirmations, "✓"),
        stat("Type", coreTransactionTypeLabel(transaction.type), "≡"),
        ...(masternode === null
          ? [
              stat("Inputs", transaction.inputs.length.toLocaleString(), "↓"),
              stat("Outputs", transaction.outputs.length.toLocaleString(), "↑"),
            ]
          : [
              stat(
                "Masternode status",
                masternode.state === null ? "Not listed" : text(masternode.state.status),
                "◇",
              ),
              stat(
                "Last paid block",
                masternode.state?.lastPaidBlock?.toLocaleString() ?? "None reported",
                "↥",
              ),
            ]),
      );
      // A list cut by the history limit says so in the text; a masternode missing from the
      // current list is a warning.
      options.completeness.classList.toggle(
        "viewer-completeness-warning",
        snapshot.masternodeError !== null || (masternode !== null && masternode.state === null),
      );
      const feeNote =
        transaction.feeDuffs === null &&
        transaction.inputs.some(({ previousTxid }) => previousTxid !== null)
          ? " The fee is unavailable because an input amount is not reported."
          : "";
      const masternodeNote =
        snapshot.masternodeError !== null
          ? ` The masternode of this registration could not be read: ${snapshot.masternodeError}`
          : masternode === null
            ? ""
            : masternodeCompleteness(masternode);
      options.completeness.textContent = `${indexed}${feeNote}${masternodeNote}`;
      options.activityList.replaceChildren(...transactionCards(detailsCard, snapshot, transaction));
    },
  };
}
