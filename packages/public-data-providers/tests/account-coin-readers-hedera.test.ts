// The Hedera account reader on the public responses of test/fixtures/account-coins/
// (account-coin-fixture.ts). A malformed or partial answer is one of them changed, as each test
// says.
import { afterEach, describe, expect, it } from "vitest";
import { accountCoin, accountStatesReader } from "../src/account-coins.js";
import { allTokensService, tokenNetwork } from "../src/tokens/token-networks.js";
import { provider, read, recorded, restoreClockAndFetch } from "./account-coin-fixture.js";

afterEach(restoreClockAndFetch);

const HEDERA = {
  // The Ed25519 keys at m/44'/3030'/0'/0'/0' and /5', and the alias the Deriver shows of each.
  firstKey: "10fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf",
  first:
    "0.0.302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf",
  sixthKey: "c920a07a04ca8ca2807525ea016f1f39413dd49690a7163edfcf54f0a3be8684",
  sixth:
    "0.0.302a300506032b6570032100c920a07a04ca8ca2807525ea016f1f39413dd49690a7163edfcf54f0a3be8684",
  // The account the network gives the first key (probed 2026-11-10), its long-zero EVM address,
  // and the first ECDSA key's EVM address alias (m/44'/3030'/0'/0/0).
  account: "0.0.163372",
  longZero: "0x0000000000000000000000000000000000027E2c",
  evm: "0xC283f34aDafdB758a557304C5F5e4c1E0A554713",
  // That ECDSA key (compressed) and its alias, the row's public key in DER.
  ecdsaKey: "021de0d6f31872bbda0cfd1680e41a5a88af2646b8d1d015c5e1541ab21a0f4499",
  ecdsa:
    "0.0.302d300706052b8104000a032200021de0d6f31872bbda0cfd1680e41a5a88af2646b8d1d015c5e1541ab21a0f4499",
};

/** The recorded account of the first key, changed into `id` with `balance` and `changes`. */
function accountOf(id: string, balance: number, changes: Record<string, unknown> = {}) {
  const found = recorded("hedera-account-found") as Record<string, unknown>;
  return {
    ...found,
    account: id,
    balance: { ...(found.balance as object), balance },
    ...changes,
  };
}

// An account read twice: the ECDSA key lists 0.0.700, the account of its EVM alias, beside
// 0.0.800, and the alias read finds 0.0.700 again.
const ecdsaKey = { _type: "ECDSA_SECP256K1", key: HEDERA.ecdsaKey };
const evm = HEDERA.evm.toLowerCase();
/** 0.0.700 at `balance` with `changes`, as the key's list or its alias reads it. */
const aliasAccount = (balance: number, changes: Record<string, unknown> = {}) =>
  accountOf("0.0.700", balance, { key: ecdsaKey, evm_address: evm, ...changes });
/** The key's list: `first` (0.0.700 at 5 by default) and 0.0.800 at 3. */
const keyList = (first: unknown = aliasAccount(5)) => ({
  accounts: [first, accountOf("0.0.800", 3, { key: ecdsaKey })],
  links: { next: null },
});
const USDC = tokenNetwork("usdc", "hedera");
/** `account` with `amount` of USDC as the only token its answer lists. */
const holdingUsdc = (account: ReturnType<typeof aliasAccount>, amount: number) => ({
  ...account,
  balance: { ...account.balance, tokens: [{ token_id: USDC.id, balance: amount }] },
});
/** Two reads of 0.0.700, the key's list's and the alias's, that do not agree. */
const READS_THAT_DIFFER = [
  ["deleted between them", aliasAccount(5), aliasAccount(0, { deleted: true })],
  ["a balance of 5, then of 6", aliasAccount(5), aliasAccount(6)],
  [
    "a token balance of 5, then of 6",
    holdingUsdc(aliasAccount(5), 5),
    holdingUsdc(aliasAccount(5), 6),
  ],
] as const;

describe("Hedera's reader", () => {
  const mirror = "https://mainnet.mirrornode.hedera.com/api/v1";
  const byKey = (key: string) =>
    `${mirror}/accounts?account.publickey=${key}&balance=true&limit=100&order=asc`;

  it("reads the accounts of an Ed25519 key, two in the recording, and a key with none", async () => {
    const { sent } = provider(({ url }) =>
      recorded(url.includes(HEDERA.firstKey) ? "hedera-key-found" : "hedera-key-none"),
    );
    const view = await read("hedera", [HEDERA.first, HEDERA.sixth]);
    expect(sent.map(({ url }) => url)).toEqual([byKey(HEDERA.firstKey), byKey(HEDERA.sixthKey)]);
    expect(view).toEqual({
      coin: "hedera",
      height: null,
      entries: [
        {
          address: HEDERA.first,
          exists: true,
          used: true,
          balance: "14285",
          sequence: null,
          accounts: [
            { id: HEDERA.account, balance: "14284" },
            { id: "0.0.629081", balance: "1" },
          ],
        },
        {
          address: HEDERA.sixth,
          exists: false,
          used: false,
          balance: "0",
          sequence: null,
          accounts: [],
        },
      ],
    });
  });

  it("reads an account by its number and by its long-zero address, and a 404 as none", async () => {
    const { sent } = provider(({ url }) =>
      url.includes(HEDERA.evm.toLowerCase())
        ? { status: 404, body: recorded("hedera-not-found") }
        : recorded("hedera-account-found"),
    );
    const view = await read("hedera", [HEDERA.account, HEDERA.longZero, HEDERA.evm]);
    expect(sent.map(({ url }) => url)).toEqual([
      `${mirror}/accounts/${HEDERA.account}?transactions=false`,
      `${mirror}/accounts/${HEDERA.longZero.toLowerCase()}?transactions=false`,
      `${mirror}/accounts/${HEDERA.evm.toLowerCase()}?transactions=false`,
    ]);
    const found = {
      exists: true,
      used: true,
      balance: "14285",
      accounts: [{ id: HEDERA.account, balance: "14285" }],
    };
    expect(view.entries).toEqual([
      { address: HEDERA.account, sequence: null, ...found },
      { address: HEDERA.longZero, sequence: null, ...found },
      {
        address: HEDERA.evm,
        exists: false,
        used: false,
        balance: "0",
        sequence: null,
        accounts: [],
      },
    ]);
  });

  it("sums a key's live accounts in ascending order and counts a deleted one as used", async () => {
    const body = recorded("hedera-key-found") as { accounts: Record<string, unknown>[] };
    const [account] = body.accounts;
    const copy = (id: string, balance: number, deleted: boolean, key = HEDERA.firstKey) => ({
      ...account,
      account: id,
      deleted,
      key: { _type: "ED25519", key },
      balance: { ...(account?.balance as object), balance },
    });
    provider(({ url }) =>
      url.includes(HEDERA.firstKey)
        ? { ...body, accounts: [account, copy("0.0.200", 6, false), copy("0.0.150", 0, true)] }
        : { ...body, accounts: [copy("0.0.150", 0, true, HEDERA.sixthKey)] },
    );
    expect((await read("hedera", [HEDERA.first, HEDERA.sixth])).entries).toEqual([
      {
        address: HEDERA.first,
        exists: true,
        used: true,
        balance: "14290",
        sequence: null,
        accounts: [
          { id: "0.0.200", balance: "6" },
          { id: HEDERA.account, balance: "14284" },
        ],
        deletedAccounts: ["0.0.150"],
      },
      {
        address: HEDERA.sixth,
        exists: false,
        used: true,
        balance: "0",
        sequence: null,
        accounts: [],
        deletedAccounts: ["0.0.150"],
      },
    ]);
  });

  it("reads an ECDSA key by the key and by its EVM alias, the recorded key having neither", async () => {
    const { sent } = provider(({ url }) =>
      url.includes("publickey")
        ? recorded("hedera-ecdsa-key-none")
        : { status: 404, body: recorded("hedera-not-found") },
    );
    const view = await read("hedera", [HEDERA.ecdsa]);
    // The filter takes the compressed key without its DER prefix; the alias is the key's EVM address.
    expect(sent.map(({ url }) => url)).toEqual([
      byKey(HEDERA.ecdsaKey),
      `${mirror}/accounts/${HEDERA.evm.toLowerCase()}?transactions=false`,
    ]);
    expect(view.entries).toEqual([
      {
        address: HEDERA.ecdsa,
        exists: false,
        used: false,
        balance: "0",
        sequence: null,
        accounts: [],
      },
    ]);
  });

  it("lists an account the key and its alias both find alike once, and a keyless alias account too", async () => {
    provider(({ url }) => (url.includes("publickey") ? keyList() : aliasAccount(5)));
    expect((await read("hedera", [HEDERA.ecdsa])).entries[0]).toEqual({
      address: HEDERA.ecdsa,
      exists: true,
      used: true,
      balance: "8",
      sequence: null,
      accounts: [
        { id: "0.0.700", balance: "5" },
        { id: "0.0.800", balance: "3" },
      ],
    });
    // An account a transfer to the alias created holds no key until it signs.
    provider(({ url }) =>
      url.includes("publickey")
        ? recorded("hedera-ecdsa-key-none")
        : accountOf("0.0.900", 7, { key: null, evm_address: evm }),
    );
    expect((await read("hedera", [HEDERA.ecdsa])).entries[0]?.accounts).toEqual([
      { id: "0.0.900", balance: "7" },
    ]);
  });

  // AUD-042-FUN007: no field of the answers orders two reads of one account, so neither can be
  // taken as the later: 5 + 3 and then a deletion of 0.0.700 never reads as 8.
  it.each(READS_THAT_DIFFER)(
    "refuses an account whose two reads differ: %s",
    async (_name, listed, alias) => {
      provider(({ url }) => (url.includes("publickey") ? keyList(listed) : alias));
      await expect(read("hedera", [HEDERA.ecdsa])).rejects.toMatchObject({
        code: "account.response",
        message: "Hedera provider returned two different states of one account.",
      });
    },
  );

  it("reads an account both reads find deleted as used and holding nothing", async () => {
    const deleted = aliasAccount(0, { deleted: true });
    provider(({ url }) => (url.includes("publickey") ? keyList(deleted) : deleted));
    expect((await read("hedera", [HEDERA.ecdsa])).entries[0]).toEqual({
      address: HEDERA.ecdsa,
      exists: true,
      used: true,
      balance: "3",
      sequence: null,
      accounts: [{ id: "0.0.800", balance: "3" }],
      deletedAccounts: ["0.0.700"],
    });
  });

  it.each([
    [
      "more accounts than one page",
      HEDERA.first,
      /more than 100 accounts/u,
      (body: Record<string, unknown>) => ({
        ...body,
        links: { next: "/api/v1/accounts?limit=100&account.id=gt:0.0.163372" },
      }),
    ],
    [
      "an account of another key",
      HEDERA.first,
      /another account/u,
      (body: Record<string, unknown>) => ({
        ...body,
        accounts: (body.accounts as Record<string, unknown>[]).map((account) => ({
          ...account,
          key: { _type: "ED25519", key: HEDERA.sixthKey },
        })),
      }),
    ],
    [
      "an account of another key type",
      HEDERA.first,
      /another account/u,
      (body: Record<string, unknown>) => ({
        ...body,
        accounts: (body.accounts as Record<string, unknown>[]).map((account) => ({
          ...account,
          key: { _type: "ECDSA_SECP256K1", key: HEDERA.ecdsaKey },
        })),
      }),
    ],
    [
      "an account whose key is a key list",
      HEDERA.first,
      /not a single key the tools read/u,
      (body: Record<string, unknown>) => ({
        ...body,
        accounts: (body.accounts as Record<string, unknown>[]).map((account) => ({
          ...account,
          key: { _type: "ProtobufEncoded", key: "0a051896cb9c05" },
        })),
      }),
    ],
    [
      "a deleted account with a balance",
      HEDERA.first,
      /deleted account with a balance/u,
      (body: Record<string, unknown>) => ({
        ...body,
        accounts: (body.accounts as Record<string, unknown>[]).map((account) => ({
          ...account,
          deleted: true,
        })),
      }),
    ],
    [
      "an account of a non-canonical number",
      HEDERA.first,
      /malformed account data/u,
      (body: Record<string, unknown>) => ({
        ...body,
        accounts: (body.accounts as Record<string, unknown>[]).map((account) => ({
          ...account,
          account: "0.0.0163372",
        })),
      }),
    ],
    [
      "the state of another number",
      "0.0.163373",
      /another account/u,
      (body: Record<string, unknown>) => body,
    ],
    [
      "another EVM address",
      HEDERA.evm,
      /another account/u,
      (body: Record<string, unknown>) => body,
    ],
  ])("refuses %s", async (_name, address, message, change) => {
    provider(({ url }) =>
      change(
        recorded(url.includes("publickey") ? "hedera-key-found" : "hedera-account-found") as Record<
          string,
          unknown
        >,
      ),
    );
    await expect(read("hedera", [address])).rejects.toMatchObject({
      code: "account.response",
      message: expect.stringMatching(message),
    });
  });

  it.each([
    [
      "another 404 message",
      { status: 404, body: { _status: { messages: [{ message: "Gone" }] } } },
    ],
    [
      "a refused parameter",
      { status: 400, body: { _status: { messages: [{ message: "Invalid parameter" }] } } },
    ],
  ])("refuses %s", async (_name, answer) => {
    provider(() => answer);
    await expect(read("hedera", [HEDERA.account])).rejects.toThrow();
  });

  it("takes account IDs, EVM addresses and DER public keys as people have them", () => {
    const hedera = accountStatesReader(accountCoin("hedera"));
    expect(hedera.account("0.0.163372-giukq")).toBe(HEDERA.account);
    expect(hedera.account("0.0.163372-pwfrz")).toBeNull();
    expect(hedera.account(HEDERA.evm.toLowerCase())).toBe(HEDERA.evm);
    expect(hedera.account(HEDERA.first.slice(4))).toBe(HEDERA.first);
    expect(hedera.account(HEDERA.ecdsa.slice(4).toUpperCase())).toBe(HEDERA.ecdsa);
    expect(hedera.account(HEDERA.firstKey)).toBeNull();
    expect(hedera.account(HEDERA.ecdsaKey)).toBeNull();
    expect(hedera.canonical(HEDERA.evm.toLowerCase())).toBeNull();
    expect(hedera.canonical(HEDERA.first)).toBe(HEDERA.first);
    expect(hedera.canonical(HEDERA.ecdsa)).toBe(HEDERA.ecdsa);
  });
});

describe("USDC on Hedera at an account read twice (AUD-042-FUN007)", () => {
  /**
   * A mirror node: the key's list `listed`, the alias's read `alias`, USDC relationships of 50 at
   * 0.0.700 and 30 at 0.0.800, and histories without a transaction.
   */
  function mirror(listed: unknown, alias: unknown) {
    provider(({ url }) => {
      if (url.includes("publickey")) return keyList(listed);
      if (url.includes("/accounts/0x")) return alias;
      const holder = /\/accounts\/(0\.0\.\d+)\/tokens/u.exec(url)?.[1];
      if (holder !== undefined) {
        const balance = holder === "0.0.700" ? 50 : 30;
        const token = { token_id: USDC.id, balance, decimals: USDC.decimals };
        return { tokens: [token], links: { next: null } };
      }
      const named = /\/accounts\/(0\.0\.\d+)\?/u.exec(url)?.[1];
      if (named !== undefined)
        return { ...accountOf(named, 1), created_timestamp: "1700000000.000000000" };
      return { transactions: [], links: { next: null } };
    });
  }
  const balances = () => allTokensService().balances("usdc", "hedera", "mainnet", [HEDERA.ecdsa]);
  const history = () => allTokensService().history("usdc", "hedera", "mainnet", HEDERA.ecdsa);

  it.each(READS_THAT_DIFFER)(
    "refuses balances and history when the reads differ: %s",
    async (_name, listed, alias) => {
      mirror(listed, alias);
      await expect(balances()).rejects.toThrow(/two different states of one account/u);
      await expect(history()).rejects.toThrow(/two different states of one account/u);
    },
  );

  it("counts an account that both reads find alike once", async () => {
    mirror(aliasAccount(5), aliasAccount(5));
    expect((await balances()).entries).toEqual([
      {
        address: HEDERA.ecdsa,
        balance: "80",
        used: true,
        accounts: [
          { id: "0.0.700", balance: "50" },
          { id: "0.0.800", balance: "30" },
        ],
      },
    ]);
    const read = await history();
    expect(read).toMatchObject({ status: "complete", transactionCount: 0 });
    expect(read.note).toContain("Accounts read: 0.0.700, 0.0.800.");
  });

  it("counts no current funds of an account both reads find deleted, and leaves its history partial", async () => {
    const deleted = aliasAccount(0, { deleted: true });
    mirror(deleted, deleted);
    expect((await balances()).entries).toEqual([
      {
        address: HEDERA.ecdsa,
        balance: "30",
        used: true,
        accounts: [{ id: "0.0.800", balance: "30" }],
        deletedAccounts: ["0.0.700"],
      },
    ]);
    const read = await history();
    expect(read).toMatchObject({
      status: "partial",
      totalReceivedAtomic: null,
      accountIds: ["0.0.800"],
    });
    expect(read.note).toContain("deleted accounts (0.0.700)");
  });
});
