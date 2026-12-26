// A Hedera Token Service token's balances, from the public mainnet mirror node: for each value, one
// at a time, the accounts it names, read as Hedera's own reader reads them (hederaMirrorAccounts),
// and for each live one its relationship with the token (GET /api/v1/accounts/{id}/tokens with the
// token's id), which exists once the account was associated with the token, by hand or through an
// automatic association slot. A value's balance is the sum over its accounts; an association marks
// it used. Every live account is listed, one without a relationship at zero, so that a summary
// knows two values that reach one account even after it left the token, and the deleted ones by
// number. The mirror node reports no height with these.
import {
  byAccountNumber,
  deletedAccountsOf,
  hederaMirrorAccounts,
  type MirrorAccount,
  type MirrorRead,
} from "../../account-coins/hedera-mirror.js";
import { HEDERA_MIRROR_FORM } from "../../account-forms/hedera-mirror.js";
import { fetchTokenJson } from "../token-fetch.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** The token relationship of one account, or null where it has none. */
async function relationship(account: MirrorAccount, read: TokenRead): Promise<bigint | null> {
  const { facts, checks } = read;
  // An account number is digits and dots, and the token id too: neither needs escaping.
  const answer = checks.record(
    await fetchTokenJson(
      `${facts.balance.endpoint}/api/v1/accounts/${account.id}/tokens?token.id=${facts.id}&limit=1`,
      read,
    ),
    "malformed token data",
  );
  const tokens = answer.tokens;
  if (!Array.isArray(tokens) || tokens.length > 1) throw checks.fail("malformed token data");
  const [found] = tokens as unknown[];
  if (found === undefined) return null;
  const token = checks.record(found, "malformed token data");
  if (token.token_id !== facts.id) throw checks.fail("the balance of another token");
  if (token.decimals !== facts.decimals) throw checks.fail("other decimals than the token's");
  return BigInt(checks.integer(token.balance, "a balance"));
}

/** The token balance of the accounts `address` names. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks, signal } = read;
  const mirror: MirrorRead = { endpoint: facts.balance.endpoint, checks, signal };
  const found = await hederaMirrorAccounts(address, mirror);
  const live = found.filter(({ deleted }) => !deleted);
  // Each live account with its balance of the token, zero without a relationship: a total counts
  // an account once, and its history too, whether or not it still holds the token.
  const accounts: { id: string; balance: bigint }[] = [];
  let used = false;
  for (const account of live.sort(byAccountNumber)) {
    const held = await relationship(account, read);
    if (held !== null) used = true;
    accounts.push({ id: account.id, balance: held ?? 0n });
  }
  const balance = accounts.reduce((sum, account) => sum + account.balance, 0n);
  return {
    balance,
    decimals: facts.decimals ?? 0,
    used,
    height: null,
    accounts,
    ...deletedAccountsOf(found),
  };
}

/** The HTS balance reader of Hedera (api "hedera-hts"). */
export const HEDERA_HTS_TOKEN_BALANCES: TokenBalanceProvider = {
  form: HEDERA_MIRROR_FORM,
  keepsRecord: true,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
