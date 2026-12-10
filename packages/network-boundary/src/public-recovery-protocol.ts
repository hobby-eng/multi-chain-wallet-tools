import type { NetworkName } from "@ckd/core/types.js";
import type { CardanoStakeAccountDetailView, CardanoStakeAccountView } from "./data-types.js";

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
      operation: "cardano.stake-accounts";
      /**
       * Mainnet only; 1 to RECOVERY_CARDANO_STAKE_BATCH canonical stake addresses; `providerKey`
       * is the person's Blockfrost project ID, which the Network Worker sends only as the header of
       * these requests to Blockfrost.
       */
      payload: { network: NetworkName; stakeAddresses: string[]; providerKey: string };
    }
  | {
      operation: "cardano.stake-account-detail";
      /** Mainnet only; one canonical stake address; `providerKey` as above. */
      payload: { network: NetworkName; stakeAddress: string; providerKey: string };
    };

/**
 * A provider key that a request needs (Blockfrost's project ID): an object whose text and JSON hide
 * it, revealed only where a request's payload or header is built.
 */
export interface RevealedOnRequest {
  reveal(): string;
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
