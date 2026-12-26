// What the Viewer states of a Dash result on the page and in its files: only what was read. An
// Identity's cut transfers and failed history, a DPNS name's outcome, a lookup without a match, a
// Platform index's own counts, a block hash and a payout shared by several addresses (AUD-048).
import { describe, expect, it } from "vitest";
import { queryCoreTransaction } from "@ckd/dash-network/core-transaction-lookup.js";
import {
  identityLookupValue,
  normalizeIdentityLookupInput,
} from "@ckd/dash-network/identity-lookup-input.js";
import type { PlatformAddressHistorySnapshot } from "@ckd/dash-network/platform-address-history.js";
import type { PlatformAddressSnapshot } from "@ckd/dash-network/platform-address-source.js";
import { queryPlatformIdentityHistory } from "@ckd/dash-network/platform-identity-history.js";
import type { PlatformIdentityLookupSnapshot } from "@ckd/dash-network/platform-identity-source.js";
import { DashScanTransactionFixture } from "@ckd/test-support/dashscan-transaction-fixture.js";
import { PlatformIdentityHistoryFixture } from "@ckd/test-support/platform-identity-history-fixture.js";
import { createActivityRenderers } from "../src/activity-renderers.js";
import { createActivityResultsView } from "../src/activity-results-view.js";
import { createCoreTransactionResultsView } from "../src/core-transaction-results-view.js";
import {
  createViewerExport,
  createViewerWorkbookExport,
  type ViewerSingleExportState,
} from "../src/export.js";
import { csvRecords, workbookRecords } from "./export-test-support.js";
import { cards, document, resultsArea, stat, type Node } from "./minimal-document.js";

const generatedAt = new Date("2026-09-01T00:00:00.000Z");
const SHARED = "A".repeat(64);

type IdentityState = Extract<ViewerSingleExportState, { mode: "identity" }>;

const PROOF = {
  height: 12n,
  coreChainLockedHeight: 10,
  protocolVersion: 13,
  responseTimeMs: 1n,
};

/** An Identity lookup of `value`, which found nothing unless `changes` say so. */
function lookup(
  value: string,
  changes: Partial<PlatformIdentityLookupSnapshot> = {},
): PlatformIdentityLookupSnapshot {
  const input = normalizeIdentityLookupInput(value);
  return {
    kind: "identity",
    network: "mainnet",
    inputKind: input.kind,
    inputLabel: input.label,
    lookupValue: identityLookupValue(input),
    publicKeyHashHex: input.publicKeyHashHex ?? null,
    resolvedDpnsName: null,
    resolvedDpnsDocumentId: null,
    resolvedRegistrationTransactionHash: null,
    identities: [],
    proofs: [],
    requests: 1,
    ...changes,
  };
}

function identity(identifier: string, dpnsNames: string[] = []) {
  return {
    identifier,
    identifierHex: "00".repeat(31) + "01",
    balanceCredits: 50n,
    revision: 1n,
    nonce: null,
    dpnsNames,
    publicKeys: [],
  };
}

/** The results area after the page shows `state`. */
function shown(state: IdentityState) {
  const area = resultsArea();
  const view = createActivityResultsView({
    document,
    renderers: createActivityRenderers(document),
    ...area,
  } as unknown as Parameters<typeof createActivityResultsView>[0]);
  view.renderIdentity(state.snapshot, state.histories);
  return area;
}

/** The text of `root` and everything under it. */
const allText = (root: Node): string =>
  [root.textContent, ...root.children.map(allText)].filter((text) => text !== "").join("\n");

/** An Identity whose one transfer has two legs, of which `limit` rows are read. */
async function twoLegs(limit: number): Promise<IdentityState> {
  const fixture = new PlatformIdentityHistoryFixture();
  const other = "7Abgap7TqGRJo1fNVbNEWkUzb9BcjPNL4mYjWrxh2gws";
  const leg = (amount: string, sender: string, recipient: string) => ({
    txHash: SHARED,
    type: "IDENTITY_CREDIT_TRANSFER",
    amount,
    sender,
    recipient,
    timestamp: "2026-09-01T00:00:00.000Z",
  });
  fixture.info.totalTransfers = 2;
  fixture.collections.set("transfers", [
    leg("70", fixture.identifier, other),
    leg("20", other, fixture.identifier),
  ]);
  const history = await queryPlatformIdentityHistory(
    fixture.identifier,
    "mainnet",
    limit,
    undefined,
    fixture.fetch,
  );
  return {
    mode: "identity",
    network: "mainnet",
    snapshot: lookup(`idhex:${"00".repeat(31)}01`, {
      identities: [identity(fixture.identifier)],
      proofs: [PROOF],
    }),
    histories: [{ identifier: fixture.identifier, history, error: null }],
  };
}

describe("an Identity's transfer whose legs the history limit parts", () => {
  it("shows and exports the net of the whole transfer", async () => {
    const state = await twoLegs(2);
    const card = cards(shown(state).activityList).find((rows) => "Transfer legs" in rows);
    expect(card).toMatchObject({
      Direction: "self",
      "Net Identity amount": expect.stringMatching(/^[-−]/u) as string,
    });
    const activity = csvRecords(createViewerExport(state, "csv", generatedAt).text).find(
      (row) => row.record_type === "activity",
    );
    expect(activity).toMatchObject({ direction: "self", amount_atomic: "-50" });
  });

  it("claims no direction or net on the page, in CSV, XLSX and JSON", async () => {
    const state = await twoLegs(1);
    const card = cards(shown(state).activityList).find((rows) => "Net Identity amount" in rows);
    expect(card).toMatchObject({
      Direction: "unknown",
      "Net Identity amount": "Unavailable: the history limit may leave out transfer legs",
    });
    const csv = csvRecords(createViewerExport(state, "csv", generatedAt).text);
    const { blob } = await createViewerWorkbookExport(state, generatedAt);
    const sheets = [2, 3, 4, 5].map(async (sheet) => workbookRecords(blob, sheet));
    for (const rows of [csv, (await Promise.all(sheets)).flat()])
      expect(rows.find((row) => row.record_type === "activity")).toMatchObject({
        direction: "unknown",
        amount_atomic: "",
      });
    expect(JSON.parse(createViewerExport(state, "json", generatedAt).text)).toMatchObject({
      data: {
        identities: [{ history: { activity: [{ direction: "unknown", netAmountCredits: null }] } }],
      },
    });
  });
});

describe("an Identity whose indexed history failed", () => {
  it("states no fact that only the history holds", async () => {
    const state = await twoLegs(2);
    const identifier = state.snapshot.identities[0]!.identifier;
    const failed = shown({
      ...state,
      histories: [{ identifier, history: null, error: "Synthetic failure." }],
    });
    expect(cards(failed.activityList)[0]).toMatchObject({
      "Explorer aliases": "Unavailable",
      "System Identity": "Unavailable",
      Registered: "Unavailable",
      "Registration transaction": "Unavailable",
      "Funding data status": "Unavailable",
    });
    // The keys come from the proof; no other tab counts a list that was not read.
    expect(countedTabs(failed.activityList)).toEqual(["Keys"]);
    expect(cards(shown(state).activityList)[0]).toMatchObject({
      "Explorer aliases": "None indexed",
      "System Identity": "No",
    });
  });
});

/** The labels of the tabs that show a count. */
function countedTabs(root: Node): string[] {
  if (root.className === "viewer-identity-tab")
    return root.children.length === 2 ? [root.children[0]!.textContent] : [];
  return root.children.flatMap(countedTabs);
}

describe("a DPNS name's lookup", () => {
  const id = new PlatformIdentityHistoryFixture().identifier;
  it.each<[string, Partial<PlatformIdentityLookupSnapshot>, RegExp, RegExp]>([
    [
      "did not resolve",
      {},
      /No matching Identity was found; no proof was read for this lookup\. DPNS alice\.dash did not resolve to an Identity\./u,
      /confirmed|proof-verified state/u,
    ],
    [
      "resolved to an Identity that is absent",
      { resolvedDpnsName: "alice.dash", proofs: [PROOF] },
      /DPNS alice\.dash resolved to an Identity ID, but no Identity was found there/u,
      /reverse-confirmed/u,
    ],
    [
      "resolved to an Identity that proves it",
      {
        resolvedDpnsName: "alice.dash",
        proofs: [PROOF],
        identities: [identity(id, ["alice.dash"])],
      },
      /DPNS alice\.dash resolved and reverse-confirmed by proof\./u,
      /did not resolve/u,
    ],
    [
      "resolved with a document",
      {
        resolvedDpnsName: "alice.dash",
        resolvedDpnsDocumentId: "document",
        proofs: [PROOF],
        identities: [identity(id, ["alice.dash"])],
      },
      /DPNS alice\.dash resolved with proof document document\./u,
      /reverse-confirmed/u,
    ],
  ])("says that it %s", (_outcome, changes, says, saysNot) => {
    const { completeness } = shown({
      mode: "identity",
      network: "mainnet",
      snapshot: lookup("Alice", changes),
      histories: [],
    });
    expect(completeness.textContent).toMatch(says);
    expect(completeness.textContent).not.toMatch(saysNot);
  });

  it("names the proof height only when a proof was read", () => {
    const state = (changes: Partial<PlatformIdentityLookupSnapshot>): IdentityState => ({
      mode: "identity",
      network: "mainnet",
      snapshot: lookup("Alice", changes),
      histories: [],
    });
    expect(stat(shown(state({})).summary, "Highest proof height")).toBe("None read");
    expect(stat(shown(state({ proofs: [PROOF] })).summary, "Highest proof height")).toBe("12");
  });
});

describe("two Identity lookups without a match", () => {
  const typed = [`idhex:${"11".repeat(32)}`, `idhex:${"22".repeat(32)}`];
  const states = typed.map((value): IdentityState => ({
    mode: "identity",
    network: "mainnet",
    snapshot: lookup(value, { proofs: [PROOF] }),
    histories: [],
  }));
  const values = states.map(({ snapshot }) => snapshot.lookupValue);

  it("export the Identity ID each looked up, alone and in a batch", async () => {
    expect(new Set(values).size).toBe(2);
    expect(values.every((value) => /^[1-9A-HJ-NP-Za-km-z]{43,44}$/u.test(value))).toBe(true);
    for (const [index, state] of states.entries()) {
      const [row] = csvRecords(createViewerExport(state, "csv", generatedAt).text);
      expect(row).toMatchObject({ query_label: values[index], status: "not_found" });
      const json: unknown = JSON.parse(createViewerExport(state, "json", generatedAt).text);
      expect(json).toMatchObject({ data: { query: { value: values[index] } } });
    }
    const batch = {
      batch: true as const,
      mode: "identity" as const,
      network: "mainnet" as const,
      items: states.map((state, index) => ({
        id: `query-${index + 1}`,
        line: index + 1,
        label: "",
        state,
      })),
      errors: [],
    };
    const csv = csvRecords(createViewerExport(batch, "csv", generatedAt).text);
    expect(csv.map((row) => row.query_label)).toEqual(values);
    const summary = await workbookRecords(
      (await createViewerWorkbookExport(batch, generatedAt)).blob,
      1,
    );
    expect(summary.map((row) => row.query_label)).toEqual(values);
    const json = JSON.parse(createViewerExport(batch, "json", generatedAt).text) as {
      data: { results: { label: string }[] };
    };
    expect(json.data.results.map(({ label }) => label)).toEqual(values);
  });
});

describe("a Platform address whose index counts its transitions", () => {
  const transition = (incoming: boolean) => ({
    hash: "ab".repeat(32),
    incoming,
    type: "ADDRESS_FUNDS_TRANSFER",
    batchType: null,
    status: "SUCCESS",
    error: null,
    timestampMs: null,
    blockHeight: null,
    blockHash: null,
    gasUsed: null,
  });
  const address: PlatformAddressSnapshot = {
    address: "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs",
    exists: true,
    balanceCredits: 5n,
    nonce: 0n,
    proofHeight: 12n,
    coreChainLockedHeight: 10,
    protocolVersion: 13,
    responseTimeMs: 1n,
  } as PlatformAddressSnapshot;
  const history = (
    changes: Partial<PlatformAddressHistorySnapshot>,
  ): PlatformAddressHistorySnapshot => ({
    provider: "Dash Platform Explorer",
    address: address.address,
    base58Address: null,
    totalTransitions: 1,
    incomingTransitions: 1,
    outgoingTransitions: 0,
    totalIncomingCredits: 5n,
    totalOutgoingCredits: 0n,
    explorerBalanceCredits: 5n,
    explorerNonce: 0,
    transitions: [transition(true)],
    historyLimit: 20,
    endpoint: "https://platform-explorer.example",
    indexStatus: "synced",
    indexedHeight: 12,
    indexedTimeMs: 1,
    requests: 3,
    ...changes,
  });

  it.each<[string, Partial<PlatformAddressHistorySnapshot>, boolean]>([
    ["agree with the whole list", {}, true],
    ["contradict the whole list", { transitions: [transition(false)] }, false],
    [
      "allow for more than a cut list shows",
      { totalTransitions: 5, incomingTransitions: 3, outgoingTransitions: 2 },
      true,
    ],
    [
      "are lower than a cut list shows",
      { totalTransitions: 5, incomingTransitions: 0, outgoingTransitions: 5 },
      false,
    ],
  ])("says when the counts %s", (_case, changes, agree) => {
    const state: ViewerSingleExportState = {
      mode: "platform",
      network: "mainnet",
      snapshot: address,
      history: history(changes),
    };
    const area = resultsArea();
    createActivityResultsView({
      document,
      renderers: createActivityRenderers(document),
      ...area,
    } as unknown as Parameters<typeof createActivityResultsView>[0]).renderPlatform(
      state.snapshot,
      state.history,
    );
    const warning = /WARNING: its counts of .* disagree with the transitions listed below/u;
    expect(warning.test(area.completeness.textContent)).toBe(!agree);
    expect(JSON.parse(createViewerExport(state, "json", generatedAt).text)).toMatchObject({
      data: { history: { totals: { directionCountsAgree: agree } } },
    });
    expect(createViewerExport(state, "csv", generatedAt).text).toContain(
      `direction_counts_agree=${agree}`,
    );
  });
});

describe("a transaction and masternode lookup", () => {
  async function state(
    change: (fixture: DashScanTransactionFixture) => void = () => {},
  ): Promise<Extract<ViewerSingleExportState, { mode: "transaction" | "masternode" }>> {
    const fixture = new DashScanTransactionFixture();
    change(fixture);
    const snapshot = await queryCoreTransaction(
      `txid:${DashScanTransactionFixture.proTxHash}`,
      "mainnet",
      3,
      undefined,
      fixture.fetch,
    );
    return { mode: "transaction", network: "mainnet", snapshot };
  }
  const page = (snapshot: Awaited<ReturnType<typeof state>>["snapshot"]) => {
    const area = resultsArea();
    createCoreTransactionResultsView({
      document,
      renderers: createActivityRenderers(document),
      ...area,
    } as unknown as Parameters<typeof createCoreTransactionResultsView>[0]).renderTransaction(
      snapshot,
    );
    return area;
  };

  it("carry the confirmation status in JSON as in CSV", async () => {
    const result = await state();
    const { data } = JSON.parse(createViewerExport(result, "json", generatedAt).text) as {
      data: {
        transaction: { confirmationStatus: string };
        masternode: { activity: { txid: string; confirmationStatus: string }[] };
      };
    };
    expect(data.transaction.confirmationStatus).toBe("confirmed");
    const rows = csvRecords(createViewerExport(result, "csv", generatedAt).text).filter(
      (row) => row.record_type === "masternode_transaction",
    );
    expect(data.masternode.activity.length).toBe(3);
    expect(
      data.masternode.activity.map(({ txid, confirmationStatus }) => [txid, confirmationStatus]),
    ).toEqual(rows.map((row) => [row.record_id, row.status]));
  });

  it("call a missing block hash of a confirmed transaction not reported", async () => {
    const hashOf = async (changes: Record<string, unknown>) => {
      const { snapshot } = await state((fixture) =>
        Object.assign(
          fixture.transactions.get(DashScanTransactionFixture.proTxHash)!,
          { blockHash: null },
          changes,
        ),
      );
      return cards(page(snapshot).activityList)[0]!["Block hash"];
    };
    expect(await hashOf({})).toBe("Not reported");
    expect(await hashOf({ confirmations: 0, blockHeight: null })).toBe("Unconfirmed");
  });

  it("say that a payout shared with another address cannot be identified", async () => {
    const { snapshot } = await state((fixture) => {
      const output = (fixture.activityRows[0]!.vOut as Record<string, unknown>[])[2]!;
      output.address = null;
      output.addresses = [
        DashScanTransactionFixture.payoutAddress,
        "Xy4Vx4N3stfrp5xP3wScRy6jk2DHkBo8ak",
      ];
    });
    const nets = cards(page(snapshot).activityList)
      .filter((rows) => "Net for payout address" in rows)
      .map((rows) => rows["Net for payout address"]);
    expect(nets[0]).toBe("Unavailable: an output names the payout address beside others");
    expect(nets[1]).not.toContain("Unavailable");
    expect(allText(page(snapshot).activityList)).not.toContain("names no payout address");
  });
});
