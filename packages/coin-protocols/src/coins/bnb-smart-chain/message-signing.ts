// BNB Smart Chain's message signing: EIP-191 personal_sign, byte for byte Ethereum's, so a signature
// is valid for the same 0x address on every EVM chain.
import { evmPersonalSigning } from "../message-signing-envelope.js";
import { BNB_SMART_CHAIN_PROFILES } from "./profiles.js";

/** BNB Smart Chain's one format, for its 0x rows at Ethereum's coin type 60. */
export const BNB_SMART_CHAIN_MESSAGE_SIGNING = evmPersonalSigning(
  BNB_SMART_CHAIN_PROFILES.map((profile) => profile.adapterId),
  "bnb-smart-chain-eip191",
);
