import { decryptBip38, encryptBip38 } from "@ckd/core/bip38.js";
import { decodeBase58Check, hexToBytes, secp256k1, wipe } from "@ckd/core/crypto.js";
import { InspectorNetworkProfile, type EncodedAddress } from "./network-profile.js";
import type { PsbtChain, PsbtNetwork } from "./psbt-types.js";
import { Bip38Input, Bip38InputError } from "./bip38-input.js";

/** WIF's payload: the version byte and 32 key bytes, then 0x01 for a compressed public key. */
const WIF_BYTES = 33;
const COMPRESSED_WIF_BYTES = 34;

/** An encrypted key for presentation: public by construction, unlike the key it encrypts. */
export interface Bip38Encryption {
  readonly encryptedKey: string;
  /** The key's P2PKH address in the coin's own form: Bitcoin Cash's CashAddr, a Base58 address elsewhere. */
  readonly address: string;
  /** The same address in the other form its wallets read, Bitcoin Cash's legacy form; null elsewhere. */
  readonly otherForm: EncodedAddress["otherForm"];
  readonly compressed: boolean;
}

/**
 * A private key typed as a WIF of the network's version, which names its public-key encoding, or
 * as 64 hexadecimal digits, read as a key with a compressed public key as wallets make them today.
 */
function privateKeyOf(text: string, wifVersion: number): { key: Uint8Array; compressed: boolean } {
  if (/^[0-9a-f]{64}$/iu.test(text)) return { key: hexToBytes(text), compressed: true };
  const payload = decodeBase58Check(text);
  if (payload === null) throw new Bip38InputError("plainKey");
  try {
    const compressed = payload.length === COMPRESSED_WIF_BYTES && payload[WIF_BYTES] === 1;
    if (payload.length !== WIF_BYTES && !compressed) throw new Bip38InputError("plainKey");
    if (payload[0] !== wifVersion) throw new Bip38InputError("wifNetwork");
    return { key: payload.slice(1, WIF_BYTES), compressed };
  } finally {
    wipe(payload);
  }
}

const sameBytes = (left: Uint8Array, right: Uint8Array): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

/** Admits one request and delegates its cryptography; mutable private bytes are wiped before return. */
export class Bip38KeyEncryption {
  async encrypt(
    privateKey: string,
    passphrase: string,
    chain: PsbtChain,
    networkName: PsbtNetwork,
  ): Promise<Bip38Encryption> {
    const text = Bip38Input.plainKey(privateKey);
    const password = Bip38Input.password(passphrase);
    const coin = Bip38Input.chain(chain);
    const profile = new InspectorNetworkProfile(coin, Bip38Input.network(coin, networkName));
    const network = profile.keyNetwork;
    const { key, compressed } = privateKeyOf(text, network.wif);
    try {
      if (!secp256k1.utils.isValidSecretKey(key)) throw new Bip38InputError("plainKey");
      const { encryptedKey } = await encryptBip38(key, compressed, password, network);
      // The string is read back before it shows: one that does not give the same key never does.
      const check = await decryptBip38(encryptedKey, password, network);
      try {
        if (!sameBytes(check.privateKey, key) || check.compressed !== compressed)
          throw new Bip38InputError("encryptFailed");
        const forms = profile.p2pkhForms(check.publicKeyHash);
        return { encryptedKey, address: forms.address, otherForm: forms.otherForm, compressed };
      } finally {
        wipe(check.privateKey);
      }
    } finally {
      wipe(key);
    }
  }
}

/** The Inspector's single-key encryption API; every refusal is a rejection. */
export function encryptBip38Key(
  privateKey: string,
  passphrase: string,
  chain: PsbtChain,
  networkName: PsbtNetwork,
): Promise<Bip38Encryption> {
  return new Bip38KeyEncryption().encrypt(privateKey, passphrase, chain, networkName);
}
