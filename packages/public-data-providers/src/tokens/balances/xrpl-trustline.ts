// An issued currency's balances on the XRP Ledger, from a rippled JSON-RPC server: for each account,
// one request at a time, the trust line between the account and the issuer in the currency
// (ledger_entry's ripple_state) in the latest validated ledger, one exact entry however many lines
// the account has. A line's balance is a decimal float from its low account's side, read exactly
// (exact-decimal.ts) at the places it needs, dust finer than the places the tools write rounded
// down; entryNotFound is an account without the line. A trust line, which receiving the currency
// needs, marks the account used.
import { XRPL_FORM } from "../../account-forms/xrpl.js";
import { parseExactDecimal } from "../exact-decimal.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";
import {
  trustLineSide,
  xrplCall,
  xrplDecimals,
  xrplUnits,
  xrplWritable,
  XRPL_TOKEN_DECIMALS,
} from "../xrpl-client.js";

/** rippled's error of a ledger entry that the validated ledger does not hold. */
const ENTRY_NOT_FOUND = "entryNotFound";

/** The trust line balance of `address` with the row's issuer and currency. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const result = await xrplCall(
    facts.balance.endpoint,
    "ledger_entry",
    {
      ripple_state: { accounts: [address, facts.id], currency: facts.code },
      ledger_index: "validated",
    },
    read,
  );
  if (result.validated !== true) throw checks.fail("a trust line outside a validated ledger");
  const height = BigInt(checks.integer(result.ledger_index, "no ledger index"));
  // An account without the line, or a ledger without the account, holds none of the currency.
  if (result.status === "error" && result.error === ENTRY_NOT_FOUND)
    return { balance: 0n, decimals: XRPL_TOKEN_DECIMALS, used: false, height };
  if (result.status !== "success") throw checks.fail("an error");
  const node = checks.record(result.node, "malformed trust line data");
  if (node.LedgerEntryType !== "RippleState")
    throw checks.fail("an entry that is not a trust line");
  const side = trustLineSide(node, address, read);
  if (side === null) throw checks.fail("the trust line of other accounts");
  const balance = checks.record(node.Balance, "malformed trust line data");
  const amount = typeof balance.value === "string" ? parseExactDecimal(balance.value) : null;
  if (amount === null) throw checks.fail("a malformed balance");
  const held = { units: side === "low" ? amount.units : -amount.units, places: amount.places };
  // A negative holding is the account's debt to the issuer, which a holder's line never shows.
  if (held.units < 0n) throw checks.fail("a holding below zero");
  // Dust finer than the places the tools write rounds down, and the read says so; the line still
  // marks the account used.
  const { amount: holding, rounded } = xrplWritable(held);
  const decimals = xrplDecimals([holding]);
  return { balance: xrplUnits(holding, decimals), decimals, used: true, height, rounded };
}

/** The trust line balance reader of the XRP Ledger (api "xrpl-trustline"). */
export const XRPL_TRUSTLINE_TOKEN_BALANCES: TokenBalanceProvider = {
  form: XRPL_FORM,
  keepsRecord: true,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
