// Polygon's message signing: EIP-191 personal_sign, byte for byte Ethereum's, so a signature is
// valid for the same 0x address on every EVM chain.
import { evmPersonalSigning } from "../message-signing-envelope.js";
import { POLYGON_PROFILES } from "./profiles.js";

/** Polygon's one format, for its 0x rows at Ethereum's coin type 60. */
export const POLYGON_MESSAGE_SIGNING = evmPersonalSigning(
  POLYGON_PROFILES.map((profile) => profile.adapterId),
  "polygon-eip191",
);
