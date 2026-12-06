// The account states of a Cosmos SDK chain from its REST gateway (gRPC-gateway), shared by the
// Cosmos Hub's and Injective's providers (cosmos-rest.ts, injective-rest.ts): for each address, one
// request at a time, the auth module's account, and where it exists the bank balance of the chain's
// native denomination. An account exists once it received coins, since the bank module creates it
// then; the auth module answers 404 with gRPC's NotFound (code 5), naming the address, for one it
// does not hold, and such an address holds no balance. Staked (delegated) coins are not read.
import type { AccountAddressForm } from "../account-form.js";
import {
  NO_ACCOUNT,
  readOneByOne,
  type AccountProvider,
  type AddressRead,
  type ProviderRead,
} from "../account-states-service.js";
import type { AccountAnswerChecks } from "../account-coin-facts.js";
import { fetchJson, fetchJsonAnswer } from "../http.js";

/** The gateway's HTTP status and gRPC code of an account the auth module does not hold. */
const NOT_FOUND_STATUS = 404;
const NOT_FOUND_CODE = 5;

/**
 * The base account inside an auth module account: a BaseAccount itself, or the base_account of an
 * account type that wraps one (Injective's EthAccount, a module account), or that of a vesting
 * account's base_vesting_account.
 */
function baseAccount(checks: AccountAnswerChecks, account: Record<string, unknown>) {
  if (typeof account.address === "string") return account;
  if (account.base_account !== undefined)
    return checks.record(account.base_account, "malformed account data");
  const vesting = checks.record(account.base_vesting_account, "an unknown account type");
  return checks.record(vesting.base_account, "malformed account data");
}

/** The state of `address`, read with the chain's native `denom`; the gateway reports no height. */
async function readAccount(
  address: string,
  { facts, checks, signal }: ProviderRead,
  denom: string,
): Promise<AddressRead> {
  // A canonical bech32 address is lower-case letters and digits: it needs no escaping in a path.
  const { status, body } = await fetchJsonAnswer(
    `${facts.endpoint}/cosmos/auth/v1beta1/accounts/${address}`,
    [NOT_FOUND_STATUS],
    signal,
  );
  const answer = checks.record(body, "malformed account data");
  if (status === NOT_FOUND_STATUS) {
    if (
      answer.code !== NOT_FOUND_CODE ||
      typeof answer.message !== "string" ||
      !answer.message.includes(address)
    )
      throw checks.fail("an error");
    return { state: NO_ACCOUNT(address), height: null };
  }
  const base = baseAccount(checks, checks.record(answer.account, "malformed account data"));
  if (base.address !== address) throw checks.fail("the state of another account");
  const sequence = checks.integer(base.sequence, "a sequence");
  const balance = checks.record(
    checks.record(
      await fetchJson(
        `${facts.endpoint}/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=${encodeURIComponent(denom)}`,
        signal,
      ),
      "malformed balance data",
    ).balance,
    "no balance",
  );
  if (balance.denom !== denom) throw checks.fail("a balance of another denomination");
  return {
    state: {
      address,
      exists: true,
      used: true,
      balance: checks.integer(balance.amount, "a balance"),
      sequence,
    },
    height: null,
  };
}

/**
 * The provider of a Cosmos SDK chain with the typed address form `form` (account-forms/
 * cosmos-sdk.ts) and the bank denomination of its native asset `denom`, such as "uatom".
 */
export function cosmosSdkProvider(form: AccountAddressForm, denom: string): AccountProvider {
  return {
    ...form,
    sequence: true,
    read: (addresses, read) =>
      readOneByOne(addresses, read, (address, each) => readAccount(address, each, denom)),
  };
}
