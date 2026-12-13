// Zcash's shielded rows: the ZIP-32 accounts m_Orchard/32'/133'/account' (the Orchard WebAssembly
// module, orchard.ts) and m_Sapling/32'/133'/account' (zip32-sapling.ts), one row per diversifier
// index j. Every j has an Orchard receiver; about half of them have a Sapling receiver too. A row
// shows its ZIP-316 unified addresses (unified.ts): Orchard and Sapling, where j has a Sapling
// receiver; Orchard alone, at every j; its zs1… Sapling address (Bech32, "Sapling Payment
// Addresses"); and, in Advanced mode, the unified address that adds the transparent P2PKH receiver
// at the same j, m/44'/133'/account'/0/j. The account's viewing keys (the UFVK, the UIVK and
// ZIP-32's zxviews) show every payment of its shielded addresses, so they are secrets like its
// spending key. No Orchard spending key is shown. Every key and working copy is wiped when the
// result is built, as far as the runtime allows.
import { bech32 } from "@scure/base";
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { BIP32_MAINNET_VERSIONS } from "@ckd/core/networks.js";
import { bytesToHex, concatBytes, hash160, wipe } from "@ckd/core/crypto.js";
import {
  field,
  paymentAddressField,
  type Bip32BatchOptions,
  type DerivationResult,
  type DerivedRow,
  type ResultField,
} from "@ckd/core/types.js";
import type { HDKey } from "@scure/bip32";
import { withAccountBranch, type BranchChild } from "../../account-branch.js";
import { SAPLING_DIVERSIFIER_BYTES, SaplingExtendedSpendingKey } from "../../zip32-sapling.js";
import { variantDerivation, type VariantDerivation } from "../coin-variant.js";
import type { OwnedAddressRow, RuntimeCoinAdapter } from "../runtime-types.js";
import {
  ZCASH_COIN_TYPE,
  ZCASH_SHIELDED_PROFILE,
  ZCASH_TRANSPARENT_PROFILE,
  ZIP32_PURPOSE,
  type ZcashShieldedProfile,
} from "./profiles.js";
import { OrchardAccount, orchardOwnedIndexes, orchardReceiversValid } from "./orchard.js";
import { orchardAddressText, readOrchardAddress } from "./orchard-address.js";
import { readSaplingAddress, saplingAddressText } from "./sapling-address.js";
import { zcashTransparentAddress } from "./transparent.js";
import { encodeUnified } from "./unified.js";

/** Bech32 HRPs on mainnet of ZIP-32's encodings; a Sapling address's is in sapling-address.ts. */
const HRP = Object.freeze({
  fullViewingKey: "zxviews",
  spendingKey: "secret-extended-key-main",
});

/** The external branch of the transparent account, whose index j is the shielded row's (ZIP-316). */
const EXTERNAL_BRANCH = 0;

const NOTICES = Object.freeze([
  "Zodl and Zkool show the Orchard and Sapling form, zcashd and Zallet the form with the transparent receiver too (Advanced mode), and Zingo the Orchard-only form, whose address #n is the row of index n. Each receiver of a wallet's unified address is the receiver of a row at its own index.",
  "About half of the indexes have no Sapling receiver. Wallets that put a Sapling receiver into their addresses skip such an index; here its row has the Orchard-only form alone.",
  "Since the NU6.3 upgrade (Ironwood, July 2026), payments to an Orchard receiver go to the Ironwood pool: there is no separate Ironwood address. A wallet account made with ZIP 2005's quantum-recoverable keys (use_qsk = true) has other Orchard addresses, which this page does not derive.",
  "The form with the transparent receiver holds the Transparent tab's address #j, m/44'/133'/account'/0/j. Shielded addresses sign no messages (ZIP 304, Zcash's Sapling address signatures, is a Draft that this page does not offer). No Orchard spending key is shown; the phrase restores it.",
  "ZIP-32 asks for a seed of at least 256 bits of entropy, as a 24-word phrase has; a phrase of fewer words derives these keys too, below that strength.",
]);

/** Why a viewing key is hidden like the spending key: the payments of the `protocols` it shows. */
function viewingKeyDescription(
  payments: "incoming" | "incoming and outgoing",
  protocols = "Orchard and Sapling",
): string {
  return `It shows every ${payments} payment of the account's ${protocols} addresses, so it is hidden like the spending key.`;
}

/** The Bech32 text of `bytes` under `hrp`, without BIP-173's 90-character limit (ZIP-173). */
function bech32Text(hrp: string, bytes: Uint8Array): string {
  const words = bech32.toWords(bytes);
  try {
    return bech32.encode(hrp, words, false);
  } finally {
    words.fill(0);
  }
}

/** `bytes` written by `write`, then wiped. */
function written<T>(bytes: Uint8Array, write: (bytes: Uint8Array) => T): T {
  try {
    return write(bytes);
  } finally {
    wipe(bytes);
  }
}

/** ZIP-316's P2PKH viewing item of a BIP32 key, c ‖ ser_P(pk); the caller wipes it. */
function transparentItem(node: HDKey): Uint8Array {
  const chainCode = node.chainCode;
  const publicKey = node.publicKey;
  try {
    if (chainCode === null || publicKey === null)
      throw new Error("No transparent viewing key was derived.");
    return concatBytes(chainCode, publicKey);
  } finally {
    wipe(chainCode, publicKey);
  }
}

/**
 * The label of a row's transparent receiver, the same in every row of the account, since the
 * exports' column headers take it from one row.
 */
function transparentReceiverLabel(account: number): string {
  const branch = ZCASH_TRANSPARENT_PROFILE.paths.branchPath({
    network: "mainnet",
    account,
    branch: EXTERNAL_BRANCH,
  });
  return `Its transparent receiver (t1, ${branch}/j)`;
}

/** The row of diversifier index j: its Orchard address, and its Sapling forms where j has one. */
function rowOf(
  profile: ZcashShieldedProfile,
  key: SaplingExtendedSpendingKey,
  orchard: OrchardAccount,
  account: number,
  child: BranchChild,
): DerivedRow {
  const index = child.index;
  const path = profile.path(account, index);
  const indexField = field("diversifierIndex", "Diversifier index j", String(index));
  const orchardRaw = orchard.receiverAt(index);
  let raw: Uint8Array | undefined;
  let receiver: Uint8Array | undefined;
  try {
    const orchardField = paymentAddressField(
      "orchardAddress",
      "Unified address (Orchard only)",
      orchardAddressText(orchardRaw),
      "zcash",
    );
    const address = key.addressAt(BigInt(index));
    if (address === null)
      return {
        index,
        path,
        title: `Address #${index} · Orchard only`,
        basic: [orchardField],
        advanced: [field("path", "Derivation path", path), indexField],
      };
    raw = concatBytes(address.diversifier, address.transmissionKey);
    receiver = hash160(child.publicKey);
    return {
      index,
      path,
      title: `Address #${index}`,
      basic: [
        paymentAddressField(
          "address",
          "Unified address (Orchard and Sapling)",
          encodeUnified("address", { sapling: raw, orchard: orchardRaw }),
          "zcash",
        ),
        orchardField,
        paymentAddressField("saplingAddress", "Sapling address", saplingAddressText(raw), "zcash"),
      ],
      advanced: [
        field("path", "Derivation path", path),
        paymentAddressField(
          "unifiedTransparentAddress",
          "Unified address (Orchard, Sapling and transparent)",
          encodeUnified("address", { p2pkh: receiver, sapling: raw, orchard: orchardRaw }),
          "zcash",
        ),
        field(
          "transparentReceiver",
          transparentReceiverLabel(account),
          zcashTransparentAddress(receiver),
        ),
        indexField,
        field("saplingDiversifier", "Sapling diversifier d (hex)", bytesToHex(address.diversifier)),
      ],
    };
  } finally {
    wipe(orchardRaw, raw, receiver);
  }
}

/** The account's viewing keys and spending key, all secrets. */
function summaryOf(
  key: SaplingExtendedSpendingKey,
  orchard: OrchardAccount,
  transparentAccount: HDKey,
  transparentExternal: HDKey,
  accountPath: string,
): { basicSummary: ResultField[]; summary: ResultField[] } {
  const fullViewingKey = written(transparentItem(transparentAccount), (p2pkh) =>
    written(key.fullViewingKeyEncoding(), (sapling) =>
      written(orchard.fullViewingKeyEncoding(), (orchardItem) =>
        encodeUnified("full-viewing-key", { p2pkh, sapling, orchard: orchardItem }),
      ),
    ),
  );
  const incomingViewingKey = written(transparentItem(transparentExternal), (p2pkh) =>
    written(key.incomingViewingKeyEncoding(), (sapling) =>
      written(orchard.incomingViewingKeyEncoding(), (orchardItem) =>
        encodeUnified("incoming-viewing-key", { p2pkh, sapling, orchard: orchardItem }),
      ),
    ),
  );
  return {
    basicSummary: [
      field(
        "unifiedFullViewingKey",
        "Unified full viewing key (Orchard, Sapling and transparent)",
        fullViewingKey,
        true,
        viewingKeyDescription("incoming and outgoing"),
      ),
    ],
    summary: [
      field(
        "saplingFullViewingKey",
        "Sapling extended full viewing key (zxviews)",
        written(key.extendedFullViewingKey(), (bytes) => bech32Text(HRP.fullViewingKey, bytes)),
        true,
        viewingKeyDescription("incoming and outgoing", "Sapling"),
      ),
      field(
        "unifiedIncomingViewingKey",
        "Unified incoming viewing key (Orchard, Sapling and transparent)",
        incomingViewingKey,
        true,
        viewingKeyDescription("incoming"),
      ),
      field(
        "saplingSpendingKey",
        "Sapling extended spending key (secret-extended-key-main)",
        written(key.bytes(), (bytes) => bech32Text(HRP.spendingKey, bytes)),
        true,
      ),
      field(
        "derivation",
        "Derivation",
        `ZIP-32 Orchard (BLAKE2b "ZcashIP32Orchard", use_qsk = false) and Sapling (BLAKE2b "ZcashIP32Sapling"), ${accountPath}`,
      ),
    ],
  };
}

/** The account's Sapling key below the seed's ZIP-32 master; the caller wipes it. */
function accountKey(seed: Uint8Array, account: number): SaplingExtendedSpendingKey {
  const master = SaplingExtendedSpendingKey.fromSeed(seed);
  try {
    return master.deriveHardened([ZIP32_PURPOSE, ZCASH_COIN_TYPE, account]);
  } finally {
    master.wipe();
  }
}

/**
 * The rows of `options`: diversifier indexes from `options.start`, of the account `options.account`.
 * @help coin-zcash-shielded
 */
export function deriveZcashShielded(
  profile: ZcashShieldedProfile,
  options: Bip32BatchOptions,
): DerivationResult {
  const accountPath = profile.accountPath(options);
  // The transparent account checks the batch and lends each row its key m/44'/133'/a'/0/j.
  return withAccountBranch(
    { ...options, branch: EXTERNAL_BRANCH },
    { versions: BIP32_MAINNET_VERSIONS, paths: ZCASH_TRANSPARENT_PROFILE.paths },
    (chain) => {
      const key = accountKey(options.seed, options.account);
      let orchard: OrchardAccount | undefined;
      try {
        orchard = OrchardAccount.derive(
          options.seed,
          options.account,
          options.start,
          options.count,
        );
        const account = orchard;
        return {
          id: profile.adapterId,
          title: profile.label,
          networkLabel: "Zcash mainnet",
          pathTemplate: `${accountPath} · diversifier index j`,
          ...summaryOf(key, account, chain.account, chain.branch, accountPath),
          rows: chain.rows((child) => rowOf(profile, key, account, options.account, child)),
          notices: [...NOTICES],
        };
      } finally {
        key.wipe();
        orchard?.wipe();
      }
    },
  );
}

/**
 * The row of `account` whose Sapling address is `address` (zs1…), found by the account's own keys
 * `key` (ownsAddress, then diversifierIndexOf) at any diversifier index, so beyond the indexes a
 * search derives; null when the account does not own it, and when its index is 2^31 or more, past
 * every row's index (ZcashShieldedProfile.path), so that the rows' bound of 2^31 − 1 is also the
 * Matcher's.
 */
function ownedRow(
  profile: ZcashShieldedProfile,
  key: SaplingExtendedSpendingKey,
  account: number,
  address: string,
): OwnedAddressRow | null {
  const raw = readSaplingAddress(address);
  if (raw === undefined || raw === "malformed" || !key.ownsAddress(raw)) return null;
  const index = key.diversifierIndexOf(raw.subarray(0, SAPLING_DIVERSIFIER_BYTES));
  if (index > BigInt(MAX_BIP32_INDEX)) return null;
  return { index: Number(index), path: profile.path(account, Number(index)) };
}

/** The row of `account` at diversifier index `index`, or null past every row's index (2^31 or more). */
function rowAt(account: number, index: bigint): OwnedAddressRow | null {
  if (index > BigInt(MAX_BIP32_INDEX)) return null;
  return { index: Number(index), path: ZCASH_SHIELDED_PROFILE.path(account, Number(index)) };
}

/**
 * For each of `addresses`, the row of the input's account that the account's own keys find: a zs1
 * text by the Sapling key (ownedRow), an Orchard-only unified address by the Orchard module, all of
 * them in one call (orchardOwnedIndexes). Null for any other text, for an address the account does
 * not own and for one whose index is 2^31 or more; an Orchard receiver that is no Orchard address
 * is null too, since the worker's checks (zcashShieldedAddressChecks) have already refused it.
 */
function ownedShieldedAddresses(
  input: Parameters<NonNullable<RuntimeCoinAdapter["ownedAddresses"]>>[0],
  addresses: readonly string[],
): readonly (OwnedAddressRow | null)[] {
  const rows: (OwnedAddressRow | null)[] = addresses.map(() => null);
  const orchard: { at: number; raw: Uint8Array }[] = [];
  const sapling: number[] = [];
  try {
    addresses.forEach((address, at) => {
      const raw = readOrchardAddress(address);
      if (raw !== undefined) orchard.push({ at, raw });
      else sapling.push(at);
    });
    if (sapling.length > 0) {
      // The account's Sapling keys once, for every zs1 text asked about.
      const key = accountKey(input.seed, input.account);
      try {
        for (const at of sapling)
          rows[at] = ownedRow(ZCASH_SHIELDED_PROFILE, key, input.account, addresses[at] ?? "");
      } finally {
        key.wipe();
      }
    }
    if (orchard.length > 0) {
      const indexes = orchardOwnedIndexes(
        input.seed,
        input.account,
        orchard.map(({ raw }) => raw),
      );
      orchard.forEach(({ at }, place) => {
        const index = indexes[place];
        rows[at] = typeof index === "bigint" ? rowAt(input.account, index) : null;
      });
    }
    return rows;
  } finally {
    for (const { raw } of orchard) raw.fill(0);
  }
}

/** The worker's refusal of an Orchard receiver whose bytes are no Orchard address. */
const NOT_ORCHARD =
  "its Orchard receiver is not an Orchard address: its transmission key is no Pallas point other than the identity.";
/** The worker's refusal of a zs1 text whose bytes are no Sapling address. */
const NOT_SAPLING =
  "a malformed Sapling address: its bytes are no diversifier and transmission key of an address.";

/**
 * The costly checks of the Matcher's shielded targets (RuntimeCoinAdapter.checkAddresses): for each
 * of `addresses`, null when it is a payment address, else why not. An Orchard-only unified address
 * is checked by the Orchard module, all of them in one call, and a zs1 text by its Sapling point
 * checks; any other text is refused as a malformed Sapling address.
 */
function zcashShieldedAddressChecks(addresses: readonly string[]): readonly (string | null)[] {
  const results: (string | null)[] = addresses.map(() => null);
  const orchard: { at: number; raw: Uint8Array }[] = [];
  try {
    addresses.forEach((address, at) => {
      const raw = readOrchardAddress(address);
      if (raw !== undefined) orchard.push({ at, raw });
      else {
        const sapling = readSaplingAddress(address);
        if (sapling instanceof Uint8Array) sapling.fill(0);
        else results[at] = NOT_SAPLING;
      }
    });
    if (orchard.length > 0) {
      const valid = orchardReceiversValid(orchard.map(({ raw }) => raw));
      orchard.forEach(({ at }, place) => {
        if (valid[place] !== true) results[at] = NOT_ORCHARD;
      });
    }
    return results;
  } finally {
    for (const { raw } of orchard) raw.fill(0);
  }
}

/**
 * The Wallet Matcher's tests of the Zcash shielded adapter id: the ownership test by its Orchard
 * and Sapling receivers (RuntimeCoinAdapter.ownedAddresses) and the receivers' costly checks
 * (RuntimeCoinAdapter.checkAddresses); undefined for another id.
 */
export function zcashShieldedOwnership(
  id: string,
): Pick<Required<RuntimeCoinAdapter>, "ownedAddresses" | "checkAddresses"> | undefined {
  if (id !== ZCASH_SHIELDED_PROFILE.adapterId) return undefined;
  return { ownedAddresses: ownedShieldedAddresses, checkAddresses: zcashShieldedAddressChecks };
}

/** The derivation of the Zcash shielded adapter id; undefined for another id. */
export function zcashShieldedDerivation(id: string): VariantDerivation | undefined {
  return variantDerivation([ZCASH_SHIELDED_PROFILE], id, deriveZcashShielded);
}
