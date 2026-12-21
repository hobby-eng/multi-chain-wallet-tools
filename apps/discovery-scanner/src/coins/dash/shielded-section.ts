import type { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type { ActivitySnapshot, ShieldedActivity } from "@ckd/dash-network/types.js";
import { ShieldedActivityState } from "@ckd/dash-network/shielded-activity-state.js";
import {
  SHIELDED_EMPTY_CONFIRMATIONS,
  SHIELDED_MAX_PAGES_PER_SCAN,
  type ShieldedStreamOutcome,
} from "@ckd/dash-network/shielded-stream-policy.js";
import type { RecoveryFinding, RecoveryMetric, RecoverySection } from "../../types.js";
import { shouldDisplayShieldedActivity } from "./shielded-filter.js";
import { shieldedFindingPresentation } from "./shielded-presentation.js";
import { formatDashFromCredits } from "./util.js";

interface ShieldedSectionOptions {
  includeUsedZeroBalance: boolean;
  /** Display-only label for the finding fields; watch-only viewing keys have no BIP32 account path. */
  accountPathLabel: string;
}

/** The finding of one recovered Orchard note, as the section lists it. */
function shieldedFinding(
  record: ShieldedActivity,
  snapshot: ActivitySnapshot,
  accountPathLabel: string,
): RecoveryFinding {
  const incoming = record.incoming;
  const outgoing = record.outgoing;
  const note = incoming ?? outgoing;
  if (note === undefined) throw new Error("Recovered Orchard activity has no note view.");
  const presentation = shieldedFindingPresentation(record, snapshot.complete, snapshot.keyKind);
  return {
    id: `shielded:${record.position}`,
    title: note.address,
    subtitle: `${record.direction === "received" ? "Received" : record.direction === "sent" ? "Sent output" : "Self/change"} · pool position ${record.position}`,
    balanceAtomic: presentation.balanceAtomic,
    balanceLabel: presentation.balanceLabel,
    fields: [
      { label: "Account/viewing-key path", value: accountPathLabel, copyable: true },
      { label: "Pool position", value: record.position.toString() },
      { label: "Direction", value: record.direction },
      { label: "Note value", value: formatDashFromCredits(note.value) },
      { label: "Note commitment", value: record.cmx, copyable: true },
      { label: "Spend state", value: presentation.spendState },
      ...(record.spentAtPosition === undefined
        ? []
        : [{ label: "Spent at pool position", value: record.spentAtPosition.toString() }]),
      ...(note.memo.length > 0 ? [{ label: "Memo", value: note.memo }] : []),
    ],
  };
}

/**
 * The amounts the section totals. A full key splits them into received, sent and self/change; a
 * one-sided key cannot tell change or a transfer within the wallet from a payment, so it shows the
 * total it sees under a label that says so (AUD-042-FUN003). A scan that has not reached the end of
 * the pool gives observed totals, not lifetime ones.
 */
function totalMetrics(snapshot: ActivitySnapshot): RecoveryMetric[] {
  const credits = (value: bigint | null): string =>
    value === null ? "Unknown" : formatDashFromCredits(value);
  if (snapshot.keyKind === "incoming")
    return [{ label: "Received, may include change", value: credits(snapshot.receivedVisible) }];
  if (snapshot.keyKind === "outgoing")
    return [{ label: "Sent outputs, may include change", value: credits(snapshot.sentVisible) }];
  const scope = snapshot.complete ? "Lifetime" : "Observed";
  return [
    { label: `${scope} received`, value: credits(snapshot.receivedExternal) },
    { label: `${scope} sent`, value: credits(snapshot.sentExternal) },
    { label: `${scope} self/change`, value: credits(snapshot.selfOrChange) },
  ];
}

export function sectionFromLedger(
  ledger: ShieldedActivityLedger,
  options: ShieldedSectionOptions,
  outcome: ShieldedStreamOutcome,
  /** One stream shared by the run's phrases: a seed batch's, or a candidate search's (R66 L-2). */
  shared: boolean,
  onFinding: (finding: RecoveryFinding) => void,
): RecoverySection {
  const snapshot = ledger.snapshot(outcome.complete);
  const activityState = new ShieldedActivityState(snapshot);
  const visibleRecords = snapshot.records.filter((record) =>
    shouldDisplayShieldedActivity(
      record,
      options.includeUsedZeroBalance,
      snapshot.complete,
      snapshot.keyKind,
    ),
  );
  const incomingCount = snapshot.records.filter((record) => record.direction === "received").length;
  const outgoingCount = snapshot.records.filter((record) => record.direction === "sent").length;
  const selfCount = snapshot.records.filter((record) => record.direction === "self").length;
  const spendableCount = snapshot.records.filter(
    (record) => activityState.noteSpendStatus(record) === "spendable",
  ).length;
  const spentCount = snapshot.records.filter(
    (record) => activityState.noteSpendStatus(record) === "spent",
  ).length;
  const memoCount = snapshot.records.filter(
    (record) => (record.incoming ?? record.outgoing)?.memo.length !== 0,
  ).length;
  const firstPosition = snapshot.records[0]?.position ?? null;
  const lastPosition = snapshot.records.at(-1)?.position ?? null;
  const findings = visibleRecords.map((record) => {
    const finding = shieldedFinding(record, snapshot, options.accountPathLabel);
    onFinding(finding);
    return finding;
  });

  const keyKind = snapshot.keyKind;
  const capabilityNote =
    keyKind === "full"
      ? undefined
      : keyKind === "incoming"
        ? "An Incoming Viewing Key sees incoming notes only. It cannot see outgoing notes, cannot prove a note is unspent, and therefore has no authoritative current balance."
        : "An Outgoing Viewing Key sees outgoing notes only. It cannot see incoming notes and has no concept of a current balance.";
  const balance = activityState.balance;
  const balanceAvailable = balance !== null;
  const incompleteReason =
    outcome.limitReason === "changing-tip"
      ? "The pool kept changing while its last partial page was being reconciled."
      : `The Orchard scan reached its ${SHIELDED_MAX_PAGES_PER_SCAN.toLocaleString()}-page safety ceiling before two proof-verified empty terminal reads.`;
  const balanceMetric = balanceAvailable
    ? {
        label: "Spendable balance",
        value: formatDashFromCredits(balance),
        tone: balance > 0n ? ("positive" as const) : ("neutral" as const),
      }
    : {
        label: "Spendable balance",
        value: "Not available · not an authoritative full balance",
        tone: "neutral" as const,
      };
  return {
    id: "shielded",
    title: "Dash Orchard · shielded pool",
    description:
      keyKind === "full"
        ? "The account FVK is derived locally. Each proof-verified encrypted page is decrypted inside the network-denied Secret Vault and then wiped before the next page is requested."
        : `The pasted ${keyKind === "incoming" ? "Incoming" : "Outgoing"} Viewing Key stays local. Each proof-verified encrypted page is decrypted inside the network-denied Secret Vault and then wiped before the next page is requested. ${capabilityNote ?? ""}`,
    state: outcome.complete ? "complete" : "partial",
    balanceAvailable,
    metrics: [
      balanceMetric,
      ...totalMetrics(snapshot),
      { label: "Incoming notes", value: String(incomingCount) },
      { label: "Outgoing notes", value: String(outgoingCount) },
      { label: "Self/change notes", value: String(selfCount) },
      { label: "Spendable notes", value: balanceAvailable ? String(spendableCount) : "Unknown" },
      { label: "Spent notes", value: String(spentCount) },
      { label: "Notes with memo", value: String(memoCount) },
      { label: "Recovered notes", value: String(snapshot.records.length) },
      ...(firstPosition === null
        ? []
        : [{ label: "First activity pool position", value: firstPosition.toString() }]),
      ...(lastPosition === null
        ? []
        : [{ label: "Last activity pool position", value: lastPosition.toString() }]),
      { label: "Pool actions checked", value: snapshot.scannedNotes.toLocaleString() },
      {
        label: "DAPI pages",
        value: `${outcome.pageCount}${shared ? " · one-pass stream shared by this run's phrases" : " · streamed"}`,
      },
    ],
    findings,
    scanned: snapshot.scannedNotes,
    source: "Dash Platform DAPI · proof-verified encrypted notes",
    proof: outcome.complete
      ? `Complete from pool position 0 through ${SHIELDED_EMPTY_CONFIRMATIONS} proof-verified empty terminal reads at aligned position ${outcome.terminalPosition} · proof height ${snapshot.proofHeight} · protocol ${snapshot.protocolVersion} · bounded-memory page stream${shared ? " shared by this run's phrases" : ""}`
      : `Partial: ${incompleteReason} · next aligned position ${outcome.terminalPosition} · proof height ${snapshot.proofHeight} · protocol ${snapshot.protocolVersion} · bounded-memory page stream${shared ? " shared by this run's phrases" : ""}`,
    ...(outcome.complete && capabilityNote === undefined
      ? {}
      : {
          warning: [
            ...(outcome.complete
              ? []
              : [
                  `${incompleteReason} Results are partial; do not treat the displayed balance as authoritative.`,
                ]),
            ...(capabilityNote === undefined ? [] : [capabilityNote]),
          ].join(" "),
        }),
  };
}
