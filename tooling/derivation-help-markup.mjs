// The help marks that the build writes into the Child seeds block, its child wallet and the
// Silent Payments panel. What a control means sits in its "?" (help-markup.mjs), never as a note
// under it; the page fills the paragraphs that carry an id.
import { optionHelp } from "./help-markup.mjs";

/** What makes a BIP85 child: the parent and the index. */
export const BIP85_INDEX_HELP = optionHelp(
  "deriver-bip85-index",
  "What the index changes",
  "Index",
  [
    "The parent phrase, its BIP39 passphrase and this index make the child: change any of them and you get another child. Write the index down with the application.",
  ],
);

/** What the WIF encoding of a BIP85 key changes. */
export const BIP85_WIF_ENCODING_HELP = optionHelp(
  "deriver-bip85-wif-encoding",
  "What the WIF encoding changes",
  "WIF encoding",
  [
    "The path and the 32-byte private key stay the same; this choice changes only the network prefix of the WIF string.",
  ],
);

/** The derived child secret and the workspace a BIP39 child opens. */
export const BIP85_SECRET_HELP = optionHelp(
  "deriver-bip85-output",
  "What to do with the child secret",
  "Derived secret",
  [
    "A new wallet secret: show it only when you need it. For a BIP39 child, Show derived wallet opens a separate workspace below and leaves your recovery phrase above as it is.",
  ],
);

/** The child wallet's own BIP39 passphrase, the second level after BIP85. */
export const BIP85_CHILD_PASSPHRASE_HELP = optionHelp(
  "deriver-bip85-child-passphrase",
  "What the child-wallet passphrase changes",
  "Child-wallet passphrase",
  [
    "Applied after BIP85 makes the child phrase: it leaves the child's words as they are, and changes the child seed and the addresses and keys below.",
  ],
);

/** What the selection exports of the child wallet's results cover. */
export const CHILD_EXPORT_HELP = optionHelp("deriver-export", "What the exports cover", "Exports", [
  "Exports use the selected child-wallet rows. Account export holds the receive and change descriptors of this child account. Exports of secrets stay off until the private keys are shown.",
]);

/**
 * A switch and its "?" on one row, hidden until the coin offers it; `content` is the class of the
 * workspace the row belongs to.
 */
function branchToggle(field, input, content, text, help) {
  return `<div id="${field}" class="field-heading-row span-three ${content}" hidden><label class="feature-tab-toggle" for="${input}"><input id="${input}" type="checkbox"><span>${text}</span></label>${help}</div>`;
}

/** The "?" of a change switch: the page writes the coin's change branch into `#{id}`. */
function changeHelp(id, text = "") {
  return optionHelp(
    "deriver-change-addresses",
    "Which branch the change addresses use",
    "Change addresses",
    [{ id, text }],
  );
}

/**
 * The change switch of the main workspace, `#include-change-addresses`, with its "?": the page
 * writes the coin's change branch into `#change-addresses-help` (view.ts).
 */
export const CHANGE_ADDRESSES_TOGGLE = branchToggle(
  "change-addresses-field",
  "include-change-addresses",
  "standard-derivation-content",
  "Also generate change addresses",
  changeHelp(
    "change-addresses-help",
    "Uses the standard internal branch <code>/1</code> and shows it in a separate result tab.",
  ),
);

/**
 * The change and CoinJoin switches of the child wallet, `#{prefix}change-field` and
 * `#{prefix}coinjoin-field`, each with its "?": the page writes the coin's change branch into
 * `#{prefix}change-help` and the CoinJoin paths into `#{prefix}coinjoin-help`
 * (bip85-child-wallet-feature.ts).
 */
export function childBranchToggles(prefix) {
  const toggle = (field, input, text, help) =>
    branchToggle(`${prefix}${field}`, `${prefix}${input}`, "nested-standard-content", text, help);
  const change = changeHelp(`${prefix}change-help`);
  const coinJoin = optionHelp(
    "deriver-coinjoin",
    "Which paths CoinJoin uses",
    "CoinJoin addresses",
    // The page writes the sentence with the paths, or why it cannot show them (inputs.ts).
    [{ id: `${prefix}coinjoin-help`, text: "" }],
  );
  return [
    toggle("change-field", "include-change", "Also generate change addresses", change),
    toggle("coinjoin-field", "include-coinjoin", "Show CoinJoin addresses", coinJoin),
  ].join("\n              ");
}

/**
 * The "?" of the Silent Payments receive labels of a workspace (`idPrefix`): the page writes the
 * most labels it takes into `#{idPrefix}silent-payment-label-limit`.
 */
export function silentPaymentLabelsHelp(idPrefix) {
  return optionHelp("deriver-sp-labels", "What receive labels are", "Receive labels", [
    `At most <span id="${idPrefix}silent-payment-label-limit"></span> label numbers from 1 upward, separated by commas, to tell payers apart (“1 → Alice”, “2 → webshop”). Leave it empty for the base address alone. Label <code>0</code> is kept for change and is shown apart below.`,
  ]);
}
