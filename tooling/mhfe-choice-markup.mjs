// The questions of the MHFE tabs that the build writes as lists of answers: a label with its "?"
// and a select per question, side by side in rows or, in a search for missing words, one under
// another, with no notes under them. What a question's
// answers mean is in its "?". The page fills, shows and hides them (recovery-mhfe-reference.ts,
// recovery-mhfe-missing-words.ts and recovery-mhfe-search-reference.ts); the questions of a search
// for missing words go into its block (mhfe-search-markup.mjs).
import { optionHelp } from "./help-markup.mjs";

/**
 * One cell of a row of MHFE choices: a label with its "?" and a select, `id`. Its first option,
 * value "", is chosen until the person chooses (`placeholder`, or null for a list the page fills),
 * since none of these questions has an answer preselected. `answers` are [value, text, id]: an id
 * lets the page hide an answer that does not apply. `cell` is the id of a cell the page shows or
 * hides, `labelId` that of a label the page rewords, and `attributes` more attributes of the
 * select.
 */
function mhfeChoice({
  cell,
  hidden = false,
  id,
  label,
  labelId,
  help = "",
  answers = [],
  placeholder = "Choose…",
  attributes = "",
}) {
  const cellAttributes = `${cell === undefined ? "" : ` id="${cell}"`}${hidden ? " hidden" : ""}`;
  const labelAttributes = `${labelId === undefined ? "" : ` id="${labelId}"`} for="${id}"`;
  const options = [
    ...(placeholder === null ? [] : [`<option value="" selected>${placeholder}</option>`]),
    ...answers.map(
      ([value, text, answerId]) =>
        `<option${answerId === undefined ? "" : ` id="${answerId}"`} value="${value}">${text}</option>`,
    ),
  ];
  return [
    `<div${cellAttributes}>`,
    `<div class="field-heading-row"><label${labelAttributes}>${label}</label>${help}</div>`,
    // No answer restored on reload, as the radio buttons these lists replace had none.
    `<select id="${id}" autocomplete="off"${attributes}>${options.join("")}</select>`,
    "</div>",
  ].join("");
}

/** Cells of choices side by side, two or three in a row, one under another on a narrow screen. */
function mhfeChoiceRow(cells) {
  const columns = cells.length === 2 ? " two-options" : "";
  return `<div class="backup-options-grid${columns} mhfe-choice-row">${cells.join("")}</div>`;
}

/**
 * The coin of an address reference, `#mhfe-{prefix}-coin`, which the page fills: in Check and
 * Change password the Wallet Matcher's coins, whose search the "?" explains in a paragraph that a
 * build without the Matcher drops (`#mhfe-{prefix}-coin-matcher-note`); in a search for missing
 * words MHFE's own (`matcher` false). The page shows a note on the coins in `#…-coin-note`.
 * @help deriver-mhfe-address-reference
 */
function mhfeCoinChoice(prefix, matcher) {
  const help = optionHelp(
    "deriver-mhfe-address-reference",
    "Which coins are searched",
    "Coin of the address",
    [
      "Autodetect reads the coin from the address's form and searches every coin that has it, such as each EVM coin for 0x…; choosing a coin narrows the search. MHFE searches the addresses of its own coins itself, as mhfe check does.",
      ...(matcher
        ? [
            {
              id: `${prefix}-coin-matcher-note`,
              text: "For any other coin MHFE recovers the phrase, and this page searches the address as its Wallet Matcher does, in MHFE's range: accounts 0 to 9 and the first 100 receiving and change addresses. The phrase is not shown.",
            },
          ]
        : []),
      { id: `${prefix}-coin-note`, text: "", hidden: true },
    ],
  );
  return mhfeChoice({
    cell: `${prefix}-coin-field`,
    hidden: true,
    id: `${prefix}-coin`,
    label: "Coin of the address",
    // A search for missing words rewords it for the wallet chosen (MissingWordsSearch).
    labelId: `${prefix}-coin-label`,
    help,
    placeholder: null,
  });
}

/** The answers of what a recovered phrase is compared with, `#mhfe-check-reference-kind`. */
const MHFE_CHECK_REFERENCE_HELP = optionHelp(
  "deriver-mhfe-check-reference",
  "What each comparison checks",
  "What to compare with",
  [
    "A receiving address, recommended, checks the wallet and its BIP39 passphrase. The master key fingerprint, eight hex digits, is quick but weaker.",
    "The container's built-in check confirms the password, not the wallet. The phrase + passphrase check is evidence for a phrase drawn with it. Both need a 24-word container.",
  ],
);

/**
 * Check's row of choices: what to compare with, and beside it the length of the original phrase
 * for the built-in check or the coin of an address.
 */
const MHFE_CHECK_REFERENCE = mhfeChoiceRow([
  mhfeChoice({
    id: "mhfe-check-reference-kind",
    label: "Compare the recovered phrase with",
    help: MHFE_CHECK_REFERENCE_HELP,
    attributes: ' data-doc="deriver-mhfe-check-reference"',
    answers: [
      ["address", "A receiving address (recommended)", "mhfe-check-ref-address"],
      ["fingerprint", "The master key fingerprint", "mhfe-check-ref-fingerprint"],
      ["builtInCheck", "The container's built-in check", "mhfe-check-ref-builtInCheck"],
      ["walletCheck", "The phrase + passphrase check", "mhfe-check-ref-walletCheck"],
    ],
  }),
  mhfeChoice({
    cell: "mhfe-check-builtin-field",
    hidden: true,
    id: "mhfe-check-words",
    label: "Words of the original seed phrase",
    attributes: ' data-doc="deriver-mhfe-check-words"',
  }),
  mhfeCoinChoice("mhfe-check", true),
]);

/**
 * Change password's row of choices: how to confirm, whether the wallet has a BIP39 passphrase
 * (WalletPassphraseQuestion), and the coin of an address.
 */
const MHFE_REKEY_REFERENCE = mhfeChoiceRow([
  mhfeChoice({
    cell: "mhfe-rekey-reference",
    id: "mhfe-rekey-reference-kind",
    label: "Confirm the recovered phrase by",
    help: optionHelp(
      "deriver-mhfe-rekey-reference",
      "What each confirmation checks",
      "How to confirm",
      [
        "A receiving address, recommended, checks the wallet and its BIP39 passphrase; the master key fingerprint is quick but weaker. Show me the phrase compares it with a written record, not with memory.",
      ],
    ),
    attributes: ' data-doc="deriver-mhfe-rekey-reference"',
    answers: [
      ["address", "A receiving address (recommended)", "mhfe-rekey-ref-address"],
      ["fingerprint", "The master key fingerprint", "mhfe-rekey-ref-fingerprint"],
      ["owner", "Show me the phrase", "mhfe-rekey-ref-owner"],
    ],
  }),
  mhfeChoice({
    cell: "mhfe-rekey-wallet-passphrase",
    hidden: true,
    id: "mhfe-rekey-wallet-passphrase-answer",
    label: "Does the wallet have a BIP39 passphrase?",
    help: optionHelp("deriver-mhfe-rekey-reference", "Why this is asked", "A BIP39 passphrase", [
      "Asked only so that the list of what to keep at the end is complete: MHFE stores no passphrase, and asks for one only to compare it with an address or a fingerprint. Keep a passphrase with the new container's backup.",
    ]),
    answers: [
      ["no", "No, the phrase alone opens it", "mhfe-rekey-wallet-passphrase-no"],
      ["yes", "Yes, it has one", "mhfe-rekey-wallet-passphrase-yes"],
    ],
  }),
  mhfeCoinChoice("mhfe-rekey", true),
]);

/**
 * What a person without repair words may know, as mhfe's answers (src/bin/mhfe/container_search.rs),
 * with an address and a fingerprint of a wallet as answers of their own: [value, text]. The page
 * reads the value (recovery-mhfe-missing-words.ts) and hides an answer the container does not offer.
 */
const MHFE_KNOWN_ANSWERS = [
  ["container-address", "An address of the container's own wallet"],
  ["container-fingerprint", "The fingerprint of the container's own wallet"],
  ["original-address", "An address of your wallet (original seed phrase)"],
  ["original-fingerprint", "The fingerprint of your wallet (original seed phrase)"],
  ["passphrase", "The original seed phrase's passphrase"],
  ["nothing", "Nothing"],
];

/**
 * The first questions of a search for missing words, `{prefix}` such as `mhfe-check-missing`, one
 * under the other in the block's column: what the person knows, and whether a BIP39 passphrase is
 * used with the wallet named, whose label and first answer the page rewords for the container
 * phrase or the original seed phrase.
 */
export function mhfeMissingChoices(prefix) {
  return [
    mhfeChoice({
      id: `${prefix}-known`,
      label: "No repair words: what do you know?",
      help: optionHelp("deriver-mhfe-missing-words", "What each answer searches", "What you know", [
        "The container's own wallet is the wallet of the container phrase itself, read as an ordinary BIP39 phrase, not the wallet you encrypted. Its fingerprint, taken without a BIP39 passphrase, is on the container's card from Encrypt; an address is one you derived from the container phrase earlier. It is searched fast, without the password.",
        "Your wallet is the original seed phrase's, the one you encrypted. Its address or fingerprint is searched slowly: every candidate is recovered with the password.",
        "The original seed phrase's passphrase is checked by the phrase itself, and Nothing uses the built-in check of a 12- to 21-word phrase; both are slow.",
      ]),
      answers: MHFE_KNOWN_ANSWERS.map(([value, text]) => [value, text, `${prefix}-known-${value}`]),
    }),
    mhfeChoice({
      cell: `${prefix}-passphrase-question`,
      hidden: true,
      id: `${prefix}-passphrase-used`,
      label: "Is a BIP39 passphrase used with the container phrase?",
      labelId: `${prefix}-passphrase-question-text`,
      help: optionHelp("deriver-mhfe-missing-words", "Which passphrase", "A BIP39 passphrase", [
        "The wallet named above is compared with its BIP39 passphrase, typed in the next field, or with the phrase alone.",
      ]),
      answers: [
        ["no", "No, the container phrase alone", `${prefix}-passphrase-used-no`],
        ["yes", "Yes, type it next", `${prefix}-passphrase-used-yes`],
      ],
    }),
  ].join("");
}

/**
 * The coin of a missing-word search's address and, for two missing words in the container's own
 * wallet, how many addresses of its first account are searched, one under the other: a number
 * field, `#{prefix}-gap`, which the page fills with its default and checks (SearchReference).
 */
export function mhfeMissingCoinAndGap(prefix) {
  const help = optionHelp(
    "deriver-mhfe-missing-words",
    "What is counted",
    "Container addresses to search",
    [
      "The receiving addresses of the first account of the container phrase's own wallet, and as many change addresses. A larger number takes longer: each candidate has its own addresses, and this page compares the candidates one after another, more slowly than the mhfe program.",
    ],
  );
  return [
    mhfeCoinChoice(prefix, false),
    `<div id="${prefix}-gap-field" hidden>`,
    `<div class="field-heading-row"><label for="${prefix}-gap">Container addresses to search</label>${help}</div>`,
    `<input id="${prefix}-gap" type="number" min="1" step="1" inputmode="numeric" autocomplete="off" />`,
    "</div>",
  ].join("");
}

/** Every list of answers of the MHFE tabs outside a search for missing words, by its marker. */
export const MHFE_CHOICE_MARKUP = Object.freeze({
  __MHFE_CHECK_REFERENCE__: MHFE_CHECK_REFERENCE,
  __MHFE_REKEY_REFERENCE__: MHFE_REKEY_REFERENCE,
});

/**
 * The note of an mhfe command block (`#mhfe-{prefix}-command-coin`) on an address of a coin that
 * mhfe `command` does not compare, which no command names; `names` ends the sentence with what the
 * command names instead and what to give mhfe. The page shows it for such a coin only.
 */
export function mhfeCoinCommandNote(command, names) {
  return {
    name: "coin",
    text: `mhfe ${command} compares no address of this coin, so the command names ${names}`,
    shown: false,
  };
}
