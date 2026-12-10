import type { CoinAdapter, CoinFieldRoles } from "../registry-base.js";
import { bip44CoinAdapter } from "./bip44-coin.js";
import { ZCASH_PROFILES, ZCASH_SHIELDED_PROFILE } from "../zcash/profiles.js";

/**
 * The shielded rows' fields that the page's exports read: the addresses, the transparent receiver
 * among them. A row has no key of its own; the account's keys are in the summary.
 */
const SHIELDED_FIELD_ROLES: CoinFieldRoles = Object.freeze({
  addresses: [
    "address",
    "orchardAddress",
    "saplingAddress",
    "unifiedTransparentAddress",
    "transparentReceiver",
  ],
  publicKeys: [],
  privateKeys: [],
});

/**
 * The account's keys, in the summary, that a Wallet Matcher reveal of a shielded row shows: its
 * viewing keys and its spending key, which spends from every address of the account.
 */
const SHIELDED_ACCOUNT_KEYS = Object.freeze([
  "unifiedFullViewingKey",
  "saplingFullViewingKey",
  "unifiedIncomingViewingKey",
  "saplingSpendingKey",
]);

/** The page's adapter of Zcash's shielded variant: mainnet only, an account and diversifier indexes. */
const ZCASH_SHIELDED_ADAPTER: CoinAdapter = {
  id: ZCASH_SHIELDED_PROFILE.adapterId,
  group: ZCASH_SHIELDED_PROFILE.group,
  fixedPathLabels: ["ZIP-32 purpose", "Coin type"],
  label: ZCASH_SHIELDED_PROFILE.label,
  variantLabel: ZCASH_SHIELDED_PROFILE.variantLabel,
  defaultVariant: ZCASH_SHIELDED_PROFILE.defaultVariant,
  networkControl: false,
  // Every index has a row with its Orchard address, as the page's batches of consecutive indexes
  // expect.
  controlLabels: { start: "First diversifier index", count: "Number of indexes" },
  defaults: { network: "mainnet", account: 0, branch: 0, start: 0, count: 20 },
  fieldRoles: SHIELDED_FIELD_ROLES,
  accountKeyFields: SHIELDED_ACCOUNT_KEYS,
  pathPreview: (input) => ZCASH_SHIELDED_PROFILE.pathPreview(input),
};

/** Zcash's page adapters, one per variant of the Derivation type tabs: transparent, then shielded. */
export const ZCASH_COIN_ADAPTERS: readonly CoinAdapter[] = [
  ...ZCASH_PROFILES.map((profile) => bip44CoinAdapter(profile)),
  ZCASH_SHIELDED_ADAPTER,
];
