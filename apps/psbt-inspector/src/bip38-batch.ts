import { SecretValue } from "@ckd/core/secret-value.js";
import { decryptBip38Key } from "./bip38-decryptor.js";
import { encryptBip38Key } from "./bip38-encryptor.js";
import { Bip38Input, Bip38InputError } from "./bip38-input.js";
import type { PsbtChain, PsbtNetwork } from "./psbt-types.js";

/** One key's BIP38 work: decryption of a 6P key or encryption of a private key. */
type Bip38Operation<T> = (
  key: string,
  password: string,
  chain: PsbtChain,
  network: PsbtNetwork,
) => Promise<T>;

/** One bounded request owns literal input snapshots until completion, cancellation or disposal. */
export class Bip38Batch<T> implements Disposable {
  readonly #literal: SecretValue<readonly string[]>;
  readonly #keys: SecretValue<readonly string[]>;
  readonly #chain: PsbtChain;
  readonly #network: PsbtNetwork;
  readonly #count: number;
  readonly #operation: Bip38Operation<T>;
  #released = false;

  /** Snapshots admitted literal fields; password normalization stays in the cryptographic API. */
  private constructor(
    text: string,
    password: string,
    chain: unknown,
    network: unknown,
    operation: { readonly run: Bip38Operation<T>; readonly empty: "empty" | "emptyPlain" },
  ) {
    const keys = Bip38Input.batch(text, operation.empty);
    Bip38Input.password(password);
    this.#chain = Bip38Input.chain(chain);
    this.#network = Bip38Input.network(this.#chain, network);
    this.#operation = operation.run;
    this.#count = keys.length;
    this.#literal = SecretValue.utf16Texts([text, password]);
    try {
      this.#keys = SecretValue.utf16Texts(keys);
    } catch (cause) {
      this.#literal.wipe();
      throw cause;
    }
  }

  /** A batch that decrypts 6P keys under `password`. */
  static decryption(
    text: string,
    password: string,
    chain: unknown,
    network: unknown,
  ): Bip38Batch<Awaited<ReturnType<typeof decryptBip38Key>>> {
    return new Bip38Batch(text, password, chain, network, { run: decryptBip38Key, empty: "empty" });
  }

  /**
   * A batch that encrypts private keys (WIF or hex) under `password`, after `repeat` has matched it.
   */
  static encryption(
    text: string,
    password: string,
    repeat: string,
    chain: unknown,
    network: unknown,
  ): Bip38Batch<Awaited<ReturnType<typeof encryptBip38Key>>> {
    Bip38Input.repeated(password, repeat);
    return new Bip38Batch(text, password, chain, network, {
      run: encryptBip38Key,
      empty: "emptyPlain",
    });
  }

  /** Number of distinct admitted keys, before any cryptographic outcome is known. */
  get count(): number {
    return this.#count;
  }

  /** Exact literal equality also catches programmatic field changes without native input events. */
  matches(text: string, password: string, chain: string, network: string): boolean {
    if (this.#released) return false;
    const [originalText, originalPassword] = this.#literal.value;
    return (
      text === originalText &&
      password === originalPassword &&
      chain === this.#chain &&
      network === this.#network
    );
  }

  /** Runs the batch's operation on one admitted key; the caller must still verify publication. */
  run(index: number): Promise<T> {
    if (this.#released) throw new Bip38InputError("released");
    if (!Number.isSafeInteger(index) || index < 0 || index >= this.#count)
      throw new Bip38InputError("index");
    const key = this.#keys.value[index];
    const password = this.#literal.value[1];
    if (key === undefined || password === undefined) throw new Bip38InputError("released");
    return this.#operation(key, password, this.#chain, this.#network);
  }

  /** Retires mutable snapshots; an already running KDF ends under its own library cleanup. */
  wipe(): void {
    this.#released = true;
    this.#literal.wipe();
    this.#keys.wipe();
  }
  [Symbol.dispose](): void {
    this.wipe();
  }
}
