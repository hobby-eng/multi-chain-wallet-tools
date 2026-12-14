// The markup of a new container password in the MHFE tabs that the build writes: the "?" of the
// kind of password, the "?" of the password field with what Generate made, and the length and
// kinds of characters of random characters (recovery-mhfe-character-options.ts), in Encode, Change
// password and the Password tab, with the note of the mhfe command on them; and the password of a
// container to open, with its check word review (ContainerPassword), in Decode, Check, Change
// password and the Repair tab's search.
import { escapeHtml, optionHelp } from "./help-markup.mjs";
import { CHECK_WORD_HELP } from "./mhfe-field-help.mjs";
import {
  CHARACTER_CLASSES,
  LEAST_PASSWORD_BITS,
  LOOK_ALIKES,
  MOST_PASSWORD_CHARACTERS,
} from "../packages/crypto-core/src/character-password-values.ts";

/** `characters` one apart, as the "?" of the characters lists them, escaped for HTML. */
const spaced = (characters) => escapeHtml(characters.split("").join(" "));

/** The symbols one apart. */
const SYMBOLS = spaced(
  CHARACTER_CLASSES.filter(({ id }) => id === "symbols")
    .map(({ characters }) => characters)
    .join(""),
);

/** The kind of a new container password, in Encode and Change password. */
function mhfePasswordKindHelp(anchor) {
  return optionHelp(
    anchor,
    "What the password kinds are",
    "Kinds of password",
    [
      "Type your own twice, or choose a kind and press Generate, then type the password back from your written copy. MHFE makes the words with the browser's cryptographic generator: five dice words give about 64.6 bits and are easy to type, and a check word adds no strength but repairs one mistyped word.",
      `This page makes random characters with the same generator, of the length and characters you choose, always at least ${LEAST_PASSWORD_BITS} bits.`,
    ],
    "mhfe:mhfe-password",
  );
}

/**
 * The "?" of a new container password field, `#mhfe-{prefix}-password`: the rules of the text,
 * and, once Generate has made one, what was made (`#mhfe-{prefix}-made-summary`, with
 * `#mhfe-{prefix}-made-check-word-note` for a check word), which the page fills and shows.
 */
function mhfeNewPasswordHelp(prefix, anchor, lead = []) {
  const made = `mhfe-${prefix}-made`;
  return optionHelp(anchor, "About the password", "Container password", [
    "This password locks the container. It is not the wallet's BIP39 passphrase: choose a different one, never the same text.",
    ...lead,
    "Case and spaces count; line breaks and other control characters are refused. Four or better five dice words make a strong password.",
    { id: `${made}-summary`, text: "", hidden: true },
    {
      id: `${made}-check-word-note`,
      text: "The last word is the check word; it adds no strength and is just as secret.",
      hidden: true,
    },
    {
      id: `${made}-once`,
      text: "Not stored anywhere: write it down, apart from the container.",
      hidden: true,
    },
  ]);
}

/**
 * The length and kinds of characters of random characters, `#{id}`, hidden until that kind is
 * chosen: the list `#{id}-length`, which the page fills, a checkbox `#{id}-{class}` for each kind
 * and `#{id}-lookalikes` to avoid look-alike characters, all ticked, in one row with its "?".
 */
function mhfeCharacterOptions(id) {
  const help = optionHelp(
    "deriver-mhfe-character-options",
    "Which lengths and characters",
    "Random characters",
    [
      `The list offers only lengths that give at least ${LEAST_PASSWORD_BITS} bits with the characters ticked, up to ${MOST_PASSWORD_CHARACTERS}. Every kind ticked appears at least once.`,
      `Symbols are ${SYMBOLS}, without the space. Avoid look-alike characters leaves out <code>${spaced(LOOK_ALIKES)}</code>, which are easily confused when read back from paper; with only a–z, A–Z and 0–9 ticked it gives the characters of mhfe password --chars.`,
      "Some symbols are hard to type on other keyboard layouts: leave them out if you may type the password elsewhere.",
    ],
  );
  const ticks = CHARACTER_CLASSES.map(
    ({ id: kind, name }) =>
      `<label class="checkbox-row" for="${id}-${kind}"><input id="${id}-${kind}" type="checkbox" checked autocomplete="off" />${name}</label>`,
  );
  return [
    `<div id="${id}" class="mhfe-character-options" hidden>`,
    `<label for="${id}-length">Length</label>`,
    `<select id="${id}-length" autocomplete="off"></select>`,
    `<div class="mhfe-character-classes" role="group" aria-label="Characters to use">${ticks.join("")}</div>`,
    `<label class="checkbox-row mhfe-look-alikes" for="${id}-lookalikes"><input id="${id}-lookalikes" type="checkbox" checked autocomplete="off" />Avoid look-alike characters</label>`,
    help,
    "</div>",
  ].join("");
}

/**
 * The note of an mhfe command whose new password is random characters (`#…-command-chars`).
 * "sixteen" copies mhfe's DEFAULT_CHARACTERS (mhfe src/new_password.rs), which `--new-password
 * chars` always makes: a change there goes here too.
 */
export const MHFE_COMMAND_CHARS_NOTE = Object.freeze({
  name: "chars",
  text: "mhfe makes its own sixteen random characters, letters and digits without look-alike characters: it has no option for the length and characters chosen here. With only a–z, A–Z and 0–9 ticked and look-alikes avoided, this page uses the same characters.",
  shown: false,
});

/**
 * A password field of the MHFE panel, `#{id}`: its label with `help`, its Show button and the
 * input, which takes the EFF word hints. `doc` names the field's help section, and `searched` marks
 * it as a field that a search for missing words recovering candidates takes from its tab
 * (mhfe-search-markup.mjs).
 */
export function mhfePasswordField(id, label, help, { doc, searched = false } = {}) {
  return [
    `<div class="mhfe-password-field"${searchedBy(searched)}>`,
    `<div class="field-heading-row"><label for="${id}">${label}</label>${help}`,
    `<button id="toggle-${id}" class="secondary compact" type="button" aria-pressed="false">Show</button></div>`,
    `<input id="${id}" data-word-list="eff" type="password" autocomplete="off"${doc === undefined ? "" : ` data-doc="${doc}"`} />`,
    "</div>",
  ].join("");
}

/** The mark of a field that a search for missing words takes, or none. */
function searchedBy(searched) {
  return searched ? ' data-search-shows="slow"' : "";
}

/**
 * The password of a container to open, `#mhfe-{prefix}-password`, with its check word review,
 * `#mhfe-{prefix}-password-review`: the fields of ContainerPassword. `doc` and `searched` are the
 * field's (mhfePasswordField); the review is searched with it.
 */
export function mhfeContainerPassword(prefix, label, { doc, searched = false } = {}) {
  const id = `mhfe-${prefix}-password`;
  return [
    mhfePasswordField(id, label, CHECK_WORD_HELP, { doc, searched }),
    `<fieldset id="${id}-review" class="choice-group mhfe-password-review" hidden${searchedBy(searched)}>`,
    "<legend>Repair the password with its check word?</legend>",
    '<p class="field-note mhfe-review-explanation"></p>',
    '<div class="mhfe-review-answers concealed"></div>',
    `<button id="toggle-${id}-review" class="danger-outline compact" type="button" aria-pressed="false">Show words</button>`,
    "</fieldset>",
  ].join("");
}

/** The markup of new passwords in the MHFE tabs, by their markers in the page. */
export const MHFE_PASSWORD_MARKUP = Object.freeze({
  __MHFE_ENCRYPT_PASSWORD_KIND_HELP__: mhfePasswordKindHelp("deriver-mhfe-encrypt-password-kind"),
  __MHFE_REKEY_PASSWORD_KIND_HELP__: mhfePasswordKindHelp("deriver-mhfe-rekey-new"),
  __MHFE_ENCRYPT_PASSWORD_HELP__: mhfeNewPasswordHelp("encrypt", "deriver-mhfe-encrypt-password"),
  __MHFE_REKEY_PASSWORD_HELP__: mhfeNewPasswordHelp("rekey-new", "deriver-mhfe-encrypt-password", [
    "The new password replaces the old one in the new container.",
  ]),
  __MHFE_ENCRYPT_CHARACTERS__: mhfeCharacterOptions("mhfe-encrypt-chars"),
  __MHFE_REKEY_CHARACTERS__: mhfeCharacterOptions("mhfe-rekey-new-chars"),
  __MHFE_PASSWORD_CHARACTERS__: mhfeCharacterOptions("mhfe-password-chars"),
  /** @help deriver-mhfe-decrypt-password */
  __MHFE_DECRYPT_CONTAINER_PASSWORD__: mhfeContainerPassword("decrypt", "MHFE password", {
    doc: "deriver-mhfe-decrypt-password",
    searched: true,
  }),
  __MHFE_CHECK_CONTAINER_PASSWORD__: mhfeContainerPassword("check", "MHFE password", {
    searched: true,
  }),
  __MHFE_REKEY_CONTAINER_PASSWORD__: mhfeContainerPassword("rekey", "Old container password", {
    searched: true,
  }),
});
