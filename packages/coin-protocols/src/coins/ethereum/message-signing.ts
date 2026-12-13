// Ethereum's message signing: EIP-191 personal_sign, which every EVM network shares, since the
// signed bytes carry no chain ID (EIP-155 covers transactions only).
import { evmPersonalSigning } from "../message-signing-envelope.js";
import { ETHEREUM_COIN_ADAPTERS } from "../adapters/ethereum.js";

/** Ethereum's one format, for its EOA row on every EVM network. */
export const ETHEREUM_MESSAGE_SIGNING = evmPersonalSigning(
  ETHEREUM_COIN_ADAPTERS.map((adapter) => adapter.id),
  "ethereum-eip191",
);
