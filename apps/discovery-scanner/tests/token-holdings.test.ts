// The stablecoins in the Scanner's scans: an address that only ever held a token is used, so that
// the post-use gap runs on past it, and its token balance is shown and counted in the section.
import { describe, expect, it, vi } from "vitest";
import { HDKey } from "@scure/bip32";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { HEDERA_ADDRESSES } from "@ckd/coins/hedera/index.js";
import { TRON_ADDRESSES } from "@ckd/coins/tron/index.js";
import type {
  AccountStatesView,
  EvmAccountBatchView,
  RecoveryNetworkApi,
  TokenBalancesNetworkApi,
  TokenBalancesView,
} from "@ckd/network-boundary/protocol.js";
import { accountCoin } from "@ckd/public-data-providers/account-coins.js";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { tokenNetwork } from "@ckd/public-data-providers/tokens/token-networks.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { createAccountSeedRecoveryAdapter } from "../src/coins/account/seed.js";
import { createEvmRecoveryAdapter } from "../src/coins/evm/index.js";
import { tokenScan } from "../src/coins/token-holdings.js";
import { NO_TOKENS } from "../src/coins/token-scan.js";
import { createRecoveryExport } from "../src/export.js";
import { validateRecoveryNetworkRequest } from "../src/network-executor.js";
import type {
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoveryWalletResult,
} from "../src/types.js";

const MNEMONIC = `${"abandon ".repeat(11)}about`;
/** The phrase's first Tron address and first EVM account (the Deriver's startup vectors). */
const TRON_FIRST = "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH";
const EVM_FIRST = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";

const config = {
  network: "mainnet",
  account: 0,
  scanCore: true,
  coreReceiveCount: 1,
  coreChangeCount: 0,
  includeUsedZeroBalance: false,
} as RecoveryScanConfig;

/**
 * A token provider where `holder` holds 12,500,000 units of the token (12.5 of a token of 6
 * decimals) and every other address nothing, at the decimals of the token's row.
 */
function tokenBalances(holder: string) {
  return vi.fn<TokenBalancesNetworkApi["tokenBalances"]>(
    async (token, coin, _network, addresses): Promise<TokenBalancesView> => ({
      token,
      coin,
      id: tokenNetwork(token, coin).id,
      decimals: tokenNetwork(token, coin).decimals ?? 0,
      height: null,
      entries: addresses.map((address) => ({
        address,
        balance: address === holder ? "12500000" : "0",
        used: address === holder,
      })),
    }),
  );
}

/** Tron's own provider, where no address was ever used. */
const emptyTron = vi.fn<RecoveryNetworkApi["accountStates"]>(
  async (coin, _network, addresses): Promise<AccountStatesView> => ({
    coin,
    height: null,
    entries: addresses.map((address) => ({
      address,
      exists: false,
      used: false,
      balance: "0",
      sequence: null,
    })),
  }),
);

/** Base's own JSON-RPC, where no account holds ETH or sent a transaction. */
const emptyBase = vi.fn<RecoveryNetworkApi["evmAccounts"]>(
  async (_coin, _network, addresses): Promise<EvmAccountBatchView> => ({
    chainId: "8453",
    blockNumber: "9",
    entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
  }),
);

function context(
  networkApi: Partial<RecoveryNetworkApi & TokenBalancesNetworkApi>,
): RecoveryScanContext {
  return {
    signal: new AbortController().signal,
    sessionSecretGuard: new SecretEgressGuard(),
    onProgress: vi.fn(),
    onFinding: vi.fn(),
    networkApi: networkApi as RecoveryNetworkApi,
  };
}

const seed = { id: "seed-1", label: "Seed phrase #1", mnemonic: MNEMONIC, passphrase: "" };
const overview = (result: RecoveryWalletResult, label: string) =>
  result.overview.find((metric) => metric.label === label)?.value;
const metric = (result: RecoveryWalletResult, label: string) =>
  result.sections[0]?.metrics.find((entry) => entry.label === label)?.value;

describe("tokens in an account coin's seed scan", () => {
  const usdt = tokenNetwork("usdt", "tron");
  const tron = (tokens = [usdt]) =>
    createAccountSeedRecoveryAdapter(
      accountCoin("tron"),
      TRON_ADDRESSES,
      tokens.length === 0 ? NO_TOKENS : tokenScan(tokens),
    );

  it("runs the post-use gap past an address that only ever held the token", async () => {
    const tokens = tokenBalances(TRON_FIRST);
    const withTokens = await tron().scan(
      seed,
      config,
      context({ accountStates: emptyTron, tokenBalances: tokens }),
    );
    const without = await tron([]).scan(seed, config, context({ accountStates: emptyTron }));
    // Without the token, the first address is unused and the scan ends at the minimum; with it, the
    // address is used and each of Tron's two layouts, which share that first address, runs through
    // the 20-address gap after it.
    expect(overview(without, "Unique addresses queried")).toBe("1");
    expect(overview(withTokens, "Unique addresses queried")).toBe("41");
    expect(
      tokens.mock.calls.every(
        ([token, coin, network]) => token === "usdt" && coin === "tron" && network === "mainnet",
      ),
    ).toBe(true);
    // Each address's token balance is asked once.
    expect(tokens.mock.calls.flatMap(([, , , addresses]) => addresses)).toHaveLength(41);
  });

  it("shows a token-only address with its token balance and counts it in the section", async () => {
    const result = await tron().scan(
      seed,
      config,
      context({ accountStates: emptyTron, tokenBalances: tokenBalances(TRON_FIRST) }),
    );
    const [finding] = result.sections[0]?.findings ?? [];
    expect(finding).toMatchObject({ title: TRON_FIRST, balanceAtomic: 0n });
    expect(finding?.fields).toContainEqual({
      label: "USDT balance",
      value: `12.5 USDT (contract ${usdt.id})`,
    });
    expect(metric(result, "USDT located")).toBe("12.5 USDT");
    expect(metric(result, "Funded addresses")).toBe("1");
    expect(result.sections[0]?.warning).toContain("pays fees in TRX");
  });

  it("counts each token's reads in the scan's minimum lookups", () => {
    const settings = { network: "mainnet", coreReceiveCount: 20 } as Parameters<
      NonNullable<ReturnType<typeof tron>["minimumSeedLookups"]>
    >[0];
    // Two layouts; Tron's provider and its token reader each read one address a request.
    expect(tron([]).minimumSeedLookups?.(settings)).toBe(40);
    expect(tron().minimumSeedLookups?.(settings)).toBe(80);
  });
});

describe("tokens in an EVM network's scans", () => {
  const usdc = tokenNetwork("usdc", "base");
  const base = createEvmRecoveryAdapter(evmNetwork("base"), { tokens: tokenScan([usdc]) });

  it("runs every layout's gap past an account that only ever held the token, and shows it", async () => {
    const tokens = tokenBalances(EVM_FIRST);
    const result = await base.scan(
      seed,
      config,
      context({ evmAccounts: emptyBase, tokenBalances: tokens }),
    );
    const [finding] = result.sections[0]?.findings ?? [];
    expect(finding).toMatchObject({ title: EVM_FIRST, balanceAtomic: 0n, balanceLabel: "0 ETH" });
    expect(finding?.fields).toContainEqual({
      label: "USDC balance",
      value: `12.5 USDC (contract ${usdc.id})`,
    });
    // The standard layout whose first account it is runs to index 20; the others stop at 1.
    const asked = new Set(tokens.mock.calls.flatMap(([, , , addresses]) => addresses));
    expect(asked.size).toBeGreaterThanOrEqual(21);
    expect(metric(result, "USDC located")).toBe("12.5 USDC");
  });

  it("says in BNB Chain's note that Tether and Circle do not issue Binance's copies", async () => {
    const tokens = [tokenNetwork("usdt", "bnb-chain"), tokenNetwork("usdc", "bnb-chain")];
    const bnb = createEvmRecoveryAdapter(evmNetwork("bnb-chain"), { tokens: tokenScan(tokens) });
    const emptyBnb = vi.fn<RecoveryNetworkApi["evmAccounts"]>(
      async (_coin, _network, addresses): Promise<EvmAccountBatchView> => ({
        chainId: "56",
        blockNumber: "9",
        entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
      }),
    );
    const result = await bnb.scan(
      seed,
      config,
      context({ evmAccounts: emptyBnb, tokenBalances: tokenBalances(EVM_FIRST) }),
    );
    const warning = result.sections[0]?.warning ?? "";
    expect(warning).toContain(
      "USDT on BNB Chain is not issued by Tether: Binance mints it against tokens it holds, and only Binance redeems it.",
    );
    expect(warning).toContain("USDC on BNB Chain is not issued by Circle:");
    expect(warning).toContain("pays fees in BNB");
    // Base's USDC is Circle's own: its note names no other issuer.
    const own = await base.scan(
      seed,
      config,
      context({ evmAccounts: emptyBase, tokenBalances: tokenBalances(EVM_FIRST) }),
    );
    expect(own.sections[0]?.warning ?? "").not.toContain("not issued by");
  });

  it("reads no token on a testnet, which has none here", async () => {
    const tokens = tokenBalances(EVM_FIRST);
    const ethereum = createEvmRecoveryAdapter(evmNetwork("ethereum"), {
      tokens: tokenScan([tokenNetwork("usdc", "ethereum")]),
    });
    const sepolia = vi.fn<RecoveryNetworkApi["evmAccounts"]>(
      async (_coin, _network, addresses) => ({
        chainId: "11155111",
        blockNumber: "1",
        entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
      }),
    );
    await ethereum.scan(
      seed,
      { ...config, network: "testnet" },
      context({ evmAccounts: sepolia, tokenBalances: tokens }),
    );
    expect(tokens).not.toHaveBeenCalled();
  });

  it("runs a watch-only xpub's gap past an account that only holds the token", async () => {
    const xpub = HDKey.fromMasterSeed(mnemonicToSeed(MNEMONIC)).derive(
      "m/44'/60'/0'",
    ).publicExtendedKey;
    const material = base.detectWatchOnly?.(xpub, { auto: false });
    if (material === undefined || base.scanWatchOnly === undefined)
      throw new Error("No watch-only scan.");
    const tokens = tokenBalances(EVM_FIRST);
    const result = await base.scanWatchOnly(
      { ...material, id: "public-1", label: "Base" },
      { network: "mainnet", minimumCount: 1, includeUsedZeroBalance: false },
      context({ evmAccounts: emptyBase, tokenBalances: tokens }),
    );
    expect(result.sections[0]?.findings.map(({ title }) => title)).toEqual([EVM_FIRST]);
    // The receive chain /0/i runs to index 20 past its token-only first account.
    expect(
      new Set(tokens.mock.calls.flatMap(([, , , addresses]) => addresses)).size,
    ).toBeGreaterThanOrEqual(21);
  });
});

describe("the development network worker's token.balances admission", () => {
  it.each([
    [
      "a token the table does not hold on the network",
      { network: "mainnet", token: "usdt", coin: "base", addresses: [EVM_FIRST] },
    ],
    ["testnet", { network: "testnet", token: "usdc", coin: "base", addresses: [EVM_FIRST] }],
    [
      "an address that is not canonical",
      { network: "mainnet", token: "usdc", coin: "base", addresses: [EVM_FIRST.toLowerCase()] },
    ],
  ])("refuses %s", (_, payload) => {
    expect(() =>
      validateRecoveryNetworkRequest({ id: "r1", operation: "token.balances", payload }),
    ).toThrow();
  });

  it("admits a token of the table on its network", () => {
    expect(
      validateRecoveryNetworkRequest({
        id: "r1",
        operation: "token.balances",
        payload: { network: "mainnet", token: "usdc", coin: "base", addresses: [EVM_FIRST] },
      }).operation,
    ).toBe("token.balances");
  });
});

describe("tokens in a Hedera seed scan", () => {
  const usdc = tokenNetwork("usdc", "hedera");
  const hedera = createAccountSeedRecoveryAdapter(
    accountCoin("hedera"),
    HEDERA_ADDRESSES,
    tokenScan([usdc]),
  );
  /**
   * The first two addresses asked find the one account 0.0.5, which holds 3 USDC (a key changed to
   * another key of the seed); every other address finds none.
   */
  const finders = new Set<string>();
  const shared = vi.fn<TokenBalancesNetworkApi["tokenBalances"]>(
    async (token, coin, _network, addresses): Promise<TokenBalancesView> => ({
      token,
      coin,
      id: usdc.id,
      decimals: usdc.decimals ?? 0,
      height: null,
      entries: addresses.map((address) => {
        if (finders.size < 2) finders.add(address);
        const finds = finders.has(address);
        return {
          address,
          balance: finds ? "3000000" : "0",
          used: finds,
          accounts: finds ? [{ id: "0.0.5", balance: "3000000" }] : [],
        };
      }),
    }),
  );
  const noHbar = vi.fn<RecoveryNetworkApi["accountStates"]>(
    async (coin, _network, addresses): Promise<AccountStatesView> => ({
      coin,
      height: null,
      entries: addresses.map((address) => ({
        address,
        exists: false,
        used: false,
        balance: "0",
        sequence: null,
        accounts: [],
      })),
    }),
  );

  it("counts an account that several addresses find once in the located total", async () => {
    const result = await hedera.scan(
      seed,
      config,
      context({ accountStates: noHbar, tokenBalances: shared }),
    );
    expect(finders.size).toBe(2);
    expect(metric(result, "USDC located")).toBe("3 USDC");
    // The account holds the token alone, and is one account (AUD-047-UI003).
    const counts = result.overview.filter(({ label }) => label.endsWith("accounts"));
    expect(counts.map(({ label, value }) => `${label}: ${value}`)).toEqual([
      "Funded accounts: 1",
      "Used accounts: 1",
    ]);
    // Two rows show it; the CSV names the total beside each, as the section does (AUD-047-API003).
    const rows = createRecoveryExport([result], "csv").text.split("\r\n");
    const held = rows.filter((row) => row.includes("USDC balance: 3 USDC"));
    expect(held).toHaveLength(2);
    for (const row of held) expect(row).toContain("USDC located in this section: 3 USDC");
  });
});
