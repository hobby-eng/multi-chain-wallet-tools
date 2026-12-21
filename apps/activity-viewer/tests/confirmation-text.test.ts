// A Core transaction's block, its count of confirmations and its locks are separate observations,
// which the address card, the transaction view, its summary and the masternode's rows write in one
// wording that agrees with the exported status (AUD-042-UI007). The transaction view reads the
// recorded DashScan answers of a masternode registration; the confirmations are changed per case.
import { describe, expect, it } from "vitest";
import { queryCoreTransaction } from "@ckd/dash-network/core-transaction-lookup.js";
import type { CoreTransactionLookupSnapshot } from "@ckd/dash-network/core-transaction-lookup.js";
import { DashScanTransactionFixture as Fixture } from "@ckd/test-support/dashscan-transaction-fixture.js";
import { createActivityRenderers } from "../src/activity-renderers.js";
import { CoreActivityState } from "../src/core-activity-state.js";
import { createCoreTransactionResultsView } from "../src/core-transaction-results-view.js";

/** A node of a minimal document: its text, its children and the class list the views touch. */
interface Node {
  tag: string;
  className: string;
  textContent: string;
  hidden: boolean;
  children: Node[];
  append(...nodes: Node[]): void;
  replaceChildren(...nodes: Node[]): void;
  classList: { add(): void; remove(): void; toggle(): void };
}

function node(tag: string): Node {
  return {
    tag,
    className: "",
    textContent: "",
    hidden: false,
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = nodes;
    },
    classList: { add() {}, remove() {}, toggle() {} },
  };
}

const document = { createElement: node } as unknown as Document;

/** The rows of a detail card, by their labels. */
function rows(card: Node): Record<string, string> {
  const list = card.children.find((child) => child.tag === "dl");
  if (list === undefined) throw new Error("The card has no rows.");
  const out: Record<string, string> = {};
  for (let at = 0; at < list.children.length; at += 2)
    out[list.children[at]!.textContent] = list.children[at + 1]!.textContent;
  return out;
}

/** The value of the summary's stat named `label`. */
function stat(summary: Node, label: string): string | undefined {
  const card = summary.children.find(({ children }) => children[1]?.textContent === label);
  return card?.children[2]?.textContent;
}

interface Case {
  readonly confirmations: number | null;
  readonly blockHeight: number | null;
  readonly chainLocked?: boolean;
  readonly instantLocked?: boolean;
  readonly expected: {
    readonly status: "confirmed" | "unconfirmed" | "pending";
    readonly height: string;
    readonly count: string;
    readonly lock: string;
  };
}

const HEIGHT = (2_000_000).toLocaleString();
const CASES: readonly Case[] = [
  {
    confirmations: null,
    blockHeight: 2_000_000,
    expected: {
      status: "confirmed",
      height: HEIGHT,
      count: "Not reported",
      lock: "Not reported as locked",
    },
  },
  {
    confirmations: null,
    blockHeight: 0,
    expected: {
      status: "confirmed",
      height: "0",
      count: "Not reported",
      lock: "Not reported as locked",
    },
  },
  {
    confirmations: null,
    blockHeight: null,
    expected: {
      status: "pending",
      height: "Unconfirmed",
      count: "Not reported",
      lock: "Pending, not locked",
    },
  },
  {
    confirmations: 0,
    blockHeight: null,
    expected: {
      status: "unconfirmed",
      height: "Unconfirmed",
      count: "0",
      lock: "Unconfirmed, not locked",
    },
  },
  {
    confirmations: 3,
    blockHeight: 2_000_000,
    expected: { status: "confirmed", height: HEIGHT, count: "3", lock: "Not reported as locked" },
  },
  {
    confirmations: null,
    blockHeight: null,
    instantLocked: true,
    expected: {
      status: "pending",
      height: "Unconfirmed",
      count: "Not reported",
      lock: "InstantSend locked",
    },
  },
  {
    confirmations: 0,
    blockHeight: null,
    chainLocked: true,
    instantLocked: true,
    expected: { status: "unconfirmed", height: "Unconfirmed", count: "0", lock: "ChainLocked" },
  },
];

/** The recorded masternode registration, with `item`'s confirmation on it and its activity. */
function registration(
  snapshot: CoreTransactionLookupSnapshot,
  item: Case,
): CoreTransactionLookupSnapshot {
  const { transaction, masternode } = snapshot;
  if (transaction === null || masternode === null) throw new Error("The recording changed.");
  const confirmation = { confirmations: item.confirmations, blockHeight: item.blockHeight };
  return {
    ...snapshot,
    transaction: {
      ...transaction,
      ...confirmation,
      chainLocked: item.chainLocked ?? false,
      instantLocked: item.instantLocked ?? false,
    },
    masternode: {
      ...masternode,
      activity: masternode.activity.map((activity) => ({ ...activity, ...confirmation })),
    },
  };
}

describe("a Core transaction's confirmation", () => {
  it("reads the same in the address card, the transaction view and the export", async () => {
    const recorded = await queryCoreTransaction(
      `protx:${Fixture.proTxHash}`,
      "mainnet",
      3,
      undefined,
      new Fixture().fetch,
    );
    expect(recorded.masternode?.activity.length).toBeGreaterThan(0);
    const renderers = createActivityRenderers(document);
    for (const item of CASES) {
      const { expected } = item;
      const transaction = {
        txid: "ab".repeat(32),
        type: null,
        timestampMs: 1_700_000_000_000,
        blockHeight: item.blockHeight,
        confirmations: item.confirmations,
        instantLocked: item.instantLocked ?? false,
        chainLocked: item.chainLocked ?? false,
        receivedDuffs: 100n,
        spentInputDuffs: 0n,
        netDuffs: 100n,
        feeDuffs: null,
        blockHash: null,
      };
      expect(CoreActivityState.confirmationStatus(transaction), JSON.stringify(item)).toBe(
        expected.status,
      );
      expect(rows(renderers.renderCoreTransaction(transaction) as unknown as Node)).toMatchObject({
        "Confirmation state": expected.status,
        "Block height": expected.height,
        Confirmations: expected.count,
        "Dash lock status": expected.lock,
      });
      const view = {
        document,
        renderers,
        ...Object.fromEntries(
          [
            "results",
            "resultsHeading",
            "resultsDescription",
            "resultHelp",
            "summary",
            "activityList",
            "completeness",
            "ledgerTitle",
            "ledgerOrder",
          ].map((name) => [name, node("div")]),
        ),
      } as unknown as Parameters<typeof createCoreTransactionResultsView>[0];
      createCoreTransactionResultsView(view).renderTransaction(registration(recorded, item));
      const cards = (view.activityList as unknown as Node).children.map(rows);
      expect(cards[0]).toMatchObject({
        "Block height": expected.height,
        Confirmations: expected.count,
        "Dash lock status": expected.lock,
      });
      expect(stat(view.summary as unknown as Node, "Confirmations")).toBe(expected.count);
      const activity = cards.filter((card) => "Net for payout address" in card);
      expect(activity.length).toBeGreaterThan(0);
      for (const card of activity)
        expect(card).toMatchObject({
          "Block height": expected.height,
          Confirmations: expected.count,
        });
    }
  });
});
