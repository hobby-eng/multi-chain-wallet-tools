// Hedera's account states from the public mainnet mirror node's REST API, one request at a time.
// Hedera numbers its accounts (0.0.N) when it creates them, so a lookup finds the accounts its
// value names: an account number reads that account (GET /api/v1/accounts/0.0.N), an EVM address
// the account whose alias or long-zero form it is (GET /api/v1/accounts/0x…), and a key's alias
// every account the key alone controls (GET /api/v1/accounts?account.publickey=…, one page of at
// most 100; the filter takes an Ed25519 key's 32 bytes or a compressed secp256k1 key's 33 bytes in
// hex, not their DER). An ECDSA key's alias also reads the account of its EVM address alias, which
// an account created by a transfer to that address holds before it ever signs, so it has no key
// yet. The mirror node answers 404 for a number or an address it does not hold. A state lists the
// accounts it found with their balances and sums them; a deleted account counts as used, holds
// nothing and is listed apart, and an account found twice counts once when its two reads agree and fails the lookup
// when they do not. Staking rewards not yet paid are not read; the stablecoins' token balances read
// the accounts a value names here too (tokens/balances/hedera-hts.ts).
import {
  hederaLongZeroAddress,
  hederaLookupOf,
  type HederaLookup,
} from "@ckd/coins/hedera/account.js";
import {
  ACCOUNT_COIN_ERRORS,
  MAX_NUMBERED_ACCOUNTS,
  type AccountAnswerChecks,
} from "../account-coin-facts.js";
import {
  readOneByOne,
  type AccountProvider,
  type AddressRead,
  type ProviderRead,
} from "../account-states-service.js";
import { HEDERA_MIRROR_FORM } from "../account-forms/hedera-mirror.js";
import { fetchJsonAnswer } from "../http.js";

/** The mirror node's HTTP status of a number or an address it holds no account of. */
const NOT_FOUND_STATUS = 404;
/** The mirror node's key types of an account that one Ed25519 or one ECDSA key controls. */
const KEY_TYPES = { key: "ED25519", "ecdsa-key": "ECDSA_SECP256K1" } as const;

/** What a read of the mirror node needs: its endpoint, the answer checks and the abort signal. */
export interface MirrorRead {
  readonly endpoint: string;
  readonly checks: AccountAnswerChecks;
  readonly signal: AbortSignal | undefined;
}

/** One account of a mirror node answer: its number, whether deleted, balance and EVM address. */
export interface MirrorAccount {
  readonly id: string;
  readonly deleted: boolean;
  readonly balance: string;
  readonly evmAddress: unknown;
  readonly key: unknown;
  /** The token balances the answer lists with it, compared when the account is read twice. */
  readonly tokens: unknown;
}

/** The account `value` of an answer; refuses one without a canonical number or a balance. */
function mirrorAccount(checks: AccountAnswerChecks, value: unknown): MirrorAccount {
  const account = checks.record(value, "malformed account data");
  const id = account.account;
  if (typeof id !== "string" || hederaLookupOf(id)?.kind !== "account")
    throw checks.fail("malformed account data");
  if (typeof account.deleted !== "boolean") throw checks.fail("malformed account data");
  const held = checks.record(account.balance, "no balance");
  const balance = checks.integer(held.balance, "a balance");
  // A deleted account's balance went to its transfer account when it was deleted.
  if (account.deleted && balance !== "0") throw checks.fail("a deleted account with a balance");
  return {
    id,
    deleted: account.deleted,
    balance,
    evmAddress: account.evm_address,
    key: account.key,
    tokens: held.tokens,
  };
}

/** The token balances `tokens` of an answer as comparable text, or null where it lists none. */
function tokenBalances(checks: AccountAnswerChecks, tokens: unknown): string | null {
  if (tokens === undefined || tokens === null) return null;
  if (!Array.isArray(tokens)) throw checks.fail("malformed account data");
  return (tokens as unknown[])
    .map((value) => {
      const token = checks.record(value, "malformed account data");
      if (typeof token.token_id !== "string") throw checks.fail("malformed account data");
      return `${token.token_id}=${checks.integer(token.balance, "a balance")}`;
    })
    .sort()
    .join(",");
}

/**
 * Whether two reads of one account agree: deleted or not, its balance, and the token balances
 * where both answers list them.
 */
function sameState(
  checks: AccountAnswerChecks,
  left: MirrorAccount,
  right: MirrorAccount,
): boolean {
  if (left.deleted !== right.deleted || left.balance !== right.balance) return false;
  const tokens = [tokenBalances(checks, left.tokens), tokenBalances(checks, right.tokens)];
  return tokens.includes(null) || tokens[0] === tokens[1];
}

/**
 * `found` with each account once. No field of the answers orders two reads of one account: a
 * balance's timestamp says nothing of when the account was deleted. So neither read can be taken
 * as the later, and two reads that differ fail the lookup rather than count an earlier balance
 * beside a later deletion (AUD-042-FUN007).
 */
function onceEach(checks: AccountAnswerChecks, found: readonly MirrorAccount[]): MirrorAccount[] {
  const accounts = new Map<string, MirrorAccount>();
  for (const account of found) {
    const earlier = accounts.get(account.id);
    if (earlier === undefined) accounts.set(account.id, account);
    else if (!sameState(checks, earlier, account))
      throw checks.fail("two different states of one account");
  }
  return [...accounts.values()];
}

/** The number of a canonical account ID, for ordering. */
const numberOf = (id: string): bigint => BigInt(id.slice("0.0.".length));

/** Orders two canonical account numbers (0.0.N) by N, as a numbered account list is ordered. */
export function byAccountNumber(left: { id: string }, right: { id: string }): number {
  const difference = numberOf(left.id) - numberOf(right.id);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/**
 * The numbers of the deleted accounts among `found` in ascending order, as a state or a token
 * balance lists them: nothing where none is deleted.
 */
export function deletedAccountsOf(found: readonly MirrorAccount[]): { deletedAccounts?: string[] } {
  const deleted = found.filter((account) => account.deleted).sort(byAccountNumber);
  return deleted.length === 0 ? {} : { deletedAccounts: deleted.map(({ id }) => id) };
}

/**
 * The state of `address` from the accounts it found (hederaMirrorAccounts): the live ones in
 * ascending order of their numbers, each with its balance, their sum, and the deleted ones.
 */
function stateOf(address: string, found: readonly MirrorAccount[]): AddressRead {
  const accounts = found
    .filter(({ deleted }) => !deleted)
    .sort(byAccountNumber)
    .map(({ id, balance }) => ({ id, balance }));
  return {
    state: {
      address,
      exists: accounts.length > 0,
      used: found.length > 0,
      balance: accounts.reduce((sum, { balance }) => sum + BigInt(balance), 0n).toString(),
      sequence: null,
      accounts,
      ...deletedAccountsOf(found),
    },
    height: null,
  };
}

/** Whether `account` is the one that `lookup`, a number or an EVM address, names. */
function isNamed(
  account: MirrorAccount,
  lookup: Extract<HederaLookup, { kind: "account" | "evm" }>,
): boolean {
  if (lookup.kind === "account") return account.id === lookup.id;
  return (
    (typeof account.evmAddress === "string" &&
      account.evmAddress.toLowerCase() === lookup.address) ||
    hederaLongZeroAddress(account.id) === lookup.address
  );
}

/** The account a number or an EVM address names, by the mirror node's account path, or none. */
async function readNamed(
  lookup: Extract<HederaLookup, { kind: "account" | "evm" }>,
  { endpoint, checks, signal }: MirrorRead,
): Promise<MirrorAccount[]> {
  const path = lookup.kind === "account" ? lookup.id : lookup.address;
  // A number is digits and dots, an EVM address 0x and hex: neither needs escaping in a path.
  const { status, body } = await fetchJsonAnswer(
    `${endpoint}/api/v1/accounts/${path}?transactions=false`,
    [NOT_FOUND_STATUS],
    signal,
  );
  const answer = checks.record(body, "malformed account data");
  if (status === NOT_FOUND_STATUS) {
    const messages = checks.record(answer._status, "an error").messages;
    if (!Array.isArray(messages) || messages.length !== 1) throw checks.fail("an error");
    if (checks.record(messages[0], "an error").message !== "Not found")
      throw checks.fail("an error");
    return [];
  }
  const account = mirrorAccount(checks, answer);
  if (!isNamed(account, lookup)) throw checks.fail("the state of another account");
  return [account];
}

/** The accounts that the key `publicKey` of `type` alone controls: one page of them. */
async function readKey(
  publicKey: string,
  type: (typeof KEY_TYPES)[keyof typeof KEY_TYPES],
  { endpoint, checks, signal }: MirrorRead,
): Promise<MirrorAccount[]> {
  const { body } = await fetchJsonAnswer(
    `${endpoint}/api/v1/accounts?account.publickey=${publicKey}&balance=true&limit=${MAX_NUMBERED_ACCOUNTS}&order=asc`,
    [],
    signal,
  );
  const answer = checks.record(body, "malformed account data");
  if (!Array.isArray(answer.accounts)) throw checks.fail("malformed account data");
  if (checks.record(answer.links, "malformed account data").next !== null)
    throw checks.fail(`more than ${MAX_NUMBERED_ACCOUNTS} accounts of one key`);
  const found = answer.accounts.map((value: unknown) => mirrorAccount(checks, value));
  for (const account of found) {
    const key = checks.record(account.key, "malformed account data");
    // A key list or a threshold key is "ProtobufEncoded"; the tools read accounts of one key only.
    if (key._type === "ProtobufEncoded")
      throw checks.fail("an account whose key is not a single key the tools read");
    if (key._type !== type || key.key !== publicKey)
      throw checks.fail("the state of another account");
  }
  return found;
}

/**
 * The accounts the canonical `address` names, each once, as the mirror node lists them: the
 * account of a number or an EVM address, or the accounts a key alone controls (and an ECDSA key's
 * alias account, read last); deleted ones included. Refuses a value that is not a canonical lookup,
 * and an account read twice whose reads differ (onceEach).
 */
export async function hederaMirrorAccounts(
  address: string,
  read: MirrorRead,
): Promise<MirrorAccount[]> {
  const lookup = hederaLookupOf(address);
  if (lookup === null) throw read.checks.fail("an address it cannot read");
  switch (lookup.kind) {
    case "key":
      return onceEach(read.checks, await readKey(lookup.publicKey, KEY_TYPES.key, read));
    case "ecdsa-key": {
      const byKey = await readKey(lookup.publicKey, KEY_TYPES["ecdsa-key"], read);
      const byAlias = await readNamed({ kind: "evm", address: lookup.evmAddress }, read);
      return onceEach(read.checks, [...byKey, ...byAlias]);
    }
    default:
      return readNamed(lookup, read);
  }
}

/** The state of `address`, by what it names; the mirror node reports no height. */
async function readAccount(address: string, read: ProviderRead): Promise<AddressRead> {
  // The service admitted canonical addresses only.
  if (hederaLookupOf(address) === null) throw ACCOUNT_COIN_ERRORS.address(read.facts.label);
  const { facts, checks, signal } = read;
  return stateOf(
    address,
    await hederaMirrorAccounts(address, { endpoint: facts.endpoint, checks, signal }),
  );
}

/** Hedera's provider (api "hedera-mirror"). */
export const HEDERA_MIRROR_PROVIDER: AccountProvider = {
  ...HEDERA_MIRROR_FORM,
  sequence: false,
  read: (addresses, read) => readOneByOne(addresses, read, readAccount),
};
