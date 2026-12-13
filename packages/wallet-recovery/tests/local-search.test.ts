import { describe, expect, it } from "vitest";
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { findDerivedAddress } from "../src/address-search.js";
import {
  LocalSearchAdmission,
  MAX_LOCAL_SEARCH_CONCURRENCY,
  MAX_LOCAL_SEARCH_COUNT,
} from "../src/local-search-admission.js";
import { LocalSearchQueue } from "../src/local-search-queue.js";
import type { AddressSearchTarget } from "../src/address-targets.js";
import type { RuntimeCoinAdapter } from "@ckd/coins/runtime-types.js";

const target = (input: string): AddressSearchTarget => ({
  input,
  normalized: input,
  adapterId: "bitcoin-legacy",
  network: "mainnet",
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const INVALID_CONCURRENCY = [NaN, Infinity, -Infinity, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1];

describe("local search admission and result completeness", () => {
  it.each(INVALID_CONCURRENCY)(
    "rejects concurrency %s before invoking a job",
    async (concurrency) => {
      let calls = 0;
      const execute = async () => {
        calls += 1;
        return null;
      };
      await expect(LocalSearchQueue.run({ total: 1, concurrency, execute })).rejects.toThrow(
        /concurrency/u,
      );
      expect(calls).toBe(0);
    },
  );

  it.each([undefined, 1, 2, 5, Number.MAX_SAFE_INTEGER])(
    "executes every job without sparse slots at concurrency %s",
    async (concurrency) => {
      const targets = [target("one"), target("two"), target("three")];
      let calls = 0;
      const addresses = await LocalSearchQueue.run({
        total: targets.length,
        concurrency,
        execute: async (index) => {
          calls += 1;
          return targets[index]!;
        },
      });
      expect(calls).toBe(targets.length);
      expect(addresses.filter(() => true)).toHaveLength(targets.length);
      expect(addresses.map((result) => result.input)).toEqual(["one", "two", "three"]);
    },
  );

  it("reports completion order while returning input order", async () => {
    const first = deferred();
    const later = deferred();
    const progress: Array<[number, number]> = [];
    const targets = [target("first"), target("second"), target("third")];
    const run = LocalSearchQueue.run({
      total: targets.length,
      concurrency: 2,
      execute: async (index) => {
        if (index === 0) await first.promise;
        return targets[index]!;
      },
      onProgress: (completed, _total, _result, index) => {
        progress.push([completed, index]);
        if (completed === 2) later.resolve();
      },
    });
    await later.promise;
    first.resolve();
    const results = await run;
    expect(progress).toEqual([
      [1, 1],
      [2, 2],
      [3, 0],
    ]);
    expect(results.map((result) => result.input)).toEqual(["first", "second", "third"]);
    expect(results.filter(() => true)).toHaveLength(3);
  });

  it("does not publish the final result when its callback aborts the search", async () => {
    const controller = new AbortController();
    const progress: number[] = [];
    await expect(
      LocalSearchQueue.run({
        total: 1,
        signal: controller.signal,
        execute: async () => {
          controller.abort();
          return null;
        },
        onProgress: (completed) => progress.push(completed),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(progress).toEqual([]);
  });

  it("caps callers at the reviewed local-search concurrency ceiling", async () => {
    let active = 0;
    let maximum = 0;
    await LocalSearchQueue.run({
      total: 20,
      concurrency: Number.MAX_SAFE_INTEGER,
      execute: async () => {
        active += 1;
        maximum = Math.max(maximum, active);
        await Promise.resolve();
        active -= 1;
        return null;
      },
    });
    expect(maximum).toBe(MAX_LOCAL_SEARCH_CONCURRENCY);
  });

  it("drains active jobs before a caller's cleanup runs and admits no later job", async () => {
    const controller = new AbortController();
    const first = deferred();
    const second = deferred();
    const firstReturned = deferred();
    const seed = new Uint8Array([7]);
    const started: string[] = [];
    const progress: number[] = [];
    let secondRead = 0;
    let settled = false;
    const targets = [target("first"), target("second"), target("unstarted")];
    // A caller that wipes its seed once the queue settles, as a seed search does in `finally`.
    const run = (async () => {
      try {
        return await LocalSearchQueue.run({
          total: targets.length,
          concurrency: 2,
          signal: controller.signal,
          execute: async (index) => {
            started.push(targets[index]!.input);
            if (index === 0) {
              await first.promise;
              firstReturned.resolve();
            } else {
              await second.promise;
              secondRead = seed[0]!;
            }
            return null;
          },
          onProgress: (completed) => progress.push(completed),
        });
      } finally {
        seed.fill(0);
      }
    })();
    const observed = run.then(
      () => {
        settled = true;
        return null;
      },
      (cause: unknown) => {
        settled = true;
        return cause;
      },
    );
    controller.abort();
    first.resolve();
    await firstReturned.promise;
    await Promise.resolve();
    expect(settled).toBe(false);
    expect([...seed]).toEqual([7]);
    second.resolve();
    expect(await observed).toMatchObject({ name: "AbortError" });
    expect(secondRead).toBe(7);
    expect([...seed]).toEqual([0]);
    expect(started).toEqual(["first", "second"]);
    expect(progress).toEqual([]);
  });

  it("rejects a pre-aborted empty run", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      LocalSearchQueue.run({ total: 0, signal: controller.signal, execute: async () => null }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("shared local search range admission", () => {
  it("accepts exact BIP32 and custom uint32 boundaries", () => {
    expect(() => LocalSearchAdmission.range(MAX_BIP32_INDEX, 1)).not.toThrow();
    expect(() => LocalSearchAdmission.range(MAX_BIP32_INDEX - 1, 2)).not.toThrow();
    expect(() => LocalSearchAdmission.range(0, MAX_LOCAL_SEARCH_COUNT)).not.toThrow();
    expect(() => LocalSearchAdmission.range(0xffff_ffff, 1, 0xffff_ffff)).not.toThrow();
    expect(() => LocalSearchAdmission.range(0xffff_ffff, 2, 0xffff_ffff)).toThrow(/range/u);
  });

  it.each([NaN, Infinity, -1])("refuses invalid maximum index %s", (maximum) => {
    expect(() => LocalSearchAdmission.range(0, 1, maximum)).toThrow(/maximum index/u);
  });

  it.each([
    [NaN, 1],
    [-1, 1],
    [0.5, 1],
    [0, NaN],
    [0, Infinity],
    [0, 0],
    [0, 1.5],
    [0, MAX_LOCAL_SEARCH_COUNT + 1],
    [MAX_BIP32_INDEX, 2],
  ])("rejects invalid range %s/%s before deriving", async (start, count) => {
    let calls = 0;
    const search = async () => {
      calls += 1;
      return null;
    };
    const seed = new Uint8Array([7]);
    const adapter = { derive: search } as unknown as RuntimeCoinAdapter;
    await expect(
      findDerivedAddress(
        adapter,
        { seed, network: "mainnet", account: 0, branch: 0 },
        "synthetic",
        start,
        count,
      ),
    ).rejects.toThrow(/Search|range/u);
    expect(calls).toBe(0);
  });
});
