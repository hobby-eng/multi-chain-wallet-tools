/** The networks a coin can derive for. */
export type NetworkName = "mainnet" | "testnet";
/** Result presentation modes shared by rendering and export admission. */
export const DISPLAY_MODES = ["basic", "advanced"] as const;
/** One admitted result presentation mode. */
export type DisplayMode = (typeof DISPLAY_MODES)[number];

/**
 * One labelled value of a derivation result. A `secret` field holds private material: the page
 * conceals it until revealed and marks an export that contains it.
 */
export interface ResultField {
  key: string;
  label: string;
  value: string;
  secret: boolean;
  role?: "paymentAddress";
  /** The URI scheme of a payment QR code, only for a coin with a standard one (BIP21 and its kin). */
  paymentUriScheme?: "bitcoin" | "ethereum" | "dash" | "litecoin" | "dogecoin" | "zcash" | "solana";
  description?: string;
}

/** Fields of one row shown together under a title, in Basic and in Advanced mode. */
export interface ResultFieldGroup {
  key: string;
  title: string;
  description?: string;
  basic: ResultField[];
  advanced: ResultField[];
}

/** One derived index: its path and the fields shown in Basic and in Advanced mode. */
export interface DerivedRow {
  index: number;
  path: string;
  title: string;
  basic: ResultField[];
  advanced: ResultField[];
  /** Related fields rendered together while the row remains the selection/export unit. */
  groups?: ResultFieldGroup[];
}

/**
 * The text file that Save beside an account field writes, such as a Dash multisig cosigner's
 * origin-tagged account xpub. It cannot spend, but it exposes the wallet's addresses, so its text
 * is wiped with the result.
 */
interface WatchOnlyExport {
  /** The account field that shows this text, and beside which the page offers Save. */
  fieldKey: string;
  text: string;
  fileName: string;
}

/** Separate explicit export; privateText grants account spending access and is never public report data. */
export interface AccountDescriptorExport {
  accountPath: string;
  publicText: string;
  privateText: string;
  fileStem: string;
}

/**
 * What one coin's derivation gives the page: account fields, one row per index, optional watch-only
 * and descriptor exports, and notices for the page to show.
 */
export interface DerivationResult {
  id: string;
  title: string;
  networkLabel: string;
  pathTemplate: string;
  /** Account-scoped fields useful in Basic mode, kept separate from per-address rows. */
  basicSummary: ResultField[];
  /** Additional account/root fields shown in Advanced mode. */
  summary: ResultField[];
  watchOnly?: WatchOnlyExport;
  accountDescriptors?: AccountDescriptorExport;
  rows: DerivedRow[];
  notices: string[];
}

/**
 * A batch of BIP32 indexes from one seed: account, branch (BIP44's change level) and `count`
 * indexes from `start`.
 */
export interface Bip32BatchOptions {
  seed: Uint8Array;
  network: NetworkName;
  account: number;
  branch: number;
  start: number;
  count: number;
}

/** A batch of shielded address indexes from one seed: `count` indexes from `start` in `account`. */
export interface ShieldedBatchOptions {
  seed: Uint8Array;
  network: NetworkName;
  account: number;
  start: number;
  count: number;
}

/**
 * A result field; the optional `description` is left out of the object when not given, as
 * exactOptionalPropertyTypes requires.
 */
export function field(
  key: string,
  label: string,
  value: string,
  secret = false,
  description?: string,
): ResultField {
  return description === undefined
    ? { key, label, value, secret }
    : { key, label, value, secret, description };
}

/**
 * The columns of a table of rows whose fields are `lists`: every key once, standing for the first
 * entry seen with it, in the order that the rows give their fields. A row that lacks some of its
 * coin's fields, such as a Zcash Sapling index without an address, moves no column, whichever row
 * comes first; keys that no row orders come in the order they were first seen.
 */
export function fieldColumns<Entry>(
  lists: Iterable<readonly Entry[]>,
  keyOf: (entry: Entry) => string,
): Entry[] {
  const first = new Map<string, Entry>();
  const successors = new Map<string, Set<string>>();
  // Rows of one coin repeat a few sequences of keys; each sequence is read once.
  const sequences = new Set<string>();
  for (const list of lists) {
    const keys: string[] = [];
    for (const entry of list) {
      const key = keyOf(entry);
      if (keys.includes(key)) continue;
      keys.push(key);
      if (!first.has(key)) first.set(key, entry);
    }
    const sequence = keys.join("\n");
    if (sequences.has(sequence)) continue;
    sequences.add(sequence);
    keys.forEach((key, at) => {
      const next = keys[at + 1];
      if (next !== undefined) successors.set(key, (successors.get(key) ?? new Set()).add(next));
    });
  }
  return orderedColumns(first, successors);
}

/** The entries of `first` with each key after every key that a row puts before it. */
function orderedColumns<Entry>(
  first: ReadonlyMap<string, Entry>,
  successors: ReadonlyMap<string, ReadonlySet<string>>,
): Entry[] {
  const remaining = [...first];
  const columns: Entry[] = [];
  while (remaining.length > 0) {
    // The first-seen key that no remaining key precedes; rows that disagree on an order leave
    // none, and then the first-seen remaining key goes next.
    const free = remaining.findIndex(
      ([key]) => !remaining.some(([other]) => successors.get(other)?.has(key) === true),
    );
    for (const [, entry] of remaining.splice(Math.max(free, 0), 1)) columns.push(entry);
  }
  return columns;
}

/**
 * Whether a row's field is one of the row's addresses: a payment address, in whatever form or for
 * whatever wallet contract, or a field that the coin's own roles name (`named`), such as a
 * masternode's owner and voting addresses. Copy addresses and the address search both read it.
 */
export function isAddressField(
  field: Pick<ResultField, "key" | "role">,
  named: readonly string[],
): boolean {
  return field.role === "paymentAddress" || named.includes(field.key);
}

/**
 * Whether a row's field names an address that the row's key may sign for: a public field that is
 * the row's address, whatever its role (a Cardano stake key's reward address), or another public
 * payment-address form of it. The page offers signing on such fields only (results.ts), and
 * DerivedPrivateKey binds a key to one of them.
 */
export function isSigningAddressField(field: ResultField): boolean {
  return (field.key === "address" || field.role === "paymentAddress") && !field.secret;
}

/**
 * A public field that holds a payment address, with the URI scheme of its payment QR code when the
 * coin has one.
 */
export function paymentAddressField(
  key: string,
  label: string,
  value: string,
  paymentUriScheme?: ResultField["paymentUriScheme"],
): ResultField {
  return paymentUriScheme === undefined
    ? { key, label, value, secret: false, role: "paymentAddress" }
    : { key, label, value, secret: false, role: "paymentAddress", paymentUriScheme };
}
