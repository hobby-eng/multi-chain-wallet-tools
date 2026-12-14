// The blocks of a container phrase whose words are marked ?, which the build writes into the MHFE
// tabs that read a container (Decode, Check, Change password, Hidden wallets), and the search for
// those words without the repair words, which the Repair tab hosts on its own. One markup for every
// tab, one column each, in the form grid's rhythm (.operation-block); the page fills, shows and
// hides the parts (recovery-mhfe-marked-container.ts, recovery-mhfe-missing-words.ts and
// recovery-mhfe-search-reference.ts).
//
// While a search is open its tab shows only what the chosen search needs: the block carries
// `data-search-block`, and the fields of a tab that a search recovering candidates takes carry
// `data-search-shows="slow"`, which the search moves into its work slot, above Search, while such a
// search is chosen (see main.css, "a search for missing words", and MissingWordsSearch).
import { optionHelp } from "./help-markup.mjs";
import { mhfeMissingChoices, mhfeMissingCoinAndGap } from "./mhfe-choice-markup.mjs";
import { PATH_HELP, repairCardHelp } from "./mhfe-field-help.mjs";
import { mhfeContainerPassword, mhfePasswordField } from "./mhfe-password-markup.mjs";

/**
 * The attributes that name the help sections of the block of a marked container and of its search,
 * in the one tab that carries them; written out whole, as help-document.mjs reads tags.
 */
const MARKED_DOC = ' data-doc="deriver-mhfe-marked-container"';
const MISSING_DOC = ' data-doc="deriver-mhfe-missing-words"';
/** The help anchor of the search's own "?". */
const MISSING_HELP = "deriver-mhfe-missing-words";

/**
 * The field of the wallet a search compares with: its label, which the page words for an address
 * or a fingerprint, the field, and for an address its coin, the scan gap and an exact path, with
 * the scope of the search that the page states before any work.
 */
function referenceField(prefix) {
  return [
    `<div id="${prefix}-reference-field" class="operation-block" hidden>`,
    `<div class="field-heading-row"><label id="${prefix}-reference-label" for="${prefix}-reference">Address</label></div>`,
    `<input id="${prefix}-reference" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" />`,
    mhfeMissingCoinAndGap(prefix),
    `<div id="${prefix}-path-field" hidden>`,
    '<div class="field-heading-row">',
    `<label class="checkbox-row" for="${prefix}-use-path"><input id="${prefix}-use-path" type="checkbox" autocomplete="off" /><span id="${prefix}-path-label"></span></label>`,
    PATH_HELP,
    "</div>",
    `<input id="${prefix}-path" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Derivation path" hidden />`,
    "</div>",
    `<p id="${prefix}-search" class="field-note" role="status" aria-live="polite"></p>`,
    "</div>",
  ].join("");
}

/**
 * The search for the words of a container phrase marked ?, `#mhfe-{tab}-missing`: what the person
 * knows, the wallet's address or fingerprint, the BIP39 passphrase, the work slot
 * `#mhfe-{tab}-missing-work` of a search that recovers candidates, holding `work` and the fields
 * the tab lends it, the time of a long search, and Search with its Cancel. `doc` names its help section;
 * `alone` marks a block that sits in its tab's form by itself, not in a marked container's block,
 * as the block of the search (`data-search-block`).
 */
export function mhfeMissingBlock(tab, { doc = false, work = "", alone = false } = {}) {
  const prefix = `mhfe-${tab}-missing`;
  const block = alone ? " data-search-block" : "";
  return [
    `<div id="${prefix}" class="operation-block" hidden${block}${doc ? MISSING_DOC : ""}>`,
    `<p id="${prefix}-candidates" class="field-note"></p>`,
    `<p id="${prefix}-limits" class="field-note" hidden></p>`,
    mhfeMissingChoices(prefix),
    referenceField(prefix),
    `<div id="${prefix}-passphrase-field" class="mhfe-password-field" hidden>`,
    `<div class="field-heading-row"><label id="${prefix}-passphrase-label" for="${prefix}-passphrase">BIP39 passphrase of the container phrase</label>`,
    `<button id="toggle-${prefix}-passphrase" class="secondary compact" type="button" aria-pressed="false">Show</button></div>`,
    `<input id="${prefix}-passphrase" type="password" autocomplete="off" />`,
    "</div>",
    `<div id="${prefix}-work" class="operation-block" hidden>${work}</div>`,
    `<p id="${prefix}-time" class="warning-callout" hidden></p>`,
    '<div class="actions">',
    `<button id="${prefix}-run" class="primary" type="button" data-heavy-job>Search</button>`,
    `<button id="${prefix}-stop" class="secondary" type="button" hidden>Cancel</button>`,
    `<button id="${prefix}-not-now" class="secondary" type="button" hidden>Not now</button>`,
    "</div>",
    "</div>",
  ].join("");
}

/**
 * The fields of a search that recovers candidates in a tab that has none of its own to lend, for
 * its work slot: the container's password with its check word review, `#mhfe-{tab}-password`,
 * then `settings`, the PIM and the memory level with their mhfe command. The Repair tab's.
 */
export function mhfeSearchWork(tab, settings) {
  return mhfeContainerPassword(tab, "MHFE password") + settings;
}

/**
 * Hidden wallets' own password for a search with the owner's wallet: the session's passwords come
 * only once it is open. Its PIM and memory level are the tab's, which it lends.
 */
const WALLETS_SEARCH_PASSWORD = mhfePasswordField(
  "mhfe-wallets-missing-password",
  "MHFE password of the wallet you look for",
  optionHelp(MISSING_HELP, "What the search recovers", "The password of the wallet", [
    "A search with your wallet recovers every candidate with this password.",
  ]),
);

/**
 * The block of a container phrase as a tab reads it, `#mhfe-{tab}-marked`: what was read, the
 * choice for words that are not a container, the repair words with their search
 * (mhfeMissingBlock), and the block's status line and result.
 */
function mhfeMarkedBlock(tab, { doc = false, work = "" } = {}) {
  const prefix = `mhfe-${tab}-marked`;
  return [
    `<div id="${prefix}" class="mhfe-marked operation-block" hidden data-search-block${doc ? MARKED_DOC : ""}>`,
    `<p id="${prefix}-reading" class="warning-callout"></p>`,
    `<div id="${prefix}-again-choice" class="actions" hidden>`,
    `<button id="${prefix}-again" class="secondary" type="button">Type it again</button>`,
    `<button id="${prefix}-repair-it" class="secondary" type="button">Repair it with its repair words</button>`,
    "</div>",
    `<div id="${prefix}-card-field" class="operation-block" hidden>`,
    `<div class="field-heading-row"><label for="${prefix}-card">Repair words</label>${repairCardHelp(tab)}`,
    `<button id="toggle-${prefix}-card" class="danger-outline compact" type="button" aria-pressed="false">Show</button></div>`,
    `<textarea id="${prefix}-card" data-word-list="bip39" class="concealed" rows="2" autocomplete="off" autocapitalize="none" placeholder="The card as written, MHFE-REPAIR-1 1/4 … or the words alone, ? where needed"></textarea>`,
    '<div class="actions">',
    `<button id="${prefix}-repair" class="primary" type="button">Use the words above</button>`,
    `<button id="${prefix}-no-card" class="secondary" type="button">No repair words</button>`,
    "</div>",
    "</div>",
    mhfeMissingBlock(tab, { doc, work }),
    `<p id="${prefix}-status" class="status" role="status" aria-live="polite"></p>`,
    `<div id="${prefix}-result" class="share-results" aria-live="polite"></div>`,
    "</div>",
  ].join("");
}

/** The block of a marked container in every tab that reads one, by its marker in the page. */
export const MHFE_MARKED_MARKUP = Object.freeze({
  __MHFE_DECRYPT_MARKED__: mhfeMarkedBlock("decrypt", { doc: true }),
  __MHFE_CHECK_MARKED__: mhfeMarkedBlock("check"),
  __MHFE_REKEY_MARKED__: mhfeMarkedBlock("rekey"),
  __MHFE_WALLETS_MARKED__: mhfeMarkedBlock("wallets", { work: WALLETS_SEARCH_PASSWORD }),
});
