// @help scanner-privacy-boundary
import { ACCOUNT_COIN_READERS } from "@ckd/public-data-providers/account-coins.js";
import { AccountStatesService } from "@ckd/public-data-providers/account-states-service.js";
import {
  payloadProviderKey,
  validateCardanoStakeAccountDetailPayload,
  validateCardanoStakeAccountsPayload,
} from "@ckd/public-data-providers/cardano/stake-service.js";
import {
  hasEvmHistory,
  validateEvmAccountsPayload,
} from "@ckd/public-data-providers/evm-network-facts.js";
import { EVM_NETWORKS } from "@ckd/public-data-providers/evm-networks.js";
import { allTokensService } from "@ckd/public-data-providers/tokens/token-networks.js";
import {
  RECOVERY_CORE_ADDRESS_BATCH,
  RECOVERY_PLATFORM_ADDRESS_BATCH,
  RECOVERY_UTXO_ADDRESS_BATCH,
  type CardanoStakeNetworkApi,
  type RecoveryNetworkApi,
  type TokenBalancesNetworkApi,
  type RecoveryNetworkRequest,
} from "@ckd/network-boundary/protocol.js";
import {
  assertHex,
  assertOneOf,
  assertPublicToken,
  assertPublicTokenBatch,
  assertRecoveryNetwork,
  exactNetworkPayload,
  validateNetworkRequest,
  validateShieldedPagePayload,
  type NetworkOperationValidators,
} from "@ckd/network-boundary/request-validation.js";

const networkOnly = (value: unknown): void => {
  const body = exactNetworkPayload(value, ["network"]);
  assertRecoveryNetwork(body.network);
};
const publicField =
  (field: string) =>
  (value: unknown): void => {
    const body = exactNetworkPayload(value, ["network", field]);
    assertRecoveryNetwork(body.network);
    assertPublicToken(body[field], field);
  };
const addressBatch =
  (maximum: number) =>
  (value: unknown): void => {
    const body = exactNetworkPayload(value, ["network", "addresses"]);
    assertRecoveryNetwork(body.network);
    assertPublicTokenBatch(body.addresses, maximum);
  };

// Every account coin of the table: it refuses a payload as the development service would.
const ALL_ACCOUNT_STATES = new AccountStatesService(ACCOUNT_COIN_READERS);
// Every token of the token table on every network, likewise.
const ALL_TOKENS = allTokensService();
// Bitcoin and every EVM network whose row names a history endpoint.
const HISTORY_COINS = ["bitcoin", ...EVM_NETWORKS.filter(hasEvmHistory).map(({ id }) => id)];

const ALL_OPERATION_VALIDATORS: NetworkOperationValidators = {
  ping: (value) => void exactNetworkPayload(value, []),
  "core.status": networkOnly,
  "core.tip": networkOnly,
  "core.address-info": addressBatch(RECOVERY_CORE_ADDRESS_BATCH),
  "core.address-history": publicField("address"),
  "core.transaction": (value) => {
    const body = exactNetworkPayload(value, ["network", "hash"]);
    assertRecoveryNetwork(body.network);
    assertHex(body.hash, 32, "Transaction hash");
  },
  "platform.addresses": addressBatch(RECOVERY_PLATFORM_ADDRESS_BATCH),
  "platform.address-history": publicField("address"),
  "platform.identity-by-public-key-hash": (value) => {
    const body = exactNetworkPayload(value, ["network", "publicKeyHashHex"]);
    assertRecoveryNetwork(body.network);
    assertHex(body.publicKeyHashHex, 20, "Platform public-key hash");
  },
  "platform.identity-history": publicField("identifier"),
  "shielded.page": validateShieldedPagePayload,
  "address.history": (value) => {
    const body = exactNetworkPayload(value, ["coin", "network", "address"]);
    assertOneOf(body.coin, HISTORY_COINS, "Public history coin");
    assertRecoveryNetwork(body.network);
    assertPublicToken(body.address, "Address");
  },
  "utxo.addresses": addressBatch(RECOVERY_UTXO_ADDRESS_BATCH),
  "evm.accounts": (value) =>
    validateEvmAccountsPayload(
      value,
      EVM_NETWORKS.map(({ id }) => id),
    ),
  "account.states": (value) => ALL_ACCOUNT_STATES.validatePayload(value),
  "token.balances": (value) => ALL_TOKENS.validatePayload(value),
  "cardano.stake-accounts": validateCardanoStakeAccountsPayload,
  "cardano.stake-account-detail": validateCardanoStakeAccountDetailPayload,
};

/** Reference validator for the unfiltered development worker; release builds generate a smaller allowlist. */
export const validateRecoveryNetworkRequest = (value: unknown): RecoveryNetworkRequest =>
  validateNetworkRequest(value, ALL_OPERATION_VALIDATORS);

/**
 * A service of the development worker: Cardano's and the tokens' reads where it has them (the
 * Multi-Chain one).
 */
export type DevelopmentNetworkService = RecoveryNetworkApi &
  Partial<CardanoStakeNetworkApi> &
  Partial<TokenBalancesNetworkApi>;

/** The Cardano reads of `service`, or the refusal of a service without them. */
function cardanoReads(service: DevelopmentNetworkService): CardanoStakeNetworkApi {
  const { cardanoStakeAccounts, cardanoStakeAccountDetail } = service;
  if (cardanoStakeAccounts === undefined || cardanoStakeAccountDetail === undefined)
    throw new Error("This build rejected an unsupported network operation.");
  return {
    cardanoStakeAccounts: cardanoStakeAccounts.bind(service),
    cardanoStakeAccountDetail: cardanoStakeAccountDetail.bind(service),
  };
}

export async function executeRecoveryNetworkRequest(
  service: DevelopmentNetworkService,
  request: RecoveryNetworkRequest,
  signal?: AbortSignal,
): Promise<unknown> {
  switch (request.operation) {
    case "ping":
      return service.ping(signal);
    case "core.status":
      return service.coreStatus(request.payload.network, signal);
    case "core.tip":
      return service.coreTip(request.payload.network, signal);
    case "core.address-info":
      return service.coreAddressInfo(request.payload.network, request.payload.addresses, signal);
    case "core.address-history":
      return service.coreAddressHistory(request.payload.network, request.payload.address, signal);
    case "core.transaction":
      return service.coreTransaction(request.payload.network, request.payload.hash, signal);
    case "platform.addresses":
      return service.platformAddresses(request.payload.network, request.payload.addresses, signal);
    case "platform.address-history":
      return service.platformAddressHistory(
        request.payload.network,
        request.payload.address,
        signal,
      );
    case "platform.identity-by-public-key-hash":
      return service.platformIdentityByPublicKeyHash(
        request.payload.network,
        request.payload.publicKeyHashHex,
        signal,
      );
    case "platform.identity-history":
      return service.platformIdentityHistory(
        request.payload.network,
        request.payload.identifier,
        signal,
      );
    case "shielded.page":
      return service.shieldedPage(
        request.payload.network,
        request.payload.startPosition,
        request.payload.count,
        signal,
      );
    case "address.history":
      return service.addressHistory(
        request.payload.coin,
        request.payload.network,
        request.payload.address,
        signal,
      );
    case "utxo.addresses":
      return service.utxoAddresses(request.payload.network, request.payload.addresses, signal);
    case "evm.accounts":
      return service.evmAccounts(
        request.payload.coin,
        request.payload.network,
        request.payload.addresses,
        signal,
      );
    case "account.states":
      return service.accountStates(
        request.payload.coin,
        request.payload.network,
        request.payload.addresses,
        signal,
      );
    case "token.balances": {
      const { tokenBalances } = service;
      if (tokenBalances === undefined)
        throw new Error("This build rejected an unsupported network operation.");
      return tokenBalances.call(
        service,
        request.payload.token,
        request.payload.coin,
        request.payload.network,
        request.payload.addresses,
        signal,
      );
    }
    case "cardano.stake-accounts":
      return cardanoReads(service).cardanoStakeAccounts(
        request.payload.network,
        request.payload.stakeAddresses,
        payloadProviderKey(request.payload.providerKey),
        signal,
      );
    case "cardano.stake-account-detail":
      return cardanoReads(service).cardanoStakeAccountDetail(
        request.payload.network,
        request.payload.stakeAddress,
        payloadProviderKey(request.payload.providerKey),
        signal,
      );
    default:
      throw new Error("Recovery Network Worker rejected an unsupported operation.");
  }
}
