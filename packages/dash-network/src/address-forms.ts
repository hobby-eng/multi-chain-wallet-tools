// The forms of Dash's public addresses: a Core address (Base58Check, P2PKH or P2SH) and a Platform
// payment address (DIP18, Bech32m), each for one network. Only local decoding and encoding: no
// request, so that the Activity Viewer's Orchard boundary, which connects nowhere, can check a
// typed value with it.
import { bech32m, createBase58check } from "@scure/base";
import { sha256 } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import type { ViewerNetwork } from "./types.js";

const base58check = createBase58check(sha256);

/** The longest Bech32m text the Platform decoder reads, well above a DIP18 address. */
const PLATFORM_ADDRESS_LIMIT = 200;
/** The payload of either address: a version or type byte and a 20-byte hash. */
const PAYLOAD_BYTES = 21;
/** DIP18's type bytes of a P2PKH and a P2SH payment address. */
const PLATFORM_P2PKH = 0xb0;
const PLATFORM_P2SH = 0x80;

function decodeCoreAddress(
  addressInput: string,
  network: ViewerNetwork,
): { address: string; version: number } {
  const address = addressInput.trim();
  let payload: Uint8Array;
  try {
    payload = base58check.decode(address);
  } catch {
    throw new Error("Invalid Dash Core Base58Check address.");
  }
  const expected = getDashNetwork(network);
  if (
    payload.length !== PAYLOAD_BYTES ||
    (payload[0] !== expected.p2pkh && payload[0] !== expected.p2sh)
  ) {
    throw new Error(`This is not a Dash Core ${network} P2PKH/P2SH address.`);
  }
  return { address, version: payload[0] };
}

/** `addressInput` without its surrounding white space, when it is a Core address of `network`. */
export function validateCoreAddress(addressInput: string, network: ViewerNetwork): string {
  return decodeCoreAddress(addressInput, network).address;
}

/** The kinds of Core address: pay to a key's HASH160 or to a script's. */
export type CoreAddressKind = "p2pkh" | "p2sh";

/** The Core address of `network` that pays the 20-byte `hash160` as `kind`. */
export function encodeCoreAddress(
  hash160: Uint8Array,
  kind: CoreAddressKind,
  network: ViewerNetwork,
): string {
  if (hash160.length !== PAYLOAD_BYTES - 1)
    throw new Error("A Dash Core address pays a 20-byte hash.");
  const payload = new Uint8Array(PAYLOAD_BYTES);
  payload[0] = getDashNetwork(network)[kind];
  payload.set(hash160, 1);
  return base58check.encode(payload);
}

/** Recovery derives only BIP44 P2PKH children, so its broker rejects P2SH. */
export function validateCoreP2pkhAddress(addressInput: string, network: ViewerNetwork): string {
  const decoded = decodeCoreAddress(addressInput, network);
  if (decoded.version !== getDashNetwork(network).p2pkh) {
    throw new Error(`This is not a Dash Core ${network} P2PKH address.`);
  }
  return decoded.address;
}

function decodePlatformAddress(
  addressInput: string,
  network: ViewerNetwork,
): { address: string; type: number } {
  const address = addressInput.trim();
  let decoded: ReturnType<typeof bech32m.decode>;
  try {
    decoded = bech32m.decode(address as `${string}1${string}`, PLATFORM_ADDRESS_LIMIT);
  } catch {
    throw new Error("Invalid Dash Platform Bech32m address.");
  }
  const expectedHrp = network === "mainnet" ? "dash" : "tdash";
  if (decoded.prefix !== expectedHrp)
    throw new Error(`This Platform address is not for ${network}.`);
  const payload = bech32m.fromWords(decoded.words);
  if (
    payload.length !== PAYLOAD_BYTES ||
    (payload[0] !== PLATFORM_P2PKH && payload[0] !== PLATFORM_P2SH)
  ) {
    throw new Error("The value is not a DIP18 Platform P2PKH/P2SH payment address.");
  }
  return { address: address.toLowerCase(), type: payload[0] };
}

/** `addressInput` in lower case, when it is a DIP18 payment address of `network`. */
export function validatePlatformAddress(addressInput: string, network: ViewerNetwork): string {
  return decodePlatformAddress(addressInput, network).address;
}

/** Recovery derives only DIP17/DIP18 P2PKH children, so its broker rejects P2SH. */
export function validatePlatformP2pkhAddress(addressInput: string, network: ViewerNetwork): string {
  const decoded = decodePlatformAddress(addressInput, network);
  if (decoded.type !== PLATFORM_P2PKH)
    throw new Error("The value is not a DIP18 Platform P2PKH payment address.");
  return decoded.address;
}
