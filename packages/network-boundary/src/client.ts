import { onParentMessage } from "./iframe-protocol.js";
import { attachShellPort, onShellMessage } from "./shell-link.js";
import {
  RECOVERY_NETWORK_FATAL,
  RECOVERY_VAULT_CHANNEL,
  type AccountStatesView,
  type DashCoreTransactionView,
  type EvmAccountBatchView,
  type IdentityLookupView,
  type PlatformAddressBatchView,
  type PlatformHistorySummaryView,
  type RecoveryHistory,
  type RecoveryNetwork,
  type RecoveryNetworkApi,
  type RecoveryNetworkRequestInput,
  type NetworkRequestInvoker,
  type RecoveryNetworkResponse,
  type ShieldedPageView,
  type UtxoAddressView,
} from "./protocol.js";

interface PendingRequest {
  resolve(value: unknown): void;
  reject(cause: unknown): void;
  signal?: AbortSignal;
  abort?: () => void;
}

class NetworkBoundaryClient implements RecoveryNetworkApi, NetworkRequestInvoker {
  readonly #pending = new Map<string, PendingRequest>();
  #sequence = 0;
  #closed = false;

  constructor(readonly port: MessagePort) {
    port.addEventListener("message", (event: MessageEvent<RecoveryNetworkResponse>) =>
      this.#receive(event.data),
    );
    port.addEventListener("messageerror", () =>
      this.fail(new Error("Network boundary returned an unreadable message.")),
    );
    port.start();
  }

  #receive(response: RecoveryNetworkResponse): void {
    if (
      typeof response !== "object" ||
      response === null ||
      typeof response.id !== "string" ||
      typeof response.ok !== "boolean"
    ) {
      this.fail(new Error("Network boundary returned a malformed envelope."));
      return;
    }
    if (!response.ok && typeof response.error !== "string") {
      this.fail(new Error("Network boundary returned a malformed error envelope."));
      return;
    }
    const pending = this.#pending.get(response.id);
    if (pending === undefined) return;
    this.#pending.delete(response.id);
    if (pending.abort !== undefined) pending.signal?.removeEventListener("abort", pending.abort);
    if (response.ok) pending.resolve(response.value);
    else pending.reject(new Error(response.error));
  }

  fail(cause: Error): void {
    if (this.#closed) return;
    this.#closed = true;
    for (const pending of this.#pending.values()) {
      if (pending.abort !== undefined) pending.signal?.removeEventListener("abort", pending.abort);
      pending.reject(cause);
    }
    this.#pending.clear();
    this.port.close();
  }

  #request<T>(request: RecoveryNetworkRequestInput, signal?: AbortSignal): Promise<T> {
    if (this.#closed) return Promise.reject(new Error("Network boundary is unavailable."));
    if (signal?.aborted === true)
      return Promise.reject(new DOMException("Network operation cancelled.", "AbortError"));
    const id = `boundary-${++this.#sequence}`;
    return new Promise<T>((resolve, reject) => {
      const pending: PendingRequest = {
        resolve: (value) => resolve(value as T),
        reject,
        ...(signal === undefined ? {} : { signal }),
      };
      if (signal !== undefined) {
        pending.abort = () => {
          if (!this.#pending.delete(id)) return;
          this.port.postMessage({ type: "cancel", id });
          reject(new DOMException("Network operation cancelled.", "AbortError"));
        };
        signal.addEventListener("abort", pending.abort, { once: true });
      }
      this.#pending.set(id, pending);
      try {
        this.port.postMessage({ type: "invoke", request: { ...request, id } });
      } catch (cause) {
        this.#pending.delete(id);
        if (pending.abort !== undefined) signal?.removeEventListener("abort", pending.abort);
        reject(cause);
      }
    });
  }

  invoke(request: RecoveryNetworkRequestInput, signal?: AbortSignal): Promise<unknown> {
    return this.#request<unknown>(request, signal);
  }

  ping(signal?: AbortSignal): Promise<string> {
    return this.#request({ operation: "ping", payload: {} }, signal);
  }
  coreStatus(network: RecoveryNetwork, signal?: AbortSignal): Promise<unknown> {
    return this.#request({ operation: "core.status", payload: { network } }, signal);
  }
  coreTip(network: RecoveryNetwork, signal?: AbortSignal): Promise<unknown> {
    return this.#request({ operation: "core.tip", payload: { network } }, signal);
  }
  coreAddressInfo(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<unknown> {
    return this.#request(
      { operation: "core.address-info", payload: { network, addresses } },
      signal,
    );
  }
  coreAddressHistory(
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<unknown> {
    return this.#request(
      { operation: "core.address-history", payload: { network, address } },
      signal,
    );
  }
  coreTransaction(
    network: RecoveryNetwork,
    hash: string,
    signal?: AbortSignal,
  ): Promise<DashCoreTransactionView> {
    return this.#request({ operation: "core.transaction", payload: { network, hash } }, signal);
  }
  platformAddresses(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<PlatformAddressBatchView> {
    return this.#request(
      { operation: "platform.addresses", payload: { network, addresses } },
      signal,
    );
  }
  platformAddressHistory(
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<PlatformHistorySummaryView> {
    return this.#request(
      { operation: "platform.address-history", payload: { network, address } },
      signal,
    );
  }
  platformIdentityByPublicKeyHash(
    network: RecoveryNetwork,
    publicKeyHashHex: string,
    signal?: AbortSignal,
  ): Promise<IdentityLookupView> {
    return this.#request(
      { operation: "platform.identity-by-public-key-hash", payload: { network, publicKeyHashHex } },
      signal,
    );
  }
  platformIdentityHistory(
    network: RecoveryNetwork,
    identifier: string,
    signal?: AbortSignal,
  ): Promise<PlatformHistorySummaryView> {
    return this.#request(
      { operation: "platform.identity-history", payload: { network, identifier } },
      signal,
    );
  }
  shieldedPage(
    network: RecoveryNetwork,
    startPosition: string,
    count: number,
    signal?: AbortSignal,
  ): Promise<ShieldedPageView> {
    return this.#request(
      { operation: "shielded.page", payload: { network, startPosition, count } },
      signal,
    );
  }
  addressHistory(
    coin: string,
    network: RecoveryNetwork,
    address: string,
    signal?: AbortSignal,
  ): Promise<RecoveryHistory> {
    return this.#request(
      { operation: "address.history", payload: { coin, network, address } },
      signal,
    );
  }
  utxoAddresses(
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<UtxoAddressView[]> {
    return this.#request({ operation: "utxo.addresses", payload: { network, addresses } }, signal);
  }
  evmAccounts(
    coin: string,
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<EvmAccountBatchView> {
    return this.#request(
      { operation: "evm.accounts", payload: { network, coin, addresses } },
      signal,
    );
  }
  accountStates(
    coin: string,
    network: RecoveryNetwork,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<AccountStatesView> {
    return this.#request(
      { operation: "account.states", payload: { network, coin, addresses } },
      signal,
    );
  }
}

/**
 * The network API over `port`, for a boundary that receives its network channel in its own way
 * (the Activity Viewer's Orchard boundary). Requests carry public values only.
 */
export function networkBoundaryClient(port: MessagePort): RecoveryNetworkApi {
  return new NetworkBoundaryClient(port);
}

let activeClient: NetworkBoundaryClient | undefined;
let resolveClient: ((client: NetworkBoundaryClient) => void) | undefined;
let rejectClient: ((cause: Error) => void) | undefined;
let installed = false;
const clientPromise = new Promise<NetworkBoundaryClient>((resolve, reject) => {
  resolveClient = resolve;
  rejectClient = reject;
});

function attachNetworkBoundaryPort(port: MessagePort): void {
  if (installed) throw new Error("The network boundary channel is already attached.");
  installed = true;
  const client = new NetworkBoundaryClient(port);
  activeClient = client;
  resolveClient?.(client);
}

/** How long the vault waits for the shell's network channel after it starts listening. */
const CHANNEL_TIMEOUT_MS = 15_000;

/**
 * Makes the vault frame wait for the shell's network channel and shell link, once; a second call,
 * or a call outside a window, does nothing. recoveryNetworkApi() rejects when no channel arrives
 * within 15 seconds or the network side reports a failure.
 */
export function installNetworkBoundaryListener(): void {
  if (typeof window === "undefined" || installed) return;
  // Once the wait is over the vault takes no channel: no caller could reach a client made then.
  let gaveUp = false;
  setTimeout(() => {
    if (installed) return;
    gaveUp = true;
    rejectClient?.(new Error("Timed out while establishing the network boundary channel."));
  }, CHANNEL_TIMEOUT_MS);
  // A failure of the network side comes over the shell link, never as a window message.
  onShellMessage((message) => {
    if (message.type !== RECOVERY_NETWORK_FATAL) return;
    const cause = new Error(
      typeof message.message === "string" ? message.message : "Network boundary failed.",
    );
    activeClient?.fail(cause);
    rejectClient?.(cause);
  });
  // The channel message carries the network port and the shell link's port, in that order. A
  // channel the vault does not take closes the ports it brought, so that none stays open unused.
  onParentMessage((message, event) => {
    if (message.type !== RECOVERY_VAULT_CHANNEL) return;
    const refuse = (reason?: string): void => {
      for (const port of event.ports) port.close();
      if (reason !== undefined) rejectClient?.(new Error(reason));
    };
    if (installed || gaveUp) {
      refuse();
      return;
    }
    const [port, shellPort] = event.ports;
    if (port === undefined) refuse("The vault did not receive its network channel.");
    else if (shellPort === undefined) refuse("The vault did not receive its shell link.");
    else {
      attachShellPort(shellPort);
      attachNetworkBoundaryPort(port);
    }
  });
}

/**
 * The vault's client of the network operations, once installNetworkBoundaryListener has its
 * channel. A failed operation rejects with the worker's message; one cancelled through its signal
 * rejects with an AbortError.
 */
export function recoveryNetworkApi(): Promise<RecoveryNetworkApi> {
  return clientPromise;
}

/** The vault's request invoker, for the operations that only some builds compose. */
export function recoveryNetworkInvoker(): Promise<NetworkRequestInvoker> {
  return clientPromise;
}
