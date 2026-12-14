// The coins of the Inspector, in menu order. A build replaces this module with one that imports
// only the coins it selects (tooling/psbt-inspector-composition.mjs), so that a build without a
// coin holds none of its facts or text.
import type { InspectorCoin } from "./inspector-coin.js";
import { BITCOIN } from "./coins/bitcoin.js";
import { BITCOIN_CASH } from "./coins/bitcoin-cash.js";
import { DASH } from "./coins/dash.js";
import { DOGECOIN } from "./coins/dogecoin.js";
import { LITECOIN } from "./coins/litecoin.js";

export const INSPECTOR_COINS: readonly InspectorCoin[] = [
  BITCOIN,
  BITCOIN_CASH,
  DASH,
  DOGECOIN,
  LITECOIN,
];
