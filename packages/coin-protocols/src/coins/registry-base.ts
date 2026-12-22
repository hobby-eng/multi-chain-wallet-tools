import type { DerivationResult, NetworkName } from "@ckd/core/types.js";

/**
 * What a coin variant derives from: the seed, network, account, branch and `count` indexes from
 * `start`, and public text where the protocol takes some.
 */
export interface CoinDerivationInput {
  seed: Uint8Array;
  network: NetworkName;
  account: number;
  branch: number;
  start: number;
  count: number;
  /** Public text that the protocol needs beyond indexes, by the keys of its text controls. */
  text?: Readonly<Record<string, string>>;
}

/** A public text input of one protocol, such as the identity IDs of a DashPay contact. */
export interface TextControl {
  readonly key: string;
  readonly label: string;
  readonly placeholder: string;
  /** The longest accepted text, in UTF-16 code units, after trimming. */
  readonly maxLength: number;
}

export interface ControlOption {
  value: number;
  label: string;
  /**
   * The word for the addresses of a branch option that is a role of its own, such as Cardano's
   * "stake" in "Found at index 0 of the stake addresses" (branchName).
   */
  branchName?: string;
}

export interface BranchControl {
  label: string;
  max: number;
  options?: ControlOption[];
}

export interface AddressBranches {
  receive: number;
  change: number;
  help?: string;
}

/** Non-hardened branch indices for an optional DIP9 CoinJoin chain, separate from BIP44 receive/change. */
export interface CoinJoinBranches {
  external: number;
  internal: number;
}

export interface CoinJoinPathPreview {
  external: string;
  internal: string;
}

export interface CoinJoinSupport {
  readonly label: string;
  branches: CoinJoinBranches;
  /** Worker-dispatch id for this chain's derive() function; distinct from the adapter id because the path template differs from the adapter's own protocol. */
  workerAdapterId: string;
  pathPreview(input: {
    network: NetworkName;
    account: number;
    start: number;
    count: number;
  }): CoinJoinPathPreview;
}

export interface CoinLimits {
  accountMax?: number;
  startMax?: number;
}

export interface CoinFieldRoles {
  addresses: string[];
  publicKeys: string[];
  privateKeys: string[];
}

/**
 * A seed that is not BIP39's: "ton-phrase", the 64-byte entropy of a TON phrase
 * (@ckd/core/ton-mnemonic.js), which is not a BIP39 phrase; "cardano-icarus" and
 * "cardano-icarus-trezor", the 96-byte CIP-3 root of a BIP39 phrase and its passphrase
 * (@ckd/core/cardano-icarus.js).
 */
export type SeedSource = "ton-phrase" | "cardano-icarus" | "cardano-icarus-trezor";

/** The seed sources read from a BIP39 phrase, which a BIP85 child phrase has too. */
export type PhraseSeedSource = Exclude<SeedSource, "ton-phrase">;

/** How the page reads a phrase's seed under a seed source; the caller wipes the seed. */
export type PhraseSeedReader = (phrase: string, passphrase: string) => Uint8Array;

/** The readers of the phrase seed sources a build holds, each composed only with its coin. */
export type PhraseSeedReaders = Readonly<Partial<Record<PhraseSeedSource, PhraseSeedReader>>>;

/**
 * A token's entry in the Coin menu on one network, such as USDT on Tron: a variant of the network's
 * own coin (its host) under the token's name. Its keys and addresses are the host's; the worker
 * derives, searches and signs with the host's variant (DerivationBranches), and the page labels the
 * results with the token.
 */
export interface TokenEntry {
  /** The network's id; the token's entries on one network share it. */
  readonly network: string;
  /** The network's name, as the entry's Network picker offers it. */
  readonly networkName: string;
  /** The id of the host coin's variant that derives the entry's keys. */
  readonly hostAdapterId: string;
  /** Whether that variant is its coin's default: the entry the Network picker opens first. */
  readonly hostDefault: boolean;
  /** The note beside the Network picker: the network's own coin that pays a transfer's fee. */
  readonly feeNote: string;
  /**
   * The notice of a copy that another company mints on this network (Binance-Peg USDT on BNB Smart
   * Chain): the token's issuer does not issue it there. Undefined where the issuer does.
   */
  readonly issuerNote: string | undefined;
  /** Labels a result of the host's variant with the token, in place; its keys stay as they are. */
  label(result: DerivationResult): void;
}

/** Extension contract: the UI renders and exports only this protocol-neutral API. */
export interface CoinAdapter {
  /** Labels for fixed leading path segments, sourced from pathPreview. */
  readonly fixedPathLabels?: readonly string[];
  id: string;
  group: string;
  label: string;
  variantLabel: string;
  defaultVariant?: boolean;
  hiddenByDefault?: boolean;
  networkControl: boolean;
  /** Receive/internal selectors exposed as Receive/Change tabs; the adapter defines their path and hardening. */
  addressBranches?: AddressBranches;
  /** Optional DIP9 CoinJoin chain, exposed as its own opt-in result tab with nested External/Internal branches. */
  coinJoin?: CoinJoinSupport;
  /** True on the variants whose coin has BIP352 Silent Payments: the page offers them only then. */
  silentPayments?: true;
  branchControl?: BranchControl;
  limits?: CoinLimits;
  accountControl?: boolean;
  /** False when the protocol has one key: the page shows no start index or number of results. */
  rangeControl?: false;
  /**
   * Where the derivation's seed comes from: BIP39's seed of the phrase and its passphrase when
   * absent; otherwise its SeedSource.
   */
  seedSource?: SeedSource;
  controlLabels?: {
    account?: string;
    start?: string;
    count?: string;
  };
  /** Text inputs the protocol needs; a host without them does not offer the protocol. */
  textControls?: readonly TextControl[];
  /** The page's texts of the protocol's own input refusals, by error code; never typed text. */
  inputMessages?: Readonly<Record<string, string>>;
  /** Internal work chunk. This is not a user-visible total-result limit. */
  batchSize?: number;
  defaults: { network: NetworkName; account: number; branch: number; start: number; count: number };
  fieldRoles: CoinFieldRoles;
  /**
   * The summary fields that hold the account's keys, for a variant whose rows hold no key of their
   * own (Zcash Sapling): the Wallet Matcher's reveal of one of its rows shows them. Every other
   * variant's reveal reads the row alone, and refuses a row without a key.
   */
  accountKeyFields?: readonly string[];
  /** Optional protocol-specific equality (for example EVM hexadecimal address case). */
  addressesEqual?(derived: string, expected: string): boolean;
  pathPreview(input: Omit<CoinDerivationInput, "seed">): string;
  /** Set on a token's entry: the network and host variant it stands for. */
  token?: TokenEntry;
}

/** A coin as the Coin menu lists it: its id, label and variants. */
export interface CoinFamily {
  id: string;
  label: string;
  adapters: readonly CoinAdapter[];
}

/**
 * The coin variants of one build and the lookups over them. A lookup of an unknown id throws a
 * CoinRegistryError.
 */
export interface CoinRegistry {
  /** Every variant of the build. */
  readonly COIN_ADAPTERS: readonly CoinAdapter[];
  /** The build's coins in the Coin menu's order, each with its variants. */
  readonly COIN_FAMILIES: readonly CoinFamily[];
  // Function properties: the registries are destructured into module exports.
  /** The id of the family that `adapter` belongs to. */
  readonly getAdapterFamilyId: (adapter: CoinAdapter) => string;
  /** The variant `id`; throws a CoinRegistryError when the build has none of that id. */
  readonly getCoinAdapter: (id: string) => CoinAdapter;
  /** The family `id`; throws a CoinRegistryError when the build has none of that id. */
  readonly getCoinFamily: (id: string) => CoinFamily;
  /**
   * The default variant of family `id`, or its first; throws a CoinRegistryError for an unknown or
   * empty family or one with two defaults.
   */
  readonly getDefaultCoinAdapter: (id: string) => CoinAdapter;
}

export const BIP44_ADDRESS_BRANCHES: AddressBranches = { receive: 0, change: 1 };

/** The two BIP44 branches of an account-based coin (Ethereum's model), offered as one choice. */
export const ADDRESS_BRANCH_CONTROL: BranchControl = {
  label: "Address branch",
  max: 1,
  options: [
    { value: 0, label: "0 — common path" },
    { value: 1, label: "1 — alternate path" },
  ],
};

/** Equality of 0x hexadecimal addresses, whose EIP-55 case is only a checksum. */
export function hexAddressesEqual(derived: string, expected: string): boolean {
  return derived.toLowerCase() === expected.toLowerCase();
}

/**
 * The key of the payment address field that shows the 0x form of an account coin with an EVM side
 * (Injective) beside its own address: the same account, which a sender on the EVM side pays.
 */
export const EVM_ADDRESS_FIELD = "evmAddress";

export const TRANSPARENT_ROLES: CoinFieldRoles = {
  addresses: ["address"],
  publicKeys: [
    "publicKey",
    "compressedPublicKey",
    "internalPublicKey",
    "taprootOutputPublicKey",
    "taprootOutputCompressedPublicKey",
    "childXpub",
  ],
  privateKeys: [
    "privateKey",
    "privateKeyHex",
    "privateKeyWif",
    "childPrivateKey",
    "taprootOutputPrivateKey",
    "taprootOutputPrivateKeyWif",
    "childXprv",
  ],
};

export function indexRange(start: number, count: number): string {
  return count > 1 ? `${start}…${start + count - 1}` : String(start);
}

/** Resolves only protocols admitted by this build, including an adapter's optional chain. */
export function resolveCoinProtocol(
  registry: Pick<CoinRegistry, "COIN_ADAPTERS">,
  id: string,
): CoinAdapter | undefined {
  for (const adapter of registry.COIN_ADAPTERS) {
    if (adapter.id === id) return adapter;
    const protocol = adapter.coinJoin;
    if (protocol?.workerAdapterId !== id) continue;
    return {
      ...adapter,
      id,
      label: protocol.label,
      variantLabel: protocol.label,
      defaults: { ...adapter.defaults, branch: protocol.branches.external },
      addressBranches: { receive: protocol.branches.external, change: protocol.branches.internal },
      pathPreview: (input) => {
        const paths = protocol.pathPreview(input);
        if (input.branch === protocol.branches.external) return paths.external;
        if (input.branch === protocol.branches.internal) return paths.internal;
        throw new Error("Unsupported optional protocol branch.");
      },
    };
  }
  return undefined;
}

/** The id of the coin family named `label` in the Coin menu, such as "bitcoin-cash". */
export function familyId(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");
}

const REGISTRY_MESSAGES = {
  "coin.registry.family": "Select a supported coin family.",
  "coin.registry.protocol": "Unsupported derivation protocol.",
  "coin.registry.defaults": "A coin family declares more than one default derivation variant.",
  "coin.registry.empty-family": "A coin family has no derivation variant.",
} as const;

/** Stable input-free registry refusals. */
export type CoinRegistryErrorCode = keyof typeof REGISTRY_MESSAGES;

/** A refused family/protocol selection or inconsistent build-controlled family metadata. */
export class CoinRegistryError extends Error {
  readonly code: CoinRegistryErrorCode;
  constructor(code: CoinRegistryErrorCode) {
    super(REGISTRY_MESSAGES[code]);
    this.name = "CoinRegistryError";
    this.code = code;
  }
}

/** Owns family selection and default-variant rules shared by registries and embedded views. */
export class CoinFamilyCatalog {
  readonly #families: readonly CoinFamily[];

  /** Borrows the build's public family metadata; no wallet data or derivation runtime is needed. */
  constructor(families: readonly CoinFamily[]) {
    this.#families = families;
  }

  /** Refuses unknown native selectors without coercion or reflecting their contents. */
  get(id: unknown): CoinFamily {
    const family = this.#families.find((candidate) => candidate.id === id);
    if (family === undefined) throw new CoinRegistryError("coin.registry.family");
    return family;
  }

  /** Exactly one explicit default wins; otherwise use the family's first admitted variant. */
  defaultAdapter(id: unknown): CoinAdapter {
    const family = this.get(id);
    const defaults = family.adapters.filter(({ defaultVariant }) => defaultVariant === true);
    if (defaults.length > 1) throw new CoinRegistryError("coin.registry.defaults");
    const adapter = defaults[0] ?? family.adapters[0];
    if (adapter === undefined) throw new CoinRegistryError("coin.registry.empty-family");
    return adapter;
  }
}

/** Whether `family` holds a token's entries (TokenEntry) rather than a coin's own variants. */
export function isTokenFamily(family: CoinFamily): boolean {
  return family.adapters.some(({ token }) => token !== undefined);
}

/** The networks of a token family's entries, each once, in the family's order. */
export function tokenNetworks(family: CoinFamily): { network: string; name: string }[] {
  const networks = new Map<string, string>();
  for (const { token } of family.adapters)
    if (token !== undefined && !networks.has(token.network))
      networks.set(token.network, token.networkName);
  return [...networks].map(([network, name]) => ({ network, name }));
}

/**
 * The names of the networks of a token family whose entries stand on the host variant
 * `hostAdapterId`, each once, in the family's order: an address of that variant holds the token on
 * each of them (USDC at an Ethereum address on Ethereum, Arbitrum One, OP Mainnet and Base).
 */
export function tokenNetworksOn(family: CoinFamily, hostAdapterId: string): string[] {
  return [
    ...new Set(
      family.adapters.flatMap(({ token }) =>
        token?.hostAdapterId === hostAdapterId ? [token.networkName] : [],
      ),
    ),
  ];
}

/**
 * The entry of a token family on `network` that a change of network opens: the one on the host
 * variant `current` stands for (a Solana Ledger entry stays on Ledger), else the one on its host
 * coin's default variant, else the network's first.
 */
export function tokenNetworkVariant(
  family: CoinFamily,
  network: string,
  current: CoinAdapter,
): CoinAdapter {
  const entries = family.adapters.filter(({ token }) => token?.network === network);
  const entry =
    entries.find(({ token }) => token?.hostAdapterId === current.token?.hostAdapterId) ??
    entries.find(({ token }) => token?.hostDefault === true) ??
    entries[0];
  if (entry === undefined) throw new CoinRegistryError("coin.registry.protocol");
  return entry;
}

/**
 * Compatibility factory; metadata and lookup rules are owned by the shared family catalog.
 * `orderFamilies` puts the families' names in the Coin menu's order: a build of several coins
 * passes the rule of coin-order.ts, and a build of one coin, which has no order to keep, none.
 */
export function createCoinRegistry(
  coinAdapters: readonly CoinAdapter[],
  orderFamilies: (labels: string[]) => readonly string[] = (labels) => labels,
): CoinRegistry {
  const coinFamilies: readonly CoinFamily[] = orderFamilies([
    ...new Set(coinAdapters.map(({ group }) => group)),
  ]).map((label) => ({
    id: familyId(label),
    label,
    adapters: coinAdapters.filter(({ group }) => group === label),
  }));
  const families = new CoinFamilyCatalog(coinFamilies);

  return {
    COIN_ADAPTERS: coinAdapters,
    COIN_FAMILIES: coinFamilies,
    getCoinFamily: (id) => families.get(id),
    getDefaultCoinAdapter: (id) => families.defaultAdapter(id),
    getAdapterFamilyId: (adapter) => familyId(adapter.group),
    getCoinAdapter: (id) => {
      const adapter = coinAdapters.find((candidate) => candidate.id === id);
      if (adapter === undefined) throw new CoinRegistryError("coin.registry.protocol");
      return adapter;
    },
  };
}
