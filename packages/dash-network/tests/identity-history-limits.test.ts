// What an Identity's history says at its limits: a transfer whose legs the history limit parts, a
// movement repeated with its amount as a number, a registration without its creation transition and
// a cut list of withdrawals (AUD-048-FUN001, FUN002, FUN007 and FUN010). Synthetic public data.
import { describe, expect, it } from "vitest";
import { queryPlatformIdentityHistory } from "../src/platform-identity-history.js";
import { PlatformIdentityHistoryFixture } from "@ckd/test-support/platform-identity-history-fixture.js";

const OTHER = "7Abgap7TqGRJo1fNVbNEWkUzb9BcjPNL4mYjWrxh2gws";
const SHARED = "A".repeat(64);
const HOUR_MS = 3_600_000;
const NOW = Date.parse("2026-09-02T00:00:00.000Z");
const at = (hoursAgo: number): string => new Date(NOW - hoursAgo * HOUR_MS).toISOString();
const hashOf = (index: number): string => `B${index.toString(16).toUpperCase().padStart(63, "0")}`;

type Row = Record<string, unknown>;

/** A synthetic transfer of `amount` credits out of the Identity or into it, `hoursAgo`. */
function leg(
  identifier: string,
  txHash: string,
  amount: string | number,
  outgoing: boolean,
  hoursAgo: number,
): Row {
  return {
    txHash,
    type: "IDENTITY_CREDIT_TRANSFER",
    amount,
    sender: outgoing ? identifier : OTHER,
    recipient: outgoing ? OTHER : identifier,
    timestamp: at(hoursAgo),
    blockHash: "D".repeat(64),
  };
}

const transaction = (hash: string, type: string, hoursAgo: number): Row => ({
  hash,
  type,
  status: "SUCCESS",
  timestamp: at(hoursAgo),
  blockHeight: 99,
});

/** The history of an Identity with these `transactions` and `transfers`, newest first. */
async function read(
  limit: number,
  rows: (identifier: string) => { transactions?: Row[]; transfers?: Row[] },
  info: Row = {},
  withdrawals: Row[] = [],
) {
  const fixture = new PlatformIdentityHistoryFixture();
  const { transactions = [], transfers = [] } = rows(fixture.identifier);
  Object.assign(fixture.info, {
    totalTxs: transactions.length,
    totalTransfers: transfers.length,
    ...info,
  });
  fixture.collections.set("transactions", transactions);
  fixture.collections.set("transfers", transfers);
  fixture.collections.set("withdrawals", withdrawals);
  return queryPlatformIdentityHistory(
    fixture.identifier,
    "mainnet",
    limit,
    undefined,
    fixture.fetch,
  );
}

describe("a transfer whose legs the history limit parts", () => {
  /** `newer` transfers of their own, the two legs of one transition, then `older` transfers. */
  const rows = (newer: number, older: number, reversed: boolean) => (identifier: string) => {
    const legs = [
      leg(identifier, SHARED, "70", true, newer),
      leg(identifier, SHARED, "20", false, newer),
    ];
    return {
      transactions: [transaction(SHARED, "IDENTITY_CREDIT_TRANSFER", newer)],
      transfers: [
        ...Array.from({ length: newer }, (_, index) =>
          leg(identifier, hashOf(index), "1", false, index),
        ),
        ...(reversed ? legs.reverse() : legs),
        ...Array.from({ length: older }, (_, index) =>
          leg(identifier, hashOf(newer + index), "1", false, newer + 1 + index),
        ),
      ],
    };
  };
  const shared = async (limit: number, newer: number, older: number, reversed: boolean) =>
    (await read(limit, rows(newer, older, reversed))).activity.find(
      ({ transactionHash }) => transactionHash === SHARED,
    );

  it.each([false, true])("reads both legs within the limit (reversed: %s)", async (reversed) => {
    const event = await shared(200, 99, 0, reversed);
    expect(event).toMatchObject({ direction: "self", netAmountCredits: -50n });
    expect(event?.transfers).toHaveLength(2);
  });

  it.each([false, true])("claims no net where one leg is cut off (reversed: %s)", async (r) => {
    const event = await shared(100, 99, 0, r);
    expect(event).toMatchObject({ direction: "unknown", netAmountCredits: null });
    expect(event?.transfers).toHaveLength(1);
  });

  it("claims no net where the read stops at the last leg it saw", async () => {
    expect(await shared(100, 98, 1, false)).toMatchObject({
      direction: "unknown",
      netAmountCredits: null,
    });
  });

  it.each([false, true])("counts a leg the last page held past the limit (%s)", async (r) => {
    const event = await shared(150, 149, 60, r);
    expect(event).toMatchObject({ direction: "self", netAmountCredits: -50n });
    expect(event?.transfers).toHaveLength(2);
  });

  it("keeps the net of a transfer followed by an older one", async () => {
    expect(await shared(100, 97, 5, false)).toMatchObject({
      direction: "self",
      netAmountCredits: -50n,
    });
  });

  it("claims nothing for a transition older than the transfers that were read", async () => {
    const history = await read(1, (identifier) => ({
      transactions: [transaction(SHARED, "IDENTITY_CREDIT_TRANSFER", 5)],
      transfers: [
        leg(identifier, hashOf(1), "1", false, 0),
        leg(identifier, SHARED, "70", true, 5),
      ],
    }));
    const event = history.activity.find(({ transactionHash }) => transactionHash === SHARED);
    expect(event).toMatchObject({ direction: "unknown", netAmountCredits: null, transfers: [] });
    expect(history.historyWarnings).toContain(
      "identity transfers: showing 1 of 2 records (display limit).",
    );
  });

  it("calls a transition without transfers related when the whole list was read", async () => {
    const history = await read(10, () => ({
      transactions: [transaction(SHARED, "BATCH", 0)],
    }));
    expect(history.activity).toMatchObject([
      { direction: "related", netAmountCredits: null, transfers: [] },
    ]);
  });
});

describe("a movement repeated on the next page", () => {
  const withRepeat = (repeat: (identifier: string) => Row) => (identifier: string) => ({
    transfers: [
      leg(identifier, SHARED, "70", true, 0),
      ...Array.from({ length: 99 }, (_, index) => leg(identifier, hashOf(index), "1", false, 0)),
      repeat(identifier),
    ],
  });

  it.each<[string, (identifier: string) => Row]>([
    ["with its amount as a number", (identifier) => leg(identifier, SHARED, 70, true, 0)],
    [
      "with its block hash in the other case",
      (identifier) => ({
        ...leg(identifier, SHARED, "70", true, 0),
        blockHash: "d".repeat(64),
      }),
    ],
  ])("is refused %s", async (_form, repeat) => {
    await expect(read(200, withRepeat(repeat))).rejects.toThrow(/repeated a record/u);
  });

  it("is a second leg with another amount", async () => {
    const history = await read(
      200,
      withRepeat((identifier) => leg(identifier, SHARED, 71, true, 0)),
    );
    expect(
      history.activity.find(({ transactionHash }) => transactionHash === SHARED),
    ).toMatchObject({ direction: "outgoing", netAmountCredits: -141n });
  });

  it("keeps two equal legs of one page", async () => {
    const history = await read(10, (identifier) => ({
      transfers: [leg(identifier, SHARED, "70", true, 0), leg(identifier, SHARED, 70, true, 0)],
    }));
    expect(history.activity).toMatchObject([{ netAmountCredits: -140n }]);
  });
});

describe("the registration of an Identity", () => {
  const summary = { txHash: SHARED, timestamp: at(0) };
  const none = {
    registeredAtMs: null,
    registrationType: null,
    registrationTransactionHash: null,
    registrationFundingSource: "unknown",
  };

  it("is unknown when only a later transfer is indexed", async () => {
    const history = await read(
      10,
      () => ({ transactions: [transaction(SHARED, "IDENTITY_CREDIT_TRANSFER", 0)] }),
      summary,
    );
    expect(history).toMatchObject(none);
  });

  it("is unknown when no transition is indexed at all", async () => {
    expect(await read(10, () => ({}), summary)).toMatchObject(none);
  });

  it.each([10, 1])("is the creation transition's at history limit %i", async (limit) => {
    const history = await read(
      limit,
      () => ({
        transactions: [
          transaction(SHARED, "IDENTITY_CREDIT_TRANSFER", 0),
          transaction(hashOf(1), "IDENTITY_CREATE_FROM_ADDRESSES", 9),
        ],
      }),
      summary,
    );
    expect(history).toMatchObject({
      registeredAtMs: NOW - 9 * HOUR_MS,
      registrationType: "IDENTITY_CREATE_FROM_ADDRESSES",
      registrationTransactionHash: hashOf(1),
      registrationFundingSource: "platform-addresses",
    });
  });
});

describe("the withdrawals of an Identity", () => {
  const withdrawal = (index: number): Row => ({
    document: `document-${index}`,
    status: "COMPLETE",
    amount: "1000",
    timestamp: at(index),
  });
  const three = [withdrawal(0), withdrawal(1), withdrawal(2)];
  const warnings = async (limit: number, rows: Row[], info: Row = {}) => {
    const history = await read(limit, () => ({}), info, rows);
    return {
      shown: history.withdrawals.length,
      warnings: (history.historyWarnings ?? []).filter((text) => text.includes("withdrawals")),
    };
  };

  it("are shown whole without a warning", async () => {
    expect(await warnings(3, three, { totalWithdrawals: 3 })).toEqual({ shown: 3, warnings: [] });
    expect(await warnings(3, [])).toEqual({ shown: 0, warnings: [] });
  });

  it("warn how many the history limit leaves out", async () => {
    expect(await warnings(2, three, { totalWithdrawals: 3 })).toEqual({
      shown: 2,
      warnings: ["identity withdrawals: showing 2 of 3 records."],
    });
  });
});
