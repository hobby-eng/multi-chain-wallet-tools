import {
  verifyCompactSignedMessage,
  type MessageVerification,
} from "./compact-message-verifier.js";
import { InspectorNetworkChoice } from "./network-choice.js";
import type { PsbtChain, PsbtNetwork } from "./psbt.js";

export type { MessageVerification };

// The message verifier of every build without Bitcoin, Multi-Chain builds too, so its text names
// no edition (R64 L-1): the compact verifier of each coin's message format.
export function verifySignedMessage(
  address: string,
  message: string,
  signature: string,
  chain: PsbtChain,
  network: PsbtNetwork,
): Promise<MessageVerification> {
  const coin = InspectorNetworkChoice.coin(chain);
  return verifyCompactSignedMessage(address, message, signature, coin, network);
}
