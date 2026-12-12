// The Scanner's Network Worker side of its two Cardano operations: their payloads checked before
// any request (exact keys, mainnet, canonical stake addresses, a batch of 1 to 10, a provider key
// of the mainnet shape), and one Blockfrost reader that keeps one pace and Blockfrost's stops (a
// project's after its 402, every project's after a 418) for every scan the worker serves. The key
// reaches the reader as a ProviderKey and leaves only as the header of its requests; a refusal
// names the field, never its value.
import { RECOVERY_CARDANO_STAKE_BATCH } from "@ckd/network-boundary/data-types.js";
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
} from "@ckd/network-boundary/data-types.js";
import type { RevealedOnRequest } from "@ckd/network-boundary/public-recovery-protocol.js";
import { exactNetworkPayload } from "@ckd/network-boundary/request-validation.js";
import { readCardanoMainnetAddress } from "@ckd/coins/cardano/address.js";
import { BlockfrostReader } from "./blockfrost.js";
import { CARDANO_ERRORS } from "./cardano-facts.js";
import { ProviderKey } from "./provider-key.js";

/** Refuses a network other than mainnet, the only one the Cardano reads serve. */
function assertMainnet(value: unknown): void {
  if (value !== "mainnet") throw new Error("Cardano network must be mainnet.");
}

/** Refuses a value that is not a canonical stake address (stake1…). */
function assertStakeAddress(value: unknown): void {
  if (typeof value !== "string" || readCardanoMainnetAddress(value)?.kind !== "reward")
    throw CARDANO_ERRORS.address("stake address (stake1…)");
}

/** The provider key of a payload, refused as ProviderKey refuses it unless it has the mainnet shape. */
function providerKeyOf(value: unknown): ProviderKey {
  if (typeof value !== "string") throw CARDANO_ERRORS.keyShape();
  return new ProviderKey(value);
}

/** The payload of cardano.stake-accounts: mainnet, 1 to 10 stake addresses, the provider key. */
export function validateCardanoStakeAccountsPayload(value: unknown): void {
  const body = exactNetworkPayload(value, ["network", "stakeAddresses", "providerKey"]);
  assertMainnet(body.network);
  const { stakeAddresses } = body;
  if (
    !Array.isArray(stakeAddresses) ||
    stakeAddresses.length < 1 ||
    stakeAddresses.length > RECOVERY_CARDANO_STAKE_BATCH
  )
    throw CARDANO_ERRORS.batch();
  for (const stakeAddress of stakeAddresses) assertStakeAddress(stakeAddress);
  providerKeyOf(body.providerKey);
}

/** The payload of cardano.stake-account-detail: mainnet, one stake address, the provider key. */
export function validateCardanoStakeAccountDetailPayload(value: unknown): void {
  const body = exactNetworkPayload(value, ["network", "stakeAddress", "providerKey"]);
  assertMainnet(body.network);
  assertStakeAddress(body.stakeAddress);
  providerKeyOf(body.providerKey);
}

/** The provider key of a validated payload, as the worker's executor passes it to the service. */
export const payloadProviderKey = (text: string): ProviderKey => providerKeyOf(text);

/** The two Cardano reads of the Scanner's Network Worker, through one Blockfrost reader. */
export class CardanoStakeService {
  readonly #reader = new BlockfrostReader();

  async stakeAccounts(
    network: string,
    stakeAddresses: readonly string[],
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountView[]> {
    assertMainnet(network);
    return this.#reader.stakeAccounts(stakeAddresses, providerKeyOf(key.reveal()), signal);
  }

  async stakeAccountDetail(
    network: string,
    stakeAddress: string,
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountDetailView> {
    assertMainnet(network);
    return this.#reader.stakeAccountDetail(stakeAddress, providerKeyOf(key.reveal()), signal);
  }
}
