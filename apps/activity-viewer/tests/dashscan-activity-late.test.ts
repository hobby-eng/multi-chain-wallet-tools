// AUD-037-API003: a DashScan lookup or batch query that succeeds after Cancel or Clear changes no
// figure, no diagnostic and no progress.
import { describe, expect, it, vi } from "vitest";
import { queryCoreBatchItem, queryTransactionBatchItem } from "../src/batch-public-query.js";
import { runDashCoreActivity } from "../src/dash-core-activity.js";
import { runDashTransactionActivity } from "../src/dash-transaction-activity.js";

/** A view whose every method records its call; only the history limit is read. */
function recordingView() {
  const calls: string[] = [];
  const view = new Proxy(
    { historyLimitInput: { value: "20" } },
    {
      get: (target, name) =>
        name in target
          ? target[name as keyof typeof target]
          : (..._args: unknown[]) => calls.push(String(name)),
    },
  );
  return { view, calls };
}

/** A query that answers `answer` when released. */
function deferred<T>(answer: T) {
  let release: (() => void) | undefined;
  const query = vi.fn(
    () =>
      new Promise<T>((resolve) => {
        release = () => resolve(answer);
      }),
  );
  return { query, release: () => release?.() };
}

const SNAPSHOT = {
  network: "mainnet",
  requests: 3,
  endpoint: "https://dashscan.example",
  indexStatus: "synchronized",
  indexedHeight: 1,
  indexedTimeMs: 1,
  transactionCount: 0,
  transactions: [],
  transaction: null,
  masternode: null,
  masternodeError: null,
};
const FIGURES = ["addRemoteDuration", "setRequestCount", "recordRequests", "recordRequest"];
const AFTER_SETUP = (calls: string[]) =>
  calls.filter((call) => !["setStatus", "setDiagnosticDetail"].includes(call));

describe("a late DashScan lookup", () => {
  it.each([
    ["an address", runDashCoreActivity, "queryCoreAddress"],
    ["a transaction", runDashTransactionActivity, "queryCoreTransaction"],
  ] as const)("of %s writes nothing once cancelled", async (_name, run, queryName) => {
    const { view, calls } = recordingView();
    let cancelled = false;
    const { query, release } = deferred(SNAPSHOT);
    const options = {
      view,
      assertPublicLookupInput: () => undefined,
      [queryName]: query,
      cancelled: () => cancelled,
    };
    const lookup = (run as (...args: unknown[]) => Promise<unknown>)(
      options,
      "mainnet",
      "value",
      new AbortController().signal,
    );
    await vi.waitFor(() => expect(query).toHaveBeenCalledOnce());
    cancelled = true;
    release();
    await lookup;
    expect(AFTER_SETUP(calls)).toEqual([]);
  });
});

describe("a late DashScan batch query", () => {
  it.each([
    ["an address", queryCoreBatchItem, "queryCoreAddress"],
    ["a transaction", queryTransactionBatchItem, "queryCoreTransaction"],
  ] as const)(
    "of %s records no request, time or progress once cancelled",
    async (_name, run, queryName) => {
      const { view, calls } = recordingView();
      let cancelled = false;
      const { query, release } = deferred(SNAPSHOT);
      const onFinished = vi.fn();
      const options = {
        dependencies: { [queryName]: query },
        view,
        network: "mainnet",
        limit: 20,
        signal: undefined,
        isCancellationRequested: () => cancelled,
        onFinished,
      };
      const item = (run as (...args: unknown[]) => Promise<unknown>)("value", options);
      await vi.waitFor(() => expect(query).toHaveBeenCalledOnce());
      cancelled = true;
      release();
      await expect(item).rejects.toMatchObject({ name: "AbortError" });
      expect(calls.filter((call) => FIGURES.includes(call))).toEqual([]);
      expect(onFinished).not.toHaveBeenCalled();
    },
  );

  it("records its figures and finishes when it is still current", async () => {
    const { view, calls } = recordingView();
    const { query, release } = deferred(SNAPSHOT);
    const onFinished = vi.fn();
    const item = queryCoreBatchItem("value", {
      dependencies: { queryCoreAddress: query },
      view,
      network: "mainnet",
      limit: 20,
      signal: undefined,
      isCancellationRequested: () => false,
      onFinished,
    } as unknown as Parameters<typeof queryCoreBatchItem>[1]);
    await vi.waitFor(() => expect(query).toHaveBeenCalledOnce());
    release();
    await item;
    expect(calls).toEqual(["recordRequests", "addRemoteDuration"]);
    expect(onFinished).toHaveBeenCalledOnce();
  });
});
