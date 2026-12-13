import { evmAddressMatcher } from "./matcher-targets-evm.js";

/** Polygon's part of the matcher: a 0x address, which Ethereum's part reads too. */
export const POLYGON_MATCHER = evmAddressMatcher(["polygon"]);
