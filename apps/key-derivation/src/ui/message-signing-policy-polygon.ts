import { evmPersonalSignPolicy } from "./message-signing-policy-evm.js";

/** Polygon's offer: EIP-191 personal_sign for its rows at Ethereum's coin type 60. */
export const POLYGON_MESSAGE_SIGNING_POLICY = evmPersonalSignPolicy(
  "polygon",
  "polygon-eip191",
  "Polygon",
);
