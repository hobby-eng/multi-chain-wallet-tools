// The questions of the MHFE tabs that the build writes as lists of answers: a label with its "?"
// and a select per question, side by side in rows, with no notes under them. What a question's
// answers mean is in its "?". The page fills, shows and hides them (recovery-mhfe-reference.ts,
// recovery-mhfe-missing-words.ts and recovery-mhfe-search-reference.ts).
import { optionHelp } from "./help-markup.mjs";

/** The container length of Encode: what each choice gives. */
export const MHFE_CONTAINER_LENGTH_HELP = optionHelp(
  "deriver-mhfe-container-length",
  "What the container lengths mean",
  "Container length",
  [
    "The same length keeps the backup as short as the phrase, but shows its length, cannot tell a wrong password and lets a miscopied word through more often. 24 words hide the length, and for a 12- to 21-word phrase they report a wrong password. A 24-word phrase always gives 24 words.",
  ],
  "mhfe:24-words-or-the-same-length",
);

/** The repair words of the MHFE tabs that make a container: one text for Encode, Change password and Repair. */
export const MHFE_REPAIR_WORDS_HELP = optionHelp(
  "deriver-mhfe-repair-words",
  "What repair words are",
  "Repair words",
  [
    "They fix unreadable or miscopied container words without the password: each repair word mends one unreadable word, and two mend one wrong word. Keep their card apart from the container and guard it as well; a new container needs a new card.",
  ],
  "mhfe:mhfe-repair",
);

/**
 * One cell of a row of MHFE choices: a label with its "?" and a select, `id`. Its first option,
 * value "", is chosen until the person chooses (`placeholder`, or null for a list the page fills),
 * since none of these questions has an answer preselected. `answers` are [value, text, id]: an id
 * lets the page hide an answer that does not apply. `cell` is the id of a cell the page shows or
 * hides, `labelId` that of a label the page rewords, `attributes` more attributes of the select,
 * and `after` what follows the select in its cell.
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
  after = "",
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
    `<select id="${id}" autocomplete="off"${attributes}>${options.join("")}</select>${after}`,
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
      "MHFE searches the addresses of its own coins itself, as mhfe check does, and an address whose form several of them share as each of them; choosing a coin narrows the search.",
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
 * The first questions of a search for missing words, `{prefix}` such as `mhfe-check-missing`: what
 * the person knows, and whether a BIP39 passphrase is used with the wallet named, whose label and
 * first answer the page rewords for the container phrase or the original seed phrase.
 */
function mhfeMissingChoices(prefix) {
  return mhfeChoiceRow([
    mhfeChoice({
      id: `${prefix}-known`,
      label: "No repair words: what do you know?",
      help: optionHelp("deriver-mhfe-missing-words", "What each answer searches", "What you know", [
        "A wallet is known by one of its addresses or its master key fingerprint. The container's own wallet is searched fast, without the password; your wallet of the original seed phrase slowly.",
        "The original seed phrase's passphrase is checked by the phrase itself, and Nothing uses the built-in check of a 12- to 21-word phrase; both are slow.",
      ]),
      answers: [
        ["container", "The container's own wallet", `${prefix}-known-container`],
        ["original", "Your wallet (original seed phrase)", `${prefix}-known-original`],
        ["passphrase", "The original seed phrase's passphrase", `${prefix}-known-passphrase`],
        ["nothing", "Nothing", `${prefix}-known-nothing`],
      ],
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
  ]);
}

/**
 * The coin of a missing-word search's address and, for two missing words in the container's own
 * wallet, how far its first account goes: the page fills the gaps from the package's
 * parameters().decoyScanGap before "Another number" (SearchReference).
 */
function mhfeMissingCoinAndGap(prefix) {
  return mhfeChoiceRow([
    mhfeCoinChoice(prefix, false),
    mhfeChoice({
      cell: `${prefix}-gap-field`,
      hidden: true,
      id: `${prefix}-gap`,
      label: "How far does the wallet go?",
      help: optionHelp("deriver-mhfe-missing-words", "What the gap is", "How far the wallet goes", [
        "Receiving and change addresses of the first account. Each candidate has its own, so a wider search takes longer. This page compares the candidates one after another, so it takes longer than the mhfe program.",
      ]),
      placeholder: "Loading…",
      answers: [["other", "Another number · type how many", `${prefix}-gap-other`]],
      after: `<label id="${prefix}-gap-own-field" for="${prefix}-gap-own" hidden>Addresses of each chain <input id="${prefix}-gap-own" type="number" step="1" value="1000" /></label>`,
    }),
  ]);
}

/** The questions of every search for missing words, by their markers in the page. */
const MHFE_MISSING_MARKUP = Object.fromEntries(
  ["DECRYPT", "CHECK", "REKEY", "WALLETS"].flatMap((tab) => {
    const prefix = `mhfe-${tab.toLowerCase()}-missing`;
    return [
      [`__MHFE_${tab}_MISSING_CHOICES__`, mhfeMissingChoices(prefix)],
      [`__MHFE_${tab}_MISSING_COIN_GAP__`, mhfeMissingCoinAndGap(prefix)],
    ];
  }),
);

/** Every list of answers of the MHFE tabs, by its marker in the page. */
export const MHFE_CHOICE_MARKUP = Object.freeze({
  ...MHFE_MISSING_MARKUP,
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
