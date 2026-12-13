// The "?" marks beside the fields of the MHFE tabs, one text each, written into the page by its
// marker; most of them are shared by several tabs. They hold what used to be notes under those
// fields.
import { optionHelp } from "./help-markup.mjs";

/** The container length of Encode: what each choice gives. */
const CONTAINER_LENGTH_HELP = optionHelp(
  "deriver-mhfe-container-length",
  "What the container lengths mean",
  "Container length",
  [
    "The same length keeps the backup as short as the phrase, but shows its length, cannot tell a wrong password and lets a miscopied word through more often. 24 words hide the length, and for a 12- to 21-word phrase they report a wrong password. A 24-word phrase always gives 24 words.",
  ],
  "mhfe:24-words-or-the-same-length",
);

/** The repair words of the MHFE tabs that make a container: one text for Encode, Change password and Repair. */
const REPAIR_WORDS_HELP = optionHelp(
  "deriver-mhfe-repair-words",
  "What repair words are",
  "Repair words",
  [
    "They fix unreadable or miscopied container words without the password: each repair word mends one unreadable word, and two mend one wrong word. Keep their card apart from the container and guard it as well; a new container needs a new card.",
  ],
  "mhfe:mhfe-repair",
);

/**
 * Beside the password of a tab that opens a container: which password it is, and a forgotten word
 * of a check-word password.
 */
const CHECK_WORD_HELP = optionHelp(
  "deriver-mhfe-password-review",
  "About the MHFE password",
  "MHFE password",
  [
    "The container's own password, not the wallet's BIP39 passphrase.",
    "If you forgot a word of a password with a check word, type ? in its place.",
  ],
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

/** Beside "I know the exact derivation path" of every address reference: when to tick it. */
const PATH_HELP = optionHelp(
  "deriver-mhfe-address-reference",
  "When to give the path",
  "I know the exact derivation path",
  [
    "Unticked, MHFE searches the usual range: accounts 0 to 9 and the first 100 receiving and change addresses of each standard address type of the coin.",
    "Tick it only if you know the exact path of your address, such as m/84'/0'/0'/0/5: then only that path is searched, which is faster.",
  ],
);

/** The shared help marks of the MHFE tabs, by their markers in the page. */
export const MHFE_FIELD_HELP_MARKUP = Object.freeze({
  __MHFE_CONTAINER_LENGTH_HELP__: CONTAINER_LENGTH_HELP,
  __MHFE_REPAIR_WORDS_HELP__: REPAIR_WORDS_HELP,
  __MHFE_CHECK_WORD_HELP__: CHECK_WORD_HELP,
  __MHFE_PATH_HELP__: PATH_HELP,
  __MHFE_WALLET_PASSPHRASE_HELP__: WALLET_PASSPHRASE_HELP,
  ...Object.fromEntries(
    ["decrypt", "check", "rekey", "wallets"].map((tab) => [
      `__MHFE_${tab.toUpperCase()}_REPAIR_CARD_HELP__`,
      repairCardHelp(tab),
    ]),
  ),
});
