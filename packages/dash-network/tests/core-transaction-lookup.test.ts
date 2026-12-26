import { describe, expect, it } from "vitest";
import { DashScanTransactionFixture as Fixture } from "@ckd/test-support/dashscan-transaction-fixture.js";
import {
  canonicalCoreHashText,
  hasCoreHashPrefix,
  normalizeCoreHashLookupInput,
} from "../src/core-hash-lookup-input.js";
import { queryCoreTransaction } from "../src/core-transaction-lookup.js";
import type { FetchLike } from "../src/provider-http.js";

function query(fixture: Fixture, value: string, limit = 3, fetcher: FetchLike = fixture.fetch) {
  return queryCoreTransaction(value, "mainnet", limit, undefined, fetcher);
}

const PAYEE = Fixture.payoutAddress;
const OTHER_PAYEE = "Xy4Vx4N3stfrp5xP3wScRy6jk2DHkBo8ak";

/** The fields of the recorded ProRegTx that the refusal tests change. */
interface RecordedTransaction {
  hash: unknown;
  timestamp: unknown;
  vIn: Record<string, unknown>[];
  vOut: Record<string, unknown>[] | null;
  extraPayload: { port: unknown; collateralOutpoint: Record<string, unknown> };
}

function special(snapshot: Awaited<ReturnType<typeof query>>): Record<string, unknown> {
  return Object.fromEntries((snapshot.transaction?.special ?? []).map((f) => [f.key, f.value]));
}

describe("Core hash lookup input", () => {
  it("reads txid: and protx: in either case, with or without 0x, as a lower-case hash", () => {
    const hash = "ab".repeat(32);
    expect(normalizeCoreHashLookupInput(`TXID: 0x${hash.toUpperCase()}`)).toEqual({
      kind: "transaction",
      hash,
    });
    expect(normalizeCoreHashLookupInput(` protx:${hash} `)).toEqual({ kind: "masternode", hash });
    expect(hasCoreHashPrefix(`protx:${hash}`)).toBe(true);
    expect(hasCoreHashPrefix(`tx:${hash}`)).toBe(false);
  });

  it("writes every spelling of one hash lookup the same way and leaves other values as typed", () => {
    const hash = "ab".repeat(32);
    for (const spelling of [`txid:${hash}`, `TXID: 0x${hash.toUpperCase()}`, ` txid :${hash} `])
      expect(canonicalCoreHashText(spelling)).toBe(`txid:${hash}`);
    expect(canonicalCoreHashText(`ProTx:0X${hash}`)).toBe(`protx:${hash}`);
    for (const other of ["XyZ", hash.toUpperCase(), `tx:${hash}`, `txid:${hash}0`])
      expect(canonicalCoreHashText(other)).toBe(other);
  });

  it("refuses a bare 64-hex value as possible private key material", () => {
    expect(() => normalizeCoreHashLookupInput("ab".repeat(32))).toThrow(
      expect.objectContaining({ name: "PrivateMaterialError" }),
    );
  });

  it.each([`txid:${"a".repeat(63)}`, `tx:${"a".repeat(64)}`, `txid:${"g".repeat(64)}`, "txid:"])(
    "refuses %s without repeating it",
    (value) => {
      expect(() => normalizeCoreHashLookupInput(value)).toThrow(
        expect.objectContaining({ code: "core.hash.form" }),
      );
    },
  );

  it("refuses a hash of the other kind where a type names one", () => {
    const hash = "ab".repeat(32);
    expect(() => normalizeCoreHashLookupInput(`txid:${hash}`, "masternode")).toThrow(
      expect.objectContaining({ code: "core.hash.kind-masternode" }),
    );
    expect(() => normalizeCoreHashLookupInput(`protx:${hash}`, "transaction")).toThrow(
      expect.objectContaining({ code: "core.hash.kind-transaction" }),
    );
  });
});

describe("Core transaction lookup", () => {
  it("reads a recorded ProRegTx whole, with its masternode and the newest payout activity", async () => {
    const fixture = new Fixture();
    const snapshot = await query(fixture, `txid:${Fixture.proTxHash}`);
    expect(snapshot).toMatchObject({
      lookup: "transaction",
      hash: Fixture.proTxHash,
      indexedHeight: 2_588_302,
      requests: 5,
    });
    const transaction = snapshot.transaction!;
    expect(transaction).toMatchObject({
      type: "PROVIDER_REGISTRATION",
      blockHeight: 1_297_962,
      inputTotalDuffs: 9_521n,
      outputTotalDuffs: 9_042n,
      feeDuffs: 479n,
      proTxHash: Fixture.proTxHash,
      chainLocked: true,
    });
    expect(transaction.inputs).toEqual([
      {
        previousTxid: "f6208d4eb9c8460b1c25ebd36786a215c6ef6f5a5597669c890ab82f4338d838",
        previousIndex: 0,
        address: "Xy4Vx4N3stfrp5xP3wScRy6jk2DHkBo8ak",
        amountDuffs: 9_521n,
      },
    ]);
    expect(special(snapshot)).toMatchObject({
      masternode_type: "Regular",
      collateral_outpoint: "5920640b0a5f73f5b74823bfb9ecf81093f9e73a7ba24d0d2f6b7ae3073260ea:110",
      service: "198.13.46.221:9999",
      operator_reward: "8%",
      // The owner key cannot change after registration, so the key ID encodes the owner address
      // that DashScan's current masternode list reports independently.
      owner_address: "Xx2CWSLeeUAYoR2JV2ykKAVcJtsYM7Vy9d",
    });
    const masternode = snapshot.masternode!;
    expect(masternode.state).toMatchObject({
      status: "ENABLED",
      type: "Regular",
      payoutAddress: Fixture.payoutAddress,
      collateralOutpoint: "5920640b0a5f73f5b74823bfb9ecf81093f9e73a7ba24d0d2f6b7ae3073260ea:110",
      lastPaidBlock: 2_588_302,
    });
    expect(masternode.activityTotal).toBe(89_092);
    expect(masternode.activity.map(({ payoutReceivedDuffs }) => payoutReceivedDuffs)).toEqual([
      70_994_324n,
      70_894_931n,
      70_919_331n,
    ]);
  });

  it("looks a masternode up by protx: and refuses a hash that registers none", async () => {
    const fixture = new Fixture();
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`);
    expect(snapshot.lookup).toBe("masternode");
    expect(snapshot.masternode?.state?.proTxHash).toBe(Fixture.proTxHash);
    await expect(query(fixture, `protx:${Fixture.coinbase}`)).rejects.toMatchObject({
      code: "core.masternode.registration",
    });
  });

  it("returns a hash the synchronized index does not hold as found nothing", async () => {
    const fixture = new Fixture();
    const snapshot = await query(fixture, `txid:${"cd".repeat(32)}`);
    expect(snapshot).toMatchObject({ transaction: null, masternode: null, requests: 3 });
  });

  it("reads a coinbase's payload and leaves its fee unknown", async () => {
    const snapshot = await query(new Fixture(), `txid:${Fixture.coinbase}`);
    expect(snapshot.transaction).toMatchObject({
      type: "COINBASE",
      feeDuffs: null,
      inputTotalDuffs: null,
      outputTotalDuffs: 164_388_041n,
    });
    expect(snapshot.transaction?.outputs[1]).toMatchObject({
      address: null,
      scriptType: "nulldata",
      valueDuffs: 46_231_323n,
    });
    expect(special(snapshot)).toMatchObject({
      coinbase_height: "2,588,302",
      credit_pool_balance: 9_661_436_910_092n,
    });
  });

  it("reads an asset lock's credit outputs and its exact fee", async () => {
    const snapshot = await query(new Fixture(), `txid:${Fixture.assetLock}`);
    expect(snapshot.transaction?.feeDuffs).toBe(377n);
    expect(special(snapshot)).toEqual({
      credit_output_1: 21_809_999_532n,
      credit_output_1_key_hash: "743b27ede389d7bcf5e809765438db5d7cf87d24",
    });
  });

  it("reads an asset unlock without inputs and a ProUpServTx's masternode", async () => {
    const fixture = new Fixture();
    const unlock = await query(fixture, `txid:${Fixture.assetUnlock}`);
    expect(unlock.transaction).toMatchObject({ inputs: [], feeDuffs: null });
    expect(special(unlock)).toMatchObject({ withdrawal_fee: 190n });
    const update = await query(fixture, `txid:${Fixture.proUpServTx}`);
    expect(update.masternode).toBeNull();
    expect(update.transaction?.proTxHash).toBe(
      "15a8f2d2bd20f634eb9ef19f8fc9533116dbddbbd7064e02eecfd4aa4ef29378",
    );
    expect(special(update)).toEqual({ service: "153.68.81.218:9999" });
  });

  it("refuses an index that is not synchronized before sending the hash", async () => {
    const fixture = new Fixture();
    fixture.status = "syncing";
    await expect(query(fixture, `txid:${Fixture.coinbase}`)).rejects.toThrow("not synchronized");
    expect(fixture.urls.map((url) => new URL(url).pathname)).toEqual(["/status"]);
  });

  it("passes a provider error on instead of reporting nothing found", async () => {
    const fixture = new Fixture();
    const failing: FetchLike = async (input) =>
      input.includes("/transaction/") ? new Response("", { status: 503 }) : fixture.fetch(input);
    await expect(query(fixture, `txid:${Fixture.coinbase}`, 3, failing)).rejects.toMatchObject({
      status: 503,
    });
  });

  it.each([
    [
      "an answer for another hash",
      (tx: RecordedTransaction): void => void (tx.hash = "cd".repeat(32)),
      "core.transaction.hash",
    ],
    [
      "a fractional output value",
      (tx: RecordedTransaction): void => void (tx.vOut![0]!.value = "1.5"),
      "core.transaction.amount",
    ],
    [
      "an input address of the other network",
      (tx: RecordedTransaction): void =>
        void (tx.vIn[0]!.address = "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt"),
      "core.transaction.shape",
    ],
    [
      "a date with text around it",
      (tx: RecordedTransaction): void => void (tx.timestamp = "2020-07-03 (verified)"),
      "core.transaction.shape",
    ],
    [
      "a collateral outpoint that is no hash",
      (tx: RecordedTransaction): void => void (tx.extraPayload.collateralOutpoint.txId = "x"),
      "core.transaction.payload",
    ],
    [
      "a service port out of range",
      (tx: RecordedTransaction): void => void (tx.extraPayload.port = 70_000),
      "core.transaction.payload",
    ],
    [
      "outputs that are no list",
      (tx: RecordedTransaction): void => void (tx.vOut = null),
      "core.transaction.shape",
    ],
  ] as const)("refuses a transaction with %s", async (_name, change, code) => {
    const fixture = new Fixture();
    // The fixture holds the recorded ProRegTx, which has this shape.
    change(fixture.transactions.get(Fixture.proTxHash) as unknown as RecordedTransaction);
    await expect(query(fixture, `txid:${Fixture.proTxHash}`)).rejects.toMatchObject({ code });
  });

  it("reads a quorum commitment, which has neither inputs nor outputs", async () => {
    const snapshot = await query(new Fixture(), `txid:${Fixture.quorumCommitment}`);
    expect(snapshot.transaction).toMatchObject({
      type: "QUORUM_COMMITMENT",
      inputs: [],
      outputs: [],
      outputTotalDuffs: 0n,
      feeDuffs: null,
    });
  });

  it.each([
    ["inputs", "vIn"],
    ["outputs", "vOut"],
  ])("refuses a classic transaction whose %s are missing", async (_name, field) => {
    const fixture = new Fixture();
    const transaction = fixture.transactions.get(Fixture.proTxHash)!;
    Object.assign(transaction, { type: "CLASSIC", extraPayload: null, [field]: null });
    await expect(query(fixture, `txid:${Fixture.proTxHash}`)).rejects.toMatchObject({
      code: "core.transaction.shape",
    });
  });

  it("refuses a transaction that pays more than its inputs hold", async () => {
    const fixture = new Fixture();
    // The recorded ProRegTx spends 9,521 duffs; an output of 9,600 would create value.
    (
      fixture.transactions.get(Fixture.proTxHash) as unknown as RecordedTransaction
    ).vOut![0]!.value = 9_600;
    await expect(query(fixture, `txid:${Fixture.proTxHash}`)).rejects.toMatchObject({
      code: "core.transaction.amount",
    });
  });

  it("leaves the fee and input total unknown when an input amount is not reported", async () => {
    const fixture = new Fixture();
    (fixture.transactions.get(Fixture.proTxHash) as unknown as RecordedTransaction).vIn[0]!.amount =
      null;
    const snapshot = await query(fixture, `txid:${Fixture.proTxHash}`);
    expect(snapshot.transaction).toMatchObject({ inputTotalDuffs: null, feeDuffs: null });
  });

  it("refuses two outputs with the same number", async () => {
    const fixture = new Fixture();
    const coinbase = fixture.transactions.get(Fixture.coinbase) as unknown as RecordedTransaction;
    coinbase.vOut![1]!.number = 0;
    await expect(query(fixture, `txid:${Fixture.coinbase}`)).rejects.toMatchObject({
      code: "core.transaction.shape",
    });
  });

  // AUD-048-FUN003: DashScan names a payee as `address`, in the list `addresses` or in both.
  it.each([
    ["the one address", { address: PAYEE, addresses: undefined }, PAYEE, []],
    ["a list of one", { address: undefined, addresses: [PAYEE] }, PAYEE, []],
    ["both, agreeing", { address: PAYEE, addresses: [PAYEE] }, PAYEE, []],
    ["a list that repeats it", { address: PAYEE, addresses: [PAYEE, PAYEE] }, PAYEE, []],
    [
      "a list of several",
      { address: undefined, addresses: [PAYEE, OTHER_PAYEE] },
      null,
      [PAYEE, OTHER_PAYEE],
    ],
    [
      "one of a list of several",
      { address: OTHER_PAYEE, addresses: [PAYEE, OTHER_PAYEE] },
      null,
      [PAYEE, OTHER_PAYEE],
    ],
    ["none", { address: undefined, addresses: [] }, null, []],
  ])("reads an output that names %s", async (_name, payee, address, sharedAddresses) => {
    const fixture = new Fixture();
    const coinbase = fixture.transactions.get(Fixture.coinbase) as unknown as RecordedTransaction;
    Object.assign(coinbase.vOut![0]!, payee);
    const snapshot = await query(fixture, `txid:${Fixture.coinbase}`);
    expect(snapshot.transaction?.outputs[0]).toMatchObject({ address, sharedAddresses });
  });

  it.each([
    ["an address outside its own list", { address: PAYEE, addresses: [OTHER_PAYEE] }],
    ["an empty address in its list", { address: undefined, addresses: [""] }],
    ["a list that is none", { address: undefined, addresses: PAYEE }],
  ])("refuses an output with %s", async (_name, payee) => {
    const fixture = new Fixture();
    const coinbase = fixture.transactions.get(Fixture.coinbase) as unknown as RecordedTransaction;
    Object.assign(coinbase.vOut![0]!, payee);
    await expect(query(fixture, `txid:${Fixture.coinbase}`)).rejects.toMatchObject({
      code: "core.transaction.shape",
    });
  });

  it("counts a payout named only in an output's list, and none of an output shared by several", async () => {
    const fixture = new Fixture();
    const [listed, shared] = fixture.activityRows as unknown as RecordedTransaction[];
    for (const row of [listed!, shared!])
      for (const output of row.vOut!)
        if (output.address === Fixture.payoutAddress)
          Object.assign(output, {
            address: undefined,
            addresses: [Fixture.payoutAddress, ...(row === shared ? [OTHER_PAYEE] : [])],
          });
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`);
    expect(
      snapshot.masternode?.activity.map((row) => [row.payoutReceivedDuffs, row.payoutNetDuffs]),
    ).toEqual([
      [70_994_324n, 70_994_324n],
      [null, null],
      [70_919_331n, 70_919_331n],
    ]);
  });

  it("encodes a P2SH payout script as a P2SH address", async () => {
    const fixture = new Fixture();
    const registration = fixture.transactions.get(Fixture.proTxHash) as unknown as {
      extraPayload: Record<string, unknown>;
    };
    // Output 0 of transaction 5f64867a… pays this script; DashScan names its address 7cEazd….
    registration.extraPayload.scriptPayout =
      "OP_HASH160 OP_PUSHBYTES_20 6bc9f5848dca4b57a37606af9600764bd96ba86b OP_EQUAL";
    const snapshot = await query(fixture, `txid:${Fixture.proTxHash}`);
    expect(special(snapshot).payout_address).toBe("7cEazdDDHzD5ZcpQtwWwBu3nQMkAC81kEK");
  });

  it("fails on JSON null with 200 instead of reporting nothing found (AUD-035-FUN003)", async () => {
    const fixture = new Fixture();
    const nullAnswer: FetchLike = async (input) =>
      input.includes("/transaction/") ? Response.json(null) : fixture.fetch(input);
    await expect(query(fixture, `txid:${Fixture.coinbase}`, 3, nullAnswer)).rejects.toThrow();
  });

  it("tells DashScan's own not-found answer from a 404 of another kind", async () => {
    const fixture = new Fixture();
    const renamedRoute: FetchLike = async (input) =>
      input.includes("/transaction/")
        ? new Response(JSON.stringify({ message: "Route GET:/transaction not found" }), {
            status: 404,
          })
        : fixture.fetch(input);
    await expect(query(fixture, `txid:${"cd".repeat(32)}`, 3, renamedRoute)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("keeps a looked-up transaction when its masternode cannot be read, and fails a protx: lookup", async () => {
    const fixture = new Fixture();
    const failingSearch: FetchLike = async (input) =>
      input.includes("/search") ? new Response("", { status: 502 }) : fixture.fetch(input);
    const snapshot = await query(fixture, `txid:${Fixture.proTxHash}`, 3, failingSearch);
    expect(snapshot.transaction?.type).toBe("PROVIDER_REGISTRATION");
    expect(snapshot).toMatchObject({ masternode: null });
    expect(snapshot.masternodeError).toContain("HTTP 502");
    await expect(
      query(fixture, `protx:${Fixture.proTxHash}`, 3, failingSearch),
    ).rejects.toMatchObject({ status: 502 });
  });

  it("stops a cancelled lookup during the masternode's pages instead of keeping the transaction", async () => {
    const fixture = new Fixture();
    const controller = new AbortController();
    const cancelling: FetchLike = async (input) => {
      if (input.includes("/masternode/")) {
        controller.abort();
        throw new DOMException("The lookup was cancelled.", "AbortError");
      }
      return fixture.fetch(input);
    };
    await expect(
      queryCoreTransaction(
        `txid:${Fixture.proTxHash}`,
        "mainnet",
        3,
        controller.signal,
        cancelling,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("reads the net effect on the payout address of a transaction that spends from it", async () => {
    const fixture = new Fixture();
    const row = fixture.activityRows[0] as unknown as RecordedTransaction;
    // A synthetic spend of 200,000,000 duffs from the payout address, more than the recorded
    // outputs pay in all, so that the row stays a valid transaction.
    row.vIn = [
      {
        prevTxHash: "33".repeat(32),
        vOutIndex: 0,
        address: Fixture.payoutAddress,
        amount: "200000000",
      },
    ];
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`);
    expect(snapshot.masternode?.activity[0]).toMatchObject({
      payoutReceivedDuffs: 70_994_324n,
      payoutNetDuffs: 70_994_324n - 200_000_000n,
    });
  });

  it("reads an empty activity list, whose total DashScan gives as -1, as none", async () => {
    const fixture = new Fixture();
    fixture.activityRows.splice(0);
    fixture.activityTotal = -1;
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`);
    expect(snapshot.masternode).toMatchObject({ activity: [], activityTotal: 0 });
  });

  it("refuses more activity rows than the reported total", async () => {
    const fixture = new Fixture();
    fixture.activityTotal = 2;
    await expect(query(fixture, `protx:${Fixture.proTxHash}`)).rejects.toMatchObject({
      code: "core.masternode.pagination",
    });
  });

  it("writes an IPv4-mapped IPv6 service in brackets and refuses dotted text that is no address", async () => {
    const fixture = new Fixture();
    const registration = fixture.transactions.get(Fixture.proTxHash) as unknown as {
      extraPayload: Record<string, unknown>;
    };
    registration.extraPayload.ipAddress = "::ffff:198.13.46.221";
    Object.assign(fixture.search.masternode as object, { address: "[::ffff:8.219.108.248]:9999" });
    const snapshot = await query(fixture, `txid:${Fixture.proTxHash}`);
    expect(special(snapshot).service).toBe("[::ffff:198.13.46.221]:9999");
    expect(snapshot.masternode?.state?.serviceAddress).toBe("[::ffff:8.219.108.248]:9999");
    registration.extraPayload.ipAddress = "1.2.3";
    await expect(query(fixture, `txid:${Fixture.proTxHash}`)).rejects.toMatchObject({
      code: "core.transaction.payload",
    });
  });

  it("keeps a registration whose masternode the current list does not hold", async () => {
    const fixture = new Fixture();
    fixture.search.masternode = null;
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`);
    expect(snapshot.masternode).toEqual({
      state: null,
      activity: [],
      activityTotal: 0,
      historyLimit: 3,
      requests: 1,
    });
    expect(snapshot.requests).toBe(4);
  });

  it("reads a masternode never paid as having no payment", async () => {
    const fixture = new Fixture();
    Object.assign(fixture.search.masternode as object, {
      lastPaidBlock: 0,
      lastPaidTime: "1970-01-01T00:00:00.000Z",
    });
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`);
    expect(snapshot.masternode?.state).toMatchObject({ lastPaidBlock: null, lastPaidTimeMs: null });
  });

  it.each([
    ["for another hash", { proTxHash: "cd".repeat(32) }, "core.masternode.hash"],
    [
      "with a payout text that is no address",
      { payee: "Xpayee | verified" },
      "core.masternode.shape",
    ],
    ["with a malformed service address", { address: "host:9999" }, "core.masternode.shape"],
  ])("refuses a masternode entry %s", async (_name, change, code) => {
    const fixture = new Fixture();
    Object.assign(fixture.search.masternode as object, change);
    await expect(query(fixture, `protx:${Fixture.proTxHash}`)).rejects.toMatchObject({ code });
  });

  /** `count` copies of a recorded coinbase row, each with its own hash. */
  function rows(fixture: Fixture, count: number): void {
    const row = fixture.activityRows[0]!;
    fixture.activityRows.splice(
      0,
      fixture.activityRows.length,
      ...Array.from({ length: count }, (_, at) => ({
        ...row,
        hash: at.toString(16).padStart(64, "0"),
      })),
    );
    fixture.activityTotal = count;
  }

  it("pages the masternode's activity up to the history limit and says how much it holds", async () => {
    const fixture = new Fixture();
    rows(fixture, 150);
    const snapshot = await query(fixture, `protx:${Fixture.proTxHash}`, 120);
    expect(snapshot.masternode).toMatchObject({
      activityTotal: 150,
      historyLimit: 120,
      requests: 3,
    });
    expect(snapshot.masternode?.activity).toHaveLength(120);
    expect(fixture.urls.filter((url) => url.includes("/masternode/"))).toHaveLength(2);
  });

  // AUD-048-FUN008: the rows past the history limit count against the total too.
  it.each([
    ["more rows than the total, the limit reached", 150, 120, 120],
    ["more rows than the total, the limit not reached", 150, 120, 200],
    ["a short last page past the limit", 150, 160, 120],
  ])("refuses masternode activity with %s", async (_name, held, total, limit) => {
    const fixture = new Fixture();
    rows(fixture, held);
    fixture.activityTotal = total;
    await expect(query(fixture, `protx:${Fixture.proTxHash}`, limit)).rejects.toMatchObject({
      code: "core.masternode.pagination",
    });
  });

  it.each([
    [
      "a total that changes between pages",
      (fixture: Fixture) => {
        const read = fixture.fetch;
        return (async (input) => {
          if (input.includes("page=2")) fixture.activityTotal = 151;
          return read(input);
        }) satisfies FetchLike;
      },
    ],
    [
      "a page shorter than the total requires",
      (fixture: Fixture) => {
        fixture.activityTotal = 400;
        return fixture.fetch;
      },
    ],
    [
      "a repeated transaction",
      (fixture: Fixture) => {
        fixture.activityRows[100] = fixture.activityRows[0]!;
        return fixture.fetch;
      },
    ],
  ] as const)("refuses masternode activity with %s", async (_name, prepare) => {
    const fixture = new Fixture();
    rows(fixture, 150);
    const fetcher = prepare(fixture);
    await expect(query(fixture, `protx:${Fixture.proTxHash}`, 200, fetcher)).rejects.toMatchObject({
      code: "core.masternode.pagination",
    });
  });

  it.each([0, 1_001, 1.5])("refuses a history limit of %s", async (limit) => {
    await expect(query(new Fixture(), `txid:${Fixture.coinbase}`, limit)).rejects.toThrow(
      "history limit",
    );
  });
});
