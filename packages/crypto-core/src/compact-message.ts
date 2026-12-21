import {
  compactMessageDigest,
  decodeCompactSignature,
  p2pkhCompactParameters,
  recoverCompactPublicKey,
  signCompactMessage,
  verifyCompactMessage,
  type CompactMessageParameters,
} from "./compact-message-internal.js";
import type { MessageSignature } from "./message-signature.js";
import type { NetworkName } from "./types.js";
import { DashCompactMessageProfile } from "./compact-message-dash-profile.js";
import { getBitcoinAddressFacts } from "./bitcoin-address-facts.js";

type CompactMessageChain = "bitcoin" | "dash";

function parameters(chain: CompactMessageChain, network: NetworkName): CompactMessageParameters {
  if (chain === "bitcoin")
    return p2pkhCompactParameters(
      "Bitcoin Signed Message:\n",
      getBitcoinAddressFacts(network).p2pkh,
      "Bitcoin compact P2PKH (BIP137)",
    );
  return DashCompactMessageProfile.parameters(network);
}

/**
 * The compact P2PKH signature of `message` by `privateKey` for Bitcoin (BIP137) or Dash, as
 * signCompactMessage gives it, with the same errors.
 */
export function signCompactP2pkhMessage(
  privateKey: Uint8Array,
  address: string,
  message: string,
  chain: CompactMessageChain,
  network: NetworkName,
): MessageSignature {
  return signCompactMessage(privateKey, address, message, parameters(chain, network));
}

/**
 * Whether `signature` is a compact P2PKH signature of `message` for `address` on Bitcoin (BIP137)
 * or Dash. A malformed signature throws a CompactMessageError instead of returning false.
 */
export function verifyCompactP2pkhMessage(
  address: string,
  message: string,
  signature: string,
  chain: CompactMessageChain,
  network: NetworkName,
): boolean {
  return verifyCompactMessage(address, message, signature, parameters(chain, network));
}

/**
 * The public key that a compact P2PKH `signature` over `message` recovers, compressed or not as its
 * header says. Shown beside a verification; it proves nothing on its own.
 */
export function recoverCompactP2pkhPublicKey(
  message: string,
  signature: string,
  chain: CompactMessageChain,
  network: NetworkName,
): Uint8Array {
  const { magic, headers } = parameters(chain, network);
  const digest = compactMessageDigest(message, magic);
  const signatureBytes = decodeCompactSignature(signature);
  try {
    return recoverCompactPublicKey(signatureBytes, digest, headers).publicKey;
  } finally {
    digest.fill(0);
    signatureBytes.fill(0);
  }
}
