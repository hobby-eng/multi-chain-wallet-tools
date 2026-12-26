// An SPL token's balances on Solana, from its JSON-RPC: for each owner, its associated token account
// for the mint, derived locally (@ckd/coins/solana/token-account.ts), read by one getMultipleAccounts
// at finalized commitment in jsonParsed encoding, under the mint's token program that the row names
// (the classic SPL Token program or Token-2022). The account must belong to that program and name
// the owner and the mint, with the table's decimals; an account that does not exist holds
// nothing. The indexed method that lists every token account of an owner is refused by the public
// endpoint, so tokens held in any other account of the owner are not read: wallets receive into
// the associated account. The account's existence marks the address used, since a sender creates
// it and only its owner closes it.
import { associatedTokenAccount } from "@ckd/coins/solana/token-account.js";
import type { TokenBalancesView } from "@ckd/network-boundary/data-types.js";
import { SOLANA_RPC_FORM } from "../../account-forms/solana-rpc.js";
import { tokenOnNetwork } from "../token-facts.js";
import { jsonRpcBatch, jsonRpcCall } from "../../json-rpc.js";
import {
  tokenBalancesView,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** Every read is at finalized commitment, so that no answer rolls back. */
const COMMITMENT = "finalized";
const ACCOUNTS_CALL = "accounts";

/** The balance an associated token account `value` of `owner` holds; nothing where it is null. */
function accountBalance(
  value: unknown,
  owner: string,
  { facts, checks }: TokenRead,
  slot: bigint,
): TokenBalanceRead {
  const decimals = facts.decimals ?? 0;
  if (value === null) return { balance: 0n, decimals, used: false, height: slot };
  const account = checks.record(value, "malformed token account data");
  if (account.owner !== facts.tokenProgram) throw checks.fail("an account of another program");
  const data = checks.record(account.data, "malformed token account data");
  const parsed = checks.record(data.parsed, "malformed token account data");
  if (parsed.type !== "account") throw checks.fail("an account that is not a token account");
  const info = checks.record(parsed.info, "malformed token account data");
  if (info.mint !== facts.id || info.owner !== owner)
    throw checks.fail("the token account of another owner or mint");
  const amount = checks.record(info.tokenAmount, "malformed token account data");
  if (amount.decimals !== decimals) throw checks.fail("other decimals than the token's");
  return {
    balance: BigInt(checks.integer(amount.amount, "a balance")),
    decimals,
    used: true,
    height: slot,
  };
}

/** The balances of up to a batch of owners `addresses`, read in one call. */
async function readBalances(
  addresses: readonly string[],
  read: TokenRead,
): Promise<TokenBalancesView> {
  const { facts, checks, signal } = read;
  const program = facts.tokenProgram;
  // The token table names the program of every Solana mint; a row without one is a table error.
  if (program === undefined)
    throw new Error(`${tokenOnNetwork(facts)} names no token program in the token table.`);
  const accounts = addresses.map((owner) => {
    const account = associatedTokenAccount(owner, facts.id, program);
    // The service admitted canonical addresses only, and the table's mint is one: only a program
    // that is neither token program leaves no account.
    if (account === null)
      throw new Error(`${tokenOnNetwork(facts)} names a program that is not a token program.`);
    return account;
  });
  const results = await jsonRpcBatch(
    facts.balance.endpoint,
    [
      jsonRpcCall(ACCOUNTS_CALL, "getMultipleAccounts", [
        accounts,
        { encoding: "jsonParsed", commitment: COMMITMENT },
      ]),
    ],
    checks.fail,
    signal,
  );
  const body = checks.record(results.get(ACCOUNTS_CALL), "an incomplete account batch");
  const slot = BigInt(
    checks.integer(checks.record(body.context, "no slot").slot, "an incomplete account batch"),
  );
  if (!Array.isArray(body.value) || body.value.length !== addresses.length)
    throw checks.fail("an incomplete account batch");
  const values = body.value as unknown[];
  return tokenBalancesView(
    facts,
    addresses,
    addresses.map((owner, index) => accountBalance(values[index], owner, read, slot)),
  );
}

/** The SPL token balance reader of Solana (api "solana-spl"). */
export const SOLANA_SPL_TOKEN_BALANCES: TokenBalanceProvider = {
  form: SOLANA_RPC_FORM,
  keepsRecord: true,
  recordRead: "associated token account",
  read: readBalances,
};
