// Avalanche's message signing on its C-Chain: EIP-191 personal_sign, byte for byte Ethereum's, so a
// signature is valid for the same 0x address on every EVM chain. The X-Chain and P-Chain sign
// Avalanche's own message format, which is not offered.
import { evmPersonalSigning } from "../message-signing-envelope.js";
import { AVALANCHE_CHAIN_ALIASES, AVALANCHE_PROFILES } from "./profiles.js";

/** Avalanche's one format, for its C-Chain rows at Ethereum's coin type 60. */
export const AVALANCHE_MESSAGE_SIGNING = evmPersonalSigning(
  AVALANCHE_PROFILES.flatMap(({ adapterId }) =>
    AVALANCHE_CHAIN_ALIASES[adapterId] === undefined ? [adapterId] : [],
  ),
  "avalanche-eip191",
);
