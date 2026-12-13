import { evmPersonalSignPolicy } from "./message-signing-policy-evm.js";

/** Ethereum Classic's offer: EIP-191 personal_sign for its rows at coin type 61. */
export const ETHEREUM_CLASSIC_MESSAGE_SIGNING_POLICY = evmPersonalSignPolicy(
  "ethereum-classic",
  "ethereum-classic-eip191",
  "Ethereum Classic",
);
