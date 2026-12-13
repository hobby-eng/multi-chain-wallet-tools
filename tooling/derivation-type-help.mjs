// The "?" of the Deriver's derivation tabs: what a derivation type is, with one example from the
// build's coins. The tabs of every coin are described in docs/HELP.md, which the "More" link opens.
import { optionHelp } from "./help-markup.mjs";

/** The example the "?" gives: Bitcoin where the build has it, else Dash (the Dash Community Edition). */
const EXAMPLES = [
  [
    "bitcoin",
    "Bitcoin, for example, has four: Legacy (BIP44), Nested SegWit (BIP49), Native SegWit (BIP84) and Taproot (BIP86), whose addresses begin with 1, 3, bc1q and bc1p.",
  ],
  [
    "dash",
    "Dash, for example, has Core BIP44 for Dash Core and the Dash mobile wallets, and further tabs for multisig, Platform, identity, DashPay, masternode and shielded keys.",
  ],
];

/** The "?" of the derivation tabs for a build with `coins`. */
export function derivationTypeHelp(coins) {
  const example = EXAMPLES.find(([coin]) => coins.has(coin));
  return optionHelp("deriver-derivation-type", "What the derivation types are", "Derivation type", [
    "Each tab is one way wallets derive keys and addresses from the same phrase. Choose the one your wallet uses; the path below shows it.",
    ...(example === undefined ? [] : [example[1]]),
  ]);
}
