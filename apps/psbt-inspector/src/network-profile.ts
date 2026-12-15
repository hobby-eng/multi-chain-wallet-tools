import { bech32, bech32m, createBase58check } from "@scure/base";
import type { BTC_NETWORK } from "@scure/btc-signer/utils.js";
import { ADDRESS_HASH_BYTES, HASH_ADDRESS_PAYLOAD_BYTES } from "@ckd/core/address-parameters.js";
import { encodeP2pkh, encodeP2sh, sha256 } from "@ckd/core/crypto.js";
import type { Bip32Versions } from "@ckd/core/networks.js";
import type {
  CashAddrCodec,
  CoinNetwork,
  InspectorCoin,
  PsbtChain,
  PsbtNetwork,
} from "./inspector-coin.js";
import { InspectorNetworkChoice } from "./network-choice.js";

const base58check = createBase58check(sha256);
// BIP173/BIP350: address length, witness versions and program widths.
const MAX_WITNESS_ADDRESS_LENGTH = 90;
const MAX_WITNESS_VERSION = 16;
const MIN_WITNESS_PROGRAM_BYTES = 2;
const MAX_WITNESS_PROGRAM_BYTES = 40;
const WITNESS_SCRIPT_HASH_BYTES = sha256.outputLen;
const OP_1_MINUS_ONE = 0x50;

/** An address and, where the coin has one, the same output in another form its wallets read. */
export interface EncodedAddress {
  readonly address: string;
  readonly otherForm: { readonly label: string; readonly address: string } | null;
}

function p2pkhScript(hash: Uint8Array): Uint8Array {
  return Uint8Array.of(0x76, 0xa9, ADDRESS_HASH_BYTES, ...hash, 0x88, 0xac);
}

function p2shScript(hash: Uint8Array): Uint8Array {
  return Uint8Array.of(0xa9, ADDRESS_HASH_BYTES, ...hash, 0x87);
}

/** Encoding facts and address validation for every Inspector front end. */
export class InspectorNetworkProfile {
  readonly #coin: InspectorCoin;
  readonly #facts: CoinNetwork;

  constructor(
    chain: PsbtChain,
    private readonly network: PsbtNetwork,
  ) {
    if (network !== "mainnet" && network !== "testnet" && network !== "regtest")
      throw new Error(`Unsupported address network: ${String(network)}.`);
    this.#coin = InspectorNetworkChoice.coin(chain);
    // Regtest shares testnet's Base58 and BIP32 versions on every coin that has it here; a coin
    // without regtest reads it as testnet at this level, and the page's choices refuse it.
    const facts = this.#coin.networks[network] ?? this.#coin.networks.testnet;
    if (facts === undefined) throw new Error(`Unsupported address network: ${network}.`);
    this.#facts = facts;
  }

  get versions(): Bip32Versions {
    return { ...this.#facts.versions };
  }

  /** Legacy key/address versions; regtest shares these with testnet. Returns an isolated value. */
  get keyNetwork(): { readonly p2pkh: number; readonly wif: number } {
    return { p2pkh: this.#facts.p2pkh, wif: this.#facts.wif };
  }

  private get witnessHrp(): string {
    if (this.#facts.witnessHrp === undefined)
      throw new Error("Witness address encoding is unavailable for this chain.");
    return this.#facts.witnessHrp;
  }

  /** Structural adapter; the shared profile imports no signer implementation. */
  get signerNetwork(): BTC_NETWORK {
    return {
      bech32: this.witnessHrp,
      pubKeyHash: this.#facts.p2pkh,
      scriptHash: this.#facts.p2sh,
      wif: this.#facts.wif,
    };
  }

  /** The CashAddr codec and prefix of a Bitcoin Cash network; null on every other coin. */
  get #cashAddr(): { readonly codec: CashAddrCodec; readonly prefix: string } | null {
    const codec = this.#coin.cashAddr;
    const prefix = this.#facts.cashAddrPrefix;
    return codec === undefined || prefix === undefined ? null : { codec, prefix };
  }

  /** The coin's own form of a P2PKH output, with Bitcoin Cash's legacy form beside its CashAddr. */
  p2pkhForms(hash: Uint8Array): EncodedAddress {
    const legacy = encodeP2pkh(hash, this.#facts.p2pkh);
    const cashAddr = this.#cashAddr;
    return cashAddr === null
      ? { address: legacy, otherForm: null }
      : {
          address: cashAddr.codec.encode(cashAddr.prefix, "p2pkh", hash),
          otherForm: { label: "Legacy address", address: legacy },
        };
  }

  /** The coin's own form of a P2SH output, with the older or legacy form its wallets also read. */
  p2shForms(hash: Uint8Array): EncodedAddress {
    const base58 = encodeP2sh(hash, this.#facts.p2sh);
    const cashAddr = this.#cashAddr;
    if (cashAddr !== null)
      return {
        address: cashAddr.codec.encode(cashAddr.prefix, "p2sh", hash),
        otherForm: { label: "Legacy address", address: base58 },
      };
    const old = this.#facts.oldP2sh;
    return old === undefined
      ? { address: base58, otherForm: null }
      : { address: base58, otherForm: { label: "Old P2SH form", address: encodeP2sh(hash, old) } };
  }

  /**
   * `address` in the coin's canonical spelling: a Bitcoin Cash CashAddr of this network, written
   * with or without its prefix and in either case, becomes the lower-case prefixed form, and an
   * upper-case Bech32 address of this network becomes lower case (BIP173 allows either case, never
   * both); any other text is returned as it is.
   */
  canonicalAddress(address: string): string {
    const hrp = this.#facts.witnessHrp;
    if (
      hrp !== undefined &&
      address === address.toUpperCase() &&
      address.startsWith(`${hrp.toUpperCase()}1`)
    )
      return address.toLowerCase();
    const cashAddr = this.#cashAddr;
    const decoded = cashAddr === null ? null : cashAddr.codec.decode(address, cashAddr.prefix);
    return cashAddr === null || decoded === null
      ? address
      : cashAddr.codec.encode(cashAddr.prefix, decoded.type, decoded.hash);
  }

  /** The CashAddr P2SH of the hash of the coin's own script-hash output (ownScriptHash). */
  ownScriptHashAddress(hash: Uint8Array): string {
    const cashAddr = this.#cashAddr;
    if (this.#coin.ownScriptHash?.hashBytes !== hash.length || cashAddr === null)
      throw new Error(`${this.#coin.name} has no script-hash output of ${hash.length} bytes.`);
    return cashAddr.codec.encode(cashAddr.prefix, "p2sh", hash);
  }

  p2pkhAddress(hash: Uint8Array): string {
    return this.p2pkhForms(hash).address;
  }

  p2shAddress(hash: Uint8Array): string {
    return this.p2shForms(hash).address;
  }

  private validateWitness(version: number, program: Uint8Array): void {
    if (!Number.isInteger(version) || version < 0 || version > MAX_WITNESS_VERSION)
      throw new Error("Invalid witness address version.");
    if (
      program.length < MIN_WITNESS_PROGRAM_BYTES ||
      program.length > MAX_WITNESS_PROGRAM_BYTES ||
      (version === 0 &&
        program.length !== ADDRESS_HASH_BYTES &&
        program.length !== WITNESS_SCRIPT_HASH_BYTES)
    )
      throw new Error("Invalid witness program length.");
  }

  witnessAddress(version: number, program: Uint8Array): string {
    this.validateWitness(version, program);
    const encoding = version === 0 ? bech32 : bech32m;
    return encoding.encode(this.witnessHrp, [version, ...encoding.toWords(program)]);
  }

  /**
   * The witness output of a Bech32 or Bech32m address with one of the coin's witness prefixes;
   * null for an address of another form. One of another network is refused by name.
   */
  #witnessScript(address: string): Uint8Array | null {
    const hrp = address.slice(0, Math.max(address.lastIndexOf("1"), 0)).toLowerCase();
    const prefixes = Object.values(this.#coin.networks).map(({ witnessHrp }) => witnessHrp);
    if (hrp === "" || !prefixes.includes(hrp)) return null;
    // Decode either family first, then require the family assigned to the witness version. A valid
    // checksum of the wrong family is still invalid.
    const decoded =
      bech32.decodeUnsafe(address, MAX_WITNESS_ADDRESS_LENGTH) ??
      bech32m.decodeUnsafe(address, MAX_WITNESS_ADDRESS_LENGTH);
    if (decoded === undefined) throw new Error("Invalid witness address checksum or encoding.");
    const version = decoded.words[0];
    if (version === undefined || version > MAX_WITNESS_VERSION)
      throw new Error("Invalid witness address version.");
    const encoding = version === 0 ? bech32 : bech32m;
    const checked = encoding.decode(address as `${string}1${string}`, MAX_WITNESS_ADDRESS_LENGTH);
    if (checked.prefix !== this.witnessHrp)
      throw new Error(`Address does not belong to ${this.network}.`);
    const program = encoding.fromWords(checked.words.slice(1));
    this.validateWitness(version, program);
    return Uint8Array.of(version === 0 ? 0 : OP_1_MINUS_ONE + version, program.length, ...program);
  }

  /** The output script of an address of this coin and network; refuses any other address. */
  addressScript(address: string): Uint8Array {
    const witness = this.#witnessScript(address);
    if (witness !== null) return witness;
    const codec = this.#cashAddr;
    const cashAddr = codec === null ? null : codec.codec.decode(address, codec.prefix);
    if (cashAddr !== null) {
      if (cashAddr.hash.length !== ADDRESS_HASH_BYTES) {
        // A longer hash is only the coin's own script-hash output's.
        const own = this.#coin.ownScriptHash;
        if (cashAddr.type !== "p2sh" || own?.hashBytes !== cashAddr.hash.length)
          throw new Error(`Not a ${this.#coin.name} ${this.network} address.`);
        return own.scriptPubKey(cashAddr.hash);
      }
      return cashAddr.type === "p2pkh" ? p2pkhScript(cashAddr.hash) : p2shScript(cashAddr.hash);
    }
    let payload: Uint8Array;
    try {
      payload = base58check.decode(address);
    } catch {
      throw new Error(`Not a ${this.#coin.name} ${this.network} address.`);
    }
    if (payload.length !== HASH_ADDRESS_PAYLOAD_BYTES)
      throw new Error("Invalid Base58 address payload.");
    const hash = payload.slice(1);
    if (payload[0] === this.#facts.p2pkh) return p2pkhScript(hash);
    if (payload[0] === this.#facts.p2sh || payload[0] === this.#facts.oldP2sh)
      return p2shScript(hash);
    throw new Error(`Address does not belong to ${this.network}.`);
  }
}
