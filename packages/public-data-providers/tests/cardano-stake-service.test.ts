// The Scanner's two Cardano operations on the provider side: their payloads checked before any
// request, the Network Worker's reads through one reader, and the vault's second check of what
// crossed the boundary. Public fixtures and a visibly fake key only.
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
} from "@ckd/network-boundary/data-types.js";
import {
  CardanoStakeService,
  payloadProviderKey,
  validateCardanoStakeAccountDetailPayload,
  validateCardanoStakeAccountsPayload,
} from "../src/cardano/stake-service.js";
import {
  assertCardanoStakeAccountDetailView,
  assertCardanoStakeAccountsView,
} from "../src/cardano/stake-views.js";
import {
  ADDRESS,
  STAKE,
  TEST_KEY,
  key,
  paths,
  serve,
} from "../../../test/support/blockfrost-fixture.js";

afterEach(() => vi.unstubAllGlobals());

const PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon";
const accounts = (change: Record<string, unknown> = {}) => ({
  network: "mainnet",
  stakeAddresses: [STAKE.ledger, STAKE.unseen],
  providerKey: TEST_KEY,
  ...change,
});

/** The error `run` throws, which must exist. */
function thrown(run: () => unknown): Error {
  try {
    run();
  } catch (cause) {
    return cause as Error;
  }
  throw new Error("Nothing was thrown.");
}

describe("the payloads of the Cardano operations", () => {
  it("admit mainnet, 1 to 10 canonical stake addresses and a key of the mainnet shape", () => {
    expect(() => validateCardanoStakeAccountsPayload(accounts())).not.toThrow();
    expect(() =>
      validateCardanoStakeAccountsPayload(
        accounts({ stakeAddresses: Array(10).fill(STAKE.ledger) }),
      ),
    ).not.toThrow();
    expect(() =>
      validateCardanoStakeAccountDetailPayload({
        network: "mainnet",
        stakeAddress: STAKE.ledger,
        providerKey: TEST_KEY,
      }),
    ).not.toThrow();
  });

  it.each([
    ["testnet", accounts({ network: "testnet" }), /mainnet/u],
    ["an extra field", accounts({ project_id: TEST_KEY }), /unsupported fields/u],
    [
      "no field for the key",
      { network: "mainnet", stakeAddresses: [STAKE.ledger] },
      /unsupported/u,
    ],
    ["no stake address", accounts({ stakeAddresses: [] }), /1 to 10/u],
    [
      "eleven stake addresses",
      accounts({ stakeAddresses: Array(11).fill(STAKE.ledger) }),
      /1 to 10/u,
    ],
    [
      "an upper-case stake address",
      accounts({ stakeAddresses: [STAKE.ledger.toUpperCase()] }),
      /canonical/u,
    ],
    ["an address", accounts({ stakeAddresses: [ADDRESS.ledgerReceive] }), /stake address/u],
    ["a phrase as the key", accounts({ providerKey: PHRASE }), /mainnet followed by 32/u],
    ["a preprod key", accounts({ providerKey: `preprod${"A".repeat(32)}` }), /mainnet only/u],
    ["a key with a space", accounts({ providerKey: ` ${TEST_KEY}` }), /mainnet followed by 32/u],
    ["a key that is no text", accounts({ providerKey: 5 }), /mainnet followed by 32/u],
  ])("refuse %s without repeating a value", (_name, payload, message) => {
    const error = thrown(() => validateCardanoStakeAccountsPayload(payload));
    expect(error.message).toMatch(message);
    expect(error.message).not.toContain(TEST_KEY);
    expect(error.message).not.toContain("abandon");
    expect(error.message).not.toContain(STAKE.ledger.slice(10));
  });

  it("give the service a key that no text shows", () => {
    const provider = payloadProviderKey(TEST_KEY);
    expect(String(provider)).toBe("[Blockfrost project ID]");
    expect(JSON.stringify({ provider })).not.toContain(TEST_KEY);
    expect(provider.reveal()).toBe(TEST_KEY);
  });
});

describe("the Network Worker's Cardano reads", () => {
  it("read stake accounts and a detail that the vault's check admits", async () => {
    const { sent } = serve();
    const service = new CardanoStakeService();
    const states = await service.stakeAccounts("mainnet", [STAKE.ledger, STAKE.unseen], key);
    expect(assertCardanoStakeAccountsView([STAKE.ledger, STAKE.unseen], states)).toEqual(states);
    const detail = await service.stakeAccountDetail("mainnet", STAKE.ledger, key);
    expect(detail.height).toBe("15243593");
    expect(assertCardanoStakeAccountDetailView(STAKE.ledger, detail)).toEqual(detail);
    for (const { init } of sent)
      expect(new Headers(init?.headers).get("project_id")).toBe(TEST_KEY);
    expect(paths(sent).join(" ")).not.toContain(TEST_KEY);
  });

  it("refuse another network before any request", async () => {
    const { sent } = serve();
    await expect(
      new CardanoStakeService().stakeAccounts("testnet", [STAKE.ledger], key),
    ).rejects.toThrow(/mainnet/u);
    expect(sent).toEqual([]);
  });
});

/** What the worker's reads gave, which the cases change. */
interface Read {
  readonly states: CardanoStakeAccountView[];
  readonly detail: CardanoStakeAccountDetailView;
}

/** The detail's address list without the pointer address, at which one of its outputs is. */
const withoutPointer = ({ addresses }: Read["detail"]) =>
  addresses.filter((address) => address !== ADDRESS.pointer);

describe("the vault's check of what crossed the boundary", () => {
  async function read() {
    serve();
    const service = new CardanoStakeService();
    const states = await service.stakeAccounts("mainnet", [STAKE.ledger, STAKE.unseen], key);
    const detail = await service.stakeAccountDetail("mainnet", STAKE.ledger, key);
    vi.unstubAllGlobals();
    return { states, detail };
  }

  it.each([
    ["another order", ({ states }: Read) => [states[1], states[0]]],
    ["a missing entry", ({ states }: Read) => [states[0]]],
    [
      "an unseen account holding ADA",
      ({ states }: Read) => [states[0], { ...states[1], controlled: "1" }],
    ],
    ["a malformed pool id", ({ states }: Read) => [{ ...states[0], pool: "pool1abc" }, states[1]]],
    [
      "an amount past the supply",
      ({ states }: Read) => [{ ...states[0], controlled: `9${"0".repeat(17)}` }, states[1]],
    ],
    ["an undeclared field", ({ states }: Read) => [{ ...states[0], key: TEST_KEY }, states[1]]],
  ])("refuses stake accounts in %s", async (_name, change) => {
    const answer = change(await read());
    expect(() => assertCardanoStakeAccountsView([STAKE.ledger, STAKE.unseen], answer)).toThrow(
      /from the network boundary/u,
    );
  });

  it.each([
    ["another stake address", ({ detail }: Read) => ({ ...detail, stakeAddress: STAKE.icarus })],
    ["a height that is no number", ({ detail }: Read) => ({ ...detail, height: "tip" })],
    [
      "an address of another stake key",
      ({ detail }: Read) => ({ ...detail, addresses: [ADDRESS.cip19Base] }),
    ],
    [
      "an address twice",
      ({ detail }: Read) => ({ ...detail, addresses: [ADDRESS.pointer, ADDRESS.pointer] }),
    ],
    [
      "an output twice",
      ({ detail }: Read) => ({ ...detail, utxos: [detail.utxos[0], detail.utxos[0]] }),
    ],
    [
      "an output at an enterprise address",
      ({ detail }: Read) => ({
        ...detail,
        utxos: [{ ...detail.utxos[0], address: ADDRESS.enterprise }],
      }),
    ],
    [
      "an output with an asset twice",
      ({ detail }: Read) => {
        const [first] = detail.utxos;
        const asset = { unit: `${"ab".repeat(28)}00`, quantity: "1" };
        return { ...detail, utxos: [{ ...first, assets: [asset, asset] }] };
      },
    ],
    [
      "a malformed hash",
      ({ detail }: Read) => ({ ...detail, utxos: [{ ...detail.utxos[0], txHash: "ab" }] }),
    ],
    [
      "an output at an address its complete list leaves out",
      ({ detail }: Read) => ({ ...detail, addresses: withoutPointer(detail) }),
    ],
  ])("refuses a detail with %s", async (_name, change) => {
    const answer = change(await read());
    expect(() => assertCardanoStakeAccountDetailView(STAKE.ledger, answer)).toThrow(
      /from the network boundary/u,
    );
  });

  it("admits an output at an unlisted address when the address list is not complete", async () => {
    const { detail } = await read();
    const answer = { ...detail, addresses: withoutPointer(detail), addressesComplete: false };
    expect(assertCardanoStakeAccountDetailView(STAKE.ledger, answer)).toEqual(answer);
  });

  it.each([
    ["a symbol key", (account: object) => ({ ...account, [Symbol("extra")]: 1 })],
    [
      "a key that is not enumerable",
      (account: object) => Object.defineProperty({ ...account }, "extra", { value: 1 }),
    ],
    ["no prototype", (account: object) => Object.assign(Object.create(null), account)],
  ])("refuses a stake account with %s", async (_name, change) => {
    const { states } = await read();
    const [first, second] = states;
    const answer = [change(first ?? {}), second];
    expect(() => assertCardanoStakeAccountsView([STAKE.ledger, STAKE.unseen], answer)).toThrow(
      /from the network boundary/u,
    );
  });
});
