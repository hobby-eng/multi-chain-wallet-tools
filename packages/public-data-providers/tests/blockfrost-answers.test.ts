// The Blockfrost answers the reader refuses, admits and reads at its limits, each a fixture of
// tests/fixtures/blockfrost/ changed, as each case says; nothing refused is ever read as an empty
// account.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADDRESS,
  STAKE,
  UNIT,
  changed,
  errorReply,
  fixture,
  key,
  paths,
  reader,
  serve,
  type Reply,
} from "../../../test/support/blockfrost-fixture.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The fixture UTxO page with its entry `at` changed by `change`. */
function utxosWith(at: number, change: Record<string, unknown>): unknown[] {
  const page = fixture("account-utxos.json") as Record<string, unknown>[];
  page[at] = { ...page[at], ...change };
  return page;
}

// The paths whose answers the refusals below change.
const ACCOUNT = `/accounts/${STAKE.ledger}`;
const UTXOS = `${ACCOUNT}/utxos`;
const ADDRESS_PATH = `/addresses/${ADDRESS.ledgerReceive}`;
const accountWith = (change: Record<string, unknown>) => ({
  [ACCOUNT]: { body: changed("account-registered.json", change) },
});
const utxoWith = (change: Record<string, unknown>, at = 0) => ({
  [UTXOS]: { body: utxosWith(at, change) },
});
const addressWith = (change: Record<string, unknown>) => ({
  [ADDRESS_PATH]: { body: changed("address.json", change) },
});
/** The largest quantity of one asset in one output: the ledger's Word64. */
const MAX_WORD64 = (1n << 64n) - 1n;
/** Cardano's supply of 45 billion ADA, in lovelace: the most any amount of lovelace can be. */
const SUPPLY = "45000000000000000";
/** One lovelace more than Cardano's supply. */
const ABOVE_SUPPLY = "45000000000000001";
/** The fixtures' first policy id: a unit of it alone has an empty asset name. */
const POLICY = UNIT.a.slice(0, 56);
/** A unit of that policy whose asset name is 32 bytes, the ledger's longest. */
const LONGEST_NAME_UNIT = `${POLICY}${"61".repeat(32)}`;
/** A unit of that policy whose asset name is 33 bytes, one more than the ledger's. */
const LONG_NAME_UNIT = `${POLICY}${"61".repeat(33)}`;

/**
 * Totals that sum nothing, naming `name` in `field`: what Blockfrost gives for a stake account the
 * chain has seen that no output names, whose name it takes from those outputs
 * (blockfrost-backend-ryo @24816390, accounts_stake_address_addresses_total.sql).
 */
const emptyTotals = (field: "address" | "stake_address", name: string | null) => ({
  [field]: name,
  received_sum: [{ unit: "lovelace", quantity: "0" }],
  sent_sum: [{ unit: "lovelace", quantity: "0" }],
  tx_count: 0,
});

/** The read each refused answer reaches. */
type RefusedRead = "account" | "detail" | "address" | "pointer" | "summary" | "tip";

/** Answers the reader refuses as cardano.response: each a fixture changed, and the read it fails. */
const REFUSED_ANSWERS: readonly (readonly [
  string,
  Readonly<Record<string, Reply>>,
  RefusedRead,
])[] = [
  [
    "an account without its controlled amount",
    accountWith({ controlled_amount: undefined }),
    "account",
  ],
  ["a controlled amount given as a number", accountWith({ controlled_amount: 5 }), "account"],
  ["an account of another stake address", accountWith({ stake_address: STAKE.icarus }), "account"],
  [
    "a controlled amount above Cardano's supply",
    accountWith({ controlled_amount: ABOVE_SUPPLY }),
    "account",
  ],
  [
    "a withdrawable amount above Cardano's supply",
    accountWith({ withdrawable_amount: ABOVE_SUPPLY }),
    "account",
  ],
  ["a registration that is no boolean", accountWith({ registered: "true" }), "account"],
  ["a malformed pool id", accountWith({ pool_id: "pool1<b>" }), "account"],
  [
    "a pool id one character short",
    accountWith({ pool_id: "pool1pu5jlj4q9w9jlxeu370a3c9myx47md5j5m2str0naunn2q3lkd" }),
    "account",
  ],
  // The fixture's pool id with its last character changed: its form holds, its checksum fails.
  [
    "a pool id whose bech32 checksum fails",
    accountWith({ pool_id: "pool1pu5jlj4q9w9jlxeu370a3c9myx47md5j5m2str0naunn2q3lkdq" }),
    "account",
  ],
  ["a malformed DRep id", accountWith({ drep_id: "drep1" }), "account"],
  // Between the 51 characters of CIP-105's ids and the 53 of CIP-129's.
  [
    "a DRep id of 52 characters",
    accountWith({ drep_id: "drep15cfxz9exyn5rx0807zvxfrvslrjqfchrd4d47kv9e0f46uedqtcq" }),
    "account",
  ],
  // The fixture's DRep id and the CIP-129 id below, each with its last character changed.
  [
    "a DRep id of CIP-105 whose bech32 checksum fails",
    accountWith({ drep_id: "drep15cfxz9exyn5rx0807zvxfrvslrjqfchrd4d47kv9e0f46uedqtq" }),
    "account",
  ],
  [
    "a DRep id of CIP-129 whose bech32 checksum fails",
    accountWith({ drep_id: "drep1ygehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gr3fr2q" }),
    "account",
  ],
  [
    "a UTxO at a base address of another stake key",
    utxoWith({ address: ADDRESS.cip19Base }),
    "detail",
  ],
  ["a UTxO at an enterprise address", utxoWith({ address: ADDRESS.enterprise }), "detail"],
  [
    "a UTxO at an address in upper case",
    utxoWith({ address: ADDRESS.ledgerReceive.toUpperCase() }),
    "detail",
  ],
  [
    "the same UTxO twice",
    utxoWith(
      {
        tx_hash: "39a7a284c2a0948189dc45dec670211cd4d72f7b66c5726c08d9b3df11e44d58",
        output_index: 0,
      },
      1,
    ),
    "detail",
  ],
  [
    "a transaction hash in upper case",
    utxoWith({ tx_hash: "39A7A284C2A0948189DC45DEC670211CD4D72F7B66C5726C08D9B3DF11E44D58" }),
    "detail",
  ],
  ["a negative output index", utxoWith({ output_index: -1 }), "detail"],
  [
    "a malformed asset unit",
    utxoWith({
      amount: [
        { unit: "lovelace", quantity: "1" },
        { unit: UNIT.a.slice(1), quantity: "1" },
      ],
    }),
    "detail",
  ],
  [
    "an asset unit in upper case",
    utxoWith({
      amount: [
        { unit: "lovelace", quantity: "1" },
        { unit: UNIT.a.toUpperCase(), quantity: "1" },
      ],
    }),
    "detail",
  ],
  [
    "an asset name longer than 32 bytes",
    utxoWith({
      amount: [
        { unit: "lovelace", quantity: "1" },
        { unit: LONG_NAME_UNIT, quantity: "1" },
      ],
    }),
    "detail",
  ],
  [
    "the same asset twice in one output",
    utxoWith({
      amount: [
        { unit: "lovelace", quantity: "1" },
        { unit: UNIT.a, quantity: "1" },
        { unit: UNIT.a, quantity: "2" },
      ],
    }),
    "detail",
  ],
  [
    "an asset quantity above 2^64 - 1 in one output",
    utxoWith({
      amount: [
        { unit: "lovelace", quantity: "1" },
        { unit: UNIT.a, quantity: (MAX_WORD64 + 1n).toString() },
      ],
    }),
    "detail",
  ],
  ["an output without lovelace", utxoWith({ amount: [{ unit: UNIT.a, quantity: "1" }] }), "detail"],
  [
    "an output with lovelace twice",
    utxoWith({
      amount: [
        { unit: "lovelace", quantity: "1" },
        { unit: "lovelace", quantity: "1" },
      ],
    }),
    "detail",
  ],
  [
    "an output above Cardano's supply",
    utxoWith({ amount: [{ unit: "lovelace", quantity: ABOVE_SUPPLY }] }),
    "detail",
  ],
  [
    "an address listed under another stake key",
    { [`${ACCOUNT}/addresses`]: { body: [{ address: ADDRESS.cip19Base }] } },
    "detail",
  ],
  [
    "an address list that is no list",
    { [`${ACCOUNT}/addresses`]: { body: { address: ADDRESS.ledgerReceive } } },
    "detail",
  ],
  [
    "an address balance of another address",
    addressWith({ address: ADDRESS.ledgerChange }),
    "address",
  ],
  [
    "an address with another stake address",
    addressWith({ stake_address: STAKE.icarus }),
    "address",
  ],
  ["a key's address marked as a script's", addressWith({ script: true }), "address"],
  ["a Shelley address marked as Byron", addressWith({ type: "byron" }), "address"],
  [
    "an address balance above Cardano's supply",
    addressWith({ amount: [{ unit: "lovelace", quantity: ABOVE_SUPPLY }] }),
    "address",
  ],
  [
    "a pointer address's stake address that is no stake address",
    {
      [`/addresses/${ADDRESS.pointer}`]: {
        body: changed("address.json", {
          address: ADDRESS.pointer,
          stake_address: ADDRESS.ledgerReceive,
        }),
      },
    },
    "pointer",
  ],
  [
    "totals of another address",
    {
      [`${ADDRESS_PATH}/total`]: {
        body: changed("address-total.json", { address: ADDRESS.ledgerChange }),
      },
    },
    "address",
  ],
  // Only a stake account's totals may come without a name, and then only empty.
  [
    "empty totals of an address without its name",
    { [`${ADDRESS_PATH}/total`]: { body: emptyTotals("address", "") } },
    "address",
  ],
  [
    "totals of a stake account without its name that sum something",
    {
      [`${ACCOUNT}/addresses/total`]: {
        body: changed("account-addresses-total.json", { stake_address: "" }),
      },
    },
    "summary",
  ],
  // The documented name is a string, never null; Blockfrost's backend writes a missing one as "".
  [
    "empty totals of a stake account named null",
    { [`${ACCOUNT}/addresses/total`]: { body: emptyTotals("stake_address", null) } },
    "summary",
  ],
  // What was sent is the part of the received outputs that was spent, so it never exceeds them.
  [
    "totals that sent more lovelace than they received",
    {
      [`${ADDRESS_PATH}/total`]: {
        body: changed("address-total.json", {
          sent_sum: [{ unit: "lovelace", quantity: "4500001" }],
        }),
      },
    },
    "address",
  ],
  [
    "totals that sent more of an asset than they received",
    {
      [`${ADDRESS_PATH}/total`]: {
        body: changed("address-total.json", {
          sent_sum: [
            { unit: "lovelace", quantity: "3000000" },
            { unit: UNIT.a, quantity: "13" },
          ],
        }),
      },
    },
    "address",
  ],
  [
    "totals that sent an asset they never received",
    {
      [`${ACCOUNT}/addresses/total`]: {
        body: changed("account-addresses-total.json", {
          sent_sum: [
            { unit: "lovelace", quantity: "246500000" },
            { unit: UNIT.b, quantity: "1" },
          ],
        }),
      },
    },
    "summary",
  ],
  [
    "an asset list under a stake key that lists lovelace",
    { [`${ACCOUNT}/addresses/assets`]: { body: [{ unit: "lovelace", quantity: "1" }] } },
    "summary",
  ],
  [
    "a negative transaction count",
    { [`${ADDRESS_PATH}/total`]: { body: changed("address-total.json", { tx_count: -1 }) } },
    "address",
  ],
  // AUD-042-FUN005: whatever totals received or sent, they did in some transaction.
  [
    "address totals that received and sent funds in no transaction",
    { [`${ADDRESS_PATH}/total`]: { body: changed("address-total.json", { tx_count: 0 }) } },
    "address",
  ],
  [
    "address totals that received only an asset in no transaction",
    {
      [`${ADDRESS_PATH}/total`]: {
        body: {
          ...emptyTotals("address", ADDRESS.ledgerReceive),
          received_sum: [
            { unit: "lovelace", quantity: "0" },
            { unit: UNIT.a, quantity: "12" },
          ],
        },
      },
    },
    "address",
  ],
  [
    "stake totals that received and sent funds in no transaction",
    {
      [`${ACCOUNT}/addresses/total`]: {
        body: changed("account-addresses-total.json", { tx_count: 0 }),
      },
    },
    "summary",
  ],
  [
    "a latest block without a height",
    { "/blocks/latest": { body: changed("blocks-latest.json", { height: null }) } },
    "tip",
  ],
  [
    "a latest block whose hash is in upper case",
    {
      "/blocks/latest": {
        body: changed("blocks-latest.json", {
          hash: "4EA1BA291E8EEF538635A53E59FDDBA7810D1679631CC3AED7C8E6C4091A516A",
        }),
      },
    },
    "tip",
  ],
  ["an answer that is not JSON", { "/blocks/latest": { body: "<html>ok</html>" } }, "tip"],
  [
    "a 404 that is not Blockfrost's documented answer",
    { [ACCOUNT]: { status: 404, body: "<html>Not Found</html>" } },
    "account",
  ],
  [
    "a 404 in JSON without Blockfrost's status code",
    { [ACCOUNT]: { status: 404, body: { error: "Not Found", message: "Not Found" } } },
    "account",
  ],
  [
    "a 404 in JSON without Blockfrost's message",
    { [ACCOUNT]: { status: 404, body: { status_code: 404, error: "Not Found" } } },
    "account",
  ],
  // AUD-036-FUN001: a proxy's or a renamed route's JSON 404 has the documented answer's shape.
  [
    "a 404 in Blockfrost's shape with another message, as a missing route answers",
    {
      [ACCOUNT]: {
        status: 404,
        body: { status_code: 404, error: "Not Found", message: "Route GET:/missing not found" },
      },
    },
    "account",
  ],
  [
    "a 404 in Blockfrost's shape with another error",
    {
      [ACCOUNT]: {
        status: 404,
        body: {
          status_code: 404,
          error: "Gone",
          message: "The requested component has not been found.",
        },
      },
    },
    "account",
  ],
  [
    "an address's 404 in Blockfrost's shape with another message",
    {
      [ADDRESS_PATH]: {
        status: 404,
        body: { status_code: 404, error: "Not Found", message: "Route GET:/missing not found" },
      },
    },
    "address",
  ],
];

describe("Blockfrost answers the reader refuses", () => {
  it.each(REFUSED_ANSWERS)("refuses %s", async (_name, changes, read) => {
    // A list with an entry twice is read again after the wait for Demeter's cache.
    vi.useFakeTimers({ now: 0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    serve(changes);
    const run = {
      account: () => reader().stakeAccounts([STAKE.ledger], key),
      detail: () => reader().stakeAccountDetail(STAKE.ledger, key),
      address: () => reader().addressSummary(ADDRESS.ledgerReceive, key),
      pointer: () => reader().addressSummary(ADDRESS.pointer, key),
      summary: () => reader().stakeAccountSummary(STAKE.ledger, key),
      tip: () => reader().tip(key),
    }[read];
    const settled = run().then(
      () => null,
      (cause: unknown) => cause,
    );
    await vi.advanceTimersByTimeAsync(60_000);
    const error: unknown = await settled;
    expect(error).toMatchObject({ name: "CardanoProviderError", code: "cardano.response" });
    // Named from a fixed description, with nothing of the answer: no address, id, hash, JSON or
    // markup.
    expect(String(error)).not.toMatch(/(?:stake|addr|pool|drep)1|[0-9a-f]{16}|[{}"<>]/u);
  });

  it("reads a 404 as 'never seen' only for an account or an address", async () => {
    for (const [path, read] of [
      ["/blocks/latest", () => reader().tip(key)],
      [UTXOS, () => reader().stakeAccountDetail(STAKE.ledger, key)],
      [`${ADDRESS_PATH}/total`, () => reader().addressSummary(ADDRESS.ledgerReceive, key)],
      [`${ACCOUNT}/addresses/total`, () => reader().stakeAccountSummary(STAKE.ledger, key)],
    ] as const) {
      serve({ [path]: errorReply(404) });
      await expect(read()).rejects.toMatchObject({
        code: "cardano.http",
        message: "Demeter answered HTTP 404, so this Cardano lookup failed.",
      });
    }
  });

  it.each([
    [
      "a stake address in upper case",
      () => reader().stakeAccounts([STAKE.ledger.toUpperCase()], key),
      "cardano.address",
    ],
    [
      "an address where a stake address belongs",
      () => reader().stakeAccountDetail(ADDRESS.ledgerReceive, key),
      "cardano.address",
    ],
    [
      "a stake address where an address belongs",
      () => reader().addressSummary(STAKE.ledger, key),
      "cardano.address",
    ],
    // CIP-19's test stake key's reward address on a test network (header 0xe0).
    [
      "a testnet stake address",
      () =>
        reader().stakeAccountSummary(
          "stake_test1uqehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gssrtvn",
          key,
        ),
      "cardano.address",
    ],
    [
      "a stake address with a space",
      () => reader().stakeAccounts([` ${STAKE.ledger}`], key),
      "cardano.address",
    ],
    [
      "an invalid stake address after a valid one",
      () => reader().stakeAccounts([STAKE.ledger, "stake1"], key),
      "cardano.address",
    ],
    ["no stake address", () => reader().stakeAccounts([], key), "cardano.batch"],
    [
      "eleven stake addresses",
      () =>
        reader().stakeAccounts(
          Array.from({ length: 11 }, () => STAKE.ledger),
          key,
        ),
      "cardano.batch",
    ],
  ])("refuses %s before any request", async (_name, read, code) => {
    const { sent } = serve();
    await expect(read()).rejects.toMatchObject({ code });
    expect(sent).toEqual([]);
  });
});

describe("Blockfrost answers the reader admits", () => {
  it('reads the empty totals of a seen stake account that no output names, named ""', async () => {
    serve({
      [`/accounts/${STAKE.icarus}/addresses/total`]: { body: emptyTotals("stake_address", "") },
      [`/accounts/${STAKE.icarus}/addresses`]: { body: [] },
      [`/accounts/${STAKE.icarus}/addresses/assets`]: { body: [] },
    });
    const summary = await reader().stakeAccountSummary(STAKE.icarus, key);
    expect([summary.account.seen, summary.totals]).toEqual([
      true,
      {
        received: { lovelace: "0", assets: [] },
        sent: { lovelace: "0", assets: [] },
        transactions: 0,
      },
    ]);
  });

  it("reads lifetime sums above Cardano's supply, which count lovelace each time it comes back", async () => {
    serve({
      [`${ADDRESS_PATH}/total`]: {
        body: changed("address-total.json", {
          received_sum: [{ unit: "lovelace", quantity: ABOVE_SUPPLY }],
          sent_sum: [{ unit: "lovelace", quantity: ABOVE_SUPPLY }],
        }),
      },
    });
    const { totals } = await reader().addressSummary(ADDRESS.ledgerReceive, key);
    expect([totals?.received.lovelace, totals?.sent.lovelace]).toEqual([
      ABOVE_SUPPLY,
      ABOVE_SUPPLY,
    ]);
  });

  it("reads an address's balance of an asset above 2^64 - 1, a sum over its outputs", async () => {
    const quantity = (MAX_WORD64 + 1n).toString();
    serve(
      addressWith({
        amount: [
          { unit: "lovelace", quantity: "1500000" },
          { unit: UNIT.a, quantity },
        ],
      }),
    );
    expect((await reader().addressSummary(ADDRESS.ledgerReceive, key)).balance.assets).toEqual([
      { unit: UNIT.a, quantity },
    ]);
  });
});

describe("Blockfrost answers at the reader's limits", () => {
  it("reads an account whose controlled and withdrawable amounts are each Cardano's whole supply", async () => {
    serve(accountWith({ controlled_amount: SUPPLY, withdrawable_amount: SUPPLY }));
    const [account] = await reader().stakeAccounts([STAKE.ledger], key);
    expect([account?.controlled, account?.withdrawable]).toEqual([SUPPLY, SUPPLY]);
  });

  it("reads an output of the whole supply that holds 2^64 - 1 of an asset, and asset names of 32 bytes and of none", async () => {
    const amount = [
      { unit: "lovelace", quantity: SUPPLY },
      { unit: LONGEST_NAME_UNIT, quantity: MAX_WORD64.toString() },
      { unit: POLICY, quantity: "1" },
    ];
    serve(utxoWith({ amount }));
    const [first] = (await reader().stakeAccountDetail(STAKE.ledger, key)).utxos;
    expect([first?.lovelace, first?.assets]).toEqual([
      SUPPLY,
      [
        { unit: LONGEST_NAME_UNIT, quantity: MAX_WORD64.toString() },
        { unit: POLICY, quantity: "1" },
      ],
    ]);
  });

  it("reads an address's balance of Cardano's whole supply", async () => {
    serve(addressWith({ amount: [{ unit: "lovelace", quantity: SUPPLY }] }));
    expect((await reader().addressSummary(ADDRESS.ledgerReceive, key)).balance).toEqual({
      lovelace: SUPPLY,
      assets: [],
    });
  });

  it("reads a batch of 10 stake addresses, the most it takes, with 10 requests", async () => {
    // The four stake addresses of the fixtures in turn: two the chain has seen, two it has not.
    const four = [STAKE.ledger, STAKE.icarus, STAKE.unseen, STAKE.cip19];
    const batch = Array.from({ length: 10 }, (_, at) => four[at % four.length] ?? STAKE.ledger);
    const { sent } = serve();
    const accounts = await reader().stakeAccounts(batch, key);
    expect(paths(sent)).toEqual(batch.map((stake) => `/accounts/${stake}`));
    expect(accounts.map(({ stakeAddress, seen }) => [stakeAddress, seen])).toEqual(
      batch.map((stake) => [stake, stake === STAKE.ledger || stake === STAKE.icarus]),
    );
  });
});
