import { test, expect, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { entropyToMnemonic } from "@scure/bip39";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { ProviderKey } from "@ckd/public-data-providers/cardano/provider-key.js";
import { ACCOUNT_COIN_RECOVERY_ADAPTERS } from "../../../apps/discovery-scanner/src/coins/account-coins.js";
import { EVM_NETWORK_RECOVERY_ADAPTERS } from "../../../apps/discovery-scanner/src/coins/evm-networks.js";
import { ETHEREUM_RECOVERY_ADAPTER } from "../../../apps/discovery-scanner/src/coins/ethereum/index.js";
import { CARDANO_SEED_RECOVERY_ADAPTER } from "../../../apps/discovery-scanner/src/coins/cardano/seed.js";
import { BITCOIN_RECOVERY_ADAPTER } from "../../../apps/discovery-scanner/src/coins/bitcoin/index.js";
import { customScanPaths } from "../../../apps/discovery-scanner/src/coins/custom-path.js";
import {
  seedLookupsPerPhrase,
  needsLargeScanConfirmation,
  seedLookupEstimate,
} from "../../../apps/discovery-scanner/src/scan-estimate.js";
import { summarizeDashSections } from "../../../apps/discovery-scanner/src/coins/dash/summary.js";
import { shouldDisplayShieldedActivity } from "../../../apps/discovery-scanner/src/coins/dash/shielded-filter.js";
import { shieldedFindingPresentation } from "../../../apps/discovery-scanner/src/coins/dash/shielded-presentation.js";
import {
  evmAddressHistory,
  bitcoinAddressHistory,
  HISTORY_MAX_PAGES,
} from "../../../packages/public-data-providers/src/history.js";
const chains = {
  ethereum: "1",
  "bnb-chain": "56",
  polygon: "137",
  arbitrum: "42161",
  optimism: "10",
  base: "8453",
  avalanche: "43114",
  gnosis: "100",
  "ethereum-classic": "61",
};
const mnemonic = entropyToMnemonic(randomBytes(32), wordlist);
const adapters = [
  ...ACCOUNT_COIN_RECOVERY_ADAPTERS,
  ...EVM_NETWORK_RECOVERY_ADAPTERS,
  ETHEREUM_RECOVERY_ADAPTER,
  CARDANO_SEED_RECOVERY_ADAPTER,
];
async function queried(adapter, passphrase) {
  const all = new Set();
  function record(addresses) {
    for (const address of addresses) all.add(address);
  }
  const networkApi = {
    async accountStates(coin, network, addresses) {
      record(addresses);
      return {
        coin,
        height: "7",
        entries: addresses.map((address) => ({
          address,
          balance: "0",
          used: false,
          exists: false,
          sequence: null,
          ...(coin === "hedera" ? { accounts: [] } : {}),
        })),
      };
    },
    async evmAccounts(coin, network, addresses) {
      record(addresses);
      return {
        chainId: chains[coin],
        blockNumber: "5",
        entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
      };
    },
    async cardanoStakeAccountDetail() {
      throw new Error("Unused stake account");
    },
    async cardanoStakeAccounts(network, values) {
      record(values);
      return values.map((stakeAddress) => ({
        stakeAddress,
        seen: false,
        registered: false,
        controlled: "0",
        withdrawable: "0",
        pool: null,
        drep: null,
      }));
    },
  };
  const config = {
    network: "mainnet",
    account: 0,
    scanCore: true,
    coreReceiveCount: 2,
    coreChangeCount: 0,
    includeUsedZeroBalance: false,
    providerKeys: new Map([["cardano", new ProviderKey("TESTONLY_TESTONLY_TESTONLY_TESTONLY")]]),
  };
  const result = await adapter.scan(
    { id: "seed-1", label: "Fixture", mnemonic, passphrase },
    config,
    {
      networkApi,
      signal: new AbortController().signal,
      sessionSecretGuard: new SecretEgressGuard(),
      onProgress() {},
      onFinding() {},
    },
  );
  expect(result.sections.every((s) => s.state === "complete")).toBe(true);
  expect(all.size).toBeGreaterThan(0);
  return all;
}
for (const a of adapters)
  test("passphrase variation " + a.id, async () => {
    const plain = await queried(a, ""),
      changed = await queried(a, "Fixture-Case "),
      other = await queried(a, "Fixture-Case");
    expect(plain.intersection(changed).size).toBe(0);
    expect(other.intersection(changed).size).toBe(0);
    expect(plain.intersection(other).size).toBe(0);
    expect((await queried(a, "Fixture-Case ")).symmetricDifference(changed).size).toBe(0);
    console.log(a.id, "addresses per input", changed.size);
  });
test("custom range estimate", () => {
  const settings = {
    coreReceiveCount: "1",
    coreChangeCount: "1",
    scanCore: true,
    requestConcurrency: "1",
    scanCustomPath: true,
    customPathTemplate: "m/44'/0'/7'/0/{index}",
    customPathCount: "1",
    customPathRangeEnd: "m/44'/0'/999'/0/{index}",
    scanCustomRange: true,
    customPathFormat: "legacy",
  };
  const n = seedLookupsPerPhrase([BITCOIN_RECOVERY_ADAPTER], settings);
  const custom = [
    ...customScanPaths({ ...settings, customPathCount: Number(settings.customPathCount) }),
  ];
  expect(custom.length).toBe(993);
  console.log(
    "estimated",
    n,
    "custom branches",
    custom.length,
    "minimum custom addresses",
    custom.reduce((total, branch) => total + branch.minimum, 0),
    "confirmation",
    needsLargeScanConfirmation(seedLookupEstimate(1, n, "1")),
  );
});
test("known balance versus incoming plus outgoing history", () => {
  const note = {
    value: 100000000000n,
    addressRaw: "00",
    address: "dash1ztest",
    memoHex: "",
    memo: "",
    noteNullifier: "11",
  };
  const incoming = {
    position: 1n,
    cmx: "22",
    actionNullifier: "33",
    direction: "received",
    incoming: note,
    spent: false,
  };
  const outgoing = {
    position: 2n,
    cmx: "44",
    actionNullifier: "55",
    direction: "sent",
    outgoing: note,
  };
  for (const history of [false, true]) {
    const findings = [incoming, outgoing]
      .filter((r) => shouldDisplayShieldedActivity(r, history))
      .map((r) => shieldedFindingPresentation(r, true));
    console.log(
      "history",
      history,
      "summary",
      summarizeDashSections([
        { id: "shielded", state: "complete", balanceAvailable: true, findings },
      ]).find((m) => m.label === "Shielded spendable").value,
    );
  }
});
test("EVM failed parent and independent trace flags", async () => {
  const eth = "0x" + "11".repeat(20),
    other = "0x" + "22".repeat(20);
  const base = { block_number: 4, timestamp: "2026-01-01T00:00:00.000Z" };
  const hash = "0x" + "ab".repeat(32);
  for (const success of [false, true]) {
    const main = {
      ...base,
      hash,
      from: { hash: eth },
      to: { hash: other },
      value: "99",
      status: "error",
      fee: { type: "actual", value: "3" },
    };
    const trace = {
      ...base,
      transaction_hash: hash,
      index: 1,
      from: { hash: other },
      to: { hash: eth },
      value: "7",
      success,
      error: null,
      type: "call",
    };
    vi.stubGlobal("fetch", async (url) =>
      Response.json({
        items: [String(url).endsWith("/internal-transactions") ? trace : main],
        next_page_params: null,
      }),
    );
    try {
      const h = await evmAddressHistory(eth, "https://example.test/api/v2", {
        asset: "ETH",
        atomicUnit: "wei",
        decimals: 18,
      });
      console.log(
        "parent failed, trace",
        success,
        h.status,
        h.totalReceivedAtomic,
        h.totalFeesAtomic,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  }
});
test("Bitcoin summary and page disagreement", async () => {
  const address = "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH";
  let index = 0;
  vi.stubGlobal("fetch", async (url) =>
    Response.json(
      String(url).includes("/txs/")
        ? Array.from({ length: 25 }, () => ({
            txid: (++index).toString(16).padStart(64, "0"),
            status: { confirmed: true, block_time: 1700000000 - index },
            vout: [{ scriptpubkey_address: address, value: 1 }],
            vin: [{ prevout: { scriptpubkey_address: address, value: 0 } }],
          }))
        : {
            address,
            chain_stats: {
              tx_count: 25 * HISTORY_MAX_PAGES + 1,
              funded_txo_sum: 1,
              spent_txo_sum: 0,
            },
            mempool_stats: { tx_count: 0 },
          },
    ),
  );
  try {
    const h = await bitcoinAddressHistory(address, [
      { label: "Test", url: "https://example.test/api" },
    ]);
    console.log("pages received", index, h.status, "reported received", h.totalReceivedAtomic);
  } finally {
    vi.unstubAllGlobals();
  }
});
