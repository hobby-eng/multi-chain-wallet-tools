import { MultiChainRecoveryNetworkService } from "../src/network-service-multichain.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bitcoinAddressHistory,
  evmAddressHistory,
  HISTORY_MAX_PAGES,
} from "../../../packages/public-data-providers/src/history.js";
import {
  emptyHistory,
  enrichRecoveryHistory,
  historyAmount,
  validateHistory,
} from "../src/history.js";
import { getDashHistory, dashAmountUnit } from "../src/coins/dash/history.js";
import { createRecoveryExport } from "../src/export.js";
import type {
  RecoveryCoinAdapter,
  RecoveryFinding,
  RecoveryScanContext,
  RecoveryWalletResult,
} from "../src/types.js";

const btc = "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH";
const eth = `0x${"11".repeat(20)}`;
const other = `0x${"22".repeat(20)}`;
const txid = (n: number) => n.toString(16).padStart(64, "0");
const endpoints = [{ label: "Esplora test", url: "https://example.test/api" }];
const stats = (count: number, received = 1000, spent = 1000) => ({
  address: btc,
  chain_stats: { tx_count: count, funded_txo_sum: received, spent_txo_sum: spent },
  mempool_stats: { tx_count: 1 },
});
const btcTx = (id: number, time: number, incoming: number, outgoing: number) => ({
  txid: txid(id),
  status: { confirmed: true, block_time: time },
  vout: [{ scriptpubkey_address: btc, value: incoming }],
  vin: [{ prevout: { scriptpubkey_address: btc, value: outgoing } }],
});
function fetchMock(fn: (url: string) => unknown) {
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(fn(url))));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe("Bitcoin history", () => {
  it("retains used-zero lifetime totals and separates receipt, spend and pending activity", async () => {
    fetchMock((url) =>
      url.endsWith("/txs/chain")
        ? [btcTx(2, 1700100000, 0, 1000), btcTx(1, 1700000000, 1000, 0)]
        : stats(2),
    );
    const h = await bitcoinAddressHistory(btc, endpoints);
    expect(h).toMatchObject({
      status: "complete",
      totalReceivedAtomic: "1000",
      totalSentAtomic: "1000",
      pendingTransactionCount: 1,
      transactionCount: 2,
    });
    expect(h.firstReceived).toBe(new Date(1700000000000).toISOString());
    expect(h.lastSpent).toBe(new Date(1700100000000).toISOString());
    expect(h.totalFeesAtomic).toBeNull();
  });
  it("follows confirmed transaction cursors across pages", async () => {
    const page = Array.from({ length: 25 }, (_, i) => btcTx(i + 2, 1700000000 + i, 1, 0));
    const fetch = fetchMock((url) =>
      url.endsWith(`/chain/${txid(26)}`)
        ? [btcTx(1, 1690000000, 1, 0)]
        : url.endsWith("/txs/chain")
          ? page
          : stats(26, 26, 0),
    );
    const h = await bitcoinAddressHistory(btc, endpoints);
    expect(h.status).toBe("complete");
    expect(h.firstSeen).toBe(new Date(1690000000000).toISOString());
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it("rejects duplicates, inconsistent sums and changing snapshots", async () => {
    fetchMock((url) =>
      url.includes("/txs/")
        ? [btcTx(1, 1700000000, 1000, 0), btcTx(1, 1700000000, 0, 1000)]
        : stats(2),
    );
    await expect(bitcoinAddressHistory(btc, endpoints)).rejects.toThrow("Repeated");
    fetchMock((url) => (url.includes("/txs/") ? [btcTx(1, 1700000000, 1000, 0)] : stats(1)));
    await expect(bitcoinAddressHistory(btc, endpoints)).rejects.toThrow("totals mismatch");
    let count = 0;
    fetchMock((url) =>
      url.includes("/txs/") ? [btcTx(1, 1700000000, 1000, 1000)] : stats(++count === 1 ? 1 : 2),
    );
    await expect(bitcoinAddressHistory(btc, endpoints)).rejects.toThrow("changed");
  });
  it("keeps full summary totals but withholds unproven dates when pagination is capped", async () => {
    let page = 0;
    fetchMock((url) =>
      url.includes("/txs/")
        ? Array.from({ length: 25 }, (_, i) => btcTx(++page, 1700000000 + i, 1, 0))
        : stats(999, 999, 0),
    );
    const h = await bitcoinAddressHistory(btc, endpoints);
    expect(page).toBe(HISTORY_MAX_PAGES * 25);
    expect(h).toMatchObject({
      status: "partial",
      totalReceivedAtomic: "999",
      firstSeen: null,
      lastSpent: null,
    });
  });
  // AUD-042-FUN009: no transaction moves a negative amount, so the lifetime totals of a partial
  // history are no less, on either side, than the transactions already read.
  it("refuses lifetime totals below the transactions read, and lets the next endpoint answer", async () => {
    /** 600 transactions, 500 of them read, each receiving and spending 1 satoshi. */
    const capped = (received: number, spent: number) => {
      let page = 0;
      return (url: string) =>
        url.includes("/txs/")
          ? Array.from({ length: 25 }, (_, i) => btcTx(++page, 1700000000 + i, 1, 1))
          : stats(600, received, spent);
    };
    for (const [received, spent] of [
      [499, 499],
      [500, 1],
    ] as const) {
      fetchMock(capped(received, spent));
      await expect(bitcoinAddressHistory(btc, endpoints)).rejects.toThrow(
        "Bitcoin history totals mismatch.",
      );
    }
    fetchMock(capped(500, 500));
    expect(await bitcoinAddressHistory(btc, endpoints)).toMatchObject({
      status: "partial",
      totalReceivedAtomic: "500",
      totalSentAtomic: "500",
    });
    const fallback = { label: "Esplora fallback", url: "https://fallback.example.test/api" };
    const [refused, admitted] = [capped(1, 500), capped(1000, 1000)];
    fetchMock((url) => (url.startsWith(fallback.url) ? admitted(url) : refused(url)));
    expect(await bitcoinAddressHistory(btc, [...endpoints, fallback])).toMatchObject({
      status: "partial",
      source: fallback.label,
      totalReceivedAtomic: "1000",
    });
  });
  // AUD-042-FUN015: the confirmed totals of the two summaries must agree; the pending count, which
  // they leave out, is the later summary's.
  // AUD-048-FUN012: only what an address received can leave it.
  it("refuses confirmed totals that spend more than was received, and lets the next endpoint answer", async () => {
    const spending = (received: number, spent: number) => (url: string) =>
      url.includes("/txs/") ? [btcTx(1, 1700000000, received, spent)] : stats(1, received, spent);
    for (const [received, spent] of [
      [0, 1000],
      [999, 1000],
    ] as const) {
      fetchMock(spending(received, spent));
      await expect(bitcoinAddressHistory(btc, endpoints)).rejects.toThrow(
        "Bitcoin history spends more than the address received.",
      );
    }
    // An exact full spend stands, and so do its confirmed totals beside a pending spend.
    fetchMock((url) =>
      url.startsWith("https://first.test/") ? spending(0, 1000)(url) : spending(1000, 1000)(url),
    );
    const first = { label: "First", url: "https://first.test/api" };
    expect(await bitcoinAddressHistory(btc, [first, ...endpoints])).toMatchObject({
      status: "complete",
      source: "Esplora test",
      totalReceivedAtomic: "1000",
      totalSentAtomic: "1000",
      pendingTransactionCount: 1,
    });
  });
  it("keeps the final summary's pending count in the history and its saved report", async () => {
    for (const [before, after] of [
      [1, 0],
      [0, 1],
    ] as const) {
      let reads = 0;
      fetchMock((url) =>
        url.endsWith("/txs/chain")
          ? [btcTx(2, 1700100000, 0, 1000), btcTx(1, 1700000000, 1000, 0)]
          : { ...stats(2), mempool_stats: { tx_count: (reads += 1) === 1 ? before : after } },
      );
      const h = await bitcoinAddressHistory(btc, endpoints);
      expect(h).toMatchObject({ status: "complete", pendingTransactionCount: after });
      const result = report();
      await enrichRecoveryHistory(
        adapter(async () => h),
        result,
        context(),
      );
      expect(JSON.parse(createRecoveryExport([result], "json").text)).toHaveProperty(
        "results.0.sections.0.findings.0.history.pendingTransactionCount",
        after,
      );
    }
  });
});

function ethTx(n: number, from: string, to: string, value: string, status = "ok") {
  return {
    hash: `0x${txid(n)}`,
    block_number: n,
    timestamp: new Date(1700000000000 + n * 1000).toISOString(),
    from: { hash: from },
    to: { hash: to },
    value,
    status,
    fee: { type: "actual", value: "3" },
  };
}
function trace(n: number, index: number, from: string, to: string, value: string) {
  return {
    transaction_hash: `0x${txid(n)}`,
    index,
    block_number: n,
    timestamp: new Date(1700000000000 + n * 1000).toISOString(),
    from: { hash: from },
    to: { hash: to },
    value,
    success: true,
    error: null,
    type: "call",
  };
}
// The Blockscout API roots of Ethereum's and Ethereum Classic's EVM network table rows.
const BLOCKSCOUT = "https://eth.blockscout.com/api/v2";
const SEPOLIA_BLOCKSCOUT = "https://eth-sepolia.blockscout.com/api/v2";
const ETC_BLOCKSCOUT = "https://etc.blockscout.com/api/v2";
const unit = (asset: string) => ({ asset, atomicUnit: "wei", decimals: 18 });
const ethereumAddressHistory = (address: string, endpoint: string) =>
  evmAddressHistory(address, endpoint, unit("ETH"));
describe("EVM history", () => {
  it("refuses a transaction without a status instead of guessing whether its value moved", async () => {
    // Ethereum Classic's Blockscout reports a status for transactions before Atlantis (EIP-658
    // receipt statuses) too, probed 2026-11-11; an entry without one fails the history, never
    // reads as zero.
    fetchMock((url) => ({
      items: url.endsWith("/internal-transactions")
        ? []
        : [{ ...ethTx(1, other, eth, "100"), status: null }],
      next_page_params: null,
    }));
    await expect(evmAddressHistory(eth, ETC_BLOCKSCOUT, unit("ETC"))).rejects.toThrow(
      "Unknown EVM transaction status.",
    );
  });

  it("reads Ethereum Classic's history from its own root, in ETC", async () => {
    const fetch = fetchMock((url) => ({
      items: url.endsWith("/internal-transactions") ? [] : [ethTx(1, other, eth, "100")],
      next_page_params: null,
    }));
    expect(await evmAddressHistory(eth, ETC_BLOCKSCOUT, unit("ETC"))).toMatchObject({
      status: "complete",
      asset: "ETC",
      atomicUnit: "wei",
      decimals: 18,
      scope: "Confirmed native ETC transactions and internal value transfers",
      totalReceivedAtomic: "100",
      transactionCount: 1,
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${ETC_BLOCKSCOUT}/addresses/${eth}/transactions`,
      `${ETC_BLOCKSCOUT}/addresses/${eth}/internal-transactions`,
    ]);
  });

  it("counts contract deployment value once when the normal recipient is null", async () => {
    const deployed = { ...ethTx(1, other, eth, "100"), to: null, created_contract: { hash: eth } };
    const root = {
      ...trace(1, 0, other, eth, "100"),
      to: null,
      created_contract: { hash: eth },
      type: "create",
    };
    fetchMock((url) => ({
      items: url.endsWith("/internal-transactions") ? [root] : [deployed],
      next_page_params: null,
    }));
    expect(await ethereumAddressHistory(eth, BLOCKSCOUT)).toMatchObject({
      status: "complete",
      totalReceivedAtomic: "100",
      totalSentAtomic: "0",
      totalFeesAtomic: "0",
      transactionCount: 1,
      firstSeen: deployed.timestamp,
    });
    expect(await ethereumAddressHistory(other, BLOCKSCOUT)).toMatchObject({
      totalReceivedAtomic: "0",
      totalSentAtomic: "100",
      totalFeesAtomic: "3",
      transactionCount: 1,
    });
  });

  it("counts only the sender fee for a failed deployment and rejects unrelated deployments", async () => {
    const deployed = { ...ethTx(1, other, eth, "100", "error"), to: null, created_contract: null };
    fetchMock((url) => ({
      items: url.endsWith("/internal-transactions") ? [] : [deployed],
      next_page_params: null,
    }));
    expect(await ethereumAddressHistory(other, BLOCKSCOUT)).toMatchObject({
      totalReceivedAtomic: "0",
      totalSentAtomic: "0",
      totalFeesAtomic: "3",
    });
    await expect(ethereumAddressHistory(eth, BLOCKSCOUT)).rejects.toThrow("Unrelated");
  });

  it("counts incoming/internal ETH exactly, separates gas and ignores failed transfers and duplicate root calls", async () => {
    fetchMock((url) => ({
      items: url.endsWith("/internal-transactions")
        ? [
            trace(1, 0, other, eth, "100"),
            trace(2, 1, other, eth, "7"),
            { ...trace(3, 1, other, eth, "999"), success: false, error: "reverted" },
          ]
        : [
            ethTx(4, eth, other, "99", "error"),
            ethTx(3, eth, eth, "2"),
            ethTx(2, eth, other, "20"),
            ethTx(1, other, eth, "100"),
          ],
      next_page_params: null,
    }));
    const h = await ethereumAddressHistory(eth, BLOCKSCOUT);
    expect(h).toMatchObject({
      status: "complete",
      asset: "ETH",
      atomicUnit: "wei",
      decimals: 18,
      totalReceivedAtomic: "109",
      totalSentAtomic: "22",
      totalFeesAtomic: "9",
      transactionCount: 4,
    });
    expect(h.lastSpent).toBe(ethTx(4, eth, other, "99").timestamp);
    expect(h.firstReceived).toBe(ethTx(1, other, eth, "100").timestamp);
  });
  // AUD-042-FUN004: Blockscout gives each call frame its own error, so a frame that returned
  // normally inside a reverted transaction can arrive with success true.
  it("counts the sender's fee once and no internal value under a failed transaction", async () => {
    for (const [asset, endpoint] of [
      ["ETH", BLOCKSCOUT],
      ["ETC", ETC_BLOCKSCOUT],
    ] as const) {
      for (const success of [true, false]) {
        fetchMock((url) => ({
          items: url.endsWith("/internal-transactions")
            ? [{ ...trace(1, 1, other, eth, "7"), success }]
            : [ethTx(1, eth, other, "99", "error")],
          next_page_params: null,
        }));
        expect(await evmAddressHistory(eth, endpoint, unit(asset))).toMatchObject({
          status: "complete",
          asset,
          totalReceivedAtomic: "0",
          totalSentAtomic: "0",
          totalFeesAtomic: "3",
          transactionCount: 1,
        });
      }
    }
  });
  it("counts a successful transaction's internal value once beside its root call", async () => {
    fetchMock((url) => ({
      items: url.endsWith("/internal-transactions")
        ? [trace(1, 0, eth, other, "99"), trace(1, 1, other, eth, "7")]
        : [ethTx(1, eth, other, "99")],
      next_page_params: null,
    }));
    expect(await ethereumAddressHistory(eth, BLOCKSCOUT)).toMatchObject({
      status: "complete",
      totalReceivedAtomic: "7",
      totalSentAtomic: "99",
      totalFeesAtomic: "3",
      transactionCount: 1,
    });
  });
  it("leaves internal value uncounted and the history partial when its transaction is not read", async () => {
    const fetch = fetchMock((url) => ({
      items: url.endsWith("/internal-transactions")
        ? [trace(2, 1, other, eth, "7"), trace(3, 1, other, eth, "5")]
        : [ethTx(1, other, eth, "100")],
      next_page_params: null,
    }));
    const h = await ethereumAddressHistory(eth, BLOCKSCOUT);
    expect(h).toMatchObject({
      status: "partial",
      totalReceivedAtomic: null,
      totalSentAtomic: null,
      transactionCount: null,
      firstSeen: null,
    });
    expect(h.note).toContain(
      "Internal transfers are not counted where their transaction is not among those read for this address, since whether it succeeded is unknown (2 transactions). Lifetime sums and dates are withheld.",
    );
    expect(h.note).not.toContain("Pagination limit");
    // The status is never fetched per transaction: one request for each list.
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  // AUD-048-FUN013: a stale or reorganized index puts one transaction in two blocks.
  it("refuses a transaction that the provider places in two blocks or at two times", async () => {
    const later = new Date(1700086400000).toISOString();
    const histories = (status: string, internal: object, tx = 1) => {
      fetchMock((url) => ({
        items: url.endsWith("/internal-transactions")
          ? [{ ...trace(tx, 1, other, eth, "7"), ...internal }]
          : [ethTx(1, other, eth, "100", status)],
        next_page_params: null,
      }));
      return Promise.all(
        (
          [
            [BLOCKSCOUT, "ETH"],
            [ETC_BLOCKSCOUT, "ETC"],
          ] as const
        ).map(([endpoint, asset]) => evmAddressHistory(eth, endpoint, unit(asset))),
      );
    };
    for (const [history] of [await histories("ok", {})])
      expect(history).toMatchObject({ status: "complete", totalReceivedAtomic: "107" });
    for (const status of ["ok", "error"])
      for (const moved of [{ block_number: 2 }, { timestamp: later }])
        await expect(histories(status, moved)).rejects.toThrow(
          "EVM history places one transaction in two blocks.",
        );
    // A record of a transaction outside the address's own list has nothing to disagree with.
    for (const history of await histories("ok", { block_number: 9, timestamp: later }, 5))
      expect(history).toMatchObject({ status: "partial", totalReceivedAtomic: null });
  });
  it("follows numeric cursors without trusting arbitrary provider URLs", async () => {
    fetchMock((url) =>
      url.endsWith("/internal-transactions")
        ? { items: [], next_page_params: null }
        : url.includes("?")
          ? { items: [ethTx(1, other, eth, "1")], next_page_params: null }
          : {
              items: [ethTx(2, eth, other, "1")],
              next_page_params: {
                block_number: 2,
                index: 1,
                items_count: 50,
                hash: `0x${txid(2)}`,
                inserted_at: "2026-09-07T19:32:38.148793Z",
                value: "0",
                fee: "5324383402476",
              },
            },
    );
    expect((await ethereumAddressHistory(eth, SEPOLIA_BLOCKSCOUT)).totalReceivedAtomic).toBe("1");
    fetchMock(() => ({
      items: [ethTx(1, other, eth, "1")],
      next_page_params: { url: "https://attacker.test" },
    }));
    await expect(ethereumAddressHistory(eth, BLOCKSCOUT)).rejects.toThrow("cursor");
  });
  it("withholds lifetime sums when a history stream is truncated", async () => {
    let page = 0;
    fetchMock((url) =>
      url.endsWith("/internal-transactions")
        ? { items: [], next_page_params: null }
        : {
            items: [ethTx(++page, other, eth, "1")],
            next_page_params: { block_number: page, index: 1 },
          },
    );
    const h = await ethereumAddressHistory(eth, BLOCKSCOUT);
    expect(h).toMatchObject({
      status: "partial",
      totalReceivedAtomic: null,
      totalSentAtomic: null,
      firstSeen: null,
    });
    expect(h.note).toContain(
      "Pagination limit reached (1000 entries per history stream). Lifetime sums and dates are withheld.",
    );
    expect(h.note).not.toContain("Internal transfers");
  });
});

const finding = (): RecoveryFinding => ({
  id: "address",
  title: btc,
  subtitle: "",
  balanceAtomic: 0n,
  balanceLabel: "0 BTC",
  fields: [],
});
const report = (): RecoveryWalletResult => ({
  inputId: "test",
  label: "test",
  coinId: "future",
  coinLabel: "Future coin",
  network: "mainnet",
  startedAt: "",
  completedAt: "",
  overview: [],
  warnings: [],
  sections: [
    {
      id: "core",
      title: "Test",
      description: "",
      state: "complete",
      scanned: 1,
      source: "",
      proof: "",
      metrics: [],
      findings: [finding()],
    },
  ],
});
const context = (): RecoveryScanContext => ({
  signal: new AbortController().signal,
  networkApi: {} as RecoveryScanContext["networkApi"],
  onProgress: vi.fn(),
  onFinding: vi.fn(),
});
const adapter = (getHistory?: RecoveryCoinAdapter["getHistory"]): RecoveryCoinAdapter => ({
  id: "future",
  label: "Future coin",
  networks: ["mainnet"],
  scan: async () => report(),
  ...(getHistory ? { getHistory } : {}),
});
describe("adapter history contract and exports", () => {
  it("supports a future adapter without coin switches in the runner and exports exact units", async () => {
    const h = {
      ...emptyHistory("TEST", "tiny units", 18),
      status: "complete" as const,
      totalReceivedAtomic: "123456789123456789123456789",
      totalSentAtomic: "0",
      firstSeen: "2024-01-01T00:00:00.000Z",
    };
    const result = report();
    await enrichRecoveryHistory(
      adapter(async () => h),
      result,
      context(),
    );
    const json: unknown = JSON.parse(createRecoveryExport([result], "json").text);
    expect(json).toHaveProperty(
      "results.0.sections.0.findings.0.history",
      expect.objectContaining({
        firstSeen: h.firstSeen,
        lastSeen: h.lastSeen,
        totalReceivedAtomic: h.totalReceivedAtomic,
      }),
    );
    for (const redundant of ["firstReceived", "lastReceived", "firstSpent", "lastSpent"]) {
      expect(json).not.toHaveProperty(`results.0.sections.0.findings.0.history.${redundant}`);
    }
    const csv = createRecoveryExport([result], "csv").text;
    expect(csv).toContain("total_received_atomic");
    expect(csv).toContain(h.totalReceivedAtomic);
    expect(csv).not.toContain("first_received_utc");
    expect(csv).not.toContain("last_spent_utc");
    expect(csv).toContain("balance_atomic_unit");
    expect(json).toHaveProperty("results.0.sections.0.findings.0.balanceUnit", {
      asset: "TEST",
      atomicUnit: "tiny units",
      decimals: 18,
    });
    expect(csv).toContain("123456789.123456789123456789");
    expect(csv).toContain("tiny units");
    expect(historyAmount("1", emptyHistory("DASH", "credits", 11))).toBe("0.00000000001 DASH");
  });
  it("keeps discoveries after optional history failures and explicitly marks unsupported adapters", async () => {
    const r = report();
    await enrichRecoveryHistory(
      adapter(async () => {
        throw new Error("HTTP 403");
      }),
      r,
      context(),
    );
    expect(r.sections[0]!.findings[0]!.history?.status).toBe("unavailable");
    expect(r.sections[0]!.findings[0]!.balanceAtomic).toBe(0n);
    await enrichRecoveryHistory(adapter(), r, context());
    expect(r.sections[0]!.findings[0]!.history?.status).toBe("unsupported");
  });
  it("returns cancellation as an explicit outcome and refuses imprecise worker amounts", async () => {
    const abort = new AbortController();
    const ctx = { ...context(), signal: abort.signal };
    await expect(
      enrichRecoveryHistory(
        adapter(async () => {
          abort.abort();
          throw new DOMException("Cancelled", "AbortError");
        }),
        report(),
        ctx,
      ),
    ).resolves.toBe("cancelled");
    expect(() =>
      validateHistory({ ...emptyHistory(), totalReceivedAtomic: 1 as unknown as string }),
    ).toThrow("amount");
  });
  it("adds watch-only Dash Core and Platform history with correct atomic units", async () => {
    const ctx = context();
    ctx.networkApi.coreAddressHistory = vi.fn(async () => ({
      address: btc,
      txCount: 2,
      received: "123",
      sent: "123",
      firstSeenBlockTimestamp: "2024-01-01T00:00:00Z",
      lastSeenBlockTimestamp: "2024-01-02T00:00:00Z",
    }));
    const f = finding();
    expect(await getDashHistory(f, "core", "mainnet", ctx)).toMatchObject({
      status: "complete",
      atomicUnit: "duffs",
      decimals: 8,
      totalReceivedAtomic: "123",
    });
    // Platform history is admitted only for a DIP18 address of the requested network.
    const platform = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";
    ctx.networkApi.platformAddressHistory = vi.fn(async () => ({
      resource: platform,
      balance: "0",
      transactionCount: 2,
      incomingCount: 1,
      outgoingCount: 1,
      totalReceived: "100000000001",
      totalSent: "100000000001",
      totalFees: null,
      firstSeen: null,
      lastSeen: null,
      indexedHeight: 10,
    }));
    expect(
      await getDashHistory({ ...f, title: platform }, "platform", "mainnet", ctx),
    ).toMatchObject({
      atomicUnit: "credits",
      decimals: 11,
      totalReceivedAtomic: "100000000001",
    });
    expect(await getDashHistory(f, "shielded", "mainnet", ctx)).toMatchObject({
      status: "unsupported",
      asset: "DASH",
      atomicUnit: "credits",
      decimals: 11,
    });
  });
});

it("validates history RPC address, network and coin before network access", async () => {
  const fetch = fetchMock(() => {
    throw new Error("Must not request");
  });
  const service = new MultiChainRecoveryNetworkService();
  await expect(
    service.addressHistory("bitcoin", "mainnet", "https://example.test"),
  ).rejects.toThrow(/invalid Bitcoin/iu);
  await expect(service.addressHistory("ethereum", "mainnet", "../secret")).rejects.toThrow(
    /invalid Ethereum/iu,
  );
  await expect(service.addressHistory("bitcoin", "invalid" as "mainnet", btc)).rejects.toThrow();
  await expect(service.addressHistory("base", "mainnet", eth)).rejects.toMatchObject({
    code: "evm.coin",
  });
  await expect(service.addressHistory("unknown", "mainnet", btc)).rejects.toMatchObject({
    code: "evm.coin",
  });
  expect(fetch).not.toHaveBeenCalled();
});

it("exports explicit Dash L1/L2 units even when history cannot be loaded", async () => {
  const r = report();
  r.coinId = "dash";
  r.coinLabel = "Dash";
  const base = r.sections[0]!;
  r.sections = (
    [
      "core",
      "legacyCore",
      "coinjoin",
      "providerCollateral",
      "platform",
      "identity",
      "shielded",
    ] as const
  ).map((id) => ({ ...base, id, findings: [{ ...finding(), id, balanceAtomic: 1n }] }));
  const dash = {
    ...adapter(async () => {
      throw new Error("offline");
    }),
    amountUnit: dashAmountUnit,
  };
  await enrichRecoveryHistory(dash, r, context());
  const json: unknown = JSON.parse(createRecoveryExport([r], "json").text);
  expect(json).toHaveProperty("results.0.sections.length", r.sections.length);
  for (const [index, section] of r.sections.entries()) {
    const credit = ["platform", "identity", "shielded"].includes(section.id);
    expect(json).toHaveProperty(`results.0.sections.${index}.id`, section.id);
    expect(json).toHaveProperty(`results.0.sections.${index}.findings.0.balanceUnit`, {
      asset: "DASH",
      atomicUnit: credit ? "credits" : "duffs",
      decimals: credit ? 11 : 8,
    });
    expect(json).toHaveProperty(
      `results.0.sections.${index}.findings.0.history.atomicUnit`,
      credit ? "credits" : "duffs",
    );
  }
});

it("rejects history expressed in the wrong unit instead of rendering a 1000x error", async () => {
  const r = report();
  r.sections[0]!.id = "platform";
  const badAdapter = {
    ...adapter(async () => ({
      ...emptyHistory("DASH", "duffs", 8),
      status: "complete" as const,
      totalReceivedAtomic: "100000000000",
    })),
    amountUnit: dashAmountUnit,
  };
  await enrichRecoveryHistory(badAdapter, r, context());
  expect(r.sections[0]!.findings[0]!.history).toMatchObject({
    status: "unavailable",
    atomicUnit: "credits",
    totalReceivedAtomic: null,
  });
});
