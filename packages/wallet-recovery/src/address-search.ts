import type { CoinDerivationInput } from "@ckd/coins/registry.js";
import type { RuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import { MAX_BATCH_SIZE } from "@ckd/core/bip32-limits.js";
import { defined } from "@ckd/core/defined.js";
import { LocalSearchAdmission } from "./local-search-admission.js";
import {
  isAddressField,
  type DerivationResult,
  type DerivedRow,
  type NetworkName,
  type ResultField,
  type ResultFieldGroup,
} from "@ckd/core/types.js";
import type { WalletMatcherTargetDetector } from "./matcher-types.js";

/**
 * Where a searched address was found: the row's index, the derivation path of the key that holds
 * it, the address as derived, and for a key of one of the row's groups that group's role.
 */
export interface AddressSearchMatch {
  index: number;
  /** The path of the matched key (RowKey.path), never only the prefix its row's keys share. */
  path: string;
  address: string;
  /** The title of the row's group that holds the match, such as a masternode's "Owner key". */
  role?: string;
}

/** Refuses a search range that the adapter cannot derive. */
function assertSearchRange(adapter: RuntimeCoinAdapter, start: number, count: number): void {
  LocalSearchAdmission.range(start, count, adapter.limits?.startMax);
}

/**
 * Derives `count` rows from `start` in the adapter's batches and hands each batch's rows to
 * `visit` until it returns true; every batch's seed copy and rows are wiped once visited.
 */
async function visitDerivedRows(
  adapter: RuntimeCoinAdapter,
  baseInput: Omit<CoinDerivationInput, "start" | "count">,
  start: number,
  count: number,
  signal: AbortSignal | undefined,
  visit: (rows: DerivationResult["rows"]) => boolean,
): Promise<void> {
  const batchMax = adapter.batchSize ?? MAX_BATCH_SIZE;
  for (let offset = 0; offset < count; offset += batchMax) {
    signal?.throwIfAborted();
    const batchCount = Math.min(batchMax, count - offset);
    let result: DerivationResult | null = null;
    const batchSeed = baseInput.seed.slice();
    try {
      result = await adapter.derive({
        ...baseInput,
        seed: batchSeed,
        start: start + offset,
        count: batchCount,
      });
      signal?.throwIfAborted();
      if (visit(result.rows)) return;
    } finally {
      batchSeed.fill(0);
      clearDerivationResult(result);
    }
  }
}

/** What a search looks for: a payment address, or the value of named public result fields. */
export interface ResultTarget {
  readonly address: string;
  /** Compare named public result fields instead of the payment-address field. */
  readonly fieldKeys?: readonly string[];
  /**
   * A payment address tested by ownership alone: the adapter's keys of the searched account are
   * asked whether they own it (RuntimeCoinAdapter.ownedAddresses), which finds it at any index the
   * adapter's rows can have, beyond the range, and no row is derived for it.
   */
  readonly ownership?: true;
}

/** Every field of a derived row: its basic and advanced fields and those of its groups. */
export function rowFields(row: DerivationResult["rows"][number]): ResultField[] {
  return [
    ...row.basic,
    ...row.advanced,
    ...(row.groups ?? []).flatMap((group) => [...group.basic, ...group.advanced]),
  ];
}

/**
 * One key of a derived row: the row's own fields, or one of its groups, which hold the several keys
 * of one index of some types (a masternode's owner, voting, operator and Platform node keys, the
 * funding keys of one funding index, an identity's keys).
 */
export interface RowKey {
  /** The group's title, such as "Owner key"; undefined for the row's own fields. */
  readonly role?: string;
  /** Where the key is derived: the group's own path, or the row's. */
  readonly path: string;
  /** The fields that Basic mode shows. */
  readonly basic: readonly ResultField[];
  /** Every field, the Basic ones first. */
  readonly fields: readonly ResultField[];
}

/**
 * The derivation path of a row's group, which the group names in its field `<group key>Path`, as
 * every searched type with groups does (the Dash masternode, identity and identity funding keys);
 * the row's own path is only the prefix that its groups share.
 */
function groupPath(group: ResultFieldGroup): string {
  const key = `${group.key}Path`;
  return defined([...group.basic, ...group.advanced].find((field) => field.key === key)).value;
}

/** The keys of `row`: its own fields, then each of its groups in order. */
export function rowKeys(row: DerivedRow): RowKey[] {
  return [
    { path: row.path, basic: row.basic, fields: [...row.basic, ...row.advanced] },
    ...(row.groups ?? []).map((group) => ({
      role: group.title,
      path: groupPath(group),
      basic: group.basic,
      fields: [...group.basic, ...group.advanced],
    })),
  ];
}

/**
 * The typed `address` in the form the rows of `adapter` write it, as the build's Wallet Matcher
 * reads it for that type (a CashAddr with its prefix, a Bech32 address or a Hedera alias in lower
 * case), and a Zcash unified address, which the Matcher splits into its receivers, in lower case;
 * the text as typed when no recognizer reads it for that type, such as an address of another type
 * or a text with a wrong checksum, which then matches only by the coin's own rule where it has one
 * (Ethereum's case-free hex), else letter for letter. The rows of a stablecoin entry, and the
 * Matcher's targets, are its host coin's.
 */
export function searchedAddress(
  detect: WalletMatcherTargetDetector,
  address: string,
  network: NetworkName,
  adapter: { readonly id: string; readonly token?: { readonly hostAdapterId: string } },
): string {
  const adapterId = adapter.token?.hostAdapterId ?? adapter.id;
  let targets: readonly { normalized: string; adapterIds: readonly string[]; receiver?: string }[];
  try {
    targets = detect(address, network, false);
  } catch {
    return address;
  }
  // A unified address gives one target per receiver: none of them is the text the rows show, which
  // write the address itself in lower case, as Bech32m allows.
  if (
    targets.length > 0 &&
    targets.every(({ receiver }) => receiver !== undefined) &&
    targets.some(({ adapterIds }) => adapterIds.includes(adapterId))
  )
    return address.toLowerCase();
  const own = targets.filter(
    ({ adapterIds, receiver }) => receiver === undefined && adapterIds.includes(adapterId),
  );
  const [only, ...more] = own;
  return only !== undefined && more.length === 0 ? only.normalized : address;
}

/**
 * Whether the derived `value` is `address`: by the coin's own rule where it has one (Ethereum's
 * case-free hex, TON's forms), otherwise letter for letter. A typed address that a recognizer of the
 * build reads arrives in the form the rows write it (searchedAddress), and a Matcher target too.
 */
function sameAddress(
  adapter: Pick<RuntimeCoinAdapter, "addressesEqual">,
  value: string,
  address: string,
): boolean {
  return adapter.addressesEqual?.(value, address) ?? value === address;
}

/**
 * The field of `fields` that holds `target`: the payment address, or with `fieldKeys` any field it
 * names (a masternode's owner and voting addresses, a Dash identity's key hash). An address field
 * is compared by sameAddress; any other field is a hex value, such as a key hash or a fingerprint,
 * whose letter case carries nothing. The one comparison of the search and of the reveal that
 * re-derives what it found (AUD-024 family 26).
 */
export function matchedTargetField(
  adapter: Pick<RuntimeCoinAdapter, "addressesEqual" | "fieldRoles">,
  fields: readonly ResultField[],
  target: ResultTarget,
): ResultField | undefined {
  const { fieldKeys, address } = target;
  return fields.find((field) => {
    const { key, role, value } = field;
    if (fieldKeys === undefined ? role !== "paymentAddress" : !fieldKeys.includes(key))
      return false;
    return isAddressField(field, adapter.fieldRoles.addresses)
      ? sameAddress(adapter, value, address)
      : value.toLowerCase() === address.toLowerCase();
  });
}

/**
 * The first of `keys` (rowKeys) with a field that holds `target`, by matchedTargetField, and that
 * field; undefined when no key holds it.
 */
export function matchedRowKey(
  adapter: Pick<RuntimeCoinAdapter, "addressesEqual" | "fieldRoles">,
  keys: readonly RowKey[],
  target: ResultTarget,
): { readonly key: RowKey; readonly field: ResultField } | undefined {
  for (const key of keys) {
    const field = matchedTargetField(adapter, key.fields, target);
    if (field !== undefined) return { key, field };
  }
  return undefined;
}

/**
 * Why the rows of `adapter` cannot be searched for a known address, in words a page shows, or
 * undefined when they can: a type whose rows hold no payment address, and one with a single key,
 * whose addresses the results show in full.
 */
export function addressSearchRefusal(
  adapter: Pick<RuntimeCoinAdapter, "label" | "fieldRoles" | "rangeControl">,
): string | undefined {
  if (adapter.fieldRoles.addresses.length === 0)
    return `${adapter.label} gives keys, not payment addresses, so it has no address to search for.`;
  if (adapter.rangeControl === false)
    return `${adapter.label} has one key; the results show all of its addresses.`;
  return undefined;
}

export async function findDerivedAddress(
  adapter: RuntimeCoinAdapter,
  baseInput: Omit<CoinDerivationInput, "start" | "count">,
  expectedAddress: string,
  start: number,
  count: number,
  signal?: AbortSignal,
): Promise<AddressSearchMatch | null> {
  const expected = expectedAddress.trim();
  if (expected.length === 0) throw new Error("Enter an expected address to search for.");
  assertSearchRange(adapter, start, count);
  let match: AddressSearchMatch | null = null;
  await visitDerivedRows(adapter, baseInput, start, count, signal, (rows) => {
    for (const row of rows) {
      const address = row.basic.find(({ key }) => key === "address")?.value;
      if (address !== undefined && sameAddress(adapter, address, expected)) {
        match = { index: row.index, path: row.path, address };
        return true;
      }
    }
    return false;
  });
  return match;
}

/** One address to search for, with the `id` that pairs it with its result. */
export interface AddressSearchRequest extends ResultTarget {
  readonly id: string;
}

/** The row that the request `id` found. */
export interface AddressSearchResult extends AddressSearchMatch {
  readonly id: string;
}

/**
 * The rows that the adapter's ownership test finds for `requests` in the input's account; the test
 * receives its own copy of the seed, wiped once it answers.
 */
function ownedRows(
  adapter: RuntimeCoinAdapter,
  baseInput: Omit<CoinDerivationInput, "start" | "count">,
  requests: readonly AddressSearchRequest[],
): AddressSearchResult[] {
  if (requests.length === 0 || adapter.ownedAddresses === undefined) return [];
  const seed = baseInput.seed.slice();
  try {
    const rows = adapter.ownedAddresses(
      { ...baseInput, seed },
      requests.map(({ address }) => address),
    );
    return requests.flatMap((request, at) => {
      const row = rows[at];
      return row === null || row === undefined
        ? []
        : [{ id: request.id, ...row, address: request.address }];
    });
  } finally {
    seed.fill(0);
  }
}

/**
 * Resolves every requested address: one compared by ownership (ResultTarget.ownership) by the
 * adapter's keys, at any index the adapter's rows can have, and every other by the rows of the
 * range, derived once and only when such a request remains.
 */
export async function findDerivedAddresses(
  adapter: RuntimeCoinAdapter,
  baseInput: Omit<CoinDerivationInput, "start" | "count">,
  requests: readonly AddressSearchRequest[],
  start: number,
  count: number,
  signal?: AbortSignal,
): Promise<AddressSearchResult[]> {
  if (requests.length === 0) throw new Error("Enter at least one expected address.");
  assertSearchRange(adapter, start, count);
  const matches = ownedRows(
    adapter,
    baseInput,
    requests.filter(({ ownership }) => ownership === true),
  );
  const remaining = new Map(
    requests.filter(({ ownership }) => ownership !== true).map((request) => [request.id, request]),
  );
  if (remaining.size === 0) return matches;
  await visitDerivedRows(adapter, baseInput, start, count, signal, (rows) => {
    for (const row of rows) {
      const keys = rowKeys(row);
      for (const [id, request] of remaining) {
        const matched = matchedRowKey(adapter, keys, request);
        if (matched === undefined) continue;
        const { key, field } = matched;
        matches.push({
          id,
          index: row.index,
          path: key.path,
          address: field.value,
          ...(key.role === undefined ? {} : { role: key.role }),
        });
        remaining.delete(id);
      }
    }
    return remaining.size === 0;
  });
  return matches;
}
