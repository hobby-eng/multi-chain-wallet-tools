// The Blockfrost reader's reads on the fixtures of tests/fixtures/blockfrost/, which have the shape
// of the vendored OpenAPI excerpt (blockfrost-fixtures.test.ts): stake accounts, the lists under a
// stake key and addresses. The answers it refuses and those at its limits are in
// blockfrost-answers.test.ts, its pages in blockfrost-lists.test.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADDRESS,
  STAKE,
  UNIT,
  changed,
  fixture,
  key,
  paths,
  reader,
  serve,
} from "../../../test/support/blockfrost-fixture.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Blockfrost's stake account reads", () => {
  it("reads the latest block's height", async () => {
    const { sent } = serve();
    expect(await reader().tip(key)).toBe("15243593");
    expect(paths(sent)).toEqual(["/blocks/latest"]);
  });

  it("reads a registered, an unregistered and an unseen stake account, in their order", async () => {
    const { sent } = serve();
    const accounts = await reader().stakeAccounts([STAKE.ledger, STAKE.icarus, STAKE.unseen], key);
    expect(paths(sent)).toEqual(
      [STAKE.ledger, STAKE.icarus, STAKE.unseen].map((s) => `/accounts/${s}`),
    );
    expect(accounts).toEqual([
      {
        stakeAddress: STAKE.ledger,
        seen: true,
        registered: true,
        controlled: "1004500083",
        withdrawable: "500083",
        pool: "pool1pu5jlj4q9w9jlxeu370a3c9myx47md5j5m2str0naunn2q3lkdy",
        drep: "drep15cfxz9exyn5rx0807zvxfrvslrjqfchrd4d47kv9e0f46uedqtc",
      },
      {
        stakeAddress: STAKE.icarus,
        seen: true,
        registered: false,
        controlled: "0",
        withdrawable: "0",
        pool: null,
        drep: null,
      },
      {
        stakeAddress: STAKE.unseen,
        seen: false,
        registered: false,
        controlled: "0",
        withdrawable: "0",
        pool: null,
        drep: null,
      },
    ]);
  });

  it("reads a DRep id of CIP-129 and the predefined DReps", async () => {
    for (const drep of [
      // CIP-129's form (header 0x22, a key's DRep) of CIP-19's test stake key hash.
      "drep1ygehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gr3fr2p",
      "drep_always_abstain",
      "drep_always_no_confidence",
    ]) {
      serve({
        [`/accounts/${STAKE.ledger}`]: {
          body: changed("account-registered.json", { drep_id: drep }),
        },
      });
      expect((await reader().stakeAccounts([STAKE.ledger], key))[0]?.drep).toBe(drep);
    }
  });

  it("asks nothing more of a stake account the chain never saw", async () => {
    const { sent } = serve();
    const summary = await reader().stakeAccountSummary(STAKE.unseen, key);
    expect(sent).toHaveLength(1);
    expect(summary).toMatchObject({
      account: { seen: false },
      totals: null,
      addresses: [],
      assets: [],
    });
  });
});

describe("Blockfrost's lists under a stake key", () => {
  it("refuses an unspent output at an address that the stake key's complete list leaves out, read again after the cache's age", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    const listed = (fixture("account-addresses.json") as { address: string }[]).filter(
      ({ address }) => address !== ADDRESS.pointer,
    );
    const { sent } = serve({ [`/accounts/${STAKE.ledger}/addresses`]: { body: listed } });
    const refused = expect(reader().stakeAccountDetail(STAKE.ledger, key)).rejects.toThrow(
      /an unspent output at an address the stake key does not list/u,
    );
    await vi.advanceTimersByTimeAsync(25_000);
    await refused;
    const addressReads = sent.filter(({ url }) => url.includes("/addresses?"));
    expect(addressReads).toHaveLength(2);
    expect((addressReads[1]?.at ?? 0) - (addressReads[0]?.at ?? 0)).toBeGreaterThanOrEqual(20_000);
  });

  it("takes an address list that names every output once Demeter's cache has caught up", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    const all = fixture("account-addresses.json") as { address: string }[];
    // The first answer comes from a cache older than the outputs and lacks the pointer address.
    let served = 0;
    const reply = serve({
      [`/accounts/${STAKE.ledger}/addresses`]: {
        get body() {
          served += 1;
          return served === 1 ? all.filter(({ address }) => address !== ADDRESS.pointer) : all;
        },
      },
    });
    const detail = reader().stakeAccountDetail(STAKE.ledger, key);
    await vi.advanceTimersByTimeAsync(25_000);
    expect((await detail).addresses).toContain(ADDRESS.pointer);
    expect(reply.sent.filter(({ url }) => url.includes("/addresses?"))).toHaveLength(2);
  });

  it("lists every address and UTxO under a stake key: its own, a script's, another key's, a pointer's", async () => {
    const { sent } = serve();
    const detail = await reader().stakeAccountDetail(STAKE.ledger, key);
    // The latest block comes before the UTxOs, whose entries can leave the list while it is read
    // (blockfrost-lists.test.ts); one page needs no second block. The addresses come after the
    // UTxOs, so a complete list names every address an output was read at.
    expect(paths(sent)).toEqual([
      "/blocks/latest",
      `/accounts/${STAKE.ledger}/utxos?count=100&page=1`,
      `/accounts/${STAKE.ledger}/addresses?count=100&page=1`,
    ]);
    expect(detail.addresses).toEqual([
      ADDRESS.ledgerReceive,
      ADDRESS.ledgerChange,
      ADDRESS.ledgerFifth,
      ADDRESS.ledgerScript,
      ADDRESS.ledgerOtherKey,
      ADDRESS.pointer,
    ]);
    expect([detail.stakeAddress, detail.addressesComplete, detail.utxosComplete]).toEqual([
      STAKE.ledger,
      true,
      true,
    ]);
    expect(
      detail.utxos.map(({ address, outputIndex, lovelace }) => [address, outputIndex, lovelace]),
    ).toEqual([
      [ADDRESS.ledgerReceive, 0, "1500000"],
      [ADDRESS.ledgerChange, 1, "998000000"],
      [ADDRESS.ledgerScript, 0, "2000000"],
      [ADDRESS.ledgerOtherKey, 3, "1000000"],
      [ADDRESS.pointer, 4, "1000000"],
    ]);
    expect(detail.utxos[0]).toEqual({
      address: ADDRESS.ledgerReceive,
      txHash: "39a7a284c2a0948189dc45dec670211cd4d72f7b66c5726c08d9b3df11e44d58",
      outputIndex: 0,
      lovelace: "1500000",
      assets: [
        { unit: UNIT.a, quantity: "12" },
        { unit: UNIT.b, quantity: "1" },
      ],
    });
  });

  it("reads a stake account's lifetime totals, its addresses and its native assets", async () => {
    const { sent } = serve();
    const summary = await reader().stakeAccountSummary(STAKE.ledger, key);
    expect(paths(sent)).toEqual([
      `/accounts/${STAKE.ledger}`,
      `/accounts/${STAKE.ledger}/addresses/total`,
      `/accounts/${STAKE.ledger}/addresses?count=100&page=1`,
      "/blocks/latest",
      `/accounts/${STAKE.ledger}/addresses/assets?count=100&page=1`,
    ]);
    expect(summary.account.registered).toBe(true);
    expect(summary.totals).toEqual({
      received: { lovelace: "1250000000", assets: [{ unit: UNIT.a, quantity: "17" }] },
      sent: { lovelace: "246500000", assets: [] },
      transactions: 12,
    });
    expect([summary.addresses.length, summary.addressesComplete, summary.assetsComplete]).toEqual([
      6,
      true,
      true,
    ]);
    expect(summary.assets).toEqual([
      { unit: UNIT.a, quantity: "17" },
      { unit: UNIT.b, quantity: "1" },
    ]);
  });
});

describe("Blockfrost's address reads", () => {
  it("reads an address's balance, its stake address and its lifetime totals", async () => {
    const { sent } = serve();
    expect(await reader().addressSummary(ADDRESS.ledgerReceive, key)).toEqual({
      address: ADDRESS.ledgerReceive,
      seen: true,
      balance: {
        lovelace: "1500000",
        assets: [
          { unit: UNIT.a, quantity: "12" },
          { unit: UNIT.b, quantity: "1" },
        ],
      },
      stakeAddress: STAKE.ledger,
      script: false,
      totals: {
        received: {
          lovelace: "4500000",
          assets: [
            { unit: UNIT.a, quantity: "12" },
            { unit: UNIT.b, quantity: "1" },
          ],
        },
        sent: { lovelace: "3000000", assets: [] },
        transactions: 3,
      },
    });
    expect(paths(sent)).toEqual([
      `/addresses/${ADDRESS.ledgerReceive}`,
      `/addresses/${ADDRESS.ledgerReceive}/total`,
    ]);
  });

  it("reads an address the chain never saw as holding nothing, and asks nothing more", async () => {
    const { sent } = serve();
    expect(await reader().addressSummary(ADDRESS.ledgerFifth, key)).toEqual({
      address: ADDRESS.ledgerFifth,
      seen: false,
      balance: { lovelace: "0", assets: [] },
      stakeAddress: STAKE.ledger,
      script: false,
      totals: null,
    });
    expect(sent).toHaveLength(1);
  });

  it("reads an enterprise address, which names no stake address, and a script's", async () => {
    for (const [address, script] of [
      [ADDRESS.enterprise, false],
      [ADDRESS.scriptEnterprise, true],
    ] as const) {
      const body = changed("address.json", { address, stake_address: null, script });
      const total = changed("address-total.json", { address });
      serve({
        [`/addresses/${address}`]: { body },
        [`/addresses/${address}/total`]: { body: total },
      });
      expect(await reader().addressSummary(address, key)).toMatchObject({
        seen: true,
        stakeAddress: null,
        script,
      });
    }
  });

  it("takes a pointer address's stake address from Blockfrost, which resolves the pointer", async () => {
    const address = ADDRESS.pointer;
    for (const stake of [STAKE.cip19, null]) {
      serve({
        [`/addresses/${address}`]: {
          body: changed("address.json", { address, stake_address: stake }),
        },
        [`/addresses/${address}/total`]: { body: changed("address-total.json", { address }) },
      });
      expect((await reader().addressSummary(address, key)).stakeAddress).toBe(stake);
    }
  });
});
