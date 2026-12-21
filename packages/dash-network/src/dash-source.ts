// @help viewer-dash-specifics
import { trustedEvoSdk } from "./evo-sdk.js";
import { EvoSDK, type ShieldedEncryptedNote as EvoShieldedEncryptedNote } from "@dashevo/evo-sdk";
import { copyAndFreeEvoShieldedNote } from "./evo-shielded-note.js";
import type { ShieldedPage, ShieldedPageSource, ViewerNetwork } from "./types.js";
import { defined } from "@ckd/core/defined.js";

type DashEvoOperationRunner = <T>(
  operation: string,
  publicArguments: unknown,
  task: () => Promise<T>,
) => Promise<T>;

/**
 * Reads pages of encrypted Orchard notes with their proof metadata from Dash Platform on `network`,
 * through the Evo SDK. connect() comes first: fetchPage throws before it, and on a negative start
 * or a count outside 1 to 8,192. A given `runner` runs each SDK call under its operation name and
 * public arguments.
 */
export class DashEvoShieldedSource implements ShieldedPageSource {
  readonly #network: ViewerNetwork;
  readonly #run: DashEvoOperationRunner;
  #sdk: EvoSDK | undefined;
  #connecting: Promise<void> | undefined;

  constructor(network: ViewerNetwork, runner?: DashEvoOperationRunner) {
    this.#network = network;
    this.#run =
      runner ??
      (async <T>(_operation: string, _publicArguments: unknown, task: () => Promise<T>) => task());
  }

  async connect(): Promise<void> {
    if (this.#sdk !== undefined) return;
    if (this.#connecting !== undefined) return this.#connecting;
    const connecting = (async (): Promise<void> => {
      const sdk = trustedEvoSdk(this.#network);
      await this.#run("shielded.connect", { network: this.#network }, () => sdk.connect());
      this.#sdk = sdk;
    })();
    this.#connecting = connecting;
    try {
      await connecting;
    } finally {
      if (this.#connecting === connecting) this.#connecting = undefined;
    }
  }

  async fetchPage(startPosition: bigint, count: number): Promise<ShieldedPage> {
    if (this.#sdk === undefined) throw new Error("Dash Evo SDK is not connected.");
    if (startPosition < 0n) throw new Error("Shielded page start cannot be negative.");
    if (!Number.isSafeInteger(count) || count < 1 || count > 8192) {
      throw new Error("Shielded DAPI page size must be between 1 and 8192.");
    }
    const response = await this.#run(
      "shielded.encryptedNotesWithProof",
      { startPosition: startPosition.toString(), count },
      () => defined(this.#sdk).shielded.encryptedNotesWithProof(startPosition, count),
    );
    const metadata = response.metadata;
    try {
      const notes = (response.data as EvoShieldedEncryptedNote[]).map((note) =>
        copyAndFreeEvoShieldedNote(note),
      );
      return {
        notes,
        proofHeight: metadata.height,
        coreChainLockedHeight: metadata.coreChainLockedHeight,
        timeMs: metadata.timeMs,
        protocolVersion: metadata.protocolVersion,
      };
    } finally {
      metadata.free();
      response.free();
    }
  }
}
