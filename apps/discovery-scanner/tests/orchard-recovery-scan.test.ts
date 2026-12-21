// The Orchard part of a recovery scan: when its page stream is complete, and which notes it shows.
import { restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import type { ShieldedActivity } from "@ckd/dash-network/types.js";
import { shouldDisplayShieldedActivity } from "../src/coins/dash/shielded-filter.js";
import { shieldedFindingPresentation } from "../src/coins/dash/shielded-presentation.js";
import {
  advanceShieldedStream,
  initialShieldedStreamCursor,
  isTerminalShieldedPage,
  runShieldedPageStream,
  SHIELDED_MAX_PAGES_PER_SCAN,
  SHIELDED_PAGE_SIZE,
} from "@ckd/dash-network/shielded-stream-policy.js";
import { afterEach, describe, expect, it } from "vitest";
afterEach(restoreTimersAndGlobals);

describe("Orchard stream completion", () => {
  it("uses chunk-aligned positions and requires two empty confirmations", () => {
    expect(isTerminalShieldedPage(0)).toBe(true);
    expect(isTerminalShieldedPage(1)).toBe(false);
    expect(isTerminalShieldedPage(2047)).toBe(false);
    expect(isTerminalShieldedPage(2048)).toBe(false);
    expect(() => isTerminalShieldedPage(2049)).toThrow(/outside the reviewed range/u);
    const short = advanceShieldedStream(initialShieldedStreamCursor(), 1634);
    expect(short).toMatchObject({
      position: BigInt(SHIELDED_PAGE_SIZE),
      decision: "continue",
      consecutiveEmpty: 0,
    });
    const emptyOnce = advanceShieldedStream(short, 0);
    expect(emptyOnce).toMatchObject({
      position: BigInt(SHIELDED_PAGE_SIZE),
      decision: "continue",
      consecutiveEmpty: 1,
    });
    expect(advanceShieldedStream(emptyOnce, 0)).toMatchObject({
      decision: "complete",
      consecutiveEmpty: 2,
    });
  });

  it("turns an unterminated provider stream into a partial ceiling result", () => {
    const nearLimit = {
      position: BigInt((SHIELDED_MAX_PAGES_PER_SCAN - 1) * SHIELDED_PAGE_SIZE),
      pageCount: SHIELDED_MAX_PAGES_PER_SCAN - 1,
      consecutiveEmpty: 0,
    };
    expect(advanceShieldedStream(nearLimit, SHIELDED_PAGE_SIZE)).toMatchObject({
      decision: "limit",
    });
  });

  it("drives short, successor, and repeated-empty pages at aligned positions", async () => {
    const counts = [1634, 2, 0, 0];
    const requested: bigint[] = [];
    const visited: Array<{ position: bigint; count: number; emptyConfirmation: number }> = [];
    const disposed: number[] = [];
    const outcome = await runShieldedPageStream({
      fetchPage: async (position) => {
        requested.push(position);
        return { count: counts.shift() ?? 0 };
      },
      noteCount: (page) => page.count,
      revision: () => 10n,
      onPage: (page, visit) => {
        visited.push({
          position: visit.position,
          count: page.count,
          emptyConfirmation: visit.emptyConfirmation,
        });
      },
      disposePage: (page) => disposed.push(page.count),
    });
    expect(requested).toEqual([0n, 2048n, 4096n, 4096n]);
    expect(visited.map(({ emptyConfirmation }) => emptyConfirmation)).toEqual([0, 0, 1, 2]);
    expect(disposed).toEqual([1634, 2, 0, 0]);
    expect(outcome).toEqual({ complete: true, pageCount: 4, terminalPosition: 4096n });
  });

  it("refreshes the last partial chunk when the terminal proof height advances", async () => {
    const pages = [
      { count: 1, height: 100n },
      { count: 0, height: 101n },
      { count: 2, height: 101n },
      { count: 0, height: 101n },
      { count: 0, height: 101n },
    ];
    const requested: bigint[] = [];
    const observed: Array<{ position: bigint; count: number; height: bigint }> = [];
    const outcome = await runShieldedPageStream({
      fetchPage: async (position) => {
        requested.push(position);
        const page = pages.shift();
        if (page === undefined) throw new Error("Unexpected Orchard request.");
        return page;
      },
      noteCount: (page) => page.count,
      revision: (page) => page.height,
      onPage: (page, visit) => {
        observed.push({ position: visit.position, ...page });
      },
      disposePage: () => undefined,
    });
    expect(requested).toEqual([0n, 2048n, 0n, 2048n, 2048n]);
    expect(observed).toEqual([
      { position: 0n, count: 1, height: 100n },
      { position: 0n, count: 2, height: 101n },
      { position: 2048n, count: 0, height: 101n },
      { position: 2048n, count: 0, height: 101n },
    ]);
    expect(outcome).toEqual({ complete: true, pageCount: 5, terminalPosition: 2048n });
  });
});

describe("Orchard recovery output filter", () => {
  const note = {
    value: 1n,
    addressRaw: "00",
    address: "dash1ztest",
    memoHex: "",
    memo: "",
    noteNullifier: "11",
  };
  const base = { position: 1n, cmx: "22", actionNullifier: "33" };

  it("shows incoming notes not known to be spent by default and all activity on opt-in", () => {
    const spendable = {
      ...base,
      direction: "received",
      incoming: note,
      spent: false,
    } satisfies ShieldedActivity;
    const unknown = {
      ...base,
      position: 2n,
      direction: "received",
      incoming: note,
    } satisfies ShieldedActivity;
    const spent = {
      ...base,
      position: 3n,
      direction: "received",
      incoming: note,
      spent: true,
    } satisfies ShieldedActivity;
    const outgoing = {
      ...base,
      position: 4n,
      direction: "sent",
      outgoing: note,
    } satisfies ShieldedActivity;
    expect(shouldDisplayShieldedActivity(spendable, false)).toBe(true);
    expect(shouldDisplayShieldedActivity(unknown, false)).toBe(true);
    expect(shouldDisplayShieldedActivity(spent, false)).toBe(false);
    expect(shouldDisplayShieldedActivity(outgoing, false)).toBe(false);
    expect(
      [spendable, unknown, spent, outgoing].filter((record) =>
        shouldDisplayShieldedActivity(record, true),
      ),
    ).toHaveLength(4);
  });

  it("does not present an IVK note as unspent or as outgoing activity", () => {
    const spendable = {
      ...base,
      direction: "received",
      incoming: note,
      spent: false,
    } satisfies ShieldedActivity;
    const unknown = {
      ...base,
      position: 2n,
      direction: "received",
      incoming: note,
    } satisfies ShieldedActivity;
    const outgoing = {
      ...base,
      position: 3n,
      direction: "sent",
      outgoing: note,
    } satisfies ShieldedActivity;

    expect(shieldedFindingPresentation(spendable, true)).toEqual({
      balanceAtomic: 1n,
      balanceLabel: "0.00000000001 DASH",
      spendState: "Unspent",
    });
    expect(shieldedFindingPresentation(unknown, true)).toEqual({
      balanceAtomic: null,
      balanceLabel: "Current balance unavailable · spend state unknown",
      spendState: "Unknown · FVK required",
    });
    expect(shieldedFindingPresentation(outgoing, true)).toEqual({
      balanceAtomic: null,
      balanceLabel: "Current balance unavailable · outgoing view only",
      spendState: "Outgoing view only",
    });
  });
});
