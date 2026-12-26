// The addresses and unspent outputs under one Cardano stake key, sorted in the vault, which holds the
// keys: an address whose payment credential is one of the account's own payment keys (roles 0 and
// 1), a script's, or another key's. Another key's is a "mangled" address that names this stake key
// with someone else's payment key, or this phrase's key past the bound below. Only ADA at own keys
// counts in the total; the rest is shown apart.
import { cardanoPaymentCredential, readCardanoMainnetAddress } from "@ckd/coins/cardano/address.js";
import { CARDANO_PAYMENT_ROLES, CardanoSeedKeys } from "@ckd/coins/cardano/addresses.js";
import type {
  CardanoAssetView,
  CardanoStakeAccountDetailView,
} from "@ckd/network-boundary/data-types.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import { ADDRESS_DISCOVERY_GAP } from "../../address-gap.js";

/** Who holds an address under the stake key. */
export type CardanoAddressOwner =
  | { readonly kind: "own"; readonly role: number; readonly index: number }
  | { readonly kind: "script" }
  | { readonly kind: "other" };

/** One address under the stake key: its owner, whether it is a pointer address, what it holds. */
export interface CardanoClassifiedAddress {
  readonly address: string;
  readonly owner: CardanoAddressOwner;
  readonly pointer: boolean;
  readonly lovelace: bigint;
  readonly outputs: number;
}

/** The lovelace and native assets of one kind of owner. */
export interface CardanoHoldings {
  lovelace: bigint;
  /** Quantity by unit (policy id ‖ asset name, hex). */
  readonly assets: Map<string, bigint>;
}

/** What one stake key's addresses and outputs hold, by owner. */
export interface CardanoStakeKeyHoldings {
  readonly addresses: readonly CardanoClassifiedAddress[];
  readonly own: CardanoHoldings;
  readonly script: CardanoHoldings;
  readonly other: CardanoHoldings;
}

/** A role and index of the account's payment key, by the key's hash. */
interface PaymentKeyPlace {
  readonly role: number;
  readonly index: number;
}

/**
 * How many payment key indices are searched in one account, from 0. An address past them is shown at
 * another key and the scan is partial, so that an account with many addresses cannot hold the page
 * for long.
 */
export const CARDANO_PAYMENT_KEY_CEILING = 2_000;

/** How many indices are derived between turns given back to the page. */
const DERIVATIONS_PER_TURN = 25;

/**
 * The payment keys of one account of one root, derived from index 0 upward as far as needed: both
 * roles in step, until a hash is found or the index reaches the bound.
 */
export class CardanoPaymentKeys {
  readonly #keys: CardanoSeedKeys;
  readonly #account: number;
  readonly #signal: AbortSignal;
  readonly #places = new Map<string, PaymentKeyPlace>();
  #next = 0;

  constructor(keys: CardanoSeedKeys, account: number, signal: AbortSignal) {
    this.#keys = keys;
    this.#account = account;
    this.#signal = signal;
  }

  /** The place of the key whose hash is `hash`, looked for below `bound`; undefined past it. */
  async find(hash: string, bound: number): Promise<PaymentKeyPlace | undefined> {
    for (;;) {
      const place = this.#places.get(hash);
      if (place !== undefined || this.#next >= bound) return place;
      if (this.#next % DERIVATIONS_PER_TURN === 0) {
        // The shared posted-message turn: a timer turn slows to one a minute in a background tab, and a
        // search to the ceiling takes 80 of them (R68 Scanner/Viewer M-1).
        await BrowserTurn.yield();
        if (this.#signal.aborted) throw new DOMException("Cardano scan cancelled.", "AbortError");
      }
      const index = this.#next;
      for (const role of CARDANO_PAYMENT_ROLES)
        this.#places.set(this.#keys.paymentKeyHash(this.#account, role, index), { role, index });
      this.#next += 1;
    }
  }

  /** How far the keys were derived. */
  get derived(): number {
    return this.#next;
  }
}

const holdings = (): CardanoHoldings => ({ lovelace: 0n, assets: new Map() });

/** Adds `lovelace` and `assets` to `into`. */
function add(into: CardanoHoldings, lovelace: bigint, assets: readonly CardanoAssetView[]): void {
  into.lovelace += lovelace;
  for (const { unit, quantity } of assets)
    into.assets.set(unit, (into.assets.get(unit) ?? 0n) + BigInt(quantity));
}

/** The addresses of `detail`: those the provider lists and those of its outputs. */
function listedAddresses(detail: CardanoStakeAccountDetailView): string[] {
  return [...new Set([...detail.addresses, ...detail.utxos.map(({ address }) => address)])];
}

/**
 * The bound of the payment key index in one account whose stake keys have `details`: 20 keys past
 * each address listed under any of them, so that a wallet's own keys are found even far apart, up to
 * the ceiling, which a mangled address list cannot push further. One bound for the whole account, so
 * that an address's owner does not depend on the order in which its stake keys are read.
 */
export function paymentKeyBound(details: readonly CardanoStakeAccountDetailView[]): {
  readonly bound: number;
  readonly capped: boolean;
} {
  const listed = new Set(details.flatMap(listedAddresses)).size;
  const wanted = ADDRESS_DISCOVERY_GAP * (listed + 1);
  return {
    bound: Math.min(wanted, CARDANO_PAYMENT_KEY_CEILING),
    capped: wanted > CARDANO_PAYMENT_KEY_CEILING,
  };
}

/** The owner of `address` among the account's keys `keys`, looked for below `bound`. */
async function ownerOf(
  address: string,
  keys: CardanoPaymentKeys,
  bound: number,
): Promise<CardanoAddressOwner> {
  const credential = cardanoPaymentCredential(address);
  // The vault's check admitted only addresses that name the stake key, so each has a credential.
  if (credential === undefined) return { kind: "other" };
  if (credential.script) return { kind: "script" };
  const place = await keys.find(credential.hash, bound);
  return place === undefined ? { kind: "other" } : { kind: "own", ...place };
}

/** The addresses and outputs of `detail`, each address with its owner among `keys` below `bound`. */
export async function classifyStakeKey(
  detail: CardanoStakeAccountDetailView,
  keys: CardanoPaymentKeys,
  bound: number,
): Promise<CardanoStakeKeyHoldings> {
  const outputs = new Map<string, { lovelace: bigint; outputs: number }>();
  for (const utxo of detail.utxos) {
    const held = outputs.get(utxo.address) ?? { lovelace: 0n, outputs: 0 };
    held.lovelace += BigInt(utxo.lovelace);
    held.outputs += 1;
    outputs.set(utxo.address, held);
  }
  const listed = listedAddresses(detail);
  const owners = new Map<string, CardanoAddressOwner>();
  for (const address of listed) owners.set(address, await ownerOf(address, keys, bound));
  // Every output's address is listed above.
  const owner = (address: string): CardanoAddressOwner => owners.get(address) ?? { kind: "other" };
  const result = { own: holdings(), script: holdings(), other: holdings() };
  for (const utxo of detail.utxos)
    add(result[owner(utxo.address).kind], BigInt(utxo.lovelace), utxo.assets);
  return {
    ...result,
    addresses: listed.map((address) => ({
      address,
      owner: owner(address),
      pointer: readCardanoMainnetAddress(address)?.kind === "pointer",
      lovelace: outputs.get(address)?.lovelace ?? 0n,
      outputs: outputs.get(address)?.outputs ?? 0,
    })),
  };
}

/** The path of an own address's payment key. */
export function ownKeyPath(account: number, owner: CardanoAddressOwner): string | undefined {
  return owner.kind === "own" ? CardanoSeedKeys.path(account, owner.role, owner.index) : undefined;
}
