// Every stablecoin of the tools on every network, with every reader: built from the one token table
// and the network tables (token-rows.ts). Only development entry points and tests import this
// module: a composed build inlines the rows of its selected tokens and networks and imports only
// their readers (tooling/stablecoins.mjs), so that it names no endpoint of another network.
//
// Endpoint provenance (2026-12-13, probed with Origin: null as the Network Worker and a page opened
// from a file send it): every balance endpoint is its network's own and answered the reads its
// reader makes; Routescan, the Blockscout roots, TronGrid, TON Center, NearBlocks, the Hedera
// mirror node, Horizon and the XRP Ledger cluster allowed that origin and answered the history
// pages their readers read. base.blockscout.com and polygon.blockscout.com challenge clients that
// are not browsers (Cloudflare) and answered a browser. Routescan has no Arbitrum, OP, Base or
// Polygon; Arbitrum's Blockscout did not answer, and Solana's public endpoint keeps a few weeks of
// signatures only, so those two networks read balances alone. Routescan serves 2 requests a second
// without a key, hence its pace of 0.6 seconds; NearBlocks a few a minute, hence 10 seconds.
import { STABLECOINS } from "@ckd/coins/stablecoins/table.js";
import { RECOVERY_EVM_ACCOUNT_BATCH } from "@ckd/network-boundary/data-types.js";
import ACCOUNT_COINS from "../account-coins.json";
import EVM_NETWORKS from "../evm-networks.json";
import { EVM_ERC20_TOKEN_BALANCES } from "./balances/evm-erc20.js";
import { HEDERA_HTS_TOKEN_BALANCES } from "./balances/hedera-hts.js";
import { HORIZON_ASSET_TOKEN_BALANCES } from "./balances/horizon-asset.js";
import { INJECTIVE_BANK_TOKEN_BALANCES } from "./balances/injective-bank.js";
import { NEAR_NEP141_TOKEN_BALANCES } from "./balances/near-nep141.js";
import { SOLANA_SPL_TOKEN_BALANCES } from "./balances/solana-spl.js";
import { TONCENTER_JETTON_TOKEN_BALANCES } from "./balances/toncenter-jetton.js";
import { TRONGRID_TRC20_TOKEN_BALANCES } from "./balances/trongrid-trc20.js";
import { XRPL_TRUSTLINE_TOKEN_BALANCES } from "./balances/xrpl-trustline.js";
import { BLOCKSCOUT_TOKEN_HISTORY } from "./history/blockscout.js";
import { HEDERA_HTS_TOKEN_HISTORY } from "./history/hedera-hts.js";
import { HORIZON_ASSET_TOKEN_HISTORY } from "./history/horizon-asset.js";
import { NEARBLOCKS_TOKEN_HISTORY } from "./history/nearblocks.js";
import { ROUTESCAN_TOKEN_HISTORY } from "./history/routescan.js";
import { TONCENTER_JETTON_TOKEN_HISTORY } from "./history/toncenter-jetton.js";
import { TRONGRID_TRC20_TOKEN_HISTORY } from "./history/trongrid-trc20.js";
import { XRPL_TRUSTLINE_TOKEN_HISTORY } from "./history/xrpl-trustline.js";
import type { TokenNetworkFacts } from "./token-facts.js";
import PROVIDERS from "./token-providers.json";
import { tokenNetworkRows } from "./token-rows.js";
import {
  TokenService,
  type TokenBalanceProvider,
  type TokenHistoryProvider,
} from "./token-service.js";

/** Every token of the token table on every network, in the table's order. */
export const TOKEN_NETWORKS: readonly TokenNetworkFacts[] = Object.freeze(
  tokenNetworkRows({
    tokens: Object.fromEntries(STABLECOINS.map(({ id, ...facts }) => [id, facts])),
    evm: EVM_NETWORKS,
    accounts: ACCOUNT_COINS,
    providers: PROVIDERS,
    evmBatch: RECOVERY_EVM_ACCOUNT_BATCH,
  }).map((row) => Object.freeze(row)),
);

/**
 * The balance reader of each api. Each module tokens/balances/<api>.ts exports its reader as the
 * api's name in upper case with "_TOKEN_BALANCES", the name a composed build imports.
 */
export const TOKEN_BALANCE_PROVIDERS: Readonly<Record<string, TokenBalanceProvider>> = {
  "evm-erc20": EVM_ERC20_TOKEN_BALANCES,
  "trongrid-trc20": TRONGRID_TRC20_TOKEN_BALANCES,
  "solana-spl": SOLANA_SPL_TOKEN_BALANCES,
  "toncenter-jetton": TONCENTER_JETTON_TOKEN_BALANCES,
  "near-nep141": NEAR_NEP141_TOKEN_BALANCES,
  "hedera-hts": HEDERA_HTS_TOKEN_BALANCES,
  "horizon-asset": HORIZON_ASSET_TOKEN_BALANCES,
  "xrpl-trustline": XRPL_TRUSTLINE_TOKEN_BALANCES,
  "injective-bank": INJECTIVE_BANK_TOKEN_BALANCES,
};

/** The history reader of each api: tokens/history/<api>.ts, "_TOKEN_HISTORY" likewise. */
export const TOKEN_HISTORY_PROVIDERS: Readonly<Record<string, TokenHistoryProvider>> = {
  routescan: ROUTESCAN_TOKEN_HISTORY,
  blockscout: BLOCKSCOUT_TOKEN_HISTORY,
  "trongrid-trc20": TRONGRID_TRC20_TOKEN_HISTORY,
  "toncenter-jetton": TONCENTER_JETTON_TOKEN_HISTORY,
  nearblocks: NEARBLOCKS_TOKEN_HISTORY,
  "hedera-hts": HEDERA_HTS_TOKEN_HISTORY,
  "horizon-asset": HORIZON_ASSET_TOKEN_HISTORY,
  "xrpl-trustline": XRPL_TRUSTLINE_TOKEN_HISTORY,
};

/** The row of `token` on `network`; refuses one the table does not hold. */
export function tokenNetwork(token: string, network: string): TokenNetworkFacts {
  const row = TOKEN_NETWORKS.find((facts) => facts.token === token && facts.network === network);
  if (row === undefined) throw new Error(`No token ${token} on ${network} in the token table.`);
  return row;
}

/** A service of every token on every network, with every reader. */
export function allTokensService(): TokenService {
  return new TokenService(TOKEN_NETWORKS, TOKEN_BALANCE_PROVIDERS, TOKEN_HISTORY_PROVIDERS);
}
