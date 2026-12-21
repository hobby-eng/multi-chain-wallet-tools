// A shared m-of-n wallet built from its cosigners' account keys: each cosigner's child key at
// branch/index, the script over them (OP_CHECKMULTISIG unless the scheme brings its own), and the
// coin's addresses and descriptor for that script. A scheme may instead aggregate every cosigner
// into one key (MuSig2, n-of-n) and derive the addresses from the aggregate. A coin brings only its
// schemes, so a Dash-only build carries no other coin's text. Cosigners given as recovery phrases
// also yield their child private keys, marked secret; extended public keys yield public keys only.
import { HDKey } from "@scure/bip32";
import { assertBatch } from "@ckd/core/bip32.js";
import { addDescriptorChecksum } from "@ckd/core/descriptor-checksum.js";
import { keyOrigin } from "@ckd/core/descriptor-key.js";
import { bytesToHex, concatBytes, wipe } from "@ckd/core/crypto.js";
import {
  field,
  type DerivationResult,
  type NetworkName,
  type ResultField,
  type ResultFieldGroup,
} from "@ckd/core/types.js";
import type { Bip32Versions } from "@ckd/core/networks.js";
import { defined } from "@ckd/core/defined.js";

/** `sorted` is BIP67 / sortedmulti; `entered` keeps the cosigners' order, as createmultisig does. */
export type MultisigKeyOrder = "sorted" | "entered";
export type MultisigBranch = 0 | 1;

/** One cosigner path family a scheme offers for cosigners given as recovery phrases. */
export interface MultisigCosignerPath {
  readonly id: string;
  readonly label: string;
  /** The account path, such as m/44'/5'/0'. */
  path(network: NetworkName, account: number): string;
}

/** How one coin wraps, encodes and limits a multisig script. */
export interface MultisigScheme {
  readonly id: string;
  readonly label: string;
  /** The most keys the wrapper admits: 15 for P2SH (520-byte redeem script), 20 for P2WSH. */
  readonly maxKeys: number;
  readonly cosignerPaths: readonly MultisigCosignerPath[];
  versions(network: NetworkName): Bip32Versions;
  /** The descriptor's key list: OP_CHECKMULTISIG's `multi` by default, or Tapscript's `multi_a`. */
  readonly keyList?: "multi" | "multi_a";
  /** Wraps the key list (`sortedmulti(…)`, `multi_a(…)`, or `musig(…)/branch/*`) into a descriptor. */
  descriptor(inner: string): string;
  /** The child keys in script order when sorted; compressed-key byte order (BIP67) by default. */
  readonly sortKeys?: (keys: readonly Uint8Array[]) => Uint8Array[];
  /** One address's script over the child keys in script order; OP_CHECKMULTISIG by default. */
  readonly script?: (required: number, keys: readonly Uint8Array[]) => Uint8Array;
  /**
   * MuSig2: the public account node that aggregates every cosigner's account key (n-of-n). The
   * addresses derive from it, and `outputs` receives each address's aggregate key, not a script.
   */
  readonly aggregate?: (accounts: readonly HDKey[], network: NetworkName) => HDKey;
  /** The addresses and scripts of one script, or of one aggregate key, as result fields. */
  outputs(scriptOrKey: Uint8Array, network: NetworkName): readonly ResultField[];
  /** The coin's WIF of a cosigner's child private key. */
  wif(privateKey: Uint8Array, network: NetworkName): string;
}

/** A cosigner's account: its public node, its key origin when known, and whether it can sign. */
export interface MultisigCosigner {
  readonly label: string;
  /** The account node; it carries a private key only for a cosigner given as a recovery phrase. */
  readonly account: HDKey;
  /** The master fingerprint (8 hex digits) and the account path in descriptor form (44h/5h/0h). */
  readonly origin?: { readonly fingerprint: string; readonly path: string };
}

export interface MultisigWalletRequest {
  readonly scheme: MultisigScheme;
  readonly network: NetworkName;
  readonly required: number;
  readonly order: MultisigKeyOrder;
  readonly cosigners: readonly MultisigCosigner[];
  readonly branch: MultisigBranch;
  readonly start: number;
  readonly count: number;
}

const OP_CHECKMULTISIG = 0xae;
const COMPRESSED_KEY_BYTES = 33;

/** Script's minimal number push, as Bitcoin and Dash Core write `CScript() << n` for 1…20. */
function pushNumber(value: number): Uint8Array {
  return value <= 16 ? Uint8Array.of(0x50 + value) : Uint8Array.of(0x01, value);
}

function compareBytes(left: Uint8Array, right: Uint8Array): number {
  for (let index = 0; index < Math.min(left.length, right.length); index += 1)
    if (left[index] !== right[index]) return defined(left[index]) - defined(right[index]);
  return left.length - right.length;
}

/**
 * The keys in script order: BIP67's byte order, or as entered.
 * @help standard-bip67
 */
export function orderMultisigKeys(
  keys: readonly Uint8Array[],
  order: MultisigKeyOrder,
): Uint8Array[] {
  return order === "sorted" ? [...keys].sort(compareBytes) : [...keys];
}

/**
 * `OP_m <key_1> … <key_n> OP_n OP_CHECKMULTISIG` over compressed keys already in script order.
 * Equal keys are refused: they lower the real threshold without showing it.
 */
export function multisigScript(required: number, keys: readonly Uint8Array[]): Uint8Array {
  if (!Number.isSafeInteger(required) || required < 1 || required > keys.length)
    throw new Error("The required signatures must be between 1 and the number of cosigners.");
  if (keys.length > 20) throw new Error("A multisig script has at most 20 keys.");
  const seen = new Set<string>();
  for (const key of keys) {
    if (key.length !== COMPRESSED_KEY_BYTES || (key[0] !== 2 && key[0] !== 3))
      throw new Error("Every multisig key must be a compressed public key.");
    const hex = bytesToHex(key);
    if (seen.has(hex)) throw new Error("Two cosigners give the same public key.");
    seen.add(hex);
  }
  return concatBytes(
    pushNumber(required),
    ...keys.flatMap((key) => [Uint8Array.of(COMPRESSED_KEY_BYTES), key]),
    pushNumber(keys.length),
    Uint8Array.of(OP_CHECKMULTISIG),
  );
}

/** Reads `[fingerprint/path]xpub`, `[fingerprint/path]tpub` or a bare account xpub/tpub. */
export function parseCosignerKey(
  text: string,
  versions: Bip32Versions,
): { account: HDKey; origin?: { fingerprint: string; path: string } } {
  const match = /^(?:\[([^\]]*)\])?([1-9A-HJ-NP-Za-km-z]{100,120})$/u.exec(text.trim());
  if (match === null)
    throw new Error(
      "A cosigner key must be an account xpub or tpub, optionally with [fingerprint/path].",
    );
  // The origin follows the rule of every descriptor key origin, so that an export is never
  // refused when it is read back (AUD-038-FUN001).
  const origin = match[1] === undefined ? undefined : keyOrigin(match[1]);
  let account: HDKey;
  try {
    account = HDKey.fromExtendedKey(defined(match[2]), versions);
  } catch {
    throw new Error("A cosigner key is not an extended public key of the selected network.");
  }
  if (account.privateKey !== null) {
    account.wipePrivateData();
    throw new Error("Enter a cosigner's extended public key, not its private key.");
  }
  if (origin === undefined) return { account };
  return { account, origin: { fingerprint: origin.fingerprint, path: origin.steps.join("/") } };
}

/** The descriptor form of an account path m/44'/5'/0' (44h/5h/0h). */
export function descriptorPath(path: string): string {
  return path.replace(/^m\/?/u, "").replaceAll("'", "h");
}

/** A cosigner's key in a descriptor: `[origin]xpub`, followed by `suffix`. */
function cosignerKeyText(cosigner: MultisigCosigner, suffix: string): string {
  const origin =
    cosigner.origin === undefined
      ? ""
      : `[${cosigner.origin.fingerprint}${cosigner.origin.path === "" ? "" : `/${cosigner.origin.path}`}]`;
  return `${origin}${cosigner.account.publicExtendedKey}${suffix}`;
}

/** The ranged watch-only descriptor of one branch, with its checksum. */
export function multisigDescriptor(request: MultisigWalletRequest): string {
  const { scheme, branch } = request;
  // BIP390: MuSig2 derives after aggregation, so the branch follows musig(…).
  if (scheme.aggregate !== undefined) {
    const keys = request.cosigners.map((cosigner) => cosignerKeyText(cosigner, ""));
    return addDescriptorChecksum(scheme.descriptor(`musig(${keys.join(",")})/${branch}/*`));
  }
  const keys = request.cosigners.map((cosigner) => cosignerKeyText(cosigner, `/${branch}/*`));
  const list = `${request.order === "sorted" ? "sorted" : ""}${scheme.keyList ?? "multi"}`;
  return addDescriptorChecksum(scheme.descriptor(`${list}(${request.required},${keys.join(",")})`));
}

/**
 * Refuses a key order or a branch that no multisig wallet has, before any key is derived: another
 * value would give the descriptor and addresses of a wallet nobody asked for (AUD-037-API001).
 */
function assertChoices(order: unknown, branch: unknown): void {
  if (order !== "sorted" && order !== "entered")
    throw new Error("Choose a key order: sorted or as entered.");
  if (branch !== 0 && branch !== 1) throw new Error("Choose receive (0) or change (1) addresses.");
}

function assertWallet(request: MultisigWalletRequest): void {
  const { cosigners, scheme } = request;
  assertChoices(request.order, request.branch);
  if (cosigners.length < 2) throw new Error("A multisig wallet needs at least two cosigners.");
  if (cosigners.length > scheme.maxKeys)
    throw new Error(`${scheme.label} admits at most ${scheme.maxKeys} cosigners.`);
  if (request.required < 1 || request.required > cosigners.length)
    throw new Error("The required signatures must be between 1 and the number of cosigners.");
  if (scheme.aggregate !== undefined && request.required !== cosigners.length)
    throw new Error(
      `${scheme.label} is n-of-n: every cosigner signs, so set the required signatures to ${cosigners.length}.`,
    );
  const accounts = new Set(cosigners.map(({ account }) => account.publicExtendedKey));
  if (accounts.size !== cosigners.length)
    throw new Error(
      "Two cosigners have the same account key: the same phrase or xpub was entered twice.",
    );
  assertBatch(request.start, request.count);
}

function cosignerGroup(
  request: MultisigWalletRequest,
  cosigner: MultisigCosigner,
  place: number,
  child: HDKey,
): ResultFieldGroup {
  const key = `cosigner${place + 1}`;
  const suffix = `${request.branch}/${child.index}`;
  const basic: ResultField[] = [
    field(`${key}PublicKey`, "Child public key", bytesToHex(defined(child.publicKey))),
  ];
  const advanced: ResultField[] = [
    field(
      `${key}Path`,
      "Child path",
      cosigner.origin === undefined
        ? `(account)/${suffix}`
        : `m/${cosigner.origin.path === "" ? "" : `${cosigner.origin.path}/`}${suffix}`.replaceAll(
            "h",
            "'",
          ),
    ),
  ];
  if (child.privateKey !== null) {
    const privateKey = Uint8Array.from(child.privateKey);
    try {
      basic.push(
        field(
          `${key}PrivateKeyWif`,
          "Child private key (WIF)",
          request.scheme.wif(privateKey, request.network),
          true,
        ),
      );
      advanced.push(
        field(
          `${key}PrivateKeyHex`,
          "Child private key (raw 32-byte hex)",
          bytesToHex(privateKey),
          true,
        ),
      );
    } finally {
      wipe(privateKey);
    }
  }
  return {
    key,
    title: cosigner.label,
    description:
      child.privateKey === null
        ? "Public key only: this cosigner was entered as an extended public key."
        : "This cosigner was entered as a recovery phrase, so its child private key is shown when private keys are revealed.",
    basic,
    advanced,
  };
}

/** A MuSig2 participant: its account key goes into the aggregate; it signs with that key. */
function participantGroup(cosigner: MultisigCosigner, place: number): ResultFieldGroup {
  const key = `cosigner${place + 1}`;
  return {
    key,
    title: cosigner.label,
    description:
      "MuSig2 aggregates the cosigners' account keys; each signs through its own MuSig2 session with its account key, so no child key of its own belongs to this address.",
    basic: [
      field(
        `${key}PublicKey`,
        "Participant key (account public key)",
        bytesToHex(defined(cosigner.account.publicKey)),
      ),
    ],
    advanced: [],
  };
}

/** The rows of a script scheme: each cosigner's child key at branch/index and the script over them. */
function scriptRows(request: MultisigWalletRequest) {
  const { scheme } = request;
  const branchNodes = request.cosigners.map(({ account }) => account.deriveChild(request.branch));
  try {
    const rows = [];
    for (let offset = 0; offset < request.count; offset += 1) {
      const index = request.start + offset;
      const children = branchNodes.map((node) => node.deriveChild(index));
      try {
        const childKeys = children.map((child) => defined(child.publicKey));
        const keys =
          request.order === "entered"
            ? [...childKeys]
            : (scheme.sortKeys?.(childKeys) ?? orderMultisigKeys(childKeys, "sorted"));
        const script = (scheme.script ?? multisigScript)(request.required, keys);
        rows.push({
          index,
          path: `${request.branch}/${index}`,
          title: `Address #${index}`,
          basic: [...scheme.outputs(script, request.network)],
          advanced: [
            field("redeemScript", "Multisig script", bytesToHex(script)),
            field("scriptKeys", "Public keys in script order", keys.map(bytesToHex).join("\n")),
          ],
          groups: request.cosigners.map((cosigner, place) =>
            cosignerGroup(request, cosigner, place, defined(children[place])),
          ),
        });
      } finally {
        for (const child of children) child.wipePrivateData();
      }
    }
    return rows;
  } finally {
    for (const node of branchNodes) node.wipePrivateData();
  }
}

/** The rows of a MuSig2 scheme: the aggregate account node's child at branch/index (BIP328). */
function aggregateRows(
  request: MultisigWalletRequest,
  aggregate: NonNullable<MultisigScheme["aggregate"]>,
) {
  const accounts = request.cosigners.map(({ account }) => account);
  const branchNode = aggregate(accounts, request.network).deriveChild(request.branch);
  const rows = [];
  for (let offset = 0; offset < request.count; offset += 1) {
    const index = request.start + offset;
    const child = branchNode.deriveChild(index);
    rows.push({
      index,
      path: `${request.branch}/${index}`,
      title: `Address #${index}`,
      basic: [...request.scheme.outputs(defined(child.publicKey), request.network)],
      advanced: [
        field(
          "aggregateKey",
          "Aggregate public key of this address",
          bytesToHex(defined(child.publicKey)),
        ),
      ],
      groups: request.cosigners.map((cosigner, place) => participantGroup(cosigner, place)),
    });
  }
  return rows;
}

/** One branch of a shared m-of-n wallet over an index range, as a derivation result. */
export function buildMultisigWallet(request: MultisigWalletRequest): DerivationResult {
  assertWallet(request);
  const { scheme } = request;
  const rows =
    scheme.aggregate === undefined ? scriptRows(request) : aggregateRows(request, scheme.aggregate);
  const cosignerFields = request.cosigners.flatMap((cosigner, place) => [
    field(
      `cosigner${place + 1}AccountKey`,
      `${cosigner.label} · account key`,
      // The key as the descriptor writes it: an origin without a path is [fingerprint].
      cosignerKeyText(cosigner, ""),
    ),
  ]);
  return {
    id: `multisig-${request.scheme.id}`,
    title: `${request.scheme.label} · ${request.required} of ${request.cosigners.length}`,
    networkLabel: request.network === "mainnet" ? "Mainnet" : "Testnet",
    // As the descriptor says: MuSig2 aggregates the account keys and derives the branch and index
    // from the aggregate, musig(…)/branch/* (BIP390); the other schemes derive them on each
    // cosigner's account (AUD-040-UI004).
    pathTemplate:
      scheme.aggregate === undefined
        ? `(each cosigner's account)/${request.branch}/i`
        : `musig(the cosigners' account keys)/${request.branch}/i`,
    basicSummary: [
      field(
        "requirement",
        "Signatures required",
        `${request.required} of ${request.cosigners.length}`,
      ),
      field(
        "keyOrder",
        "Key order",
        scheme.aggregate !== undefined
          ? "Sorted before aggregation (BIP390 musig())"
          : request.order === "entered"
            ? `As entered (${scheme.keyList ?? "multi"})`
            : `Sorted (sorted${scheme.keyList ?? "multi"})`,
      ),
      field("descriptor", "Watch-only descriptor", multisigDescriptor(request)),
    ],
    summary: cosignerFields,
    rows,
    notices: [
      "Every cosigner's recovery phrase on one page undoes what multisig protects against. Use this for recovery and checking, offline, and keep private keys hidden unless you need them.",
      scheme.aggregate !== undefined
        ? "MuSig2 is n-of-n: every cosigner must sign, and the address looks like a single-key Taproot address. Its descriptor standard (BIP390) is still a draft, and few wallets sign with it yet."
        : "The order of the keys changes the address. Sorted order is what descriptor wallets use; Dash Core's createmultisig and addmultisigaddress keep the order in which the keys are given.",
    ],
  };
}

/** One cosigner as the page sends it: a seed's place in the request's seeds, or its account key. */
export type MultisigCosignerInput = { readonly seed: number } | { readonly key: string };

/** A multisig wallet request as the page sends it to the worker; the seeds travel beside it. */
export interface MultisigWalletOptions {
  readonly schemeId: string;
  readonly network: NetworkName;
  readonly required: number;
  readonly order: MultisigKeyOrder;
  /** The cosigner path of the cosigners given as recovery phrases. */
  readonly pathId: string;
  readonly account: number;
  readonly branch: MultisigBranch;
  readonly start: number;
  readonly count: number;
  readonly cosigners: readonly MultisigCosignerInput[];
}

/**
 * Builds the wallet of `options` with the schemes the build carries: each seed's account node at
 * the chosen cosigner path, origin-tagged with its master fingerprint, and each extended public key
 * as given. Every private node and the seeds are wiped before this returns.
 */
export function deriveMultisigWallet(
  seeds: readonly Uint8Array[],
  options: MultisigWalletOptions,
  schemes: readonly MultisigScheme[],
): DerivationResult {
  const cosigners: MultisigCosigner[] = [];
  try {
    assertChoices(options.order, options.branch);
    const scheme = schemes.find(({ id }) => id === options.schemeId);
    if (scheme === undefined) throw new Error("This multisig type is not in this build.");
    const path = scheme.cosignerPaths.find(({ id }) => id === options.pathId);
    if (path === undefined) throw new Error("Choose a cosigner path of this multisig type.");
    const versions = scheme.versions(options.network);
    const accountPath = path.path(options.network, options.account);
    for (const [place, input] of options.cosigners.entries()) {
      if ("key" in input) {
        cosigners.push({
          label: `Cosigner ${place + 1} · extended public key`,
          ...parseCosignerKey(input.key, versions),
        });
        continue;
      }
      const seed = seeds[input.seed];
      if (seed === undefined) throw new Error(`Cosigner ${place + 1} has no seed.`);
      const root = HDKey.fromMasterSeed(seed, versions);
      try {
        cosigners.push({
          label: `Cosigner ${place + 1} · recovery phrase`,
          account: root.derive(accountPath),
          origin: {
            fingerprint: root.fingerprint.toString(16).padStart(8, "0"),
            path: descriptorPath(accountPath),
          },
        });
      } finally {
        root.wipePrivateData();
      }
    }
    return buildMultisigWallet({
      scheme,
      network: options.network,
      required: options.required,
      order: options.order,
      cosigners,
      branch: options.branch,
      start: options.start,
      count: options.count,
    });
  } finally {
    for (const { account } of cosigners) account.wipePrivateData();
    for (const seed of seeds) seed.fill(0);
  }
}
