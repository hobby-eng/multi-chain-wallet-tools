// An address's transactions read from Blockfrost's answers, as the address saw each of them: what
// it received and spent, the net, the fee where it paid, and the direction. A valid transaction
// spends its inputs that are neither collateral nor only referenced and makes its outputs that do
// not return collateral; a transaction whose script failed spends only its collateral inputs and
// makes only its collateral return. When an address's whole history is read, it must add up to
// what Blockfrost's totals and the address's balance say, and its newest transactions alone must
// stay within those totals, or the read fails.
import { fitsLifetimeTotals } from "@ckd/network-boundary/recovery-history.js";
import { CARDANO_ERRORS } from "./cardano-facts.js";
import type { TransactionContent, TransactionIo } from "./blockfrost-answers.js";
import type {
  CardanoAddressSummary,
  CardanoAmount,
  CardanoDirection,
  CardanoTransaction,
} from "./chain-reader.js";

/** The lovelace and the quantity of each native asset in `ios`. */
function sums(ios: readonly TransactionIo[]): { lovelace: bigint; assets: Map<string, bigint> } {
  const assets = new Map<string, bigint>();
  let lovelace = 0n;
  for (const { amount } of ios) {
    lovelace += BigInt(amount.lovelace);
    for (const { unit, quantity } of amount.assets)
      assets.set(unit, (assets.get(unit) ?? 0n) + BigInt(quantity));
  }
  return { lovelace, assets };
}

/** How many native assets the address's holding changed by, between `spent` and `received`. */
function assetsMoved(spent: Map<string, bigint>, received: Map<string, bigint>): number {
  const units = new Set([...spent.keys(), ...received.keys()]);
  return [...units].filter((unit) => (received.get(unit) ?? 0n) !== (spent.get(unit) ?? 0n)).length;
}

/**
 * The transaction `hash` as `address` saw it, from its content and its inputs and outputs. The
 * direction follows Dash Core's cards: received when it only received, self when it spent and
 * every output that counts came back to it, sent when it spent and some went elsewhere, related
 * when it spent and received nothing that counts.
 */
export function addressTransaction(
  address: string,
  hash: string,
  content: TransactionContent,
  io: { readonly inputs: readonly TransactionIo[]; readonly outputs: readonly TransactionIo[] },
): CardanoTransaction {
  const counted = (entry: TransactionIo): boolean =>
    content.valid ? !entry.collateral : entry.collateral;
  const inputs = io.inputs.filter((input) => counted(input) && !input.reference);
  const outputs = io.outputs.filter(counted);
  const spentIo = inputs.filter((input) => input.address === address);
  const receivedIo = outputs.filter((output) => output.address === address);
  const spent = sums(spentIo);
  const received = sums(receivedIo);
  const direction: CardanoDirection =
    spentIo.length === 0
      ? receivedIo.length === 0
        ? "related"
        : "received"
      : outputs.length > 0 && receivedIo.length === outputs.length
        ? "self"
        : "sent";
  return {
    hash,
    height: content.height,
    time: content.time,
    valid: content.valid,
    direction,
    received: received.lovelace.toString(),
    spent: spent.lovelace.toString(),
    net: (received.lovelace - spent.lovelace).toString(),
    fee: spentIo.length === 0 ? null : content.fee,
    assetsMoved: assetsMoved(spent.assets, received.assets),
  };
}

/** The lovelace of `amount`, for comparison. */
const lovelaceOf = (amount: CardanoAmount): bigint => BigInt(amount.lovelace);

/**
 * Refuses an address's `transactions`, its whole history (`whole`) or its newest, that do not fit
 * `summary`. Their received and spent lovelace must fit the totals: equal when whole, no larger on
 * either side otherwise (fitsLifetimeTotals, AUD-042-FUN009). A whole history must also have the
 * totals' count, and received − spent must be the balance, which holds no native asset either
 * when there is no transaction (AUD-042-FUN005).
 */
export function assertHistoryFits(
  summary: CardanoAddressSummary,
  transactions: readonly CardanoTransaction[],
  whole: boolean,
): void {
  const received = transactions.reduce((sum, { received: value }) => sum + BigInt(value), 0n);
  const spent = transactions.reduce((sum, { spent: value }) => sum + BigInt(value), 0n);
  const { totals, balance } = summary;
  const consistent =
    totals === null
      ? transactions.length === 0
      : fitsLifetimeTotals(
          { received, sent: spent },
          { received: lovelaceOf(totals.received), sent: lovelaceOf(totals.sent) },
          whole,
        ) &&
        (!whole ||
          (transactions.length === totals.transactions &&
            received - spent === lovelaceOf(balance) &&
            (transactions.length > 0 || balance.assets.length === 0)));
  if (!consistent)
    throw CARDANO_ERRORS.response(
      "an address history that does not add up to the address's totals and balance",
    );
}
