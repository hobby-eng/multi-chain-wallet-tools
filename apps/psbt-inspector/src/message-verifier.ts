import { verifyBitcoinSignedMessage } from "./bitcoin-message-verifier.js";
import {
  verifyCompactSignedMessage,
  type MessageVerification,
} from "./compact-message-verifier.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { PsbtChain, PsbtNetwork } from "./psbt.js";

export type { MessageVerification };

/** Bitcoin's BIP-322 verifier, or the compact verifier of the selected coin's message format. */
export function verifySignedMessage(
  address: string,
  message: string,
  signature: string,
  chain: PsbtChain,
  network: PsbtNetwork,
): Promise<MessageVerification> {
  const coin = InspectorNetworkChoice.coin(chain);
  return coin.message === null
    ? verifyBitcoinSignedMessage(address, message, signature, network)
    : verifyCompactSignedMessage(address, message, signature, coin, network);
}
