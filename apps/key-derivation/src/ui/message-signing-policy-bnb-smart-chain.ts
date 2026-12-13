import { evmPersonalSignPolicy } from "./message-signing-policy-evm.js";

/** BNB Smart Chain's offer: EIP-191 personal_sign for its rows at Ethereum's coin type 60. */
export const BNB_SMART_CHAIN_MESSAGE_SIGNING_POLICY = evmPersonalSignPolicy(
  "bnb-smart-chain",
  "bnb-smart-chain-eip191",
  "BNB Smart Chain",
);
