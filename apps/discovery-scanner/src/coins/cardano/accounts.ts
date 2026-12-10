// Cardano's stake accounts as the vault reads them through the Network Worker: the stake keys of a
// root's accounts, each account's /2/0 through a post-use gap of accounts and the further stake keys
// of a used account (Lace's multi-delegation) through a short look-ahead, and the addresses and
// unspent outputs under each stake key the chain has seen. Only stake addresses cross the
// boundary, with the person's provider key inside the Cardano operations' own payloads.
import { BIP32_BRANCH_SIZE } from "@ckd/core/bip32-limits.js";
import type { CardanoSeedKeys } from "@ckd/coins/cardano/addresses.js";
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
} from "@ckd/network-boundary/data-types.js";
import type {
  CardanoStakeNetworkApi,
  NetworkRequestInvoker,
  RevealedOnRequest,
} from "@ckd/network-boundary/protocol.js";
import { CardanoStakeClient } from "@ckd/public-data-providers/cardano/stake-client.js";
import { RECOVERY_CARDANO_STAKE_BATCH } from "@ckd/network-boundary/protocol.js";
import { AddressGapTracker } from "../../address-gap.js";
import { scanBranch } from "../../address-book.js";
import type { RecoveryNetworkGateway } from "../../network-gateway.js";
import type { RecoveryScanContext } from "../../types.js";
import { CARDANO_STAKE_KEY_LOOKAHEAD } from "./coin.js";

/** Cardano's only network. */
const NETWORK = "mainnet";

/**
 * The Cardano reads of a scan's network API: the vault's client asks them through its request
 * invoker; a development service or a test may serve them itself.
 */
export function cardanoNetwork(api: RecoveryScanContext["networkApi"]): CardanoStakeNetworkApi {
  const served = api as Partial<CardanoStakeNetworkApi> & Partial<NetworkRequestInvoker>;
  if (typeof served.invoke === "function")
    return new CardanoStakeClient(served as NetworkRequestInvoker);
  if (
    typeof served.cardanoStakeAccounts === "function" &&
    typeof served.cardanoStakeAccountDetail === "function"
  )
    return served as CardanoStakeNetworkApi;
  throw new Error("This build cannot read Cardano stake accounts.");
}

/** One stake key that the chain has seen, with its account state. */
export interface SeenStakeKey {
  readonly account: number;
  readonly stakeIndex: number;
  readonly state: CardanoStakeAccountView;
}

/** The stake accounts of one scan, read through its gateway with the person's provider key. */
export class CardanoStakeReads {
  readonly #gateway: RecoveryNetworkGateway;
  readonly #network: CardanoStakeNetworkApi;
  readonly #key: RevealedOnRequest;
  readonly #signal: AbortSignal;
  /** The heights the detail reads were made at, for the section's proof. */
  #lowest: bigint | null = null;
  #highest: bigint | null = null;
  readonly gap = new AddressGapTracker();
  /** How many stake addresses were looked up. */
  looked = 0;

  constructor(
    gateway: RecoveryNetworkGateway,
    network: CardanoStakeNetworkApi,
    key: RevealedOnRequest,
    signal: AbortSignal,
  ) {
    this.#gateway = gateway;
    this.#network = network;
    this.#key = key;
    this.#signal = signal;
  }

  /** The states of `stakeAddresses`, in their order; the guard checks the public part only. */
  async states(stakeAddresses: readonly string[]): Promise<CardanoStakeAccountView[]> {
    this.looked += stakeAddresses.length;
    return this.#gateway.runPublic(
      { network: NETWORK, stakeAddresses },
      "cardano.stake-accounts",
      () =>
        this.#network.cardanoStakeAccounts(NETWORK, [...stakeAddresses], this.#key, this.#signal),
      this.#signal,
    );
  }

  /** The addresses and unspent outputs under the seen stake address `stakeAddress`. */
  async detail(stakeAddress: string): Promise<CardanoStakeAccountDetailView> {
    const detail = await this.#gateway.runPublic(
      { network: NETWORK, stakeAddress },
      "cardano.stake-account-detail",
      () => this.#network.cardanoStakeAccountDetail(NETWORK, stakeAddress, this.#key, this.#signal),
      this.#signal,
    );
    const height = BigInt(detail.height);
    if (this.#lowest === null || height < this.#lowest) this.#lowest = height;
    if (this.#highest === null || height > this.#highest) this.#highest = height;
    return detail;
  }

  /** The lowest and highest heights of the detail reads; null before any. */
  get heights(): { lowest: bigint | null; highest: bigint | null } {
    return { lowest: this.#lowest, highest: this.#highest };
  }

  /**
   * The seen stake keys of `keys` from the account `first` on: each account's /2/0 through the
   * post-use gap of accounts, and under each used account its /2/1, /2/2, … through the look-ahead.
   * `progress` hears the stake addresses looked up so far.
   */
  async seenStakeKeys(
    keys: CardanoSeedKeys,
    first: number,
    cancelled: string,
    progress: (looked: number) => void,
  ): Promise<SeenStakeKey[]> {
    const seen: SeenStakeKey[] = [];
    const used: number[] = [];
    await scanBranch({
      initial: 1,
      batchSize: RECOVERY_CARDANO_STAKE_BATCH,
      signal: this.#signal,
      cancelled,
      derive: (offset) => ({ account: first + offset, offset }),
      lookUp: async (chunk, target) => {
        const states = await this.states(
          chunk.map(({ account }) => keys.rewardAddress(account, 0)),
        );
        chunk.forEach(({ account, offset }, position) => {
          const state = states[position];
          if (state?.seen !== true) return;
          seen.push({ account, stakeIndex: 0, state });
          used.push(account);
          target = this.gap.extend(target, offset, BIP32_BRANCH_SIZE - first);
        });
        return { target, shown: [] };
      },
      show: () => undefined,
      progress: () => progress(this.looked),
    });
    for (const account of used)
      seen.push(...(await this.#furtherStakeKeys(keys, account, cancelled, progress)));
    return seen;
  }

  /** The seen stake keys /2/1, /2/2, … of `account`, until the look-ahead finds none. */
  async #furtherStakeKeys(
    keys: CardanoSeedKeys,
    account: number,
    cancelled: string,
    progress: (looked: number) => void,
  ): Promise<SeenStakeKey[]> {
    const seen: SeenStakeKey[] = [];
    const span = CARDANO_STAKE_KEY_LOOKAHEAD + 1;
    await scanBranch({
      initial: span,
      batchSize: RECOVERY_CARDANO_STAKE_BATCH,
      signal: this.#signal,
      cancelled,
      // Offset 0 is the stake key /2/1: /2/0 was read with the accounts.
      derive: (offset) => ({ stakeIndex: offset + 1, offset }),
      lookUp: async (chunk, target) => {
        const states = await this.states(
          chunk.map(({ stakeIndex }) => keys.rewardAddress(account, stakeIndex)),
        );
        chunk.forEach(({ stakeIndex, offset }, position) => {
          const state = states[position];
          if (state?.seen !== true) return;
          seen.push({ account, stakeIndex, state });
          target = Math.max(target, Math.min(offset + 1 + span, BIP32_BRANCH_SIZE - 1));
        });
        return { target, shown: [] };
      },
      show: () => undefined,
      progress: () => progress(this.looked),
    });
    return seen;
  }
}
