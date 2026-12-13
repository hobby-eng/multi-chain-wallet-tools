import type { NetworkName } from "@ckd/core/types.js";
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
  TokenBalancesView,
} from "./data-types.js";

export type PublicRecoveryRequestInput =
  | {
      operation: "address.history";
      /** `coin` is "bitcoin" or the id of an EVM network whose row names a history endpoint. */
      payload: { coin: string; network: NetworkName; address: string };
    }
  | { operation: "utxo.addresses"; payload: { network: NetworkName; addresses: string[] } }
  | {
      operation: "evm.accounts";
      /** `coin` is the id of an EVM network of the EVM network table, such as "base". */
      payload: { network: NetworkName; coin: string; addresses: string[] };
    }
  | {
      operation: "account.states";
      /** `coin` is the id of an account coin of the account coin table, such as "solana". */
      payload: { network: NetworkName; coin: string; addresses: string[] };
    }
  | {
      operation: "token.balances";
      /**
       * `token` is a stablecoin of the token table and `coin` one of its networks, such as "usdc"
       * and "base"; 1 to the network's batch of addresses in its canonical form.
       */
      payload: { network: NetworkName; token: string; coin: string; addresses: string[] };
    }
  | {
      operation: "cardano.stake-accounts";
      /**
       * Mainnet only; 1 to RECOVERY_CARDANO_STAKE_BATCH canonical stake addresses; `providerKey`
       * is the person's Demeter API key, which the Network Worker sends only as the header of these
       * requests to Demeter.
       */
      payload: { network: NetworkName; stakeAddresses: string[]; providerKey: string };
    }
  | {
      operation: "cardano.stake-account-detail";
      /** Mainnet only; one canonical stake address; `providerKey` as above. */
      payload: { network: NetworkName; stakeAddress: string; providerKey: string };
    };

/**
 * A provider key that a request needs (Cardano's Demeter API key): an object whose text and JSON
 * hide it, revealed only where a request's payload or header is built.
 */
export interface RevealedOnRequest {
  reveal(): string;
}

/**
 * The stablecoins' balance read across the boundary, which a build composes only with a token: in
 * the vault through the request invoker (TokenBalancesClient), in the Network Worker through its
 * token service.
 */
export interface TokenBalancesNetworkApi {
  /** The balances of `addresses` of `token` on the network `coin` (token.balances). */
  tokenBalances(
    token: string,
    coin: string,
    network: NetworkName,
    addresses: string[],
    signal?: AbortSignal,
  ): Promise<TokenBalancesView>;
}

/**
 * Cardano's two reads across the boundary, which a build composes only with Cardano: in the vault
 * through the request invoker (CardanoStakeClient), in the Network Worker through its reader.
 */
export interface CardanoStakeNetworkApi {
  /** Cardano stake accounts on mainnet, read with the person's provider `key`. */
  cardanoStakeAccounts(
    network: NetworkName,
    stakeAddresses: string[],
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountView[]>;
  /** The addresses and unspent outputs under one Cardano stake key, read with `key`. */
  cardanoStakeAccountDetail(
    network: NetworkName,
    stakeAddress: string,
    key: RevealedOnRequest,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountDetailView>;
}
