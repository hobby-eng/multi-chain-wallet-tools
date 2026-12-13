// USDT and USDC in the Wallet Matcher: a token has no addresses of its own, so its search runs the
// coins of its networks, once per host variant, and each finding names the token, every network of
// it on that variant and the variant. The public "abandon … about" phrase's first addresses are the
// host coins' startup vectors (packages/verification/src/derivation-self-test-*.ts).
import { describe, expect, it } from "vitest";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import * as registry from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { findDerivedAddresses } from "../src/address-search.js";
import {
  WalletMatcherPlan,
  type MatcherPlanInput,
  type MatcherServices,
  type MatcherWorker,
} from "../src/matcher-plan.js";
import { MatcherScope } from "../src/matcher-scope.js";
import { detectMultiChainMatcherTargets } from "../src/matcher-targets-multichain.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
const EVM = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";
const TRON = "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH";

const SERVICES: MatcherServices = {
  registry,
  detectTargets: detectMultiChainMatcherTargets,
  mnemonicToSeed,
};

/** The worker's search and derivation on the Deriver's own rows; it records the adapters asked. */
function worker(asked: string[] = []): MatcherWorker {
  return {
    searchMany: (adapterId, base, requests, start, count) => {
      asked.push(adapterId);
      return findDerivedAddresses(getRuntimeCoinAdapter(adapterId), base, requests, start, count);
    },
    derive: async (adapterId, request) => await getRuntimeCoinAdapter(adapterId).derive(request),
    checkAddresses: async (_adapterId, addresses) => addresses.map(() => null),
  };
}

function input(coin: string, targets: string): MatcherPlanInput {
  return {
    source: { kind: "lists", phrases: PHRASE, passphrases: "" },
    targets,
    network: "mainnet",
    coin,
    allCoins: false,
    change: false,
    accountStart: 0,
    accountEnd: 0,
    indexStart: 0,
    indexCount: 2,
  };
}

const NO_PROGRESS = (): void => undefined;
const NO_TURN = async (): Promise<void> => undefined;

describe("USDT and USDC in the Wallet Matcher", () => {
  it("search a 0x address once per host coin and name the token's networks on each", async () => {
    const asked: string[] = [];
    using plan = new WalletMatcherPlan(input("usdc", EVM), SERVICES);
    const outcome = await plan.search(worker(asked), () => true, NO_PROGRESS, NO_TURN);
    if (outcome.kind !== "complete") throw new Error("The search must complete.");
    // The worker derives with the host coins' variants, never with a token's entry id.
    expect(new Set(asked)).toEqual(
      new Set(["ethereum", "polygon", "avalanche-c-chain", "bnb-smart-chain", "hedera-ecdsa"]),
    );
    const found = outcome.findings.map(({ adapter, path }) => [adapter, path]);
    expect(found).toContainEqual([
      "USDC on Ethereum, Arbitrum One, OP Mainnet, Base · Ethereum EOA · BIP44",
      "m/44'/60'/0'/0/0",
    ]);
    expect(found).toContainEqual([
      "USDC on BNB Smart Chain · Binance-Peg (bridged by Binance) · BNB Smart Chain BIP44 · coin type 60",
      "m/44'/60'/0'/0/0",
    ]);
    expect(found).toContainEqual([
      "USDC on Avalanche C-Chain · Avalanche C-Chain · coin type 60",
      "m/44'/60'/0'/0/0",
    ]);
    // Hedera's ECDSA keys sit at its own coin type 3030, so the phrase's 0x address is not one.
    expect(found.map(([adapter]) => adapter).join()).not.toContain("Hedera");
  });

  it("search a Tron address under Tron for USDT, and reveal its key through the host", async () => {
    using plan = new WalletMatcherPlan(input("usdt-tether", TRON), SERVICES);
    const outcome = await plan.search(worker(), () => true, NO_PROGRESS, NO_TURN);
    if (outcome.kind !== "complete") throw new Error("The search must complete.");
    expect(
      outcome.findings.map(({ adapterId, adapter, path }) => [adapterId, adapter, path]),
    ).toEqual([["usdt.tron.tron", "USDT (Tether) on Tron · Tron BIP44", "m/44'/195'/0'/0/0"]]);
    const secrets = await plan.privateValues(outcome.findings, worker(), () => true);
    try {
      expect(secrets?.size).toBe(1);
    } finally {
      secrets?.wipe();
    }
  });

  it("refuse an address that no network of the token uses, naming its line", () => {
    // USDT has no Stellar network.
    const stellar = "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX";
    expect(
      () => new WalletMatcherPlan(input("usdt-tether", `${TRON}\n${stellar}`), SERVICES),
    ).toThrow("Target 2 does not belong to USDT (Tether).");
  });

  it("say what a token's search compares, and nothing for a coin", () => {
    expect(MatcherScope.tokenNote(registry, "usdt-tether")).toBe(
      "USDT (Tether) has no addresses of its own; it is received at addresses of its networks' coins. The search compares your Ethereum, Avalanche, Tron, Solana, NEAR, TON, and BNB Smart Chain addresses, and each match names the networks where that address can hold the token.",
    );
    expect(MatcherScope.tokenNote(registry, "ethereum")).toBeUndefined();
  });
});
