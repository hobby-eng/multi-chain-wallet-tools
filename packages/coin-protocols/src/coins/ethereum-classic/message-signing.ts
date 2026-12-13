// Ethereum Classic's message signing: EIP-191 personal_sign, byte for byte Ethereum's, so a
// signature is valid for the same 0x address on both chains (Core-Geth's accounts.TextAndHash).
import { evmPersonalSigning } from "../message-signing-envelope.js";
import { ETHEREUM_CLASSIC_PROFILES } from "./profiles.js";

/** Ethereum Classic's one format, for its rows at coin type 61. */
export const ETHEREUM_CLASSIC_MESSAGE_SIGNING = evmPersonalSigning(
  ETHEREUM_CLASSIC_PROFILES.map((profile) => profile.adapterId),
  "ethereum-classic-eip191",
);
