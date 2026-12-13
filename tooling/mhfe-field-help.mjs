// The "?" marks that several MHFE tabs share beside the same kind of field: one text each, written
// into every tab by its marker in the page. They hold what used to be notes under those fields.
import { optionHelp } from "./help-markup.mjs";

/** Beside the password of a tab that opens a container: a forgotten word of a check-word password. */
const CHECK_WORD_HELP = optionHelp(
  "deriver-mhfe-password-review",
  "What to type for a forgotten word",
  "A forgotten word",
  ["If you forgot a word of a password with a check word, type ? in its place."],
  "mhfe:a-check-word",
);

/**
 * Beside the repair words of a container whose words are marked ?, in the tab `tab` such as
 * "decrypt". The page shows its paragraph on the search without them,
 * `#mhfe-{tab}-marked-no-card-note`, with the No repair words button
 * (recovery-mhfe-marked-container.ts).
 */
function repairCardHelp(tab) {
  return optionHelp(
    "deriver-mhfe-marked-container",
    "How to type the repair words",
    "Repair words",
    [
      "Type them as written on the card, ? for a word you cannot read.",
      {
        id: `mhfe-${tab}-marked-no-card-note`,
        text: "No repair words: if you have none, lost or forgot them, MHFE can search for the words marked ?.",
        hidden: true,
      },
    ],
    "mhfe:mhfe-repair",
  );
}

/** Beside the BIP39 passphrase of the wallet that Check and Change password compare with. */
const WALLET_PASSPHRASE_HELP = optionHelp(
  "deriver-mhfe-check-passphrase",
  "What this passphrase is",
  "The wallet's passphrase",
  [
    "Part of the wallet; it is not the container password. Do not keep the address or fingerprint next to the container.",
  ],
);

/** The shared help marks of the MHFE tabs, by their markers in the page. */
export const MHFE_FIELD_HELP_MARKUP = Object.freeze({
  __MHFE_CHECK_WORD_HELP__: CHECK_WORD_HELP,
  __MHFE_WALLET_PASSPHRASE_HELP__: WALLET_PASSPHRASE_HELP,
  ...Object.fromEntries(
    ["decrypt", "check", "rekey", "wallets"].map((tab) => [
      `__MHFE_${tab.toUpperCase()}_REPAIR_CARD_HELP__`,
      repairCardHelp(tab),
    ]),
  ),
});
