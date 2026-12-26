// Cardano's public activity in the Viewer, read from Demeter's Blockfrost-compatible API with the
// person's own Demeter key: for an address its ADA and native assets, its kind and stake address,
// and its lifetime totals; for a stake address its controlled ADA, rewards, registration and
// delegations, the totals and assets of every address naming its key, and those addresses. The key
// is read from the page's field once, at the start of a lookup, into a ProviderKey, which the
// lookup drops when it ends; no request is made before it has the admitted shape.
// @help viewer-input-cardano
import { readCardanoMainnetAddress } from "@ckd/coins/cardano/address.js";
import { groupedAmount, groupedCount } from "@ckd/export/amount-text.js";
import { emptyRecoveryHistory } from "@ckd/network-boundary/recovery-history.js";
import type { BlockfrostReader } from "@ckd/public-data-providers/cardano/blockfrost.js";
import { CARDANO_FACTS, CARDANO_TEXTS } from "@ckd/public-data-providers/cardano/cardano-facts.js";
import type {
  CardanoAddressHistory,
  CardanoAddressSummary,
  CardanoAsset,
  CardanoStakeAccountSummary,
  CardanoTotals,
} from "@ckd/public-data-providers/cardano/chain-reader.js";
import type { ProviderKey } from "@ckd/public-data-providers/cardano/provider-key.js";
import { readProviderKey } from "@ckd/public-data-providers/cardano/provider-key-input.js";
import type { RecoveryHistory } from "@ckd/public-data-providers/types.js";
import { CARDANO_LOOKUP_FORM } from "./cardano-lookup-form.js";
import type {
  AddressResult,
  ExternalActivityAdapter,
  PublicTransactionRecord,
  QueryOptions,
} from "./external-activity.js";

type CardanoReader = Pick<
  BlockfrostReader,
  "tip" | "addressSummary" | "addressHistory" | "stakeAccountSummary" | "onWait"
>;

/** The page's field of the Demeter key (packages/shared-ui/src/provider-key-field.ts). */
export const CARDANO_PROVIDER_KEY_FIELD = "cardano-provider-key";

const SOURCE = `${CARDANO_FACTS.provider} · Cardano mainnet`;
const TOTALS_NOTE =
  "Cardano: lifetime received and sent ADA and the transaction count are Demeter's totals. An address's newest transactions are read up to the history limit; a stake address has no transaction list.";
const STAKE_NOTE =
  "A stake address's totals and assets cover every address that names its stake key. Without the recovery phrase this Viewer cannot tell which of them belong to the phrase's wallet: a script or another key's payment part can name the same stake key.";
/** The length of a policy id in hex: a 28-byte script hash. */
const POLICY_HEX = 56;
/** A CIP-67 label: a zero nibble, the label's 16 bits, their CRC-8 and a zero nibble. */
const CIP67_LABEL = /^0([0-9a-f]{4})([0-9a-f]{2})0/u;
const PRINTABLE_ASCII = /^[\x20-\x7e]+$/u;

/** CRC-8 with polynomial 0x07 and initial value 0 (CIP-67's checksum) of `bytes`. */
function crc8(bytes: readonly number[]): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : crc << 1;
  }
  return crc;
}

/** The CIP-67 label number that the asset name `nameHex` starts with, or null. */
export function cip67Label(nameHex: string): number | null {
  const match = CIP67_LABEL.exec(nameHex);
  if (match === null) return null;
  const label = Number.parseInt(match[1] ?? "", 16);
  return crc8([label >> 8, label & 0xff]) === Number.parseInt(match[2] ?? "", 16) ? label : null;
}

/** The text of `hex` when it is printable ASCII, else null. */
function asciiText(hex: string): string | null {
  if (hex.length === 0) return null;
  const text = String.fromCharCode(
    ...(hex.match(/../gu) ?? []).map((pair) => Number.parseInt(pair, 16)),
  );
  return PRINTABLE_ASCII.test(text) ? text : null;
}

/**
 * One native asset as a line of text: its policy id and its name in hex, the name also as text
 * when it is printable ASCII (after a CIP-67 label, which is named by its number), and its raw
 * quantity, since decimals live in off-chain metadata that is not read. A name is the minter's
 * text, so it is only ever shown as text.
 */
export function assetLine({ unit, quantity }: CardanoAsset): string {
  const policy = unit.slice(0, POLICY_HEX);
  const name = unit.slice(POLICY_HEX);
  const label = cip67Label(name);
  const text = asciiText(label === null ? name : name.slice(8));
  return [
    `policy ${policy}`,
    name.length === 0 ? "empty name" : `name ${name}`,
    ...(label === null ? [] : [`CIP-67 label ${label}`]),
    ...(text === null ? [] : [`"${text}"`]),
    `quantity ${groupedAmount(BigInt(quantity), 0)}`,
  ].join(" · ");
}

function ada(lovelace: string): string {
  return `${groupedAmount(BigInt(lovelace), CARDANO_FACTS.decimals)} ${CARDANO_FACTS.asset}`;
}

/** `assets` as the result's exact list, for the JSON export; `complete` when the list is whole. */
function heldAssets(
  assets: readonly CardanoAsset[],
  complete: boolean,
): NonNullable<AddressResult["assets"]> {
  return { complete, held: assets.map(({ unit, quantity }) => ({ unit, quantity })) };
}

/** The rows of `assets`: their count, marked when more may exist, then one row each. */
function assetRows(
  assets: readonly CardanoAsset[],
  complete: boolean,
): (readonly [string, string])[] {
  const count = `${groupedCount(assets.length)}${complete ? "" : " or more (the list reached its read limit or moved while read)"}`;
  return [
    ["Native assets", count],
    ...assets.map((asset, index) => [`Asset ${index + 1}`, assetLine(asset)] as const),
  ];
}

/** The history of lifetime `totals` (zero for what the chain never saw). */
function totalsHistory(totals: CardanoTotals | null, note: string): RecoveryHistory {
  return {
    ...emptyRecoveryHistory(CARDANO_FACTS.asset, CARDANO_FACTS.atomicUnit, CARDANO_FACTS.decimals),
    status: "complete",
    source: SOURCE,
    scope: "Lifetime totals",
    note,
    totalReceivedAtomic: totals?.received.lovelace ?? "0",
    totalSentAtomic: totals?.sent.lovelace ?? "0",
    transactionCount: totals?.transactions ?? 0,
  };
}

/** The ISO text of a block time in seconds. */
const isoTime = (seconds: number): string => new Date(seconds * 1000).toISOString();

/** `history`'s transactions as the Viewer's transaction records. */
function transactionRecords(history: CardanoAddressHistory): PublicTransactionRecord[] {
  return history.transactions.map((transaction) => ({
    hash: transaction.hash,
    height: transaction.height,
    time: isoTime(transaction.time),
    direction: transaction.direction,
    valid: transaction.valid,
    receivedAtomic: transaction.received,
    sentAtomic: transaction.spent,
    netAtomic: transaction.net,
    feeAtomic: transaction.fee,
    assetsMoved: transaction.assetsMoved,
  }));
}

/** Which of an address's transactions its card shows. */
function historyShown({ transactions, total, listed }: CardanoAddressHistory): string {
  if (listed !== undefined)
    return `None: the provider lists ${groupedCount(listed)} where it counts ${groupedCount(total)}`;
  if (total === 0) return "None: the address has no transaction";
  return transactions.length === total
    ? `All ${groupedCount(total)}, newest first; they add up to the totals and the balance`
    : `The newest ${groupedCount(transactions.length)} of ${groupedCount(total)}`;
}

/**
 * `history` as partial where the provider's list of transactions and its count disagree: the
 * lifetime totals stay, reported apart from the list, and neither a transaction nor a date is given.
 */
function withListChecked(
  history: RecoveryHistory,
  { listed, total }: CardanoAddressHistory,
): RecoveryHistory {
  return listed === undefined
    ? history
    : {
        ...history,
        status: "partial",
        note: `${history.note} The provider lists ${groupedCount(listed)} of the address's transactions where it counts ${groupedCount(total)}, so no transaction and no date is shown.`,
      };
}

/** The times of an address's first and newest transactions, when it has any. */
function seenTimes({ transactions: [newest], firstTime }: CardanoAddressHistory) {
  return newest === undefined || firstTime === null
    ? {}
    : { firstSeen: isoTime(firstTime), lastSeen: isoTime(newest.time) };
}

function addressResult(
  summary: CardanoAddressSummary,
  history: CardanoAddressHistory,
  height: string,
): AddressResult {
  const reading = readCardanoMainnetAddress(summary.address);
  const kind = reading?.kind === "enterprise" ? "Enterprise address" : "Base address";
  return {
    coin: "cardano",
    address: summary.address,
    balanceAtomic: BigInt(summary.balance.lovelace),
    nonce: null,
    blockHeight: BigInt(height),
    history: withListChecked(
      { ...totalsHistory(summary.totals, TOTALS_NOTE), ...seenTimes(history) },
      history,
    ),
    transactions: transactionRecords(history),
    assetCount: summary.balance.assets.length,
    assets: heldAssets(summary.balance.assets, true),
    // Its stake address's lookup counts its ADA and totals too.
    ...(summary.stakeAddress === null ? {} : { includedIn: summary.stakeAddress }),
    details: [
      [
        "Address kind",
        `${kind}, ${summary.script ? "script" : "key"} payment credential${summary.seen ? "" : " · never seen on chain"}`,
      ],
      ["Stake address", summary.stakeAddress ?? "None: an enterprise address names no stake key"],
      ["Transactions shown", historyShown(history)],
      ...assetRows(summary.balance.assets, true),
    ],
  };
}

function stakeResult(summary: CardanoStakeAccountSummary, height: string): AddressResult {
  const { account } = summary;
  return {
    coin: "cardano",
    address: account.stakeAddress,
    balanceAtomic: BigInt(account.controlled),
    nonce: null,
    blockHeight: BigInt(height),
    history: totalsHistory(summary.totals, `${TOTALS_NOTE} ${STAKE_NOTE}`),
    // A count that may miss assets is no count: the export leaves it empty, and the card says so.
    ...(summary.assetsComplete ? { assetCount: summary.assets.length } : {}),
    assets: heldAssets(summary.assets, summary.assetsComplete),
    stake: { withdrawableAtomic: account.withdrawable, pool: account.pool, drep: account.drep },
    details: [
      [
        "Stake key",
        account.seen
          ? account.registered
            ? "Registered"
            : "Not registered"
          : "Never seen on chain",
      ],
      ["Withdrawable rewards", ada(account.withdrawable)],
      ["Delegated to pool", account.pool ?? "None"],
      ["Vote delegated to DRep", account.drep ?? "None"],
      [
        "Addresses naming this stake key",
        `${groupedCount(summary.addresses.length)}${summary.addressesComplete ? "" : " or more (the list reached its read limit)"}${summary.addresses.length === 0 ? "" : `: ${summary.addresses.join(" ")}`}`,
      ],
      ...assetRows(summary.assets, summary.assetsComplete),
    ],
  };
}

/**
 * The lookup of one checked value with `key`: an address with its newest `historyLimit`
 * transactions, or a stake address.
 */
async function lookUp(
  reader: CardanoReader,
  key: ProviderKey,
  value: string,
  signal: AbortSignal,
  { historyLimit = CARDANO_FACTS.historyDefault, onWait }: QueryOptions,
): Promise<AddressResult> {
  const unlisten = onWait === undefined ? undefined : reader.onWait(onWait);
  try {
    const height = await reader.tip(key, signal);
    if (readCardanoMainnetAddress(value)?.kind === "reward")
      return stakeResult(await reader.stakeAccountSummary(value, key, signal), height);
    const summary = await reader.addressSummary(value, key, signal);
    const history = await reader.addressHistory(summary, historyLimit, key, signal);
    return addressResult(summary, history, height);
  } finally {
    unlisten?.();
  }
}

/** CIP-19's and the Deriver's public vectors of "abandon … about": a base address and its stake address. */
const BASE_ADDRESS =
  "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwqfjkjv7";
const STAKE_ADDRESS = "stake1uyevw2xnsc0pvn9t9r9c7qryfqfeerchgrlm3ea2nefr9hqxdekzz";

/** The known answers of the address check and the asset names, at startup. */
function cardanoSelfTest(): readonly string[] {
  const form = CARDANO_LOOKUP_FORM;
  const refused = (value: string): boolean => {
    try {
      form.normalize(value, "mainnet");
      return false;
    } catch {
      return true;
    }
  };
  if (
    form.normalize(BASE_ADDRESS.toUpperCase(), "mainnet") !== BASE_ADDRESS ||
    readCardanoMainnetAddress(BASE_ADDRESS)?.stakeAddress !== STAKE_ADDRESS ||
    form.normalize(STAKE_ADDRESS, "mainnet") !== STAKE_ADDRESS ||
    !refused(`${BASE_ADDRESS.slice(0, -1)}${BASE_ADDRESS.endsWith("7") ? "8" : "7"}`) ||
    !refused(`${BASE_ADDRESS.slice(0, 6)}${BASE_ADDRESS.slice(6).toUpperCase()}`)
  )
    throw new Error("Self-test failed: Cardano address check.");
  if (
    cip67Label("000643b0") !== 100 ||
    cip67Label("000de140") !== 222 ||
    cip67Label("000643b1") !== null
  )
    throw new Error("Self-test failed: Cardano CIP-67 asset labels.");
  return ["Cardano address and stake address check", "Cardano CIP-67 asset labels"];
}

/**
 * Cardano's public activity, read by `reader` with the Demeter key of the page's field: an address
 * or a stake address per lookup, on mainnet only.
 */
export function createCardanoActivityAdapter(reader: CardanoReader): ExternalActivityAdapter {
  return {
    ...CARDANO_LOOKUP_FORM,
    label: CARDANO_FACTS.label,
    asset: CARDANO_FACTS.asset,
    decimals: CARDANO_FACTS.decimals,
    networks: ["mainnet"],
    readsHistory: true,
    historyLimit: {
      minimum: 1,
      maximum: CARDANO_FACTS.historyMaximum,
      defaultLimit: CARDANO_FACTS.historyDefault,
      note: "Cardano: each transaction shown costs two Demeter requests, so an address lookup costs about 5 + 2 × this limit, and a batch that many times its addresses, from your Demeter port's daily requests. Lifetime totals are read for every address whatever the limit.",
    },
    completeHistoryText:
      "Demeter's lifetime totals were read for every address; each address card says how many of its newest transactions are shown.",
    inputName: "address or stake address",
    privateMaterialHint: "Enter a Cardano address (addr1…) or stake address (stake1…) instead.",
    singlePlaceholder: "Paste a Cardano address (addr1…) or stake address (stake1…)",
    batchPlaceholder: "One Cardano address or stake address per line",
    selfTest: cardanoSelfTest,
    dedupeKey: (value) => value,
    providerKey: {
      fieldId: CARDANO_PROVIDER_KEY_FIELD,
      notice: CARDANO_TEXTS.keyNotice,
      open(text) {
        const key = readProviderKey(text);
        return {
          query: (value, _network, signal, options) =>
            lookUp(reader, key, value, signal, options ?? {}),
        };
      },
    },
    query() {
      // Every Cardano lookup reads with the key of the field (providerKey.open).
      return Promise.reject(new Error(CARDANO_TEXTS.keyNotice));
    },
  };
}
