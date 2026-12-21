import { provenCount } from "./proven-count.js";
import { trustedEvoSdk } from "./evo-sdk.js";
import { EvoSDK, type PlatformAddressInfo } from "@dashevo/evo-sdk";
import type { ViewerNetwork } from "./types.js";
import { validatePlatformAddress } from "./address-forms.js";

/**
 * A Platform address's state from a proof-verified Evo SDK read: its balance in credits and its
 * nonce, both zero when the address does not exist, with the proof's heights and its time in Unix
 * milliseconds.
 */
export interface PlatformAddressSnapshot {
  kind: "platform";
  address: string;
  network: ViewerNetwork;
  exists: boolean;
  balanceCredits: bigint;
  nonce: bigint;
  proofHeight: bigint;
  coreChainLockedHeight: number;
  protocolVersion: number;
  responseTimeMs: bigint;
}

/**
 * Reads the balance and nonce of Platform addresses on `network` through the Evo SDK, with proofs.
 * connect() comes first: query throws before it, and on an address that is not a Platform address
 * of the network.
 */
export class DashPlatformAddressSource {
  readonly #network: ViewerNetwork;
  #sdk: EvoSDK | undefined;

  constructor(network: ViewerNetwork) {
    this.#network = network;
  }

  async connect(): Promise<void> {
    if (this.#sdk !== undefined) return;
    const sdk = trustedEvoSdk(this.#network);
    await sdk.connect();
    this.#sdk = sdk;
  }

  async query(addressInput: string): Promise<PlatformAddressSnapshot> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    const address = validatePlatformAddress(addressInput, this.#network);
    const response = await this.#sdk.addresses.getWithProof(address);
    const metadata = response.metadata;
    // The SDK types every answer's data as any; the facade declares this one.
    const info = response.data as PlatformAddressInfo | undefined;
    try {
      return {
        kind: "platform",
        address,
        network: this.#network,
        exists: info !== undefined,
        balanceCredits:
          info === undefined ? 0n : provenCount(info.balance, "Platform address balance"),
        nonce: info === undefined ? 0n : provenCount(info.nonce, "Platform address nonce"),
        proofHeight: metadata.height,
        coreChainLockedHeight: metadata.coreChainLockedHeight,
        protocolVersion: metadata.protocolVersion,
        responseTimeMs: metadata.timeMs,
      };
    } finally {
      info?.free();
      metadata.free();
      response.free();
    }
  }
}
