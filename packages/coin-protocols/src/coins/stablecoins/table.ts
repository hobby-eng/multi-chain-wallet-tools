// The stablecoins of the Deriver's Coin menu and the networks their issuers mint them on, read from
// the one token table (stablecoins.json), which tooling/stablecoins.mjs reads too. Only the full
// registry and tests import this module: a composed build inlines the rows of its own tokens and
// networks instead (tooling/key-derivation-composition.mjs).
//
// Sources, checked on 2026-12-13: Tether's list of supported protocols
// (https://tether.to/en/supported-protocols) and Circle's USDC contract addresses
// (https://developers.circle.com/stablecoins/usdc-contract-addresses). Each identifier and its
// decimals were read from the chain itself. Left out on purpose:
// - networks a token reaches only through a bridge, such as USDT0 on Arbitrum, OP Mainnet and
//   Polygon, and Binance-Peg USDT and USDC on BNB Chain, which Binance mints against tokens it holds
//   (Tether lists BNB Smart Chain for its gold token XAU₮ only): their issuers do not list them;
// - networks the issuer has stopped: USDC on Tron (Circle ended its minting in February 2024);
// - EVM networks missing from the connected tools' EVM network table, such as Kava, Celo and Kaia
//   for USDT, or Linea and ZKsync Era for USDC: not offered yet, although an Ethereum 0x address is
//   valid there too;
// - networks whose coin the Deriver does not derive, such as Aptos or Noble.
// The chain IDs, network names and fee coins of the EVM networks repeat those of the connected
// tools' EVM network table (packages/public-data-providers/src/evm-networks.json), and the fee
// coins of the other networks the account coin table's assets: deliberate copy, because the offline
// Deriver must not carry those tables' endpoints. tests/stablecoins.test.ts keeps them in step.
import table from "./stablecoins.json";

/** A stablecoin's id, as its manifest coin id (tooling/tool-manifests.mjs). */
export type StablecoinId = "usdt" | "usdc";

/** One network that a stablecoin's issuer mints it on, and the coin whose addresses receive it. */
export interface StablecoinNetwork {
  /** The network's id, the connected tools' coin id of it, such as "base" or "tron". */
  readonly network: string;
  /** The network's name, as its Network picker option and the results say it. */
  readonly name: string;
  /** The Deriver coin whose keys and addresses hold the token, such as "ethereum" for Base. */
  readonly host: string;
  /** The EIP-155 chain ID of an EVM network. */
  readonly chainId?: number;
  /** The token standard on the network, such as "TRC-20". */
  readonly standard: string;
  /** What the identifier is, in lower case: "contract", "mint", "issuer", "token ID"… */
  readonly idLabel: string;
  /** The contract, mint, jetton master, contract account, token ID or issuer. */
  readonly id: string;
  /**
   * The program that owns a Solana mint, the classic SPL Token program or Token-2022: a token
   * account's address depends on it (solana/token-account.ts). Solana rows only.
   */
  readonly tokenProgram?: string;
  /** The asset or currency code that goes with an issuer (Stellar, XRP Ledger). */
  readonly code?: string;
  /** The token's decimal places on the network; null where amounts are decimal floats (XRPL). */
  readonly decimals: number | null;
  /** The network's own coin, which pays the fees of a token transfer. */
  readonly feeCoin: string;
}

/** One stablecoin: its names and its networks, in the order the Network picker offers them. */
export interface StablecoinFacts {
  /** Its entry in the Coin menu, such as "USDT (Tether)". */
  readonly label: string;
  /** Its ticker, such as "USDT". */
  readonly symbol: string;
  /** The company that issues and redeems it. */
  readonly issuer: string;
  readonly networks: readonly StablecoinNetwork[];
}

/** A stablecoin's facts with its id, as a build composes them. */
export interface StablecoinRow extends StablecoinFacts {
  readonly id: StablecoinId;
}

const FACTS: Readonly<Record<StablecoinId, StablecoinFacts>> = table;

/** Every stablecoin of the table, USDT first, with every network. */
export const STABLECOINS: readonly StablecoinRow[] = Object.freeze(
  (["usdt", "usdc"] as const).map((id) => Object.freeze({ id, ...FACTS[id] })),
);
