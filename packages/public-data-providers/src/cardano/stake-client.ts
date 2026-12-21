// The vault's side of the Scanner's two Cardano operations: their requests built through the
// boundary's request invoker, the provider key revealed into the payload alone, and their answers
// checked again before anything uses them (stake-views.ts). Only builds with Cardano hold this
// module, so the shared client names no Cardano operation.
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
} from "@ckd/network-boundary/data-types.js";
import type {
  CardanoStakeNetworkApi,
  RevealedOnRequest,
} from "@ckd/network-boundary/public-recovery-protocol.js";
import type { NetworkRequestInvoker } from "@ckd/network-boundary/recovery-protocol.js";
import type { NetworkName } from "@ckd/core/types.js";
import {
  assertCardanoStakeAccountDetailView,
  assertCardanoStakeAccountsView,
} from "./stake-views.js";

/**
 * The vault's client of the Scanner's two Cardano stake operations. It reveals the provider key
 * into the request payload only, and checks each answer against the addresses asked; a malformed
 * answer throws.
 */
export class CardanoStakeClient implements CardanoStakeNetworkApi {
  readonly #invoker: NetworkRequestInvoker;

  constructor(invoker: NetworkRequestInvoker) {
    this.#invoker = invoker;
  }

  async cardanoStakeAccounts(
    network: NetworkName,
    stakeAddresses: string[],
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountView[]> {
    // The addresses as asked, which a caller's later change cannot alter.
    const asked = [...stakeAddresses];
    const answer = await this.#invoker.invoke(
      {
        operation: "cardano.stake-accounts",
        payload: { network, stakeAddresses: [...asked], providerKey: key.reveal() },
      },
      signal,
    );
    return assertCardanoStakeAccountsView(asked, answer);
  }

  async cardanoStakeAccountDetail(
    network: NetworkName,
    stakeAddress: string,
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountDetailView> {
    const answer = await this.#invoker.invoke(
      {
        operation: "cardano.stake-account-detail",
        payload: { network, stakeAddress, providerKey: key.reveal() },
      },
      signal,
    );
    return assertCardanoStakeAccountDetailView(stakeAddress, answer);
  }
}
