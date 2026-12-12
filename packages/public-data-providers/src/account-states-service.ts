// The account.states operation: the balances and states of an account coin's addresses, each coin
// read by the provider of its api (account-coins/<api>.ts). The readers come from the caller (a
// composed build passes those of its selected rows), so this module names no coin and no endpoint.
import { networkCancelledError } from "@ckd/core/error-handling.js";
import { exactNetworkPayload } from "@ckd/network-boundary/request-validation.js";
import type { AccountStatesView, AccountStateView } from "@ckd/network-boundary/data-types.js";
import {
  ACCOUNT_COIN_ERRORS,
  accountAnswerChecks,
  assertAccountStatesView,
  type AccountAnswerChecks,
  type AccountCoinFacts,
} from "./account-coin-facts.js";
import { Pacer } from "./pacer.js";
import type { PublicDataNetwork } from "./types.js";
import { accountOf, type AccountAddressForm, type AddressFormVectors } from "./account-form.js";

/**
 * The longest value read as an address before its coin's own check: well above every account
 * coin's address (Hedera's ECDSA alias, 0.0. and a DER public key of 94 hex digits, 98
 * characters, is the longest), so that a decoder never sees an unbounded string.
 */
const MAX_ADDRESS_LENGTH = 128;

/**
 * What a provider reads with: the coin's row, its answer checks, the caller's abort signal, and
 * the row's pace.
 */
export interface ProviderRead {
  readonly facts: AccountCoinFacts;
  readonly checks: AccountAnswerChecks;
  readonly signal: AbortSignal | undefined;
  /**
   * Runs `request` (one address's read) in its turn: on a row with a pace, alone and at least the
   * pace after the end of the reader's previous paced read; a lookup cancelled while it waits
   * leaves its place at once. Rejects as cancelled when the signal aborts before `request` starts.
   */
  paced<T>(request: () => Promise<T>): Promise<T>;
  /** Waits one pace (none on a row without one), as before a retry; rejects when cancelled. */
  readonly rest: () => Promise<void>;
}

/**
 * What one api's module brings (account-coins/<api>.ts): its coin's address form (account-forms/
 * <api>.ts) and its reads.
 */
export interface AccountProvider extends AccountAddressForm {
  /**
   * Whether the coin's accounts have a sequence number (XRP, Stellar, the Cosmos SDK chains, TON's
   * wallets), which a read returns.
   */
  readonly sequence: boolean;
  /**
   * The states of `addresses` (canonical, 1 to the row's batch) from the row's endpoint; a
   * malformed or failed answer fails through the read's checks.
   */
  read(addresses: readonly string[], read: ProviderRead): Promise<AccountStatesView>;
}

/**
 * One account coin as the connected tools read it: its row of the table and its api's provider.
 * The reader keeps the row's pace across all of its reads, since a provider's limit counts every
 * request of the client, whichever lookup sent it.
 */
export class AccountStatesReader {
  readonly facts: AccountCoinFacts;
  readonly #provider: AccountProvider;
  readonly #checks: AccountAnswerChecks;
  /** The row's pace, kept across every read of this reader; none where the row has none. */
  readonly #pacer: Pacer | null;

  constructor(facts: AccountCoinFacts, provider: AccountProvider) {
    this.facts = facts;
    this.#provider = provider;
    this.#checks = accountAnswerChecks(facts);
    this.#pacer = facts.pace === undefined ? null : new Pacer(facts.pace);
  }

  /** The typed form's short name in placeholders, such as "r…". */
  get addressForm(): string {
    return this.#provider.addressForm;
  }

  /** The startup known answers of the coin's address form. */
  get addressVectors(): AddressFormVectors {
    return this.#provider.addressVectors;
  }

  /** Whether the coin's accounts have a sequence number, which a read returns. */
  get sequence(): boolean {
    return this.#provider.sequence;
  }

  /** What a person types where it is not the account's address, such as "account public key". */
  get typedName(): string | undefined {
    return this.#provider.typedName;
  }

  /** What to enter instead of private-looking input, where the typed form is not the account. */
  get inputNote(): string | undefined {
    return this.#provider.inputNote;
  }

  /** `value` in the coin's canonical address form, or null when it is not an address of the coin. */
  canonical(value: string): string | null {
    return this.#provider.canonical(value);
  }

  /** The canonical account that a typed `value` names, or null when it names none. */
  account(value: string): string | null {
    return accountOf(this.#provider, value);
  }

  /** The states of `addresses` from the coin's endpoint; a malformed or failed answer fails. */
  read(addresses: readonly string[], signal?: AbortSignal): Promise<AccountStatesView> {
    const pacer = this.#pacer;
    return this.#provider.read(addresses, {
      facts: this.facts,
      checks: this.#checks,
      signal,
      paced: (request) => {
        if (pacer !== null) return pacer.run(request, signal);
        return signal?.aborted ? Promise.reject(networkCancelledError()) : request();
      },
      rest: () => (pacer === null ? Promise.resolve() : pacer.rest(signal)),
    });
  }
}

/** One address's state and the ledger, slot or block it was read at (null where none is given). */
export interface AddressRead {
  readonly state: AccountStateView;
  readonly height: bigint | null;
}

/** The state of an address whose account the network does not hold, as its provider said. */
export const NO_ACCOUNT = (address: string): AccountStateView => ({
  address,
  exists: false,
  used: false,
  balance: "0",
  sequence: null,
});

/**
 * The view of a provider asked one address at a time: `one` runs for each address in order, each
 * in its turn under the row's pace, so that a public provider sees one request at a time; each
 * request honours the read's abort signal (fetchJson refuses an aborted one, and so does a wait
 * for a turn). The height is the latest one read.
 */
export async function readOneByOne(
  addresses: readonly string[],
  read: ProviderRead,
  one: (address: string, read: ProviderRead) => Promise<AddressRead>,
): Promise<AccountStatesView> {
  const entries: AccountStateView[] = [];
  let height: bigint | null = null;
  for (const address of addresses) {
    const found = await read.paced(() => one(address, read));
    entries.push(found.state);
    if (found.height !== null && (height === null || found.height > height)) height = found.height;
  }
  return { coin: read.facts.id, height: height === null ? null : height.toString(), entries };
}

/** The account.states service of the selected account coins. */
export class AccountStatesService {
  readonly #readers: ReadonlyMap<string, AccountStatesReader>;

  constructor(readers: readonly AccountStatesReader[]) {
    this.#readers = new Map(readers.map((reader) => [reader.facts.id, reader]));
  }

  /**
   * Validates the untrusted account.states payload of the network boundary: exactly a coin of this
   * build, Mainnet, and 1 to the coin's batch of addresses, each in the coin's canonical form.
   */
  validatePayload(value: unknown): void {
    const body = exactNetworkPayload(value, ["network", "coin", "addresses"]);
    this.#admit(body.coin, body.network, body.addresses);
  }

  /**
   * The states of `addresses` on the account coin `coin`, read by its provider; the request is
   * refused as validatePayload refuses it, and the answer is checked (assertAccountStatesView).
   */
  async states(
    coin: string,
    network: PublicDataNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<AccountStatesView> {
    const reader = this.#admit(coin, network, addresses);
    return assertAccountStatesView(reader.facts, addresses, await reader.read(addresses, signal));
  }

  #admit(coin: unknown, network: unknown, addresses: unknown): AccountStatesReader {
    const reader = typeof coin === "string" ? this.#readers.get(coin) : undefined;
    if (reader === undefined) throw ACCOUNT_COIN_ERRORS.coin();
    const { label, batch } = reader.facts;
    if (network !== "mainnet") throw ACCOUNT_COIN_ERRORS.network(label);
    if (!Array.isArray(addresses) || addresses.length < 1 || addresses.length > batch)
      throw ACCOUNT_COIN_ERRORS.batch(label, batch);
    for (const address of addresses)
      if (
        typeof address !== "string" ||
        address.length > MAX_ADDRESS_LENGTH ||
        reader.canonical(address) !== address
      )
        throw ACCOUNT_COIN_ERRORS.address(label);
    return reader;
  }
}
