// BIP38 encryption of the Deriver's P2PKH keys. BIP38 hashes the key's P2PKH address into the
// salt, so the only coin-specific part is that address's version byte. Each coin's binding
// (bip38-<coin>.ts) holds it with the coin's known answer and comes into a build only with its
// coin; the build names the results each binding encrypts (tooling/bip38-encrypt-coins.mjs).
import { encryptBip38 } from "@ckd/core/bip38.js";
import type { NetworkName } from "@ckd/core/types.js";

/** One coin's part of BIP38: its P2PKH version bytes and its known answer. */
export interface Bip38CoinBinding {
  /** The coin's name in the self-test's checks. */
  readonly coin: string;
  /**
   * The version byte of the P2PKH address BIP38 hashes (Bitcoin Cash's legacy form), for each
   * network the coin's results are derived on: a network missing here is refused, since its salt
   * would not be the address the row shows.
   */
  readonly p2pkh: Readonly<Partial<Record<NetworkName, number>>>;
  /** BIP38's compressed test 2 key (passphrase "Satoshi") encrypted for the coin's mainnet. */
  readonly knownAnswer: string;
}

/** The build's encrypter: each result ID with the binding of its coin. */
export class Bip38Encrypter {
  readonly #bindings: ReadonlyMap<string, Bip38CoinBinding>;

  constructor(results: readonly (readonly [Bip38CoinBinding, readonly string[]])[]) {
    this.#bindings = new Map(
      results.flatMap(([binding, resultIds]) => resultIds.map((id) => [id, binding] as const)),
    );
  }

  /** The bindings with the first result ID of each, which the self-test encrypts for. */
  get coins(): readonly (readonly [string, Bip38CoinBinding])[] {
    const first = new Map<Bip38CoinBinding, string>();
    for (const [id, binding] of this.#bindings) if (!first.has(binding)) first.set(binding, id);
    return [...first].map(([binding, id]) => [id, binding] as const);
  }

  readonly encrypt = (
    privateKey: Uint8Array,
    adapterId: string,
    networkName: NetworkName,
    passphrase: string,
  ): Promise<{ encryptedKey: string; address: string }> => {
    const binding = this.#bindings.get(adapterId);
    if (binding === undefined)
      return Promise.reject(new Error("This build has no BIP38 encryption for this result."));
    const version = Object.hasOwn(binding.p2pkh, networkName)
      ? binding.p2pkh[networkName]
      : undefined;
    if (version === undefined)
      return Promise.reject(
        new Error("This build has no BIP38 encryption for this result on this network."),
      );
    return encryptBip38(privateKey, true, passphrase, { p2pkh: version });
  };
}
