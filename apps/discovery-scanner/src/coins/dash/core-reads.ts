// DashScan as one wallet's scan asks it for the balances of Core addresses. Path families meet: the
// first address of m/0'/0 is a legacy mobile address and may be a custom path's too. Asked by each
// section, it could be answered with two balances, and which of them the wallet's total used would
// depend on what the report shows (AUD-047-FUN001). So the sections share one reading of each.
import { defined } from "@ckd/core/defined.js";
import type { RecoveryNetworkGateway } from "../../network-gateway.js";
import type { RecoveryNetwork } from "../../types.js";
import { validateDashScanAddressBatch, type DashScanAddressInfo } from "./util.js";

export class DashCoreReads {
  readonly #states = new Map<string, Promise<DashScanAddressInfo>>();

  constructor(
    readonly gateway: RecoveryNetworkGateway,
    readonly network: RecoveryNetwork,
    readonly signal: AbortSignal,
  ) {}

  /**
   * The states of `addresses`, in their order. An address that another section is asking about is
   * waited for; if that request fails, its section reports it, and this one asks again.
   */
  async states(addresses: readonly string[], operation: string): Promise<DashScanAddressInfo[]> {
    const asked = addresses.flatMap((address) => this.#states.get(address) ?? []);
    // With nothing to wait for, the request below is listed at once, before any other section looks.
    if (asked.length > 0) await Promise.allSettled(asked);
    const missing = addresses.filter((address) => !this.#states.has(address));
    if (missing.length > 0) {
      const request = this.#ask(missing, operation);
      // The first reaction to a failure: no one who waited finds the failed reading still listed.
      request.catch(() => {
        for (const address of missing) this.#states.delete(address);
      });
      missing.forEach((address, position) =>
        this.#states.set(
          address,
          request.then((states) => defined(states[position])),
        ),
      );
    }
    return Promise.all(addresses.map((address) => defined(this.#states.get(address))));
  }

  async #ask(addresses: readonly string[], operation: string): Promise<DashScanAddressInfo[]> {
    const value = await this.gateway.runPublic(
      { network: this.network, addresses },
      operation,
      () => this.gateway.networkApi.coreAddressInfo(this.network, [...addresses], this.signal),
      this.signal,
    );
    return validateDashScanAddressBatch(value, addresses);
  }
}
