// A NEP-141 token's balances on NEAR, from its JSON-RPC at final finality: for each account, one
// request at a time, the token contract's view functions ft_balance_of and storage_balance_of
// (NEP-145), each answering JSON in the bytes of its result. An account registered with the
// contract's storage, which receiving the token needs, is used whether or not it holds any.
import type { AccountAnswerChecks } from "../../account-coin-facts.js";
import { NEAR_RPC_FORM } from "../../account-forms/near-rpc.js";
import { fetchTokenJson } from "../token-fetch.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** The id of the one call of each request; the answer must carry it back. */
const CALL_ID = "0";
/** The most bytes a view function's JSON result may hold: a balance or a storage balance. */
const MAX_RESULT_BYTES = 512;

/** The JSON that a call_function result's bytes hold. */
function resultJson(checks: AccountAnswerChecks, bytes: unknown): unknown {
  if (
    !Array.isArray(bytes) ||
    bytes.length > MAX_RESULT_BYTES ||
    !bytes.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 0xff)
  )
    throw checks.fail("a malformed contract result");
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes)));
  } catch {
    throw checks.fail("a malformed contract result");
  }
}

/** One view function `method` of the token contract for `account`, and the block it was read at. */
async function view(
  method: string,
  account: string,
  read: TokenRead,
): Promise<{ readonly value: unknown; readonly height: bigint }> {
  const { facts, checks } = read;
  const raw = checks.record(
    await fetchTokenJson(facts.balance.endpoint, read, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: CALL_ID,
        method: "query",
        params: {
          request_type: "call_function",
          finality: "final",
          account_id: facts.id,
          method_name: method,
          args_base64: btoa(JSON.stringify({ account_id: account })),
        },
      }),
    }),
    "malformed contract data",
  );
  if (raw.id !== CALL_ID) throw checks.fail("an unrequested response ID");
  if (raw.error !== undefined) throw checks.fail("an error");
  const result = checks.record(raw.result, "malformed contract data");
  // A contract that panics answers its error inside the result.
  if (result.error !== undefined) throw checks.fail("a contract error");
  return {
    value: resultJson(checks, result.result),
    height: BigInt(checks.integer(result.block_height, "no block height")),
  };
}

/** The token balance of the account `address` and whether its storage is registered. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const balance = await view("ft_balance_of", address, read);
  const storage = await view("storage_balance_of", address, read);
  if (storage.value !== null) checks.record(storage.value, "a malformed storage balance");
  return {
    balance: BigInt(checks.integer(balance.value, "a balance")),
    decimals: facts.decimals ?? 0,
    used: storage.value !== null,
    height: balance.height > storage.height ? balance.height : storage.height,
  };
}

/** The NEP-141 balance reader of NEAR (api "near-nep141"). */
export const NEAR_NEP141_TOKEN_BALANCES: TokenBalanceProvider = {
  form: NEAR_RPC_FORM,
  keepsRecord: true,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
