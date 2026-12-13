import { Ed25519CoinProfile } from "../ed25519-coin-profile.js";

/**
 * NEAR's keys under its coin type 397: m/44'/397'/i', near-seed-phrase's path for i = 0, and the
 * five-level m/44'/397'/0'/0'/i' of the NEAR Ledger app, whose default key is i = 1
 * (near-ledger-js DEFAULT_PATH "44'/397'/0'/0'/1'"; NEP-649 names both defaults for recovery).
 * @help coin-near
 * @help coin-near-ledger
 */
export const NEAR_PROFILES: readonly Ed25519CoinProfile[] = Object.freeze([
  new Ed25519CoinProfile({
    adapterId: "near",
    group: "NEAR",
    variantLabel: "m/44'/397'/i'",
    levels: [44, 397, "index"],
    defaultVariant: true,
  }),
  new Ed25519CoinProfile({
    adapterId: "near-ledger",
    group: "NEAR",
    variantLabel: "Ledger · m/44'/397'/0'/0'/i'",
    levels: [44, 397, 0, 0, "index"],
  }),
]);
