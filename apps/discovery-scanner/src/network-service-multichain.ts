import { CardanoStakeService } from "@ckd/public-data-providers/cardano/stake-service.js";
import { PublicMultiChainDataService } from "@ckd/public-data-providers/multi-chain-service.js";
import type {
  AccountStatesView,
  EvmAccountBatchView,
  RecoveryHistory,
  UtxoAddressView,
} from "@ckd/public-data-providers/types.js";
import { DirectRecoveryNetworkService } from "./network-service.js";
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
  CardanoStakeNetworkApi,
  RecoveryNetwork,
  RevealedOnRequest,
} from "@ckd/network-boundary/protocol.js";

export class MultiChainRecoveryNetworkService
  extends DirectRecoveryNetworkService
  implements CardanoStakeNetworkApi
{
  readonly #public = new PublicMultiChainDataService();
  readonly #cardano = new CardanoStakeService();

  override addressHistory(
    coin: string,
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<RecoveryHistory> {
    return this.#public.addressHistory(coin, network, address, signal);
  }

  override utxoAddresses(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<UtxoAddressView[]> {
    return this.#public.utxoAddresses(network, addresses, signal);
  }

  override evmAccounts(
    coin: string,
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<EvmAccountBatchView> {
    return this.#public.evmAccounts(coin, network, addresses, signal);
  }

  override accountStates(
    coin: string,
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<AccountStatesView> {
    return this.#public.accountStates(coin, network, addresses, signal);
  }

  cardanoStakeAccounts(
    network: RecoveryNetwork,
    stakeAddresses: string[],
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountView[]> {
    return this.#cardano.stakeAccounts(network, stakeAddresses, key, signal);
  }

  cardanoStakeAccountDetail(
    network: RecoveryNetwork,
    stakeAddress: string,
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountDetailView> {
    return this.#cardano.stakeAccountDetail(network, stakeAddress, key, signal);
  }
}
