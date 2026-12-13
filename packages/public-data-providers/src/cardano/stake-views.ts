// The answers of the Scanner's two Cardano operations checked again where they arrive, in the vault:
// the Network Worker's reader checked the provider's answers already, and what crossed the boundary
// must still be what the vault asked for, of the form the chain allows. A refusal is a coded
// cardano.response named from a fixed description, never with a value it refused.
import { MAX_UINT256 } from "@ckd/core/numeric-limits.js";
import { isUint256Decimal } from "@ckd/core/numeric-limits.js";
import type {
  CardanoAssetView,
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
  CardanoUtxoView,
} from "@ckd/network-boundary/data-types.js";
import { addressUnder, isAssetUnit, isDrep, isHash, isPoolId } from "./blockfrost-answers.js";
import {
  CARDANO_ERRORS,
  CARDANO_FACTS,
  MAX_LOVELACE,
  MAX_OUTPUT_ASSET_QUANTITY,
} from "./cardano-facts.js";

const ACCOUNT_KEYS = [
  "stakeAddress",
  "seen",
  "registered",
  "controlled",
  "withdrawable",
  "pool",
  "drep",
] as const;
const DETAIL_KEYS = [
  "stakeAddress",
  "height",
  "addresses",
  "addressesComplete",
  "utxos",
  "utxosComplete",
] as const;
const UTXO_KEYS = ["address", "txHash", "outputIndex", "lovelace", "assets"] as const;
const ASSET_KEYS = ["unit", "quantity"] as const;
/** The most entries a list under a stake key holds: CARDANO_FACTS.maxPages full pages. */
const MAX_LIST = CARDANO_FACTS.maxPages * CARDANO_FACTS.pageSize;

/** The coded refusal of an answer that is `what`. */
const refused = (what: string) => CARDANO_ERRORS.response(`${what} from the network boundary`);

/**
 * Whether `value` is a plain object with exactly `keys` among all its own keys (symbols and
 * non-enumerable ones too), as an answer that crossed the boundary as a structured clone is.
 */
function hasExactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Object.getPrototypeOf(value) !== Object.prototype
  )
    return false;
  const own = Reflect.ownKeys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

/** Whether `value` is decimal text of an integer from 0 to `ceiling`. */
const decimalAtMost = (value: unknown, ceiling: bigint): value is string =>
  isUint256Decimal(value) && BigInt(value) <= ceiling;

/** Whether `value` is the state of `stakeAddress` as cardano.stake-accounts answers it. */
function isAccountOf(value: unknown, stakeAddress: string): value is CardanoStakeAccountView {
  if (!hasExactKeys(value, ACCOUNT_KEYS) || value.stakeAddress !== stakeAddress) return false;
  const { seen, registered, controlled, withdrawable, pool, drep } = value;
  if (typeof seen !== "boolean" || typeof registered !== "boolean") return false;
  if (!decimalAtMost(controlled, MAX_LOVELACE) || !decimalAtMost(withdrawable, MAX_LOVELACE))
    return false;
  if (!(pool === null || isPoolId(pool)) || !(drep === null || isDrep(drep))) return false;
  // An account the chain never saw holds nothing and delegates nothing.
  return (
    seen ||
    (!registered && controlled === "0" && withdrawable === "0" && pool === null && drep === null)
  );
}

/** The states of `stakeAddresses` that cardano.stake-accounts answered, one per address, in order. */
export function assertCardanoStakeAccountsView(
  stakeAddresses: readonly string[],
  value: unknown,
): CardanoStakeAccountView[] {
  if (
    !Array.isArray(value) ||
    value.length !== stakeAddresses.length ||
    !stakeAddresses.every((stakeAddress, index) => isAccountOf(value[index], stakeAddress))
  )
    throw refused("stake accounts other than those asked for");
  // Each entry was checked above.
  return value as CardanoStakeAccountView[];
}

/** Whether `value` is a list of native assets with unique units, each within one output's ceiling. */
function isAssetList(value: unknown): value is CardanoAssetView[] {
  if (!Array.isArray(value)) return false;
  const units = new Set<string>();
  for (const asset of value) {
    if (!hasExactKeys(asset, ASSET_KEYS) || !isAssetUnit(asset.unit) || units.has(asset.unit))
      return false;
    if (!decimalAtMost(asset.quantity, MAX_OUTPUT_ASSET_QUANTITY)) return false;
    units.add(asset.unit);
  }
  return true;
}

/** Whether `value` is an unspent output at an address listed under `stakeAddress`. */
function isUtxoUnder(value: unknown, stakeAddress: string): value is CardanoUtxoView {
  if (!hasExactKeys(value, UTXO_KEYS)) return false;
  const { address, txHash, outputIndex, lovelace, assets } = value;
  try {
    addressUnder(address, stakeAddress);
  } catch {
    // The coded refusal names no value; this check names its own.
    return false;
  }
  return (
    isHash(txHash) &&
    Number.isSafeInteger(outputIndex) &&
    Number(outputIndex) >= 0 &&
    decimalAtMost(lovelace, MAX_LOVELACE) &&
    isAssetList(assets)
  );
}

/** Whether every entry of `values` has a distinct `identity`. */
function distinct<T>(values: readonly T[], identity: (value: T) => string): boolean {
  return new Set(values.map(identity)).size === values.length;
}

/**
 * The addresses and unspent outputs under `stakeAddress` that cardano.stake-account-detail
 * answered: every address a base address of that stake key or a pointer address, each once; every
 * output at one of them, each (transaction, index) once, and at a listed address when the list is
 * complete; within the pages' bound.
 */
export function assertCardanoStakeAccountDetailView(
  stakeAddress: string,
  value: unknown,
): CardanoStakeAccountDetailView {
  if (
    !hasExactKeys(value, DETAIL_KEYS) ||
    value.stakeAddress !== stakeAddress ||
    !decimalAtMost(value.height, MAX_UINT256) ||
    typeof value.addressesComplete !== "boolean" ||
    typeof value.utxosComplete !== "boolean"
  )
    throw refused("a stake account's detail other than the one asked for");
  const { addresses, utxos } = value;
  if (
    !Array.isArray(addresses) ||
    addresses.length > MAX_LIST ||
    !addresses.every((address) => {
      try {
        return addressUnder(address, stakeAddress) === address;
      } catch {
        return false;
      }
    }) ||
    !distinct(addresses as string[], (address) => address)
  )
    throw refused("an address list of another stake account");
  if (
    !Array.isArray(utxos) ||
    utxos.length > MAX_LIST ||
    !utxos.every((utxo) => isUtxoUnder(utxo, stakeAddress)) ||
    !distinct(utxos as CardanoUtxoView[], ({ txHash, outputIndex }) => `${txHash}#${outputIndex}`)
  )
    throw refused("unspent outputs of another stake account");
  // A complete address list names every address that holds one of the outputs.
  const listed = new Set(addresses as string[]);
  if (
    value.addressesComplete &&
    !(utxos as CardanoUtxoView[]).every(({ address }) => listed.has(address))
  )
    throw refused("an unspent output at an address the stake key does not list");
  // The keys and every value were checked above.
  return value as unknown as CardanoStakeAccountDetailView;
}
