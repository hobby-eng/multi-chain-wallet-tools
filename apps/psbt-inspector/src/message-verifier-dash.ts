import { verifyDashSignedMessage, type MessageVerification } from "./dash-message-verifier.js";
import type { PsbtChain, PsbtNetwork } from "./psbt.js";

export type { MessageVerification };

// The message verifier of every build with Dash and without Bitcoin, Multi-Chain builds too, so
// its text names no edition (R64 L-1).
export function verifySignedMessage(
  address: string,
  message: string,
  signature: string,
  chain: PsbtChain,
  network: PsbtNetwork,
): Promise<MessageVerification> {
  if (chain !== "dash") throw new Error("This build verifies Dash messages only.");
  return verifyDashSignedMessage(address, message, signature, network);
}
