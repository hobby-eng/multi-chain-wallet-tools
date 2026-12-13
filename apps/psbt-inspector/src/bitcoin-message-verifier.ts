import { bytesToHex } from "@ckd/core/crypto.js";
import {
  recoverCompactP2pkhPublicKey,
  verifyCompactP2pkhMessage,
} from "@ckd/core/compact-message.js";
import { isCompactSignature } from "@ckd/core/compact-message-internal.js";
import { verifyBip322Message } from "@ckd/core/bip322-verifier.js";
import type { MessageVerification } from "./dash-message-verifier.js";
import type { PsbtNetwork } from "./psbt.js";

export async function verifyBitcoinSignedMessage(
  address: string,
  message: string,
  signature: string,
  network: PsbtNetwork,
): Promise<MessageVerification> {
  if (isCompactSignature(signature)) {
    const compactNetwork = network === "regtest" ? "testnet" : network;
    const valid = verifyCompactP2pkhMessage(address, message, signature, "bitcoin", compactNetwork);
    return {
      valid,
      format: "Bitcoin compact P2PKH (BIP137)",
      recoveredAddress: address.trim(),
      // The verification above has refused a signature that recovers no key.
      recoveredPublicKey: bytesToHex(
        recoverCompactP2pkhPublicKey(message, signature, "bitcoin", compactNetwork),
      ),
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
