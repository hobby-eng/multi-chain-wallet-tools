import { PlatformAddressHistoryAdmission } from "@ckd/dash-network/platform-address-history-admission.js";
import { ShieldedActivityState } from "@ckd/dash-network/shielded-activity-state.js";
import type { ActivitySnapshot, ShieldedActivity } from "@ckd/dash-network/types.js";
import type { CoreAddressSnapshot } from "@ckd/dash-network/public-address.js";
import { bech32m } from "@scure/base";
import { hexToBytes } from "@ckd/core/crypto.js";
import { encodeCoreAddress } from "@ckd/dash-network/address-forms.js";
import { readCoreTransactionDetail } from "@ckd/dash-network/core-transaction-detail.js";
import { CoreActivityState } from "./core-activity-state.js";
import { createViewerExport } from "./export-text.js";
import { defined } from "@ckd/core/defined.js";

const PLATFORM_ADDRESS = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";

function requireCheck(passed: boolean, label: string): void {
  if (!passed) throw new Error(`Activity state self-test failed: ${label}.`);
}

function requireRefusal(run: () => unknown, label: string): void {
  try {
    run();
  } catch {
    return;
  }
  throw new Error(`Activity state self-test failed: ${label} was admitted.`);
}

/** A synthetic hash of a transaction that spends 9,521 duffs from a synthetic outpoint. */
const SYNTHETIC_TXID = "22".repeat(32);

/** A synthetic DashScan answer for that transaction, with one output of `outputDuffs`. */
function syntheticTransaction(outputDuffs: number): Record<string, unknown> {
  return {
    hash: SYNTHETIC_TXID,
    type: "CLASSIC",
    vIn: [{ prevTxHash: "11".repeat(32), vOutIndex: 0, address: null, amount: "9521" }],
    vOut: [{ value: outputDuffs, number: 0, address: null }],
  };
}

/**
 * Known answers of the transaction and masternode lookups: the Core addresses that payload key IDs
 * and payout scripts encode, and the fee with its refusal of outputs above the inputs.
 */
function checkCoreTransactions(): void {
  // Independent answers from Dash Core, as DashScan reports them on mainnet: the owner address of
  // masternode 088ffae1… for its ProRegTx's keyIdOwner, and the address of output 0 of transaction
  // 5f64867a… for its P2SH script.
  requireCheck(
    encodeCoreAddress(
      hexToBytes("ea03cdc8e84d34a944b4f973009a631bfa6bf9a9"),
      "p2pkh",
      "mainnet",
    ) === "Xx2CWSLeeUAYoR2JV2ykKAVcJtsYM7Vy9d" &&
      encodeCoreAddress(
        hexToBytes("6bc9f5848dca4b57a37606af9600764bd96ba86b"),
        "p2sh",
        "mainnet",
      ) === "7cEazdDDHzD5ZcpQtwWwBu3nQMkAC81kEK",
    "Core address of a payload key or script",
  );
  // Independent arithmetic known answer: 9,521 duffs in, 9,042 out, so the fee is 479.
  requireCheck(
    readCoreTransactionDetail(syntheticTransaction(9_042), SYNTHETIC_TXID, "mainnet").feeDuffs ===
      479n,
    "Core transaction fee",
  );
  requireRefusal(
    () => readCoreTransactionDetail(syntheticTransaction(9_600), SYNTHETIC_TXID, "mainnet"),
    "a transaction paying more than it spends",
  );
}

/** Fast local known answers for accounting, confirmation and auxiliary-history admission. */
export class ActivityStateSelfTest {
  static run(): readonly string[] {
    requireCheck(
      CoreActivityState.confirmationStatus({ confirmations: 0, blockHeight: null }) ===
        "unconfirmed" &&
        CoreActivityState.confirmationStatus({ confirmations: null, blockHeight: null }) ===
          "pending" &&
        CoreActivityState.confirmationStatus({ confirmations: 1, blockHeight: 10 }) ===
          "confirmed" &&
        CoreActivityState.confirmationStatus({ confirmations: null, blockHeight: 0 }) ===
          "confirmed",
      "Core confirmation state",
    );
    // Independent arithmetic known answer: reported 5 minus (received 10 minus sent 7) is 2.
    const core: CoreAddressSnapshot = {
      kind: "core",
      provider: "Synthetic public fixture",
      address: "Xfixture",
      network: "mainnet",
      balanceDuffs: 5n,
      unconfirmedDuffs: 2n,
      totalReceivedDuffs: 10n,
      totalSentDuffs: 7n,
      transactionCount: 0,
      pendingCount: 0,
      omittedCount: 0,
      transactions: [],
      historyLimit: 1,
      endpoint: "https://example.invalid",
      indexStatus: "ok",
      indexedHeight: 1,
      indexedTimeMs: 1,
      requests: 0,
    };
    const generatedAt = new Date(0);
    const state = { mode: "core" as const, network: "mainnet" as const, snapshot: core };
    // The shape this check reads from its own export; a missing part fails the check by throwing.
    const json = JSON.parse(createViewerExport(state, "json", generatedAt).text) as {
      data: { balance: Record<string, unknown> };
    };
    requireCheck(
      json.data.balance.reportedBalanceDuffs === "5" &&
        json.data.balance.balanceDiscrepancyDuffs === "2" &&
        !("confirmedDuffs" in json.data.balance) &&
        !("unconfirmedDuffs" in json.data.balance),
      "Core export accounting",
    );
    const csv = createViewerExport(state, "csv", generatedAt).text;
    requireCheck(
      csv.includes("balance_discrepancy_duffs=2") && !csv.includes("unconfirmed_duffs="),
      "Core CSV accounting",
    );

    const record: ShieldedActivity = {
      position: 0n,
      cmx: "",
      actionNullifier: "",
      direction: "received",
      spent: false,
      incoming: { value: 1n, address: "synthetic-note", addressRaw: "", memoHex: "", memo: "" },
    };
    const snapshot: ActivitySnapshot = {
      records: [record],
      scannedNotes: 1n,
      proofHeight: 1n,
      protocolVersion: 1,
      complete: false,
      keyKind: "full",
      balance: 1n,
      receivedExternal: 1n,
      sentExternal: 0n,
      selfOrChange: 0n,
      receivedVisible: 1n,
      sentVisible: 0n,
    };
    const partial = new ShieldedActivityState(snapshot);
    requireCheck(
      partial.noteSpendStatus(record) === "unknown" && partial.balance === null,
      "partial Orchard spend state",
    );
    requireCheck(
      ShieldedActivityState.noteSpendStatus(record, true, "full") === "spendable",
      "complete Orchard spend state",
    );
    requireCheck(
      ShieldedActivityState.noteSpendStatus({ ...record, spent: true }, false, "full") === "spent",
      "observed Orchard spend",
    );
    requireCheck(
      ShieldedActivityState.noteSpendStatus(record, true, "incoming") === "unknown",
      "incoming-only Orchard capability",
    );
    const { incoming, ...outgoingRecord } = record;
    requireCheck(
      ShieldedActivityState.noteSpendStatus(
        { ...outgoingRecord, outgoing: defined(incoming) },
        true,
        "outgoing",
      ) === "unknown",
      "outgoing-only Orchard capability",
    );
    const shielded = { mode: "shielded" as const, network: "mainnet" as const, snapshot };
    const shieldedJson = JSON.parse(createViewerExport(shielded, "json", generatedAt).text) as {
      data: { summary: Record<string, unknown>; notes: Record<string, unknown>[] };
    };
    requireCheck(
      shieldedJson.data.summary.balanceCredits === null &&
        shieldedJson.data.notes[0]?.spent === null &&
        shieldedJson.data.notes[0].spendStatus === "unknown",
      "partial Orchard JSON",
    );
    const shieldedCsv = createViewerExport(shielded, "csv", generatedAt).text;
    requireCheck(
      // Every CSV cell is quoted (R64 M-1).
      shieldedCsv.includes(',"unknown",') && !shieldedCsv.includes(',"spendable",'),
      "partial Orchard CSV",
    );

    const admission = new PlatformAddressHistoryAdmission(PLATFORM_ADDRESS, "mainnet");
    requireCheck(
      admission.admitResource(PLATFORM_ADDRESS.toUpperCase()) === PLATFORM_ADDRESS,
      "normalized Platform resource",
    );
    requireRefusal(() => admission.admitInfo({}), "missing Platform resource");
    requireRefusal(() => admission.admitResource("invalid"), "malformed Platform resource");
    // A different checksum-valid public resource must also be refused, not just malformed input.
    const unrelatedAddress = bech32m.encode(
      "dash",
      // Synthetic DIP18 P2PKH payload: type 0xb0 followed by a zero HASH160 (20 bytes).
      bech32m.toWords(Uint8Array.of(0xb0, ...new Uint8Array(20))),
    );
    requireRefusal(() => admission.admitResource(unrelatedAddress), "unrelated Platform resource");
    requireRefusal(
      () => new PlatformAddressHistoryAdmission(PLATFORM_ADDRESS, "testnet"),
      "wrong Platform network",
    );
    checkCoreTransactions();
    return [
      "Core confirmation and export accounting",
      "Core transaction addresses and fee",
      "Orchard completeness and spend state",
      "Platform history resource binding",
    ];
  }
}
