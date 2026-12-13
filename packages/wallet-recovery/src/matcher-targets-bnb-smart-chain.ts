import { evmAddressMatcher } from "./matcher-targets-evm.js";

/** BNB Smart Chain's part of the matcher: a 0x address, which Ethereum's part reads too. */
export const BNB_SMART_CHAIN_MATCHER = evmAddressMatcher(["bnb-smart-chain"]);
