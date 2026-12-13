// A Stellar asset's balances, from Horizon: for each account, one request at a time, GET
// /accounts/{G…} and its trustline to the asset (its code and issuer); Horizon answers 404 with its
// not_found problem for an account the ledger does not hold, which has no trustline. The balance is
// written with seven decimals, read exactly. A trustline, which receiving the asset needs, marks
// the account used whether or not it holds any.
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import { HORIZON_FORM } from "../../account-forms/horizon.js";
import { horizonAccount } from "../../account-coins/horizon.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** The asset types of an issued asset's trustline. */
const ISSUED_TYPES = new Set(["credit_alphanum4", "credit_alphanum12"]);
/** Horizon's amounts: whole units, a point and exactly seven decimals. */
export const HORIZON_AMOUNT = /^(?:0|[1-9][0-9]{0,18})\.[0-9]{7}$/u;

/** The trustline balance of `address`, or nothing where it has none. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const decimals = facts.decimals ?? 0;
  const answer = await horizonAccount(facts.balance.endpoint, address, read);
  if (answer === null) return { balance: 0n, decimals, used: false, height: null };
  if (!Array.isArray(answer.balances)) throw checks.fail("no balances");
  const lines = (answer.balances as unknown[])
    .map((entry) => checks.record(entry, "malformed balances"))
    .filter(
      (entry) =>
        typeof entry.asset_type === "string" &&
        ISSUED_TYPES.has(entry.asset_type) &&
        entry.asset_code === facts.code &&
        entry.asset_issuer === facts.id,
    );
  const [line] = lines;
  if (line === undefined) return { balance: 0n, decimals, used: false, height: null };
  if (lines.length > 1) throw checks.fail("two trustlines of one asset");
  const amount =
    typeof line.balance === "string" && HORIZON_AMOUNT.test(line.balance)
      ? AtomicAmount.parseDecimal(line.balance, decimals)
      : null;
  if (amount === null) throw checks.fail("a malformed balance");
  return { balance: amount, decimals, used: true, height: null };
}

/** The trustline balance reader of Stellar (api "horizon-asset"). */
export const HORIZON_ASSET_TOKEN_BALANCES: TokenBalanceProvider = {
  form: HORIZON_FORM,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
