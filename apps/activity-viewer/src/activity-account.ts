import { balanceOnlyHistory } from "@ckd/network-boundary/recovery-history.js";
import {
  ACCOUNT_COIN_ERRORS,
  accountAmountUnit,
} from "@ckd/public-data-providers/account-coin-facts.js";
import { accountLookupOf } from "@ckd/public-data-providers/account-form.js";
import type {
  AccountStatesReader,
  AccountStatesService,
} from "@ckd/public-data-providers/account-states-service.js";
import type { ExternalActivityAdapter } from "./external-activity.js";

type AccountStatesLookup = Pick<AccountStatesService, "states">;

/** The known answers of the reader's typed form: its vectors read and refused as stated. */
function addressFormSelfTest(reader: AccountStatesReader): readonly string[] {
  const { name, typed, canonical, refused } = reader.addressVectors;
  if (reader.account(typed) !== canonical) throw new Error(`Self-test failed: ${name}.`);
  if (reader.account(refused) !== null) throw new Error(`Self-test failed: ${name} refusal.`);
  return [name];
}

/** The line of an account coin's sequence: XRP's, Stellar's and Cosmos SDK accounts', TON's seqno. */
const SEQUENCE_LABEL = "Account sequence";

/**
 * The public-address activity of an account coin (a row of the account coin table, read by
 * `reader`): its balance, its account sequence where the coin has one, the accounts it found where
 * the network numbers them (Hedera) and the height the provider read, from `accounts`; Mainnet
 * only, its history unsupported. A person types one of the coin's typed forms (NEAR's public key,
 * Hedera's account ID, a TON raw address), and the account it names is read.
 * @help viewer-input-account-coins
 */
export function createAccountActivityAdapter(
  reader: AccountStatesReader,
  accounts: AccountStatesLookup,
): ExternalActivityAdapter {
  const { facts, addressForm, inputNote, typedName } = reader;
  const { label } = facts;
  // Where a person types something else than the address (NEAR's public key), the input names it.
  const typed = typedName ?? "address";
  return {
    id: facts.id,
    label,
    asset: facts.asset,
    decimals: facts.decimals,
    networks: ["mainnet"],
    readsHistory: false,
    ...(reader.sequence ? { nonceLabel: SEQUENCE_LABEL } : {}),
    ...(typedName === undefined ? {} : { inputName: typedName }),
    ...(inputNote === undefined ? {} : { privateMaterialHint: inputNote }),
    singlePlaceholder: `Paste one ${label} ${typed} (${addressForm})`,
    batchPlaceholder: `One ${label} ${typed} (${addressForm}) per line`,
    normalize: (value) => accountLookupOf(reader, label, value),
    selfTest: () => addressFormSelfTest(reader),
    // The canonical form names one account.
    dedupeKey: (value) => value,
    async query(address, network, signal) {
      const view = await accounts.states(facts.id, network, [address], signal);
      const [state] = view.entries;
      if (state === undefined) throw ACCOUNT_COIN_ERRORS.response(label, "no account state");
      return {
        coin: facts.id,
        address: state.address,
        balanceAtomic: BigInt(state.balance),
        nonce: state.sequence === null ? null : BigInt(state.sequence),
        blockHeight: view.height === null ? null : BigInt(view.height),
        ...(state.accounts === undefined
          ? {}
          : {
              accounts: state.accounts.map(({ id, balance }) => ({ id, balance: BigInt(balance) })),
            }),
        ...(state.deletedAccounts === undefined ? {} : { deletedAccounts: state.deletedAccounts }),
        history: balanceOnlyHistory(
          accountAmountUnit(facts),
          label,
          facts.endpoint,
          reader.sequence ? "balance and account sequence" : "balance",
        ),
      };
    },
  };
}
