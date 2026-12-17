import { bytesToHex, encodeP2pkh, hash160 } from "@ckd/core/crypto.js";
import {
  recoverCompactP2pkhPublicKey,
  verifyCompactP2pkhMessage,
} from "@ckd/core/compact-message.js";
import { isCompactSignature } from "@ckd/core/compact-message-internal.js";
import { verifyBip322Message } from "@ckd/core/bip322-verifier.js";
import { decodeBase58CheckPayload } from "@ckd/core/base58check-payload.js";
import { getBitcoinAddressFacts } from "@ckd/core/bitcoin-address-facts.js";
import type { MessageVerification } from "./compact-message-verifier.js";
import type { PsbtNetwork } from "./psbt.js";

// BIP-322 keeps the legacy compact format for P2PKH addresses only; Electrum's 31-34 and BIP137's
// typed 35-42 headers on a SegWit, P2SH or Taproot address are refused by name, not as INVALID.
const COMPACT_ADDRESS_TYPE_REFUSAL =
  "Compact signature format not accepted for this address type: BIP-322 allows it for P2PKH addresses only. A P2SH, SegWit or Taproot address needs a BIP-322 signature.";

/** A Bitcoin P2SH or Bech32/Bech32m address of `network`: one the compact format cannot prove. */
function isNonP2pkhAddress(address: string, network: PsbtNetwork): boolean {
  const facts = getBitcoinAddressFacts(network === "regtest" ? "testnet" : network);
  const hrp = network === "regtest" ? "bcrt" : facts.bech32Hrp;
  const text = address.trim();
  if (text.toLowerCase().startsWith(`${hrp}1`)) return true;
  const payload = decodeBase58CheckPayload(text, "base58");
  try {
    return payload?.length === 21 && payload[0] === facts.p2sh;
  } finally {
    payload?.fill(0);
  }
}

export async function verifyBitcoinSignedMessage(
  address: string,
  message: string,
  signature: string,
  network: PsbtNetwork,
): Promise<MessageVerification> {
  if (isCompactSignature(signature, "bip137") && isNonP2pkhAddress(address, network))
    throw new Error(COMPACT_ADDRESS_TYPE_REFUSAL);
  if (isCompactSignature(signature)) {
    const compactNetwork = network === "regtest" ? "testnet" : network;
    const valid = verifyCompactP2pkhMessage(address, message, signature, "bitcoin", compactNetwork);
    // The verification above has refused a signature that recovers no key.
    const publicKey = recoverCompactP2pkhPublicKey(message, signature, "bitcoin", compactNetwork);
    return {
      valid,
      format: "Bitcoin compact P2PKH (BIP137)",
      // The address of the key the signature recovers, never the address it was checked against,
      // so that a signature of another key names that key's address (AUD-036-FUN007).
      recoveredAddress: encodeP2pkh(
        hash160(publicKey),
        getBitcoinAddressFacts(compactNetwork).p2pkh,
      ),
      recoveredPublicKey: bytesToHex(publicKey),
      messageMagic: "Bitcoin signed-message domain",
      timeConstraints: "Not applicable",
    };
  }
  const result = await verifyBip322Message(message, address, signature, network);
  const prefix = signature.trim().slice(0, 3);
  return {
    valid: result.valid,
    format:
      prefix === "ful"
        ? "BIP-322 full"
        : prefix === "pof"
          ? "BIP-322 proof of funds"
          : prefix === "smp"
            ? "BIP-322 simple"
            : "BIP-322 simple or legacy compact",
    recoveredAddress: address.trim(),
    recoveredPublicKey: null,
    messageMagic: "BIP0322-signed-message tagged hash",
    timeConstraints:
      result.timeConstraints === undefined
        ? "None reported"
        : JSON.stringify(result.timeConstraints),
  };
}
