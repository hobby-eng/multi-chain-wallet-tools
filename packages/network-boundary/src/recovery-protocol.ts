import type {
  DashCoreTransactionView,
  DashRecoveryRequestInput,
  IdentityLookupView,
  PlatformAddressBatchView,
  PlatformHistorySummaryView,
  RecoveryNetwork,
  ShieldedPageView,
} from "./dash-recovery-protocol.js";
import type {
  AccountStatesView,
  EvmAccountBatchView,
  RecoveryHistory,
  UtxoAddressView,
} from "./data-types.js";
import type { PublicRecoveryRequestInput } from "./public-recovery-protocol.js";
import type { NetworkBoundaryPortMessage, NetworkBoundaryResponse } from "./transport-protocol.js";

/**
 * The network operations that the Scanner's vault asks of the Network Worker, one method per
 * operation. A failed operation rejects with the worker's message; `signal` cancels a request.
 */
export interface RecoveryNetworkApi {
  ping(signal?: AbortSignal): Promise<string>;
  coreStatus(network: RecoveryNetwork, signal?: AbortSignal): Promise<unknown>;
  coreTip(network: RecoveryNetwork, signal?: AbortSignal): Promise<unknown>;
  coreAddressInfo(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<unknown>;
  coreAddressHistory(
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<unknown>;
  coreTransaction(
    network: RecoveryNetwork,
    hash: string,
    signal?: AbortSignal,
  ): Promise<DashCoreTransactionView>;
  platformAddresses(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<PlatformAddressBatchView>;
  platformAddressHistory(
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<PlatformHistorySummaryView>;
  platformIdentityByPublicKeyHash(
    network: RecoveryNetwork,
    publicKeyHashHex: string,
    signal?: AbortSignal,
  ): Promise<IdentityLookupView>;
  platformIdentityHistory(
    network: RecoveryNetwork,
    identifier: string,
    signal?: AbortSignal,
  ): Promise<PlatformHistorySummaryView>;
  shieldedPage(
    network: RecoveryNetwork,
    startPosition: string,
    count: number,
    signal?: AbortSignal,
  ): Promise<ShieldedPageView>;
  /** The history of an address of `coin`: Bitcoin, or an EVM network with a history endpoint. */
  addressHistory(
    coin: string,
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<RecoveryHistory>;
  utxoAddresses(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<UtxoAddressView[]>;
  /** Balances and nonces on one EVM network (`coin`, its EVM network table id) at one height. */
  evmAccounts(
    coin: string,
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<EvmAccountBatchView>;
  /** Balances and states of an account coin's addresses (`coin`, its account coin table id). */
  accountStates(
    coin: string,
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<AccountStatesView>;
}

/**
 * Sends one request of the protocol and resolves with its answer: how an operation that only some
 * builds compose (Cardano's) is asked, from a module that only those builds hold, so that the
 * shared client names no coin's operation of its own.
 */
export interface NetworkRequestInvoker {
  /** The answer as it crossed the boundary, which the caller checks before it uses it. */
  invoke(request: RecoveryNetworkRequestInput, signal?: AbortSignal): Promise<unknown>;
}

export type RecoveryNetworkRequestInput =
  | { operation: "ping"; payload: Record<string, never> }
  | DashRecoveryRequestInput
  | PublicRecoveryRequestInput;

type WithRequestId<T> = T extends RecoveryNetworkRequestInput ? T & { id: string } : never;
/**
 * One request over the network channel: an operation, its payload and the `id` that pairs it with
 * its response.
 */
export type RecoveryNetworkRequest = WithRequestId<RecoveryNetworkRequestInput>;
export type RecoveryNetworkResponse = NetworkBoundaryResponse;
export type RecoveryNetworkPortMessage = NetworkBoundaryPortMessage<RecoveryNetworkRequest>;
