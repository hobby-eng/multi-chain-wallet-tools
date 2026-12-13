import { evmAddressMatcher } from "./matcher-targets-evm.js";

/** Ethereum Classic's part of the matcher: a 0x address, which Ethereum's part may read too. */
export const ETHEREUM_CLASSIC_MATCHER = evmAddressMatcher(["ethereum-classic"]);
