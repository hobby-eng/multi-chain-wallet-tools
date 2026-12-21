// Disagreement probes log current behavior. A completed probe is not a product acceptance.
import { afterEach, expect, test, vi } from "vitest";
import { ShieldedActivityLedger } from "../../../packages/dash-network/src/activity.js";
import { ADDRESS, changed, key, reader, serve } from "../../../test/support/blockfrost-fixture.js";
import {
  provider,
  read,
  recorded,
  restoreClockAndFetch,
} from "../../../packages/public-data-providers/tests/account-coin-fixture.js";
import {
  allTokensService,
  tokenNetwork,
} from "../../../packages/public-data-providers/src/tokens/token-networks.js";
import { requestUrl } from "../../../test/support/fetch-request.js";
afterEach(restoreClockAndFetch);

test("one action with different viewing capabilities", () => {
  const note = {
    value: 200000000000n,
    addressRaw: "01",
    address: "test",
    memoHex: "",
    memo: "",
    noteNullifier: "11",
  };
  for (const kind of ["full", "incoming", "outgoing"]) {
    const ledger = new ShieldedActivityLedger(kind);
    const match = { position: 0n, actionNullifier: "00", cmx: "22" };
    if (kind !== "incoming") match.outgoing = note;
    if (kind !== "outgoing") match.incoming = note;
    ledger.applyPage(
      0n,
      { notes: [{ nullifier: Uint8Array.of(0) }], proofHeight: 120n, protocolVersion: 11 },
      [match],
    );
    const snap = ledger.snapshot(true);
    console.log(
      kind,
      "external in/out/self",
      snap.receivedExternal,
      snap.sentExternal,
      snap.selfOrChange,
    );
    if (kind === "full") {
      expect(snap.balance).toBe(note.value);
      ledger.applyPage(
        1n,
        { notes: [{ nullifier: Uint8Array.of(17) }], proofHeight: 121n, protocolVersion: 11 },
        [],
      );
      expect(ledger.snapshot(true).balance).toBe(0n);
    }
  }
});
test("Cardano contradictory zero count", async () => {
  const address = ADDRESS.ledgerReceive;
  serve({
    ["/addresses/" + address + "/total"]: { body: changed("address-total.json", { tx_count: 0 }) },
  });
  const summary = await reader().addressSummary(address, key);
  const history = await reader().addressHistory(summary, 20, key);
  console.log("Cardano summary", summary.totals, "history", history.total);
});
test("Hedera later deleted account", async () => {
  const keyHex = "021de0d6f31872bbda0cfd1680e41a5a88af2646b8d1d015c5e1541ab21a0f4499";
  const alias = "0.0.302d300706052b8104000a032200" + keyHex;
  const evm = "0xc283f34adafdb758a557304c5f5e4c1e0a554713";
  const base = recorded("hedera-account-found");
  const row = (id, amount, deleted = false) => ({
    ...base,
    account: id,
    balance: { ...base.balance, balance: amount },
    deleted,
    key: { _type: "ECDSA_SECP256K1", key: keyHex },
    ...(id === "0.0.700" ? { evm_address: evm } : {}),
  });
  provider(({ url }) =>
    url.includes("publickey")
      ? { accounts: [row("0.0.700", 5), row("0.0.800", 3)], links: { next: null } }
      : row("0.0.700", 0, true),
  );
  const data = await read("hedera", [alias]);
  console.log("Hedera after deletion", data.entries[0].balance);
});
test("Hedera token transfer missing one account leg", async () => {
  const alias = "0.0.302a300506032b6570032100" + "5a".repeat(32);
  const ids = ["0.0.5000", "0.0.5001"];
  const time = "1700000100.961124000";
  const id = tokenNetwork("usdc", "hedera").id;
  const account = (name, key) => ({
    account: name,
    deleted: false,
    balance: { balance: 100, timestamp: time, tokens: [] },
    created_timestamp: "1700000000.000000000",
    evm_address: null,
    key: { _type: "ED25519", key },
  });
  vi.stubGlobal("fetch", async (input) => {
    const url = new URL(requestUrl(input)),
      publicKey = url.searchParams.get("account.publickey");
    if (publicKey)
      return Response.json({
        accounts: ids.map((name) => account(name, publicKey)),
        links: { next: null },
      });
    if (url.pathname.includes("/accounts/"))
      return Response.json(account(url.pathname.split("/").at(-1), "5a".repeat(32)));
    const transfers = ids.map((account, i) => ({ account, amount: i ? 300 : -300, token_id: id }));
    const first = url.searchParams.get("account.id") === ids[0];
    return Response.json({
      transactions: [
        { consensus_timestamp: time, result: "SUCCESS", token_transfers: first ? transfers : null },
      ],
      links: { next: null },
    });
  });
  const h = await allTokensService().history("usdc", "hedera", "mainnet", alias);
  console.log("USDC", h.status, h.totalReceivedAtomic, h.totalSentAtomic, h.firstSeen);
});
import { mockNetwork } from "../../../apps/discovery-scanner/tests/recovery-scan-fixture.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../../../apps/discovery-scanner/src/coins/dash/seed.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
test("stop the unfinished platform scan after a completed core finding", async () => {
  const stop = new AbortController(),
    complete = Promise.withResolvers();
  let found = 0;
  let target;
  const context = {
    signal: stop.signal,
    sessionSecretGuard: new SecretEgressGuard(),
    onProgress(e) {
      if (e.section === "core" && e.message.startsWith("Complete")) complete.resolve();
    },
    onFinding() {
      found++;
    },
    networkApi: mockNetwork({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 7 }] }),
      coreAddressInfo: async (_, addresses) => {
        target ??= addresses[0];
        return addresses.map((address) => ({
          address,
          txCount: address === target ? 1 : 0,
          balance: address === target ? "1" : "0",
        }));
      },
      coreAddressHistory: async (_, address) => ({
        address,
        txCount: 1,
        balance: "1",
        received: "1",
        sent: "0",
        firstSeenBlockTimestamp: null,
        lastSeenBlockTimestamp: null,
      }),
      platformAddresses: async () => {
        await complete.promise;
        stop.abort();
        throw new DOMException("Stopped", "AbortError");
      },
    }),
  };
  const request = DASH_SEED_RECOVERY_ADAPTER.scan(
    {
      id: "seed-1",
      label: "Public fixture",
      mnemonic: "abandon ".repeat(11) + "about",
      passphrase: "",
    },
    {
      network: "mainnet",
      account: 1,
      scanCore: true,
      coreReceiveCount: 1,
      coreChangeCount: 0,
      scanPlatformAddresses: true,
      platformAddressCount: 1,
      scanPlatformIdentities: false,
      identityScanLimit: 1,
      identityStartIndex: 0,
      identityGapLimit: 1,
      scanCoinJoin: false,
      coinJoinExternalCount: 0,
      coinJoinInternalCount: 0,
      scanLegacyCore: false,
      legacyCoreCount: 0,
      scanIdentityFunding: false,
      identityFundingCount: 0,
      scanProviderCollateral: false,
      providerCollateralCount: 0,
      scanShieldedPool: false,
      includeUsedZeroBalance: false,
    },
    context,
  );
  const outcome = await request.then(
    (r) => r.sections.map((s) => s.state).join(","),
    (e) => e.name,
  );
  console.log("Core findings before stop", found, "wallet outcome", outcome);
  expect(found).toBeGreaterThan(0);
  expect(stop.signal.aborted).toBe(true);
});
