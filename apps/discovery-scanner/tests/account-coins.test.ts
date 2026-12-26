import { describe, expect, it, vi } from "vitest";
import type { AccountStatesView, RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { ACCOUNT_COIN_RECOVERY_ADAPTERS } from "../src/coins/account-coins.js";
import { validateRecoveryNetworkRequest } from "../src/network-executor.js";
import { seedLookupsPerPhrase } from "../src/scan-estimate.js";
import type {
  RecoveryCoinAdapter,
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoveryWalletResult,
} from "../src/types.js";

const MNEMONIC = `${"abandon ".repeat(11)}about`;
// Each coin's first address of the phrase above (the Deriver's startup vectors), its unit and its
// endpoint, independent of the account coin table.
const COINS = {
  solana: [
    "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
    "1 SOL",
    "https://solana-rpc.publicnode.com",
  ],
  xrp: ["rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3", "1 XRP", "https://xrplcluster.com"],
  stellar: [
    "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX",
    "1 XLM",
    "https://horizon.stellar.org",
  ],
  near: [
    "5510e2b44cae6eb807e3e0e45d579dda058c274abcba15e5cb84636f5d1ee412",
    "1 NEAR",
    "https://free.rpc.fastnear.com",
  ],
  tron: ["TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH", "1 TRX", "https://api.trongrid.io"],
  cosmos: [
    "cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4",
    "1 ATOM",
    "https://cosmos-rest.publicnode.com",
  ],
  injective: [
    "inj1npvwllfr9dqr8erajqqr6s0vxnk2ak55re90dz",
    "1 INJ",
    "https://injective-rest.publicnode.com",
  ],
  // The alias of the first Ed25519 key, as the Deriver shows it.
  hedera: [
    "0.0.302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf",
    "1 HBAR",
    "https://mainnet.mirrornode.hedera.com",
  ],
  // Trust Wallet's first v4R2 address.
  ton: ["UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY", "1 TON", "https://toncenter.com"],
} as const;
// One unit of each coin in its atomic units.
const ONE: Readonly<Record<string, string>> = {
  solana: "1000000000",
  xrp: "1000000",
  stellar: "10000000",
  near: "1000000000000000000000000",
  tron: "1000000",
  cosmos: "1000000",
  injective: "1000000000000000000",
  hedera: "100000000",
  ton: "1000000000",
};
/**
 * The accounts the provider gives a used Hedera key: the two the network gave the phrase's first,
 * their balances one HBAR together.
 */
const HEDERA_ACCOUNTS = [
  { id: "0.0.163372", balance: "99999999" },
  { id: "0.0.629081", balance: "1" },
];
/** The first ECDSA key's alias of the phrase (m/44'/3030'/0'/0/0), its public key in DER. */
const HEDERA_ECDSA =
  "0.0.302d300706052b8104000a032200021de0d6f31872bbda0cfd1680e41a5a88af2646b8d1d015c5e1541ab21a0f4499";

const adapter = (id: string): RecoveryCoinAdapter => {
  const found = ACCOUNT_COIN_RECOVERY_ADAPTERS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`No adapter ${id}.`);
  return found;
};

const config = {
  network: "mainnet",
  account: 0,
  scanCore: true,
  coreReceiveCount: 1,
  coreChangeCount: 0,
  includeUsedZeroBalance: false,
} as RecoveryScanConfig;

type AccountStates = RecoveryNetworkApi["accountStates"];

/** The provider of every account coin: `used` addresses hold one unit and exist, others nothing. */
function accountStates(used: (address: string) => boolean = () => false) {
  return vi.fn<AccountStates>(async (coin, _network, addresses): Promise<AccountStatesView> => ({
    coin,
    height: "7",
    entries: addresses.map((address) => {
      const active = used(address);
      return {
        address,
        exists: active,
        used: active,
        balance: active ? (ONE[coin] ?? "0") : "0",
        sequence: active && coin === "xrp" ? "3" : null,
        // Hedera numbers the accounts an address finds, and the vault checks their list.
        ...(coin === "hedera" ? { accounts: active ? HEDERA_ACCOUNTS : [] } : {}),
      };
    }),
  }));
}

/** A scan context whose guard hands the scan's seed to `seeds`, to see it wiped afterwards. */
function context(
  states: AccountStates,
  signal = new AbortController().signal,
  seeds: Uint8Array[] = [],
): RecoveryScanContext {
  const guard = new SecretEgressGuard();
  const register = guard.registerBytes.bind(guard);
  vi.spyOn(guard, "registerBytes").mockImplementation((label, bytes) => {
    seeds.push(bytes);
    register(label, bytes);
  });
  return {
    signal,
    sessionSecretGuard: guard,
    onProgress: vi.fn(),
    onFinding: vi.fn(),
    networkApi: { accountStates: states } as unknown as RecoveryNetworkApi,
  };
}

const seed = (id: string) => ({ id, label: "Seed phrase #1", mnemonic: MNEMONIC, passphrase: "" });
const overview = (result: RecoveryWalletResult, label: string) =>
  result.overview.find((metric) => metric.label === label)?.value;

describe("account coins of the Discovery Scanner", () => {
  it("lists every account coin of the table in its group, Mainnet and seed scans only", () => {
    expect(ACCOUNT_COIN_RECOVERY_ADAPTERS.map(({ id }) => id)).toEqual(Object.keys(COINS));
    for (const coin of ACCOUNT_COIN_RECOVERY_ADAPTERS) {
      expect(coin.group).toBe("Other networks");
      expect(coin.networks).toEqual(["mainnet"]);
      expect(coin.customPath).toBeUndefined();
      expect(coin.scanWatchOnly).toBeUndefined();
    }
  });

  it.each(Object.entries(COINS))(
    "scans %s from the Deriver's addresses, in its own unit and from its own endpoint",
    async (id, [first, balanceLabel, endpoint]) => {
      const states = accountStates((address) => address === first);
      const seeds: Uint8Array[] = [];
      const result = await adapter(id).scan(
        seed("seed-1"),
        config,
        context(states, undefined, seeds),
      );
      expect(
        states.mock.calls.every(([coin, network]) => coin === id && network === "mainnet"),
      ).toBe(true);
      const [section] = result.sections;
      expect(section?.findings[0]).toMatchObject({ title: first, balanceLabel });
      expect(section?.source).toBe(endpoint);
      expect(section?.proof).toContain("at height 7 ");
      expect(seeds.length).toBeGreaterThan(0);
      for (const bytes of seeds) expect(bytes.every((byte) => byte === 0)).toBe(true);
    },
  );

  it("shows the account sequence where the coin has one", async () => {
    const result = await adapter("xrp").scan(
      seed("seed-1"),
      config,
      context(accountStates((address) => address === COINS.xrp[0])),
    );
    expect(result.sections[0]?.findings[0]?.fields).toContainEqual({
      label: "Account sequence",
      value: "3",
    });
  });

  it("names the accounts a Hedera key finds, whose balances its finding sums", async () => {
    const result = await adapter("hedera").scan(
      seed("seed-1"),
      config,
      context(accountStates((address) => address === COINS.hedera[0])),
    );
    const fields = result.sections[0]?.findings[0]?.fields;
    expect(fields).toContainEqual({
      label: "Account IDs",
      value: "0.0.163372, 0.0.629081",
      copyable: true,
    });
    expect(fields).toContainEqual({
      label: "Account balances",
      value: "0.0.163372: 0.99999999 HBAR, 0.0.629081: 0.00000001 HBAR",
    });
  });

  it("counts a Hedera account that two of the seed's keys reach once in the totals", async () => {
    // A key changed to another key of the seed: the first Ed25519 key's account is also the
    // account of the first ECDSA key's alias.
    const shared = { id: "0.0.163372", balance: "500000000" };
    const states = vi.fn<AccountStates>(async (coin, _network, addresses) => ({
      coin,
      height: null,
      entries: addresses.map((address) => {
        const reached = address === COINS.hedera[0] || address === HEDERA_ECDSA;
        return {
          address,
          exists: reached,
          used: reached,
          balance: reached ? shared.balance : "0",
          sequence: null,
          accounts: reached ? [shared] : [],
        };
      }),
    }));
    const result = await adapter("hedera").scan(
      seed("seed-1"),
      { ...config, includeUsedZeroBalance: true },
      context(states),
    );
    expect(overview(result, "Total located value")).toBe("5 HBAR");
    const [first, second] = result.sections[0]?.findings ?? [];
    expect(first).toMatchObject({ title: COINS.hedera[0], balanceAtomic: 500000000n });
    expect(second).toMatchObject({ title: HEDERA_ECDSA, balanceAtomic: 0n });
    expect(second?.fields).toContainEqual({
      label: "Counted with an earlier address",
      value: "5 HBAR of these accounts, which an earlier address found too",
    });
    // One account by its number, whose two addresses were both asked (AUD-047-UI003).
    expect(overview(result, "Funded accounts")).toBe("1");
    expect(overview(result, "Used accounts")).toBe("1");
  });

  it("counts each account of one Hedera key, funded or not (AUD-047-UI003)", async () => {
    const accounts = [
      { id: "0.0.1", balance: "100000000" },
      { id: "0.0.2", balance: "0" },
      { id: "0.0.3", balance: "1" },
    ];
    const states = vi.fn<AccountStates>(async (coin, _network, addresses) => ({
      coin,
      height: null,
      entries: addresses.map((address) => {
        const reached = address === COINS.hedera[0];
        return {
          address,
          exists: reached,
          used: reached,
          balance: reached ? "100000001" : "0",
          sequence: null,
          accounts: reached ? accounts : [],
        };
      }),
    }));
    const result = await adapter("hedera").scan(seed("seed-1"), config, context(states));
    expect(overview(result, "Funded accounts")).toBe("2");
    expect(overview(result, "Used accounts")).toBe("3");
    expect(result.sections[0]?.metrics).toContainEqual({ label: "Funded addresses", value: "1" });
  });

  it("says in the scan note what TON's and Hedera's layouts cannot reach", () => {
    const note = (id: string) => adapter(id).standardScan?.note ?? "";
    expect(note("ton")).toContain("A TON phrase's key is not scanned");
    expect(note("ton")).toContain("Only each key's v4R2 wallet is read");
    expect(note("ton")).toContain("Trust Wallet · m/44'/607'/i'; Ledger · m/44'/607'/0'/0'/i'/0'");
    expect(note("hedera")).toContain("with the numbers of the accounts it finds");
    expect(note("hedera")).toContain("key list or a threshold key");
    expect(note("cosmos")).toContain("Ledger Live accounts · m/44'/118'/i'/0/0");
    expect(note("xrp")).not.toContain("Telegram");
  });

  it("extends each layout's post-use gap and asks each address once", async () => {
    const xrpStates = accountStates((address) => address === COINS.xrp[0]);
    const xrp = await adapter("xrp").scan(seed("seed-1"), config, context(xrpStates));
    // The address index and the account index start at the same address; each runs to index 20.
    expect(overview(xrp, "Unique addresses queried")).toBe("41");
    expect(xrpStates).toHaveBeenCalledTimes(3);
    const solanaStates = accountStates((address) => address === COINS.solana[0]);
    const solana = await adapter("solana").scan(seed("seed-2"), config, context(solanaStates));
    // Phantom's layout runs to index 20 in batches of 10; Ledger's first address is unused.
    expect(overview(solana, "Unique addresses queried")).toBe("22");
    expect(solanaStates.mock.calls.map(([, , addresses]) => addresses.length)).toEqual([
      1, 10, 10, 1,
    ]);
  });

  it("refuses Testnet before the phrase is read or any address is looked up", async () => {
    const states = accountStates();
    const seeds: Uint8Array[] = [];
    await expect(
      adapter("near").scan(
        seed("seed-1"),
        { ...config, network: "testnet" },
        context(states, undefined, seeds),
      ),
    ).rejects.toMatchObject({ code: "account.network" });
    expect(states).not.toHaveBeenCalled();
    expect(seeds).toEqual([]);
  });

  it("fails a scan whose answer names another address, and wipes the seed", async () => {
    const seeds: Uint8Array[] = [];
    const wrong = vi.fn<AccountStates>(async (coin, _network, addresses) => ({
      coin,
      height: null,
      entries: addresses.map(() => ({
        address: COINS.tron[0],
        exists: false,
        used: false,
        balance: "0",
        sequence: null,
      })),
    }));
    await expect(
      adapter("tron").scan(
        seed("seed-1"),
        { ...config, account: 1 },
        context(wrong, undefined, seeds),
      ),
    ).rejects.toMatchObject({ code: "account.response" });
    for (const bytes of seeds) expect(bytes.every((byte) => byte === 0)).toBe(true);
  });

  it("stops at cancellation between batches and wipes the seed", async () => {
    const controller = new AbortController();
    const seeds: Uint8Array[] = [];
    const states = accountStates((address) => {
      controller.abort();
      return address === COINS.stellar[0];
    });
    const result = await adapter("stellar").scan(
      seed("seed-1"),
      config,
      context(states, controller.signal, seeds),
    );
    // What the first batch found stays, as a part of the scan (AUD-047-API001).
    expect(result.sections[0]).toMatchObject({
      state: "partial",
      balanceAvailable: false,
      scanned: 1,
      findings: [{ title: COINS.stellar[0] }],
    });
    expect(states).toHaveBeenCalledTimes(1);
    for (const bytes of seeds) expect(bytes.every((byte) => byte === 0)).toBe(true);
  });

  it("counts one lookup per provider request in the estimate", () => {
    const settings = { network: "mainnet", coreReceiveCount: 20 } as Parameters<
      typeof seedLookupsPerPhrase
    >[1];
    // XRP: two layouts, one request per address; Solana: two layouts, ten addresses per request.
    expect(seedLookupsPerPhrase([adapter("xrp")], settings)).toBe(40);
    expect(seedLookupsPerPhrase([adapter("solana")], settings)).toBe(4);
    expect(seedLookupsPerPhrase([adapter("stellar")], settings)).toBe(20);
    // Two layouts each, one address a request; TON's requests are paced, not batched.
    for (const id of ["cosmos", "injective", "hedera", "ton"])
      expect(seedLookupsPerPhrase([adapter(id)], settings)).toBe(40);
  });
});

describe("the development network worker's account.states admission", () => {
  const request = (payload: Record<string, unknown>) => ({
    id: "account-1",
    operation: "account.states",
    payload,
  });

  it("admits an account coin of the table and a bounded batch of its addresses", () => {
    const valid = request({ network: "mainnet", coin: "tron", addresses: [COINS.tron[0]] });
    expect(validateRecoveryNetworkRequest(valid)).toEqual(valid);
  });

  it.each([
    ["an unknown coin", { network: "mainnet", coin: "ethereum", addresses: [COINS.tron[0]] }],
    ["Testnet", { network: "testnet", coin: "tron", addresses: [COINS.tron[0]] }],
    ["another coin's address", { network: "mainnet", coin: "tron", addresses: [COINS.xrp[0]] }],
    ["an extra field", { network: "mainnet", coin: "tron", addresses: [], url: "x" }],
  ])("refuses %s", (_name, payload) => {
    expect(() => validateRecoveryNetworkRequest(request(payload))).toThrow();
  });
});
