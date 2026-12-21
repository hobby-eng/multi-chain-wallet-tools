// A multisig wallet over more addresses than one worker request builds (the core's 50) is built in
// batches of at most 50, and the batches together give the addresses an independent derivation
// gives (AUD-040-FUN003). The cosigners are the public BIP39 test phrases.
import { HDKey } from "@scure/bip32";
import { mnemonicToSeedSync } from "@scure/bip39";
import { hex } from "@scure/base";
import { p2ms, p2wsh } from "@scure/btc-signer";
import { describe, expect, it } from "vitest";
import type { MultisigWalletOptions } from "@ckd/coins/multisig-wallet.js";
import { MAX_BATCH_SIZE, MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import type { DerivationResult, ResultField } from "@ckd/core/types.js";
import { rowFields } from "@ckd/recovery/address-search.js";
import { deriveMultisigWallet } from "../src/workers/multisig-wallet.js";
import {
  MultisigWalletBatches,
  type MultisigBuildHost,
} from "../src/ui/multisig-wallet-batches.js";

const PHRASES = [
  `${"abandon ".repeat(11)}about`,
  "legal winner thank year wave sausage worth useful legal winner thank yellow",
];

/** Bitcoin P2WSH 2-of-2 on BIP48's script type 2 path, receive branch, sorted keys. */
function options(start: number, count: number): MultisigWalletOptions {
  return {
    schemeId: "bitcoin-p2wsh",
    network: "mainnet",
    required: 2,
    order: "sorted",
    pathId: "bip48-2",
    account: 0,
    branch: 0,
    start,
    count,
    cosigners: [{ seed: 0 }, { seed: 1 }],
  };
}

/**
 * The address at `index`, derived without the Deriver's code: both phrases' keys at
 * m/48'/0'/0'/2'/0/index, in BIP67 order, in a 2-of-2 P2WSH script.
 */
function independentAddress(index: number): string | undefined {
  const keys = PHRASES.map(
    (phrase) =>
      HDKey.fromMasterSeed(mnemonicToSeedSync(phrase)).derive(`m/48'/0'/0'/2'/0/${index}`)
        .publicKey,
  ).flatMap((key) => (key === null ? [] : [key]));
  keys.sort((a, b) => hex.encode(a).localeCompare(hex.encode(b)));
  return p2wsh(p2ms(2, keys)).address;
}

const addressOf = (row: DerivationResult["rows"][number] | undefined): string | undefined =>
  row?.basic.find(({ key }) => key === "address")?.value;

/** What a build asked of the worker and was told: requests, progress, the secrets it built. */
interface BuildLog {
  readonly requests: [number, number][];
  readonly progress: number[];
  readonly secrets: ResultField[];
}

const newLog = (): BuildLog => ({ requests: [], progress: [], secrets: [] });

/**
 * Builds `count` addresses from `start` through the worker's own derivation in this process, each
 * request with its own copies of the seeds as the client sends them; request number `failAt`
 * refuses. `log` records each request's start and count, the progress and every secret field.
 */
async function build(
  start: number,
  count: number,
  current: MultisigBuildHost["current"] = () => true,
  failAt = 0,
  log = newLog(),
) {
  const seeds = PHRASES.map((phrase) => mnemonicToSeed(phrase));
  try {
    const result = await MultisigWalletBatches.build(
      {
        deriveMultisigWallet: async (sent, request) => {
          log.requests.push([request.start, request.count]);
          // Fault: the worker refuses a request, as a terminated worker does.
          if (log.requests.length === failAt) throw new Error("Synthetic worker refusal");
          const batch = deriveMultisigWallet(
            sent.map((seed) => seed.slice()),
            request,
          );
          log.secrets.push(...batch.rows.flatMap(rowFields).filter(({ secret }) => secret));
          return batch;
        },
      },
      seeds,
      options(start, count),
      { current, progress: (built) => log.progress.push(built), yieldTurn: async () => undefined },
    );
    return { result, ...log };
  } finally {
    for (const seed of seeds) seed.fill(0);
  }
}

/** The requests of a range in batches of the core's most: [start, count] each. */
function batchesOf(start: number, count: number): [number, number][] {
  return Array.from({ length: Math.ceil(count / MAX_BATCH_SIZE) }, (_, place) => [
    start + place * MAX_BATCH_SIZE,
    Math.min(MAX_BATCH_SIZE, count - place * MAX_BATCH_SIZE),
  ]);
}

describe("a multisig wallet built in batches", () => {
  it.each([1, 50, 51, 1000])(
    "builds %i addresses in requests of at most 50, in order",
    async (count) => {
      const { result, requests, progress } = await build(0, count);
      expect(requests).toEqual(batchesOf(0, count));
      expect(progress).toEqual(requests.map(([start, size]) => start + size));
      expect(result?.rows.map(({ index }) => index)).toEqual(
        Array.from({ length: count }, (_, index) => index),
      );
    },
  );

  it("gives the 1st, 51st and 1,000th addresses that an independent derivation gives", async () => {
    const { result } = await build(0, 1000);
    for (const index of [0, 50, 999])
      expect(addressOf(result?.rows[index])).toBe(independentAddress(index));
  });

  it("builds a range that ends at the last ordinary index, 2^31 - 1", async () => {
    const { result, requests } = await build(MAX_BIP32_INDEX - 99, 100);
    expect(requests).toEqual(batchesOf(MAX_BIP32_INDEX - 99, 100));
    expect(result?.rows.at(-1)?.index).toBe(MAX_BIP32_INDEX);
    expect(addressOf(result?.rows.at(-1))).toBe(independentAddress(MAX_BIP32_INDEX));
    expect((await build(MAX_BIP32_INDEX, 1)).requests).toEqual([[MAX_BIP32_INDEX, 1]]);
  });

  it("keeps the core's own limit: one request of 51 addresses is refused", () => {
    const seeds = PHRASES.map((phrase) => mnemonicToSeed(phrase));
    expect(() => deriveMultisigWallet(seeds, options(0, 51))).toThrow(
      "Number of results must be an integer from 1 to 50.",
    );
  });

  it("stops between two batches once the host no longer wants the build, and wipes what it built", async () => {
    // The host stops wanting the build once two batches are built.
    const log = newLog();
    const { result, requests, secrets } = await build(
      0,
      1000,
      () => log.progress.length < 2,
      0,
      log,
    );
    expect(result).toBeUndefined();
    expect(requests).toEqual(batchesOf(0, 100));
    expect(secrets.length).toBeGreaterThan(0);
    expect(secrets.map(({ value }) => value)).toEqual(secrets.map(() => ""));
  });

  it("wipes the batches built when a later request is refused", async () => {
    const log = newLog();
    await expect(build(0, 120, () => true, 3, log)).rejects.toThrow("Synthetic worker refusal");
    expect(log.requests).toEqual(batchesOf(0, 120));
    expect(log.secrets.length).toBeGreaterThan(0);
    expect(log.secrets.map(({ value }) => value)).toEqual(log.secrets.map(() => ""));
  });
});
