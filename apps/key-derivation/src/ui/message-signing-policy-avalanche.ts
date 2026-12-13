import { evmPersonalSignPolicy } from "./message-signing-policy-evm.js";

/** Avalanche C-Chain's offer: EIP-191 personal_sign for its C-Chain rows at Ethereum's coin type 60. */
export const AVALANCHE_MESSAGE_SIGNING_POLICY = evmPersonalSignPolicy(
  "avalanche-c-chain",
  "avalanche-eip191",
  "Avalanche C-Chain",
);
