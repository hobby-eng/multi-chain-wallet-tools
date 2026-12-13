// A TRC-20 token's balances on Tron, from TronGrid: for each address, one request at a time, a
// constant call of the token contract's balanceOf(address) (POST /wallet/triggerconstantcontract),
// which needs no activated account: an address that only ever received the token is never
// activated, and TronGrid's account answer would not list it. The call names the contract itself
// as its caller, an account that always exists. TronGrid reports no block with a constant call.
import { TRONGRID_FORM, tronHexAddress } from "../../account-forms/trongrid.js";
import { fetchTokenJson } from "../token-fetch.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";

/** The function a constant call names, and the 12 zero bytes before an address argument. */
const BALANCE_OF = "balanceOf(address)";
const ADDRESS_PADDING = "0".repeat(24);
/** A constant call's result of one 32-byte word, in hex without 0x. */
const WORD = /^[0-9a-f]{64}$/iu;

/** The balance of `address`. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const hex = tronHexAddress(address);
  // The service admitted canonical addresses only.
  if (hex === null) throw checks.fail("an address it cannot read");
  const answer = checks.record(
    await fetchTokenJson(`${facts.balance.endpoint}/wallet/triggerconstantcontract`, read, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner_address: facts.id,
        contract_address: facts.id,
        function_selector: BALANCE_OF,
        // The 20 bytes after the prefix byte 0x41, as a 32-byte word.
        parameter: `${ADDRESS_PADDING}${hex.slice(2)}`,
        visible: true,
      }),
    }),
    "malformed balance data",
  );
  if (checks.record(answer.result, "an error").result !== true) throw checks.fail("an error");
  const words = answer.constant_result;
  if (!Array.isArray(words) || words.length !== 1) throw checks.fail("malformed balance data");
  const [word] = words as unknown[];
  if (typeof word !== "string" || !WORD.test(word)) throw checks.fail("a malformed balance");
  return { balance: BigInt(`0x${word}`), decimals: facts.decimals ?? 0, used: false, height: null };
}

/** The TRC-20 balance reader of Tron (api "trongrid-trc20"). */
export const TRONGRID_TRC20_TOKEN_BALANCES: TokenBalanceProvider = {
  form: TRONGRID_FORM,
  keepsRecord: false,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
