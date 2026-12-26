// A batch's exports name each public query by its full label, as a single lookup's export does,
// and each failed public lookup by the whole value it was validated as; an Orchard key keeps its
// numbered caption, a line that never crossed as public input is named by its number, and the
// result buttons keep their short captions (AUD-042-API005). The transaction and the masternode
// come from the recorded DashScan answers; the Platform, Identity and Orchard states are synthetic.
import { describe, expect, it } from "vitest";
import { queryCoreTransaction } from "@ckd/dash-network/core-transaction-lookup.js";
import { DashScanTransactionFixture as Fixture } from "@ckd/test-support/dashscan-transaction-fixture.js";
import { activityBatchResultLabel } from "../src/batch-result-presentation.js";
import { coreHashState } from "../src/dash-transaction-activity.js";
import {
  createViewerExport,
  createViewerWorkbookExport,
  type ViewerBatchExportError,
  type ViewerBatchExportState,
  type ViewerSingleExportState,
} from "../src/export.js";
import { csvRecords, workbookRecords } from "./export-test-support.js";

const generatedAt = new Date("2026-12-21T00:00:00.000Z");
/** A synthetic Platform address of 45 characters, longer than a result button's caption. */
const PLATFORM_ADDRESS = `dash1k${"q".repeat(39)}`;

async function hashLookup(value: string): Promise<ViewerSingleExportState> {
  return coreHashState(
    await queryCoreTransaction(value, "mainnet", 3, undefined, new Fixture().fetch),
  );
}

const platform: ViewerSingleExportState = {
  mode: "platform",
  network: "mainnet",
  snapshot: {
    kind: "platform",
    address: PLATFORM_ADDRESS,
    network: "mainnet",
    exists: true,
    balanceCredits: 1n,
    nonce: 0n,
    proofHeight: 12n,
    coreChainLockedHeight: 10,
    protocolVersion: 13,
    responseTimeMs: 1n,
  },
  history: {
    provider: "Dash Platform Explorer",
    address: PLATFORM_ADDRESS,
    base58Address: null,
    totalTransitions: 0,
    incomingTransitions: 0,
    outgoingTransitions: 0,
    totalIncomingCredits: 0n,
    totalOutgoingCredits: 0n,
    explorerBalanceCredits: 1n,
    explorerNonce: 0,
    transitions: [],
    historyLimit: 10,
    endpoint: "https://example.invalid",
    indexStatus: "synced",
    indexedHeight: 12,
    indexedTimeMs: 1,
    requests: 1,
  },
};

const identity: ViewerSingleExportState = {
  mode: "identity",
  network: "mainnet",
  snapshot: {
    kind: "identity",
    network: "mainnet",
    inputKind: "dpns-name",
    inputLabel: "DPNS name",
    lookupValue: "alice.dash",
    publicKeyHashHex: null,
    resolvedDpnsName: "alice.dash",
    resolvedDpnsDocumentId: null,
    resolvedRegistrationTransactionHash: null,
    proofs: [{ height: 12n, coreChainLockedHeight: 10, protocolVersion: 13, responseTimeMs: 1n }],
    requests: 1,
    identities: [],
  },
  histories: [],
};

function orchard(keyKind: "full" | "incoming"): ViewerSingleExportState {
  return {
    mode: "shielded",
    network: "mainnet",
    snapshot: {
      records: [],
      scannedNotes: 25n,
      proofHeight: 12n,
      protocolVersion: 13,
      complete: true,
      keyKind,
      balance: 0n,
      receivedExternal: 0n,
      sentExternal: 0n,
      selfOrChange: 0n,
      receivedVisible: 0n,
      sentVisible: 0n,
    },
  };
}

/** The query_label of the first record of `state`'s single CSV export. */
function singleLabel(state: ViewerSingleExportState): string {
  return csvRecords(createViewerExport(state, "csv", generatedAt).text)[0]!.query_label!;
}

describe("the labels of a batch's exports", () => {
  it("name each public query and failure in full in CSV, XLSX and JSON", async () => {
    const coinbase = await hashLookup(`txid:${Fixture.coinbase}`);
    const masternode = await hashLookup(`protx:${Fixture.proTxHash}`);
    const states = [coinbase, masternode, platform, identity, orchard("full"), orchard("incoming")];
    const items = states.map((state, index) => {
      const input = { id: `query-${index + 1}`, line: index + 1, value: "" };
      return {
        id: input.id,
        line: input.line,
        label: activityBatchResultLabel(input, state),
        state,
      };
    });
    // A failed line that shares the first and last 16 digits with the coinbase transaction.
    const similar = `txid:${Fixture.coinbase.slice(0, 16)}${"0".repeat(32)}${Fixture.coinbase.slice(-16)}`;
    const errors: ViewerBatchExportError[] = [
      {
        id: "query-7",
        line: 7,
        label: "7 · TRANSACTION · txid:a…",
        message: "Synthetic DashScan failure.",
        mode: "transaction",
        query: similar,
      },
      // Lines that never crossed as public input: an undetected line and a kept one.
      { id: "query-8", line: 8, label: "8 · AUTO · line 8", message: "No type takes this value." },
      {
        id: "query-9",
        line: 9,
        label: "9 · CORE · ",
        message: "Kept as Orchard input.",
        mode: "core",
      },
    ];
    const state: ViewerBatchExportState = {
      batch: true,
      mode: "mixed",
      network: "mainnet",
      items,
      errors,
    };
    const itemLabels = [
      `txid:${Fixture.coinbase}`,
      `protx:${Fixture.proTxHash}`,
      PLATFORM_ADDRESS,
      "alice.dash",
      "5 · ORCHARD · FULL viewing key",
      "6 · ORCHARD · INCOMING viewing key",
    ];
    const errorLabels = [similar, "8 · AUTO · invalid input", "9 · CORE · invalid input"];
    expect(states.slice(0, 4).map(singleLabel)).toEqual(itemLabels.slice(0, 4));
    // The result buttons keep their short captions.
    for (const { label } of items.slice(0, 3)) expect(label).toContain("…");
    const csv = csvRecords(createViewerExport(state, "csv", generatedAt).text);
    expect([...new Set(csv.map((row) => row.query_label))]).toEqual([
      ...itemLabels,
      ...errorLabels,
    ]);
    const workbook = (await createViewerWorkbookExport(state, generatedAt)).blob;
    const summary = await workbookRecords(workbook, 1);
    expect(summary.map((row) => row.query_label)).toEqual([...itemLabels, ...errorLabels]);
    // Summary, Addresses, Transactions, Identities, Orchard, then Errors.
    const transactions = await workbookRecords(workbook, 3);
    expect([...new Set(transactions.map((row) => row.query_label))]).toEqual(
      itemLabels.slice(0, 2),
    );
    expect((await workbookRecords(workbook, 6)).map((row) => row.query_label)).toEqual(errorLabels);
    const json = JSON.parse(createViewerExport(state, "json", generatedAt).text) as {
      data: { results: { label: string }[]; errors: { label: string }[] };
    };
    expect(json.data.results.map(({ label }) => label)).toEqual(itemLabels);
    expect(json.data.errors.map(({ label }) => label)).toEqual(errorLabels);
  });
});
