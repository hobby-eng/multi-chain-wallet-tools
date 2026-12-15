// The MHFE tabs' markup that the build writes into the Deriver by markers: the PIM and memory
// level of each tab with their "?", the mhfe command block under them (recovery-mhfe-command.ts),
// and, gathered from their own modules, the lists of answers, the shared help marks, the new
// passwords and the blocks of a container phrase marked ? with their search for missing words.
import { optionHelp } from "./help-markup.mjs";
import { MHFE_CHOICE_MARKUP, mhfeCoinCommandNote } from "./mhfe-choice-markup.mjs";
import { MHFE_FIELD_HELP_MARKUP } from "./mhfe-field-help.mjs";
import { MHFE_COMMAND_CHARS_NOTE, MHFE_PASSWORD_MARKUP } from "./mhfe-password-markup.mjs";
import { MHFE_MARKED_MARKUP, mhfeMissingBlock, mhfeSearchWork } from "./mhfe-search-markup.mjs";

/**
 * Shared by the PIM of every MHFE tab; one text, no copies in the page. The page fills the
 * paragraph `data-mhfe-pim-time` with the time of a recovery at the highest PIM.
 */
const MHFE_PIM_HELP = optionHelp(
  "deriver-mhfe-pim",
  "What the PIM is",
  "PIM",
  [
    "Multiplies the time of every encryption and recovery by PIM + 1. A container opens only with its own PIM, which it does not record: write a PIM other than 0 down with the password.",
    { data: "mhfe-pim-time", text: "" },
  ],
  "mhfe:settings-pim-and-memory-level",
);

/** Why a browser runs MHFE's memory level 0 only: one text for every MHFE tab that says so. */
const MHFE_BROWSER_LEVEL_LIMIT =
  "a browser gives WebAssembly at most 4 GiB, and the Argon2 code allows at most 2 GiB in such 32-bit builds";

/** Where every MHFE tab sends a level it does not run: one text for each memory note. */
const MHFE_COMMAND_BELOW = "whose command appears below once a PIM or a higher MEM is chosen";

/**
 * What each kind of MHFE tab runs at memory level 0 and where a higher one runs: Encrypt, the tabs
 * that open a container, and Change password. Each is a paragraph of its memory level's "?".
 * @help deriver-mhfe-memory-note
 */
const MHFE_MEMORY_NOTES = {
  encode: `Encrypt is off at a higher MEM, which is for the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
  open: `Its button is off at a higher MEM: such a container opens in the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
  rekey: `Change the password is off at a higher MEM, old or new, which is for the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
  repair: `A search that recovers candidates is refused at a higher MEM: it runs in the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
};

/** The memory level's "?" of a tab, ending with the tab's `note` (MHFE_MEMORY_NOTES). */
function mhfeMemoryLevelHelp(note) {
  return optionHelp(
    "deriver-mhfe-memory-level",
    "What the memory level is",
    "Memory level (MEM)",
    [
      "The memory of every Argon2 call, which doubles every two levels. A container opens only at its own MEM, which it does not record: write it down, and pick one the recovering computer can provide.",
      `This page runs MEM 0 only: ${MHFE_BROWSER_LEVEL_LIMIT}. ${note}`,
    ],
    "mhfe:settings-pim-and-memory-level",
  );
}

/**
 * What marks a part of a tab's form that a search for missing words recovering candidates takes,
 * which the search moves into its block while such a search is chosen (mhfe-search-markup.mjs);
 * `searched` false leaves it out.
 */
function searchShows(searched) {
  return searched ? ' data-search-shows="slow"' : "";
}

/**
 * The PIM and the memory level of an MHFE tab side by side, each with its "?": the PIM list
 * `#mhfe-{prefix}-pim-choice` with its field for another value, `#mhfe-{prefix}-pim`, both filled
 * by PimField, and the list `#mhfe-{prefix}-memory-level`, filled by the page. `of`, such as " of
 * the new container", ends both labels; `note` ends the memory level's "?" (MHFE_MEMORY_NOTES).
 * `searched` marks settings that a search for missing words takes (searchShows).
 */
function mhfeWorkSettings(prefix, note, { of = "", searched = false } = {}) {
  const id = `mhfe-${prefix}`;
  return [
    `<div class="backup-options-grid two-options mhfe-choice-row"${searchShows(searched)}>`,
    `<div><div class="field-heading-row"><label for="${id}-pim-choice">PIM${of}</label>${MHFE_PIM_HELP}</div>`,
    `<select id="${id}-pim-choice"></select>`,
    `<input id="${id}-pim" class="mhfe-pim-other" type="number" min="0" step="1" aria-label="Another PIM${of}" hidden /></div>`,
    `<div><div class="field-heading-row"><label for="${id}-memory-level">Memory level (MEM)${of}</label>${mhfeMemoryLevelHelp(note)}</div>`,
    `<select id="${id}-memory-level"></select></div>`,
    "</div>",
  ].join("");
}

/** Where mhfe recommends running its commands, after what a command asks for. */
const MHFE_COMMAND_ADVICE = "Run it offline, ideally from a live USB system.";

/** The note of a command whose new password mhfe makes. */
const MHFE_COMMAND_MADE = "mhfe creates the password itself and shows it once.";

/**
 * The mhfe command block of an MHFE tab, `#mhfe-{prefix}-command`, which the page fills and shows
 * (recovery-mhfe-command.ts): its title with one "?", the command with Copy, and the copy status.
 * The "?" says what mhfe asks for when the command runs (`asks`), so that the shell history never
 * holds it, then the tab's notes, then what the history keeps (`kept`), which plain mhfe `command`
 * asks for at its prompts instead (`plainAsks`). `notes` that the page shows or hides by the
 * settings are named `#mhfe-{prefix}-command-{name}`; `fixed` are always there. Its "More" leads to
 * the command's section `readme` of MHFE's README. `searched` marks the command of a tab whose
 * search for missing words recovers candidates with the tab's settings (searchShows).
 * @help deriver-mhfe-command
 */
function mhfeCommandBlock(
  prefix,
  { command, readme, asks, notes = [], fixed = [], kept, plainAsks = "them", searched = false },
) {
  const id = `mhfe-${prefix}-command`;
  const help = optionHelp(
    "deriver-mhfe-command",
    "What the command asks and keeps",
    "The mhfe command",
    [
      `${asks} ${MHFE_COMMAND_ADVICE}`,
      ...fixed,
      ...notes.map(({ name, text, shown }) => ({ id: `${id}-${name}`, text, hidden: !shown })),
      `The command line, with ${kept}, does stay in the shell history; plain mhfe ${command} asks for ${plainAsks} at its prompts instead.`,
    ],
    `mhfe:${readme}`,
  );
  return [
    `<div id="${id}" class="mhfe-command" hidden${searchShows(searched)}>`,
    `<div class="field-heading-row"><p class="mhfe-command-title">The mhfe command with these settings</p>${help}</div>`,
    `<div class="mhfe-command-line"><code id="${id}-text"></code><button id="${id}-copy" class="secondary compact" type="button">Copy</button></div>`,
    `<p id="${id}-status" class="field-note" role="status" aria-live="polite"></p>`,
    "</div>",
  ].join("");
}

/** The memory levels, help marks and mhfe commands of the MHFE tabs, by their markers in the page. */
export const MHFE_COMMAND_MARKUP = Object.freeze({
  ...MHFE_MARKED_MARKUP,
  ...MHFE_CHOICE_MARKUP,
  ...MHFE_FIELD_HELP_MARKUP,
  ...MHFE_PASSWORD_MARKUP,
  __MHFE_ENCRYPT_SETTINGS__: mhfeWorkSettings("encrypt", MHFE_MEMORY_NOTES.encode),
  __MHFE_DECRYPT_SETTINGS__: mhfeWorkSettings("decrypt", MHFE_MEMORY_NOTES.open, {
    searched: true,
  }),
  __MHFE_CHECK_SETTINGS__: mhfeWorkSettings("check", MHFE_MEMORY_NOTES.open, { searched: true }),
  __MHFE_REKEY_SETTINGS__: mhfeWorkSettings("rekey", MHFE_MEMORY_NOTES.rekey, {
    of: " of the old container",
    searched: true,
  }),
  __MHFE_REKEY_NEW_SETTINGS__: mhfeWorkSettings("rekey-new", MHFE_MEMORY_NOTES.rekey, {
    of: " of the new container",
  }),
  __MHFE_WALLETS_SETTINGS__: mhfeWorkSettings("wallets", MHFE_MEMORY_NOTES.open, {
    searched: true,
  }),
  __MHFE_REPAIR_MISSING__: mhfeMissingBlock("repair", {
    alone: true,
    work: mhfeSearchWork(
      "repair",
      mhfeWorkSettings("repair", MHFE_MEMORY_NOTES.repair) +
        mhfeCommandBlock("repair", {
          command: "repair",
          readme: "mhfe-repair",
          asks: "mhfe asks for the container phrase, the repair words, what you know of the wallet and, for a search that recovers candidates, the password when it runs, so none of them reaches the shell history.",
          kept: "its PIM and MEM",
          plainAsks: "the PIM and MEM, once such a search is chosen,",
        }),
    ),
  }),
  __MHFE_ENCRYPT_COMMAND__: mhfeCommandBlock("encrypt", {
    command: "encrypt",
    readme: "mhfe-encrypt",
    asks: "mhfe asks for the seed phrase and the password when it runs, so neither reaches the shell history.",
    notes: [
      {
        name: "length",
        text: "For a 12- to 21-word phrase, mhfe asks how long the container should be; Enter keeps 24 words.",
        shown: false,
      },
      { name: "made", text: MHFE_COMMAND_MADE, shown: false },
      MHFE_COMMAND_CHARS_NOTE,
    ],
    kept: "its PIM and MEM",
  }),
  __MHFE_DECRYPT_COMMAND__: mhfeCommandBlock("decrypt", {
    searched: true,
    command: "decrypt",
    readme: "mhfe-decrypt",
    asks: "mhfe asks for the container phrase and the password when it runs, so neither reaches the shell history; for a 24-word reading it also asks whether the original seed phrase has a BIP39 passphrase.",
    notes: [
      {
        name: "more",
        text: "For more passwords, choose Add another password at mhfe's prompt: it asks for each one's PIM and MEM, and Enter keeps these. No option carries them, so the shell history does not show how many there are.",
        shown: true,
      },
      {
        name: "one",
        text: "With 12 to 21 words stated, mhfe takes only the container's own password and asks nothing about a BIP39 passphrase. For more passwords, choose Detect automatically or 24 words.",
        shown: false,
      },
    ],
    kept: "its PIM, MEM and word count",
    plainAsks: "the PIM and MEM",
  }),
  __MHFE_CHECK_COMMAND__: mhfeCommandBlock("check", {
    searched: true,
    command: "check",
    readme: "mhfe-check",
    asks: "mhfe asks for the container phrase, the password, the BIP39 passphrase and the address or fingerprint when it runs, so none of them reaches the shell history.",
    notes: [
      {
        name: "list",
        text: "mhfe has no option for the phrase + passphrase check, so it asks what to compare with: choose from its list.",
        shown: true,
      },
      mhfeCoinCommandNote(
        "check",
        "none: give mhfe the master key fingerprint at its prompt, or recover the phrase with mhfe decrypt and search the address in this page's Wallet Matcher.",
      ),
    ],
    kept: "its PIM, MEM, kind of reference, word count, coin and path",
    plainAsks: "the PIM, the MEM and what to compare with",
  }),
  __MHFE_REKEY_COMMAND__: mhfeCommandBlock("rekey", {
    searched: true,
    command: "rekey",
    readme: "mhfe-rekey",
    asks: "mhfe asks for the container phrase, both passwords, the BIP39 passphrase and the address or fingerprint when it runs, so none of them reaches the shell history.",
    notes: [
      { name: "made", text: MHFE_COMMAND_MADE, shown: false },
      MHFE_COMMAND_CHARS_NOTE,
      {
        name: "path",
        text: "mhfe rekey has no option for one derivation path: it reads the coin from the address and searches its usual range. For an address outside that range, confirm by the fingerprint.",
        shown: false,
      },
      mhfeCoinCommandNote(
        "rekey",
        "no confirmation: confirm by the master key fingerprint at its prompt, or check the phrase first with mhfe decrypt and this page's Wallet Matcher.",
      ),
    ],
    kept: "both PIMs and MEMs and the word count",
  }),
  /** @help deriver-mhfe-wallets */
  __MHFE_WALLETS_COMMAND__: mhfeCommandBlock("wallets", {
    searched: true,
    command: "decrypt",
    readme: "several-passwords-and-hidden-wallets",
    asks: "mhfe asks for the container phrase and the passwords when it runs, so none of them reaches the shell history; it also asks whether the main wallet has a BIP39 passphrase.",
    fixed: [
      "mhfe 0.8.0 opens hidden wallets with mhfe decrypt, so this is Decrypt's command: type a hidden wallet's password at its prompt, and choose Add another password for several. Unlike this tab, mhfe also shows a reading that passes a check, marked, and opens a same-length container too.",
    ],
    kept: "its PIM and MEM",
  }),
});
