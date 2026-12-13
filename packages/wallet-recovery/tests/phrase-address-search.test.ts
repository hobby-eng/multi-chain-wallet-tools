// One recovered phrase compared with one address by the Wallet Matcher's search, as the MHFE
// panel compares an address of a coin that MHFE does not compare itself. The addresses are the
// first ones of the public "abandon … about" phrase (packages/verification/src/derivation-self-
// test-*.ts and tests/single-key-matcher.test.ts).
import { describe, expect, it, vi } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import * as registry from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { findDerivedAddresses } from "../src/address-search.js";
import type { MatcherServices, MatcherWorker } from "../src/matcher-plan.js";
import { detectMultiChainMatcherTargets } from "../src/matcher-targets-multichain.js";
import { PHRASE_SEARCH_RANGE, PhraseAddressSearch } from "../src/phrase-address-search.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
const SOLANA = "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk";
const BITCOIN = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
const EVM = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";

const NO_PROGRESS = (): void => undefined;
const NO_TURN = async (): Promise<void> => undefined;

/** The seeds the search made, to see each of them wiped. */
function services(): { host: MatcherServices; seeds: Uint8Array[] } {
  const seeds: Uint8Array[] = [];
  return {
    seeds,
    host: {
      registry,
      detectTargets: detectMultiChainMatcherTargets,
      mnemonicToSeed: (phrase, passphrase) => {
        const seed = mnemonicToSeed(phrase, passphrase);
        seeds.push(seed);
        return seed;
      },
    },
  };
}

/** The worker's search on the Deriver's own rows, in this process. */
const DERIVING: MatcherWorker = {
  searchMany: (adapterId, base, requests, start, count) =>
    findDerivedAddresses(getRuntimeCoinAdapter(adapterId), base, requests, start, count),
  derive: async (adapterId, request) => await getRuntimeCoinAdapter(adapterId).derive(request),
  checkAddresses: async (_adapterId, addresses) => addresses.map(() => null),
};

const wiped = (seeds: readonly Uint8Array[]): boolean =>
  seeds.length > 0 && seeds.every((seed) => seed.every((byte) => byte === 0));

describe("a recovered phrase compared with an address by the Wallet Matcher's search", () => {
  it("finds a Solana address and names its path and variant, then wipes the seed", async () => {
    const { host, seeds } = services();
    const search = new PhraseAddressSearch(host, SOLANA, "solana");
    expect(search.coin).toBe("Solana");
    const outcome = await search.search(PHRASE, "", DERIVING, () => true, NO_PROGRESS, NO_TURN);
    expect(outcome).toMatchObject({ kind: "matches", path: "m/44'/501'/0'/0'" });
    expect(outcome.kind === "matches" && outcome.variant).toContain("Solana");
    expect(wiped(seeds)).toBe(true);
  });

  it("answers no match for another passphrase's wallet, and wipes that seed too", async () => {
    const { host, seeds } = services();
    const search = new PhraseAddressSearch(host, SOLANA, "solana");
    const outcome = await search.search(
      PHRASE,
      "TREZOR",
      DERIVING,
      () => true,
      NO_PROGRESS,
      NO_TURN,
    );
    expect(outcome).toEqual({ kind: "no match" });
    expect(wiped(seeds)).toBe(true);
  });

  it("searches accounts 0 to 9 and the first 100 receiving and change addresses, as MHFE does", async () => {
    const { host } = services();
    const asked: { account: number; branch: number; start: number; count: number }[] = [];
    const worker: MatcherWorker = {
      ...DERIVING,
      searchMany: async (_adapterId, base, _requests, start, count) => {
        asked.push({ account: base.account, branch: base.branch, start, count });
        return [];
      },
    };
    const search = new PhraseAddressSearch(host, BITCOIN, "bitcoin");
    await search.search(PHRASE, "", worker, () => true, NO_PROGRESS, NO_TURN);
    const { accounts, addresses } = PHRASE_SEARCH_RANGE;
    expect(new Set(asked.map(({ account }) => account))).toEqual(
      new Set(Array.from({ length: accounts }, (_, account) => account)),
    );
    expect(new Set(asked.map(({ branch }) => branch))).toEqual(new Set([0, 1]));
    expect(asked.every(({ start, count }) => start === 0 && count === addresses)).toBe(true);
  });

  it("refuses, before any phrase exists, an address that the chosen coin does not derive", () => {
    const { host, seeds } = services();
    expect(() => new PhraseAddressSearch(host, BITCOIN, "solana")).toThrow(
      "This page derives no Solana address of this form.",
    );
    expect(seeds).toHaveLength(0);
  });

  it("reads the one coin of an address left to it, and refuses one that several coins read", () => {
    const { host } = services();
    expect(new PhraseAddressSearch(host, SOLANA, undefined).coin).toBe("Solana");
    expect(() => new PhraseAddressSearch(host, EVM, undefined)).toThrow(
      "Several coins use this form of address.",
    );
    expect(() => new PhraseAddressSearch(host, "not an address", undefined)).toThrow(
      "No coin of this page reads this address.",
    );
  });

  it("wipes the seed when the search is stopped and when the worker fails", async () => {
    for (const fault of ["stopped", "failed"] as const) {
      const { host, seeds } = services();
      const search = new PhraseAddressSearch(host, SOLANA, "solana");
      let current = true;
      // Fault: a worker that ends (Cancel) or crashes while the search runs.
      const worker: MatcherWorker = {
        ...DERIVING,
        searchMany: vi.fn(async () => {
          if (fault === "failed") throw new Error("The derivation worker stopped.");
          current = false;
          return [];
        }),
      };
      const outcome = search.search(PHRASE, "", worker, () => current, NO_PROGRESS, NO_TURN);
      if (fault === "failed") await expect(outcome).rejects.toThrow("worker stopped");
      else await expect(outcome).resolves.toEqual({ kind: "stopped" });
      expect(wiped(seeds)).toBe(true);
    }
  });
});
