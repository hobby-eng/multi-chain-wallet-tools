// A jetton's balances on TON, from TON Center's API v3: for each owner, one request at a time and
// at the endpoint's pace, GET /api/v3/jetton/wallets for the owner and the jetton master, which
// answers the owner's jetton wallet (its contract that holds the jetton) or none. The wallet must
// name the owner and the master. A 429 is asked again once (token-fetch.ts). The jetton wallet's existence marks the address used: it is deployed by the first
// transfer to the owner.
import { tonAccountId } from "@ckd/coins/ton/address.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import { TONCENTER_FORM } from "../../account-forms/toncenter.js";
import { fetchTokenJson } from "../token-fetch.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** The hex account id of a TON address in any form, or null. */
function accountHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = tonAccountId(value);
  return id === null ? null : bytesToHex(id);
}

/** The jetton balance of the owner `address`. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const answer = checks.record(
    await fetchTokenJson(
      `${facts.balance.endpoint}/api/v3/jetton/wallets?owner_address=${encodeURIComponent(address)}&jetton_address=${encodeURIComponent(facts.id)}&limit=1`,
      read,
    ),
    "malformed jetton wallet data",
  );
  const wallets = answer.jetton_wallets;
  if (!Array.isArray(wallets) || wallets.length > 1)
    throw checks.fail("malformed jetton wallet data");
  const decimals = facts.decimals ?? 0;
  const [found] = wallets as unknown[];
  if (found === undefined) return { balance: 0n, decimals, used: false, height: null };
  const wallet = checks.record(found, "malformed jetton wallet data");
  if (
    accountHex(wallet.owner) !== accountHex(address) ||
    accountHex(wallet.jetton) !== accountHex(facts.id)
  )
    throw checks.fail("the jetton wallet of another owner or jetton");
  return {
    balance: BigInt(checks.integer(wallet.balance, "a balance")),
    decimals,
    used: true,
    height: null,
  };
}

/** The jetton balance reader of TON (api "toncenter-jetton"). */
export const TONCENTER_JETTON_TOKEN_BALANCES: TokenBalanceProvider = {
  form: TONCENTER_FORM,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
