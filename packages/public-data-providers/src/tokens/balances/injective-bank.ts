// An Injective MultiVM token's balances, from the bank module of Injective's REST gateway: its
// ERC-20 contract and its bank denomination ("erc20:" and the contract, letter case as the table
// writes it, since the denomination is case-sensitive) are one ledger, so the bank balance by
// denomination is the token balance. For each account, one request at a time; the gateway answers
// a zero balance for an account it does not hold, and reports no height. It answers a zero balance
// for a denomination the chain does not have too, so the denomination's supply is checked once
// first: a wrong denomination fails rather than reading every balance as zero.
import { INJECTIVE_REST_FORM } from "../../account-forms/injective-rest.js";
import { fetchTokenJson } from "../token-fetch.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** The bank denomination of a MultiVM token's ERC-20 contract. */
export const injectiveTokenDenom = (contract: string): string => `erc20:${contract}`;

/** The gateways and denominations whose supply was seen above zero: each is checked once. */
const HELD_DENOMINATIONS = new Set<string>();

/** Refuses the row's denomination where the chain holds none of it. */
async function checkDenomination(read: TokenRead): Promise<void> {
  const { facts, checks } = read;
  const denom = injectiveTokenDenom(facts.id);
  const key = `${facts.balance.endpoint} ${denom}`;
  if (HELD_DENOMINATIONS.has(key)) return;
  const supply = checks.record(
    checks.record(
      await fetchTokenJson(
        `${facts.balance.endpoint}/cosmos/bank/v1beta1/supply/by_denom?denom=${encodeURIComponent(denom)}`,
        read,
      ),
      "malformed supply data",
    ).amount,
    "no supply",
  );
  if (supply.denom !== denom) throw checks.fail("a supply of another denomination");
  if (BigInt(checks.integer(supply.amount, "a supply")) === 0n)
    throw checks.fail("a denomination the chain does not hold");
  HELD_DENOMINATIONS.add(key);
}

/** The bank balance of `address` in the row's denomination. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const denom = injectiveTokenDenom(facts.id);
  // A canonical bech32 address is lower-case letters and digits: it needs no escaping in a path.
  const balance = checks.record(
    checks.record(
      await fetchTokenJson(
        `${facts.balance.endpoint}/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=${encodeURIComponent(denom)}`,
        read,
      ),
      "malformed balance data",
    ).balance,
    "no balance",
  );
  if (balance.denom !== denom) throw checks.fail("a balance of another denomination");
  return {
    balance: BigInt(checks.integer(balance.amount, "a balance")),
    decimals: facts.decimals ?? 0,
    used: false,
    height: null,
  };
}

/** The bank balance reader of Injective's MultiVM tokens (api "injective-bank"). */
export const INJECTIVE_BANK_TOKEN_BALANCES: TokenBalanceProvider = {
  form: INJECTIVE_REST_FORM,
  keepsRecord: false,
  read: async (addresses, read) => {
    await read.paced(() => checkDenomination(read));
    return readTokenOneByOne(addresses, read, readBalance);
  },
};
