// A test fixture: Ethereum's adapter from the EVM network table's first row, as every build composes
// Ethereum from that row with the EVM family's factory (tooling/discovery-composition.mjs). Only the
// tests import this module; no build does.
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import type { RecoveryCoinAdapter } from "../../types.js";
import { wholeTableEvmOptions } from "../evm-networks.js";
import { createEvmRecoveryAdapter } from "../evm/index.js";

const ETHEREUM = evmNetwork("ethereum");

/** Ethereum: the EVM network table's first row, with its Blockscout history. */
export const ETHEREUM_RECOVERY_ADAPTER: RecoveryCoinAdapter = createEvmRecoveryAdapter(
  ETHEREUM,
  wholeTableEvmOptions(ETHEREUM),
);
