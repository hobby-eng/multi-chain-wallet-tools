// An ERC-20 token's balances on an EVM network, from the network's own JSON-RPC: one batch proves
// the chain id (EIP-155) and reads the latest block, so that an endpoint of another chain is
// refused before any balance is read; a second batch calls balanceOf(address) (selector 0x70a08231)
// of the token contract for each address at that one block. ERC-20 keeps no record of an address
// that holds nothing, so an address is used here exactly when it holds the token now.
import { EVM_RPC_QUANTITY } from "@ckd/core/numeric-limits.js";
import type { TokenBalancesView } from "@ckd/network-boundary/data-types.js";
import { jsonRpcBatch, jsonRpcCall as call } from "../../json-rpc.js";
import { EVM_TOKEN_FORM } from "../evm-form.js";
import { tokenBalancesView, type TokenBalanceProvider, type TokenRead } from "../token-service.js";

/** ERC-20's balanceOf(address): its selector and the 12 zero bytes before a 20-byte address. */
const BALANCE_OF = "0x70a08231000000000000000000000000";
/** An eth_call result of one 32-byte word. */
const WORD = /^0x[0-9a-f]{64}$/iu;

/** The balances of up to a batch of `addresses` at one block of the row's chain. */
async function readBalances(
  addresses: readonly string[],
  { facts, checks, signal }: TokenRead,
): Promise<TokenBalancesView> {
  const quantity = (value: unknown): bigint => {
    if (typeof value !== "string" || !EVM_RPC_QUANTITY.test(value))
      throw checks.fail("a malformed or failed response");
    return BigInt(value);
  };
  const head = await jsonRpcBatch(
    facts.balance.endpoint,
    [call("chainId", "eth_chainId"), call("block", "eth_blockNumber")],
    checks.fail,
    signal,
  );
  const chainId = quantity(head.get("chainId"));
  if (facts.chainId === undefined || chainId !== BigInt(facts.chainId))
    throw checks.fail(`chain ${chainId}, not chain ${facts.chainId}`);
  const block = quantity(head.get("block"));
  // Every call names this one height, as a canonical JSON-RPC quantity (no leading zeros).
  const height = `0x${block.toString(16)}`;
  const results = await jsonRpcBatch(
    facts.balance.endpoint,
    addresses.map((address, index) =>
      call(`balance:${index}`, "eth_call", [
        { to: facts.id, data: `${BALANCE_OF}${address.slice(2).toLowerCase()}` },
        height,
      ]),
    ),
    checks.fail,
    signal,
  );
  return tokenBalancesView(
    facts,
    addresses,
    addresses.map((_, index) => {
      const word = results.get(`balance:${index}`);
      // "0x" alone is the answer of an address without contract code: not the token.
      if (typeof word !== "string" || !WORD.test(word)) throw checks.fail("a malformed balance");
      return { balance: BigInt(word), decimals: facts.decimals ?? 0, used: false, height: block };
    }),
  );
}

/** The ERC-20 balance reader of the EVM networks (api "evm-erc20"). */
export const EVM_ERC20_TOKEN_BALANCES: TokenBalanceProvider = {
  form: EVM_TOKEN_FORM,
  keepsRecord: false,
  read: readBalances,
};
