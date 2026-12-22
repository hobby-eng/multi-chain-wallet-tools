// The stablecoin table and the Coin menu entries built on it: every identifier and its decimals as
// the issuers publish them and the chains answered on 2026-12-13, the networks the issuers mint on
// and, after them, the one copy another company mints (Binance-Peg on BNB Smart Chain), the copied
// network facts in step with the connected tools' tables, and entries that reach their host coin's
// variant and keep its addresses.
import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import type { DerivationResult, ResultField } from "@ckd/core/types.js";
import { paymentQrPayload } from "@ckd/ui/payment-qr.js";
import { DerivationBranches } from "../src/coins/derivation-branches.js";
import { DerivationStream } from "../src/coins/derivation-stream.js";
import {
  isTokenFamily,
  tokenNetworks,
  tokenNetworkVariant,
  type CoinAdapter,
} from "../src/coins/registry-base.js";
import {
  COIN_ADAPTERS,
  COIN_FAMILIES,
  getCoinAdapter,
  getCoinFamily,
} from "../src/coins/registry.js";
import { getRuntimeCoinAdapter } from "../src/coins/runtime-registry.js";
import {
  associatedTokenAccount,
  SPL_TOKEN_PROGRAM,
  TOKEN_2022_PROGRAM,
} from "../src/coins/solana/token-account.js";
import { stablecoinAdapters } from "../src/coins/stablecoins/entries.js";
import { STABLECOINS } from "../src/coins/stablecoins/table.js";
import evmNetworks from "../../public-data-providers/src/evm-networks.json";
import accountCoins from "../../public-data-providers/src/account-coins.json";
import { ABANDON_ABOUT_SEED_HEX } from "../../verification/src/helpers.js";

/** Each network's identifier, code and decimals, as research checked them on chain. */
const PINNED = {
  usdt: {
    ethereum: ["0xdAC17F958D2ee523a2206206994597C13D831ec7", 6],
    avalanche: ["0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7", 6],
    tron: ["TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", 6],
    solana: ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", 6],
    near: ["usdt.tether-token.near", 6],
    ton: ["EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs", 6],
    // eth_call decimals() on bsc-rpc.publicnode.com, 2026-12-13: 0x12.
    "bnb-chain": ["0x55d398326f99059fF775485246999027B3197955", 18],
  },
  usdc: {
    ethereum: ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", 6],
    arbitrum: ["0xaf88d065e77c8cC2239327C5EDb3A432268e5831", 6],
    optimism: ["0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", 6],
    base: ["0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 6],
    polygon: ["0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", 6],
    avalanche: ["0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", 6],
    solana: ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", 6],
    stellar: ["GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN", 7, "USDC"],
    near: ["17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1", 6],
    hedera: ["0.0.456858", 6],
    xrp: ["rGm7WCVp9gb4jZHWTEtGUr4dd74z2XuWhE", null, "5553444300000000000000000000000000000000"],
    injective: ["0xa00C59fF5a080D2b954d0c75e46E22a0c371235a", 6],
    "bnb-chain": ["0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", 18],
  },
} as const;

const EVM: Readonly<
  Record<string, { label: string; asset: string; networks: { mainnet: { chainId: number } } }>
> = evmNetworks;
const ACCOUNT: Readonly<Record<string, { asset: string }>> = accountCoins;

function row(id: "usdt" | "usdc") {
  const found = STABLECOINS.find((token) => token.id === id);
  if (found === undefined) throw new Error(id);
  return found;
}

describe("stablecoin table", () => {
  it.each(["usdt", "usdc"] as const)("%s holds exactly its listed networks, pinned", (id) => {
    const pinned: Readonly<Record<string, readonly unknown[]>> = PINNED[id];
    const networks = row(id).networks;
    expect(networks.map(({ network }) => network)).toEqual(Object.keys(pinned));
    for (const network of networks)
      expect([
        network.id,
        network.decimals,
        ...(network.code === undefined ? [] : [network.code]),
      ]).toEqual(pinned[network.network]);
  });

  it("lists its issuer's own networks first, then Binance's copy on BNB Smart Chain", () => {
    for (const token of STABLECOINS) {
      const issuers = token.networks.map(({ issuer }) => issuer);
      const own = issuers.filter((issuer) => issuer === token.issuer).length;
      expect(issuers.slice(own)).toEqual(["Binance"]);
      const copy = token.networks.at(-1);
      expect(copy?.network).toBe("bnb-chain");
      expect(copy?.displayName).toBe("BNB Smart Chain · Binance-Peg (bridged by Binance)");
    }
  });

  it("leaves out other bridged copies and stopped networks", () => {
    const usdt = row("usdt").networks.map(({ network }) => network);
    const usdc = row("usdc").networks.map(({ network }) => network);
    // USDT0 on Arbitrum, OP Mainnet and Polygon is bridged.
    for (const bridged of ["arbitrum", "optimism", "polygon"]) expect(usdt).not.toContain(bridged);
    // Circle stopped USDC on Tron; neither issuer mints on Gnosis.
    for (const missing of ["tron", "gnosis"]) expect(usdc).not.toContain(missing);
  });

  it("keeps the copied network facts in step with the connected tools' tables", () => {
    // The EVM networks whose own coin the Deriver has; the others' coin is Ethereum's ETH.
    const ownCoins: Readonly<Record<string, string>> = {
      avalanche: "avalanche",
      polygon: "polygon",
      "bnb-chain": "bnb-smart-chain",
    };
    for (const { networks } of STABLECOINS)
      for (const network of networks) {
        const evm = EVM[network.network];
        if (evm !== undefined) {
          expect(network.chainId).toBe(evm.networks.mainnet.chainId);
          expect(network.name).toBe(evm.label);
          expect(network.feeCoin).toBe(evm.asset);
          expect(network.host).toBe(ownCoins[network.network] ?? "ethereum");
          expect(network.evmSide).toBeUndefined();
        } else expect(network.feeCoin).toBe(ACCOUNT[network.network]?.asset);
      }
  });

  it("names the token program of each Solana mint, and of no other network's token", () => {
    // Both mints belong to the classic SPL Token program (getAccountInfo, 2026-12-13).
    for (const { networks } of STABLECOINS)
      for (const { host, tokenProgram } of networks)
        expect(tokenProgram).toBe(host === "solana" ? SPL_TOKEN_PROGRAM : undefined);
  });

  it("names a host coin of the Deriver for every network, and a variant of it where given", () => {
    const families = new Set(COIN_FAMILIES.map(({ id }) => id));
    for (const { networks } of STABLECOINS)
      for (const { host, hostVariant } of networks) {
        expect(families.has(host)).toBe(true);
        if (hostVariant !== undefined)
          expect(getCoinFamily(host).adapters.map(({ id }) => id)).toContain(hostVariant);
      }
  });
});

describe("stablecoin entries", () => {
  const usdc = getCoinFamily("usdc");
  const usdt = getCoinFamily("usdt-tether");

  it("are two token families of the Coin menu, ordered by name among the coins", () => {
    const labels = COIN_FAMILIES.map(({ label }) => label);
    expect(labels.indexOf("USDC")).toBeGreaterThan(labels.indexOf("Tron"));
    expect(labels.indexOf("USDT (Tether)")).toBe(labels.indexOf("USDC") + 1);
    expect(COIN_FAMILIES.filter(isTokenFamily).map(({ id }) => id)).toEqual([
      "usdc",
      "usdt-tether",
    ]);
  });

  it("offer one entry per network and host variant, the network's own coin's", () => {
    expect(tokenNetworks(usdt).map(({ name }) => name)).toEqual([
      "Ethereum",
      "Avalanche C-Chain",
      "Tron",
      "Solana",
      "NEAR",
      "TON",
      "BNB Smart Chain · Binance-Peg (bridged by Binance)",
    ]);
    expect(tokenNetworks(usdc)).toHaveLength(13);
    // Avalanche holds the tokens on its C-Chain only, BNB Smart Chain and Polygon on their one tab.
    for (const [family, network, hosts] of [
      [usdt, "avalanche", ["avalanche-c-chain"]],
      [usdc, "avalanche", ["avalanche-c-chain"]],
      [usdc, "polygon", ["polygon"]],
      [usdt, "bnb-chain", ["bnb-smart-chain"]],
      [usdc, "bnb-chain", ["bnb-smart-chain"]],
    ] as const)
      expect(
        family.adapters
          .filter(({ token }) => token?.network === network)
          .map(({ token }) => token?.hostAdapterId),
      ).toEqual(hosts);
    const solana = usdc.adapters.filter(({ token }) => token?.network === "solana");
    expect(solana.map(({ id }) => id)).toEqual(["usdc.solana.solana", "usdc.solana.solana-ledger"]);
    const ton = usdt.adapters.filter(({ token }) => token?.network === "ton");
    expect(ton.map(({ token }) => token?.hostAdapterId)).toEqual([
      "ton",
      "ton-trust",
      "ton-ledger",
    ]);
    for (const entry of [...usdt.adapters, ...usdc.adapters]) {
      const host = getCoinAdapter(entry.token?.hostAdapterId ?? "");
      expect(entry.variantLabel).toBe(host.variantLabel);
      expect(
        entry.pathPreview({ network: "mainnet", account: 0, branch: 0, start: 0, count: 1 }),
      ).toBe(host.pathPreview({ network: "mainnet", account: 0, branch: 0, start: 0, count: 1 }));
    }
  });

  it("open with the first network on its coin's default variant, one default per family", () => {
    for (const family of [usdt, usdc]) {
      const defaults = family.adapters.filter(({ defaultVariant }) => defaultVariant === true);
      expect(defaults.map(({ id }) => id)).toEqual([
        family === usdt ? "usdt.ethereum.ethereum" : "usdc.ethereum.ethereum",
      ]);
    }
  });

  it("change network to the same host variant, else the host's default", () => {
    const ledger = getCoinAdapter("usdc.solana.solana-ledger");
    expect(tokenNetworkVariant(usdc, "base", ledger).id).toBe("usdc.base.ethereum");
    const base = getCoinAdapter("usdc.base.ethereum");
    expect(tokenNetworkVariant(usdc, "arbitrum", base).id).toBe("usdc.arbitrum.ethereum");
    expect(tokenNetworkVariant(usdt, "ton", base).id).toBe("usdt.ton.ton-trust");
    expect(() => tokenNetworkVariant(usdt, "base", base)).toThrow();
  });

  it("derive, search and sign with the host variant in the worker", () => {
    const entry = getCoinAdapter("usdt.tron.tron");
    expect(new DerivationBranches(entry, 0, false).plans).toEqual([
      { kind: "receive", branch: 0, workerAdapterId: "tron" },
    ]);
    const plain = getCoinAdapter("tron");
    expect(new DerivationBranches(plain, 0, false).plans).toEqual([{ kind: "receive", branch: 0 }]);
  });

  it("only stand on the coins the build holds", () => {
    const tron = COIN_ADAPTERS.filter(({ group }) => group === "Tron");
    const entries = stablecoinAdapters(STABLECOINS, tron);
    expect(entries.map(({ id }) => id)).toEqual(["usdt.tron.tron"]);
    expect(entries[0]?.defaultVariant).toBe(true);
    expect(stablecoinAdapters(STABLECOINS, [])).toEqual([]);
  });
});

/** The host's first row of "abandon … about", labelled by `entry`. */
function labelled(entry: CoinAdapter): DerivationResult {
  const token = entry.token;
  if (token === undefined) throw new Error(entry.id);
  const result = getRuntimeCoinAdapter(token.hostAdapterId).derive({
    seed: hexToBytes(ABANDON_ABOUT_SEED_HEX),
    network: "mainnet",
    account: 0,
    branch: 0,
    start: 0,
    count: 1,
  });
  if (result instanceof Promise) throw new Error("A synchronous derivation was expected.");
  token.label(result);
  return result;
}

function addressOf(result: DerivationResult): ResultValue {
  const field = result.rows[0]?.basic.find(({ key }) => key === "address");
  return { value: field?.value, scheme: field?.paymentUriScheme };
}

interface ResultValue {
  value: string | undefined;
  scheme: string | undefined;
}

describe("stablecoin results", () => {
  it("keep the host's address and id and name the token, its network and identifier", () => {
    const result = labelled(getCoinAdapter("usdt.tron.tron"));
    try {
      expect(result.id).toBe("tron");
      expect(result.title).toBe("USDT on Tron (TRC-20) · your Tron address");
      expect(addressOf(result).value).toBe("TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH");
      expect(result.notices.slice(0, 2)).toEqual([
        "USDT on Tron is the TRC-20 token with contract TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t. It arrives at your Tron address below. Send it on Tron only.",
        "To send USDT you need a little of the network's own coin (TRX) for fees. Some wallets offer gasless sending that takes the fee from the tokens instead.",
      ]);
    } finally {
      clearDerivationResult(result);
    }
  });

  it("show an EVM token at the Ethereum address with its chain ID, without a coin payment URI", () => {
    const host = getRuntimeCoinAdapter("ethereum").derive({
      seed: hexToBytes(ABANDON_ABOUT_SEED_HEX),
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    const result = labelled(getCoinAdapter("usdc.base.ethereum"));
    try {
      if (host instanceof Promise) throw new Error("A synchronous derivation was expected.");
      expect(addressOf(host)).toEqual({
        value: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
        scheme: "ethereum",
      });
      expect(addressOf(result)).toEqual({
        value: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
        scheme: undefined,
      });
      expect(result.title).toBe("USDC on Base (ERC-20) · your Ethereum address");
      expect(result.notices[0]).toContain("chain ID 8453");
      expect(result.notices[0]).toContain("the same 0x address on every EVM network");
      expect(getCoinAdapter("usdc.base.ethereum").token?.feeNote).toContain("(ETH)");
      expect(getCoinAdapter("usdc.polygon.polygon").token?.feeNote).toContain("(POL)");
      expect(getCoinAdapter("usdt.avalanche.avalanche-c-chain").token?.feeNote).toContain("(AVAX)");
      expect(getCoinAdapter("usdt.bnb-chain.bnb-smart-chain").token?.feeNote).toContain("(BNB)");
    } finally {
      if (!(host instanceof Promise)) clearDerivationResult(host);
      clearDerivationResult(result);
    }
  });

  it("show an EVM token on Injective at the account's 0x form too, in Basic mode", () => {
    const plain = getRuntimeCoinAdapter("injective").derive({
      seed: hexToBytes(ABANDON_ABOUT_SEED_HEX),
      network: "mainnet",
      account: 0,
      branch: 0,
      start: 0,
      count: 1,
    });
    const result = labelled(getCoinAdapter("usdc.injective.injective"));
    try {
      if (plain instanceof Promise) throw new Error("A synchronous derivation was expected.");
      const keys = (fields: readonly { key: string }[] | undefined) =>
        (fields ?? []).map(({ key }) => key);
      // The coin's own result keeps its 0x form in Advanced mode; the token's moves it to Basic.
      expect(keys(plain.rows[0]?.advanced)).toContain("evmAddress");
      expect(keys(result.rows[0]?.basic).slice(0, 2)).toEqual(["address", "evmAddress"]);
      expect(keys(result.rows[0]?.advanced)).not.toContain("evmAddress");
      // Injective's account is Ethereum's at coin type 60: the same 0x address.
      expect(result.rows[0]?.basic[1]?.value).toBe("0x9858EfFD232B4033E47d90003D41EC34EcaEda94");
      expect(addressOf(result).value).toMatch(/^inj1/u);
      expect(result.notices[0]).toContain("chain ID 1776");
      expect(result.notices[0]).toContain("needs its 0x EVM address");
      // Both forms are payment addresses, so each has a QR code of the address alone: Injective's
      // wallets share no payment URI (AUD-044-UI003).
      const payloads = (fields: readonly ResultField[] | undefined) =>
        (fields ?? []).flatMap((field) => paymentQrPayload(field) ?? []);
      const [inj, evm] = [result.rows[0]!.basic[0]!.value, result.rows[0]!.basic[1]!.value];
      expect(payloads(result.rows[0]?.basic)).toEqual([inj, evm]);
      expect(payloads(plain.rows[0]?.basic)).toEqual([inj]);
      expect(payloads(plain.rows[0]?.advanced)).toEqual([evm]);
    } finally {
      if (!(plain instanceof Promise)) clearDerivationResult(plain);
      clearDerivationResult(result);
    }
  });

  it("show Binance-Peg USDT on BNB Smart Chain at the 0x address, saying Tether does not issue it", () => {
    const entry = getCoinAdapter("usdt.bnb-chain.bnb-smart-chain");
    const notice =
      "Not issued by Tether: Binance mints it against tokens it holds, and only Binance redeems it.";
    expect(entry.token?.issuerNote).toBe(notice);
    expect(getCoinAdapter("usdt.ethereum.ethereum").token?.issuerNote).toBeUndefined();
    const result = labelled(entry);
    try {
      expect(addressOf(result)).toEqual({
        value: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
        scheme: undefined,
      });
      expect(result.title).toBe(
        "USDT on BNB Smart Chain · Binance-Peg (bridged by Binance) (BEP-20) · your BNB Smart Chain address",
      );
      expect(result.notices[0]).toBe(notice);
      expect(result.notices[1]).toContain(
        "contract 0x55d398326f99059fF775485246999027B3197955, chain ID 56",
      );
      expect(result.notices[1]).toContain("the same 0x address on every EVM network");
      expect(getCoinAdapter("usdc.bnb-chain.bnb-smart-chain").token?.issuerNote).toBe(
        notice.replace("Tether", "Circle"),
      );
    } finally {
      clearDerivationResult(result);
    }
  });

  it("show USDT on Avalanche at the C-Chain's 0x address, not as an EVM side", () => {
    const result = labelled(getCoinAdapter("usdt.avalanche.avalanche-c-chain"));
    try {
      expect(addressOf(result).value).toBe("0x9858EfFD232B4033E47d90003D41EC34EcaEda94");
      expect(result.title).toBe("USDT on Avalanche C-Chain (ERC-20) · your Avalanche address");
      expect(result.notices[0]).toContain("the same 0x address on every EVM network");
      expect(result.notices[0]).not.toContain("EVM side");
    } finally {
      clearDerivationResult(result);
    }
  });

  it("say what the network needs before the address can hold the token", () => {
    const result = labelled(getCoinAdapter("usdc.stellar.stellar"));
    try {
      expect(result.notices[0]).toContain(
        "issuer GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN and code USDC",
      );
      expect(result.notices[2]).toContain("trustline");
    } finally {
      clearDerivationResult(result);
    }
  });

  it("are labelled batch by batch in a derivation stream that asks for the host variant", async () => {
    const entry = getCoinAdapter("usdt.solana.solana-ledger");
    const requested: string[] = [];
    const worker = {
      derive: async (adapterId: string, input: Parameters<RuntimeDerive>[0]) => {
        requested.push(adapterId);
        return await getRuntimeCoinAdapter(adapterId).derive(input);
      },
    };
    const input = {
      network: "mainnet" as const,
      account: 0,
      branch: 0,
      start: 0,
      count: 2,
      includeChange: false,
      includeCoinJoin: false,
    };
    const branches = new DerivationBranches(entry, 0, false).plans;
    const stream = new DerivationStream({
      worker,
      adapter: { ...entry, batchSize: 1 },
      input,
      branches,
    });
    const results = await stream.all(hexToBytes(ABANDON_ABOUT_SEED_HEX), {
      isStale: () => false,
      yieldTurn: async () => undefined,
    });
    const result = results?.get("receive");
    try {
      expect(requested).toEqual(["solana-ledger", "solana-ledger"]);
      expect(result?.title).toBe("USDT on Solana (SPL) · your Solana address");
      expect(result?.rows).toHaveLength(2);
      const fields = result?.rows.flatMap((row) => [...row.basic, ...row.advanced]) ?? [];
      expect(fields.some(({ paymentUriScheme }) => paymentUriScheme !== undefined)).toBe(false);
      expect(addressOf(result as DerivationResult).value).toBe(
        "GjJyeC1r2RgkuoCWMyPYkCWSGSGLcz266EaAkLA27AhL",
      );
    } finally {
      if (result !== undefined) clearDerivationResult(result);
    }
  });
});

type RuntimeDerive = ReturnType<typeof getRuntimeCoinAdapter>["derive"];

describe("Solana associated token accounts", () => {
  // A public exchange wallet and USDC's mint. The classic account is the one the network holds
  // (getAccountInfo, 2026-12-13); the Token-2022 account of the same pair was computed by an
  // independent standard-library reimplementation of find_program_address.
  const owner = "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9";
  const mint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

  it("derive under the token program the table names for the mint", () => {
    const usdc = row("usdc").networks.find(({ network }) => network === "solana");
    expect(associatedTokenAccount(owner, mint, usdc?.tokenProgram ?? "")).toBe(
      "FzbcyEZ9m8xjtergWgWDq7mfPoHEbboBF791B6cTpzbq",
    );
    expect(associatedTokenAccount(owner, mint)).toBe(
      associatedTokenAccount(owner, mint, SPL_TOKEN_PROGRAM),
    );
    expect(associatedTokenAccount(owner, mint, TOKEN_2022_PROGRAM)).toBe(
      "5icejwGV1ziAyvc3AdoASfXjj17s9d1zFtCn6fwSNJFc",
    );
  });

  it("refuse a program that is neither token program", () => {
    expect(associatedTokenAccount(owner, mint, "11111111111111111111111111111111")).toBeNull();
    expect(associatedTokenAccount(owner, mint, "not base58 0")).toBeNull();
  });
});
