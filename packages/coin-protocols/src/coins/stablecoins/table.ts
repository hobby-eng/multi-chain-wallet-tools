// The stablecoins of the Deriver's Coin menu and the networks they are issued on, read from the one
// token table (stablecoins.json), which tooling/stablecoins.mjs reads too. Only the full registry
// and tests import this module: a composed build inlines the rows of its own tokens and networks
// instead (tooling/key-derivation-composition.mjs).
//
// Sources, checked on 2026-12-13: Tether's list of supported protocols
// (https://tether.to/en/supported-protocols) and Circle's USDC contract addresses
// (https://developers.circle.com/stablecoins/usdc-contract-addresses). Each identifier and its
// decimals were read from the chain itself. Each network names who issues the token there: the
// token's own issuer on the networks it lists, which come first, and otherwise the company that
// mints a copy against tokens it holds. One such copy is offered, Binance-Peg USDT and USDC on BNB
// Smart Chain (18 decimals), which Binance mints and redeems (Binance Academy, "B-Tokens"); neither
// Tether nor Circle lists BNB Smart Chain for them, and the page says so. Left out on purpose:
// - other networks a token reaches only through a bridge, such as USDT0 on Arbitrum, OP Mainnet and
//   Polygon;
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

/** One network of a stablecoin: who issues it there, and the coin whose addresses receive it. */
export interface StablecoinNetwork {
  /** The network's id, the connected tools' coin id of it, such as "base" or "tron". */
  readonly network: string;
  /** The network's name, as the results' sentences say it. */
  readonly name: string;
  /**
   * The network's entry in the Network picker and the results' titles where the name alone would
   * hide who issues the token there, such as "BNB Smart Chain · Binance-Peg (bridged by Binance)".
   */
  readonly displayName?: string;
  /**
   * The network's own coin in the Deriver, whose keys and addresses hold the token, such as
   * "avalanche" for Avalanche's C-Chain or "ethereum" for Base, whose coin is Ethereum's ETH.
   */
  readonly host: string;
  /**
   * The one variant of the host coin that holds the token, where its other variants are other
   * chains (Avalanche's X-Chain and P-Chain); every variant of the host otherwise.
   */
  readonly hostVariant?: string;
  /** Who mints and redeems the token on this network: the token's issuer, or a bridge's. */
  readonly issuer: string;
  /** The EIP-155 chain ID of an EVM network. */
  readonly chainId?: number;
  /**
   * True for an EVM contract on a network whose own addresses are not 0x addresses (USDC on
   * Injective's EVM side): its senders on the EVM side need the account's 0x form.
   */
  readonly evmSide?: boolean;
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

/**
 * One stablecoin: its names and its networks, in the order the Network picker offers them: those
 * its issuer mints on first, then the copies others mint.
 */
export interface StablecoinFacts {
  /** Its entry in the Coin menu, such as "USDT (Tether)". */
  readonly label: string;
  /** Its ticker, such as "USDT". */
  readonly symbol: string;
  /** The company that issues and redeems it on the networks it lists itself. */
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
