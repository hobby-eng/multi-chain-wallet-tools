import { MnemoCodeWalletTemplate } from "./mnemocode-wallet-template.mjs";
import { MnemoCodeHelpTemplate } from "./mnemocode-help-template.mjs";
import { applyHelpLinks } from "./help-links.mjs";
import { derivationTypeHelp } from "./derivation-type-help.mjs";
import { optionHelp } from "./help-markup.mjs";
import {
  MHFE_CHOICE_MARKUP,
  MHFE_CONTAINER_LENGTH_HELP,
  MHFE_REPAIR_WORDS_HELP,
  mhfeCoinCommandNote,
} from "./mhfe-choice-markup.mjs";
import {
  BITCOIN_MAINNET_WIF,
  BITCOIN_TESTNET_WIF,
  DASH_MAINNET_WIF,
  DASH_TESTNET_WIF,
} from "../packages/crypto-core/src/wif-version.ts";
import { BIP85_HEX_BYTES } from "../packages/crypto-core/src/bip85-values.ts";
import { BIP39_WORD_COUNTS } from "../packages/crypto-core/src/bip39-word-counts.ts";
import { MAX_BIP32_INDEX } from "../packages/crypto-core/src/bip32-limits.ts";
import { EmbeddedDerivation } from "../packages/coin-protocols/src/coins/embedded-derivation.ts";
import { orderCoins } from "../packages/coin-protocols/src/coins/coin-order.ts";
import { ACCOUNT_COIN_GROUP, ACCOUNT_COINS } from "./account-coins.mjs";
import { EVM_NETWORK_GROUP, EVM_NETWORKS } from "./evm-networks.mjs";
import { STABLECOIN_IDS, stablecoinLabel } from "./stablecoins.mjs";

/** The WIF version bytes of each coin and network, as the BIP85 WIF choice offers them. */
const WIF_VERSIONS = {
  bitcoin: { mainnet: BITCOIN_MAINNET_WIF, testnet: BITCOIN_TESTNET_WIF },
  dash: { mainnet: DASH_MAINNET_WIF, testnet: DASH_TESTNET_WIF },
};

function bip85WifOptions(profile) {
  const coins = profile.id === "dash-community" ? ["dash"] : ["bitcoin", "dash"];
  return coins
    .flatMap((coin) =>
      Object.entries(WIF_VERSIONS[coin]).map(([network, version]) => {
        const name = coin === "dash" ? "Dash" : "Bitcoin";
        const hex = version.toString(16).padStart(2, "0").toUpperCase();
        return `<option data-coin="${coin}" value="${version}">${name} ${network} · 0x${hex}</option>`;
      }),
    )
    .join("");
}
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { keepPsbtBlocks, psbtFeatureText } from "./psbt-inspector-page-text.mjs";
import { applyReleasePassport } from "./release-passports.mjs";

/**
 * ID prefix of every control in the derived (BIP85 child) wallet workspace. A deliberate copy of
 * CHILD_WALLET_ID_PREFIX in apps/key-derivation/src/ui/bip85-child-wallet-feature.ts: this template
 * runs in Node at build time and imports only package modules, never the page's own, whose module
 * graph needs the browser build's aliases. tooling/profile-template.test.mjs keeps both equal.
 */
export const CHILD_WALLET_ID_PREFIX = "bip85-wallet-";

/**
 * The child workspace's note on Cardano, shown while Cardano is its coin (data-coin-family-note,
 * bip85-child-wallet-feature.ts) and removed from builds without Cardano
 * (applyKeyDerivationFeatureTemplate): the child wallet derives from BIP39's seed of the child
 * phrase, so it offers Cardano's Ledger tab only.
 */
const CHILD_WALLET_CARDANO_NOTE = `<p id="${CHILD_WALLET_ID_PREFIX}cardano-note" class="field-note span-three nested-standard-content" data-coin-family-note="cardano" hidden>Cardano has only its Ledger tab here: this workspace derives from the child phrase's BIP39 seed. Yoroi, Lace, Daedalus (Shelley wallets) and Trezor read a child phrase with Icarus; their addresses appear under Icarus when the child phrase is entered as the recovery phrase above.</p>`;

/**
 * The coins of the Multi-Chain Activity Viewer's coin menu, each EVM network and account coin in its
 * table's group, and the stablecoins; a selective build removes the options of the coins it leaves
 * out.
 */
export const ACTIVITY_VIEWER_COINS = Object.freeze([
  { id: "bitcoin", label: "Bitcoin" },
  { id: "cardano", label: "Cardano" },
  ...EVM_NETWORKS.map(({ id, label }) => ({ id, label, group: EVM_NETWORK_GROUP })),
  { id: "dash", label: "Dash" },
  ...ACCOUNT_COINS.map(({ id, label }) => ({ id, label, group: ACCOUNT_COIN_GROUP })),
  // The stablecoins, each read on every network of it the build selects.
  ...STABLECOIN_IDS.map((id) => ({ id, label: stablecoinLabel(id) })),
]);

/**
 * The options of a coin menu in the order of the coin lists (coin-order.ts): each coin with a
 * `group` under that group's <optgroup>, and `selected` the default whatever its place.
 */
function coinMenuOptions(coins, selected) {
  let markup = "";
  let open;
  for (const { id, label, group } of orderCoins(
    coins,
    (coin) => coin.label,
    (coin) => coin.group,
  )) {
    if (group !== open) {
      if (open !== undefined) markup += "</optgroup>";
      if (group !== undefined) markup += `<optgroup label="${group}">`;
      open = group;
    }
    markup += `<option value="${id}"${id === selected ? " selected" : ""}>${label}</option>`;
  }
  return open === undefined ? markup : `${markup}</optgroup>`;
}

const SILENT_PAYMENT_HELP = optionHelp(
  "feature-silent-payments",
  "What Silent Payments are",
  "Silent Payments · BIP352",
  [
    "Adds a tab with this wallet's reusable sp1… address: each payer makes a new Taproot output from it, which outsiders cannot link to the address. Turn it on only if your wallet scans for BIP352 payments; this page does not.",
  ],
);

const BIP85_HELP = optionHelp("feature-bip85", "What child seeds are", "Child seeds · BIP85", [
  "Opens a section that derives independent child secrets from this phrase: phrases, WIF keys, xprvs or hex. The coin and derivation type below do not change them. A child does not reveal its parent, but the parent phrase and passphrase recreate every child, so back up the parent.",
]);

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
 * What each kind of MHFE tab runs at memory level 0 and where a higher one runs: Encode, the tabs
 * that open a container, and Change password. Each is a paragraph of its memory level's "?".
 * @help deriver-mhfe-memory-note
 */
const MHFE_MEMORY_NOTES = {
  encode: `Encrypt is off at a higher MEM, which is for the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
  open: `Its button is off at a higher MEM: such a container opens in the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
  rekey: `Change the password is off at a higher MEM, old or new, which is for the mhfe command-line program, ${MHFE_COMMAND_BELOW}.`,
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

/** The kind of a new container password, in Encode and Change password. */
function mhfePasswordKindHelp(anchor) {
  return optionHelp(
    anchor,
    "What the password kinds are",
    "Kinds of password",
    [
      "Type your own twice, or choose a kind and press Generate: MHFE makes it with the browser's cryptographic generator, and you type it back from your written copy. Five dice words give about 64.6 bits and are easy to type; a check word adds no strength but repairs one mistyped word; sixteen random characters give about 93.3 bits.",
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
      text: "Shown only once and not stored: write it down, apart from the container.",
      hidden: true,
    },
  ]);
}

/**
 * The PIM and the memory level of an MHFE tab side by side, each with its "?": the PIM list
 * `#mhfe-{prefix}-pim-choice` with its field for another value, `#mhfe-{prefix}-pim`, both filled
 * by PimField, and the list `#mhfe-{prefix}-memory-level`, filled by the page. `of`, such as " of
 * the new container", ends both labels; `note` ends the memory level's "?" (MHFE_MEMORY_NOTES).
 */
function mhfeWorkSettings(prefix, note, of = "") {
  const id = `mhfe-${prefix}`;
  return [
    '<div class="backup-options-grid two-options mhfe-choice-row">',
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
 * the command's section `readme` of MHFE's README.
 * @help deriver-mhfe-command
 */
function mhfeCommandBlock(
  prefix,
  { command, readme, asks, notes = [], fixed = [], kept, plainAsks = "them" },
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
    `<div id="${id}" class="mhfe-command" hidden>`,
    `<div class="field-heading-row"><p class="mhfe-command-title">The mhfe command with these settings</p>${help}</div>`,
    `<div class="mhfe-command-line"><code id="${id}-text"></code><button id="${id}-copy" class="secondary compact" type="button">Copy</button></div>`,
    `<p id="${id}-status" class="field-note" role="status" aria-live="polite"></p>`,
    "</div>",
  ].join("");
}

/** The memory levels, help marks and mhfe commands of the MHFE tabs, by their markers in the page. */
const MHFE_COMMAND_MARKUP = {
  ...MHFE_CHOICE_MARKUP,
  __MHFE_ENCRYPT_SETTINGS__: mhfeWorkSettings("encrypt", MHFE_MEMORY_NOTES.encode),
  __MHFE_DECRYPT_SETTINGS__: mhfeWorkSettings("decrypt", MHFE_MEMORY_NOTES.open),
  __MHFE_CHECK_SETTINGS__: mhfeWorkSettings("check", MHFE_MEMORY_NOTES.open),
  __MHFE_REKEY_SETTINGS__: mhfeWorkSettings(
    "rekey",
    MHFE_MEMORY_NOTES.rekey,
    " of the old container",
  ),
  __MHFE_REKEY_NEW_SETTINGS__: mhfeWorkSettings(
    "rekey-new",
    MHFE_MEMORY_NOTES.rekey,
    " of the new container",
  ),
  __MHFE_WALLETS_SETTINGS__: mhfeWorkSettings("wallets", MHFE_MEMORY_NOTES.open),
  __MHFE_CONTAINER_LENGTH_HELP__: MHFE_CONTAINER_LENGTH_HELP,
  __MHFE_REPAIR_WORDS_HELP__: MHFE_REPAIR_WORDS_HELP,
  __MHFE_ENCRYPT_PASSWORD_KIND_HELP__: mhfePasswordKindHelp("deriver-mhfe-encrypt-password-kind"),
  __MHFE_REKEY_PASSWORD_KIND_HELP__: mhfePasswordKindHelp("deriver-mhfe-rekey-new"),
  __MHFE_ENCRYPT_PASSWORD_HELP__: mhfeNewPasswordHelp("encrypt", "deriver-mhfe-encrypt-password"),
  __MHFE_REKEY_PASSWORD_HELP__: mhfeNewPasswordHelp("rekey-new", "deriver-mhfe-encrypt-password", [
    "The new password replaces the old one in the new container.",
  ]),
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
    ],
    kept: "its PIM and MEM",
  }),
  __MHFE_DECRYPT_COMMAND__: mhfeCommandBlock("decrypt", {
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
    command: "rekey",
    readme: "mhfe-rekey",
    asks: "mhfe asks for the container phrase, both passwords, the BIP39 passphrase and the address or fingerprint when it runs, so none of them reaches the shell history.",
    notes: [
      { name: "made", text: MHFE_COMMAND_MADE, shown: false },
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
    command: "decrypt",
    readme: "several-passwords-and-hidden-wallets",
    asks: "mhfe asks for the container phrase and the passwords when it runs, so none of them reaches the shell history; it also asks whether the main wallet has a BIP39 passphrase.",
    fixed: [
      "mhfe 0.8.0 opens hidden wallets with mhfe decrypt, so this is Decode's command: type a hidden wallet's password at its prompt, and choose Add another password for several. Unlike this tab, mhfe also shows a reading that passes a check, marked, and opens a same-length container too.",
    ],
    kept: "its PIM and MEM",
  }),
};

/**
 * Silent Payments tab, checkbox and panel. The original wallet uses an empty prefix; the derived child wallet
 * uses CHILD_WALLET_ID_PREFIX, so both workspaces share one markup and one runtime (silent-payment-feature.ts).
 * @help deriver-sp-network
 * @help deriver-sp-account
 * @help deriver-sp-labels
 * @help deriver-sp-results
 */
function silentPaymentMarkup(idPrefix) {
  return {
    tab: `<button type="button" id="${idPrefix}silent-payment-tab" class="protocol-tab primary-mode-tab" data-feature-tab="silent-payment" role="radio" aria-checked="false" aria-controls="${idPrefix}silent-payment-panel" tabindex="-1" hidden><span>Silent Payments</span><small>BIP352</small></button>`,
    toggle: `<div class="field-heading-row"><label class="feature-tab-toggle" for="${idPrefix}include-silent-payment">
        <input id="${idPrefix}include-silent-payment" type="checkbox" aria-controls="${idPrefix}silent-payment-tab">
        <span>Show Silent Payments · BIP352</span>
      </label>${SILENT_PAYMENT_HELP}</div>`,
    panel: `<section id="${idPrefix}silent-payment-panel" class="supplemental-derivation span-three" aria-labelledby="${idPrefix}silent-payment-title" hidden>
          <div class="supplemental-heading"><span class="step">SP</span><h3 id="${idPrefix}silent-payment-title">Bitcoin Silent Payments · BIP352</h3><span id="${idPrefix}silent-payment-secret-control-slot" class="result-secret-control-slot"></span></div>
          <p class="feature-intro">Optional BIP352 address you can give out once and reuse. Senders derive individual on-chain outputs from this reusable address. Discovering the unique outputs actually paid to this wallet requires scanning eligible transaction inputs and outputs; this offline file does not scan the blockchain.</p>
          <div class="form-grid">
          <div><label for="${idPrefix}silent-payment-network">Network</label><select id="${idPrefix}silent-payment-network"><option value="mainnet">Mainnet</option><option value="testnet">Testnet / Signet</option></select></div>
          <div><label for="${idPrefix}silent-payment-account">Account</label><input id="${idPrefix}silent-payment-account" type="number" min="0" value="0"></div>
          <div><label for="${idPrefix}silent-payment-labels">Receive labels <span class="optional">optional</span></label><input id="${idPrefix}silent-payment-labels" type="text" placeholder="e.g. 1, 2, 3" autocomplete="off"><p class="field-note">At most <span id="${idPrefix}silent-payment-label-limit"></span> comma-separated label entries from 1 upward, such as those you use to tell payers apart (“1 → Alice”, “2 → webshop”). Leave blank for just the base reusable address. Label <code>0</code> is reserved for change and is always shown separately below.</p></div>
          </div>
          <div class="actions"><button id="${idPrefix}derive-silent-payment" class="primary" type="button">Derive Silent Payment info</button></div>
          <div id="${idPrefix}silent-payment-error" class="error" role="alert" hidden></div>
          <div id="${idPrefix}silent-payment-result" class="silent-payment-result" hidden>
            <div class="key-card root-material-card silent-payment-addresses">
              <div class="root-card-kicker">REUSABLE ADDRESSES</div>
              <div class="row"><span class="row-label">Base address</span><code class="value" id="${idPrefix}silent-payment-address"></code></div>
              <div id="${idPrefix}silent-payment-labeled-list"></div>
            </div>
            <div class="silent-payment-reserved">
              <div class="reserved-label-heading">⚠ Reserved change label (m=0) · internal use only — do not publish</div>
              <p class="field-note">BIP352 reserves label <code>m=0</code> exclusively for this wallet's own change outputs. Do not hand this value to anyone as a receiving address.</p>
              <code class="value" id="${idPrefix}silent-payment-change-address"></code>
            </div>
            <div class="signer-context silent-payment-technical">
              <div><span>Scan key path</span><code id="${idPrefix}silent-payment-scan-path"></code></div>
              <div><span>Scan public key</span><code id="${idPrefix}silent-payment-scan-key"></code></div>
              <div><span>Spend key path</span><code id="${idPrefix}silent-payment-spend-path"></code></div>
              <div><span>Spend public key</span><code class="secret-value" id="${idPrefix}silent-payment-spend-key"></code></div>
            </div>
            <p class="field-note">The reusable addresses above (<code>sp1…</code>) are what you share to be paid. Scan/spend public keys are wallet components, not addresses: pasting either into a typical block explorer will not find this wallet's Silent Payment outputs or balance.</p>
            <p class="field-note">There is no fixed list of on-chain receive addresses to pre-generate. Each sender derives a unique Taproot output from a reusable address and their own transaction inputs; only a BIP352-aware scanner reading chain data can detect the resulting outputs and balance.</p>
          </div>
        </section>`,
  };
}

/**
 * The Child seeds block between steps 01 and 02: a row with its switch, and the block the switch
 * opens (bip85-feature.ts). Child seeds come from the phrase's master key, whatever the coin and the
 * derivation type of step 02, so the block stands apart from them.
 * @help deriver-bip85-application
 * @help deriver-bip85-index
 * @help deriver-bip85-words
 * @help deriver-bip85-wif-encoding
 * @help deriver-bip85-bytes
 */
function bip85Markup(profile, derivationHelp) {
  if (!profile.capabilities.bip85) return "";
  // The derived child wallet offers Silent Payments with the same markup under its own ID prefix.
  // Child seeds are deliberately not offered there: a child of a child would nest without end.
  const childSilentPayment = profile.capabilities.bitcoinSilentPayments
    ? silentPaymentMarkup(CHILD_WALLET_ID_PREFIX)
    : { tab: "", toggle: "", panel: "" };
  // One framed group: its head folds the Child seeds open with "+" and shut with "−", and the child
  // phrase and child wallet open inside the same frame, so they never read as the phrase's own.
  const bip85Toggle = `<section id="bip85-option" class="panel bip85-group" aria-labelledby="bip85-title"><div class="bip85-group-head"><label class="fold-toggle" for="include-bip85">
        <span class="fold-control"><input id="include-bip85" type="checkbox" aria-controls="bip85-panel"><span class="fold-mark" aria-hidden="true"></span></span>
        <span id="bip85-title" class="fold-title">Child seeds · BIP85</span>
      </label>${BIP85_HELP}<span class="fold-subtitle">New, separate wallets made from this phrase</span></div>`;
  const bip85Panel = `<div id="bip85-panel" class="bip85-group-body" hidden data-doc="deriver-bip85-fields">
        <p class="warning-callout">Child secrets are new, separate wallets derived from the parent seed phrase above as per BIP85. Addresses derived in this section do NOT belong to the parent seed phrase and are not those of step 03.</p>
        <p class="feature-intro">First level: the original mnemonic and its BIP39 passphrase above form the parent seed; BIP85 derives the child mnemonic or secret from it. Changing either parent field or the BIP85 index changes this result.</p>
        <div class="form-grid">
          <div><label for="bip85-application">Application</label><select id="bip85-application" data-doc="deriver-bip85-application"><option value="bip39">BIP39 mnemonic</option>${profile.id === "dash-community" ? '<option value="wif">WIF private key · Dash</option>' : '<option value="wif">WIF private key · Bitcoin / Dash</option>'}<option value="xprv">Root XPRV</option><option value="hex">Hex entropy</option></select></div>
          <div><label for="bip85-index">Index</label><input id="bip85-index" type="number" min="0" max="${MAX_BIP32_INDEX}" value="0" data-doc="deriver-bip85-index"></div>
          <div id="bip85-words-field"><label for="bip85-words">Mnemonic words</label><select id="bip85-words" data-doc="deriver-bip85-words">${BIP39_WORD_COUNTS.map((count) => `<option>${count}</option>`).join("")}</select></div>
          <div id="bip85-wif-field" hidden><label for="bip85-wif-encoding">WIF encoding</label><select id="bip85-wif-encoding" data-doc="deriver-bip85-wif-encoding">${bip85WifOptions(profile)}</select><p class="field-note">The BIP85 path and 32-byte private key stay the same; this choice changes only the network prefix of the WIF transport string.</p></div>
          <div id="bip85-bytes-field" hidden><label for="bip85-bytes">Entropy bytes</label><input id="bip85-bytes" type="number" min="${BIP85_HEX_BYTES.minimum}" max="${BIP85_HEX_BYTES.maximum}" value="${BIP85_HEX_BYTES.default}" data-doc="deriver-bip85-bytes"></div>
        </div>
        <div class="actions"><button id="derive-bip85" class="primary" type="button" data-doc="deriver-bip85-derive">Derive child secret</button></div>
        <div id="bip85-error" class="error" role="alert" hidden data-doc="deriver-bip85-error"></div>
        <div id="bip85-result" hidden data-doc="deriver-bip85-result">
          <div class="signer-context"><div><span>Application path</span><code id="bip85-path" data-doc="deriver-bip85-path"></code></div></div>
          <div class="field-heading bip85-secret-heading"><label for="bip85-output">Derived secret</label><div class="section-head-actions"><details id="bip85-recovery-source-menu" class="recovery-source-menu" hidden data-doc="deriver-bip85-recovery-source-menu"><summary>Use in Recover &amp; Back Up</summary><div class="recovery-source-menu-items" role="group" aria-label="Recover and back up destination"><button type="button" data-recovery-source="bip85" data-recovery-target="matcher">Wallet Matcher</button><button type="button" data-recovery-source="bip85" data-recovery-target="seedqr">SeedQR</button><button type="button" data-recovery-source="bip85" data-recovery-target="mhfe">MHFE</button><button type="button" data-recovery-source="bip85" data-recovery-target="slip39">SLIP-39 shares</button><button type="button" data-recovery-source="bip85" data-recovery-target="sskr">Shamir shares (SSKR)</button><button type="button" data-recovery-source="bip85" data-recovery-target="gordian-envelope">Seed Envelope</button><button type="button" data-recovery-source="bip85" data-recovery-target="codex32">Codex32</button><button type="button" data-recovery-source="bip85" data-recovery-target="mnemocode">MnemoCode</button></div></details><button id="toggle-bip85-secret" class="secondary compact" type="button" aria-pressed="false" data-doc="deriver-bip85-show-secret">Show secret</button></div></div>
          <textarea id="bip85-output" class="secret-value concealed" rows="3" readonly data-doc="deriver-bip85-output"></textarea>
          <p class="field-note">This result is a new wallet secret. Reveal it only when needed. For a BIP39 result, “Show derived wallet” creates a separate workspace below without replacing the original recovery phrase above.</p>
          <div class="actions"><button id="open-bip85-wallet" class="secondary" type="button" aria-expanded="false" hidden data-doc="deriver-bip85-open-wallet">Show derived wallet</button></div>
          <section id="bip85-wallet-workspace" class="nested-wallet-workspace" hidden>
            <div class="supplemental-heading"><span class="step">↳</span><h3>Child wallet</h3></div>
            <p class="warning-callout">These addresses belong to the child phrase above, not to your recovery phrase. Funds sent here are found only with the child phrase, or with the parent phrase and this BIP85 index.</p>
            <p class="feature-intro">Uses the child mnemonic above without replacing the original recovery phrase. All derivation stays in memory in this tab.</p>
            <div class="child-wallet-passphrase">
              <label for="bip85-child-passphrase">Child-wallet BIP39 passphrase <span class="optional">optional, <span class="nowrap">case-sensitive</span></span></label>
              <div class="secret-input-wrap"><input id="bip85-child-passphrase" type="password" autocomplete="off" placeholder="Leave blank unless this child wallet uses one" data-doc="deriver-bip85-child-passphrase"><button id="toggle-bip85-child-passphrase" class="secondary compact" type="button" aria-pressed="false">Show</button></div>
              <p class="field-note">Second level: applied after the BIP85 child mnemonic is created. It does not change those words; it changes the child seed, addresses, and keys derived below.</p>
            </div>
            <div class="form-grid">
              <div class="span-two"><label for="bip85-wallet-coin">Coin</label><select id="bip85-wallet-coin" data-doc="deriver-bip85-wallet-controls"></select></div>
              <div id="bip85-wallet-network-field" class="nested-standard-content"><label for="bip85-wallet-network">Network</label><select id="bip85-wallet-network"></select></div>
              <div id="bip85-wallet-token-network-field" class="nested-standard-content" hidden><label for="bip85-wallet-token-network">Network</label><select id="bip85-wallet-token-network" autocomplete="off"></select></div>
              <div id="bip85-wallet-token-fee-row" class="span-three nested-standard-content" hidden><p id="bip85-wallet-token-fee-note" class="field-note warning"></p></div>
              <div class="protocol-tabs-field span-three"><div class="field-heading-row"><label id="bip85-wallet-tabs-label">Derivation type</label>${derivationHelp}</div><div id="bip85-wallet-tabs" class="protocol-tabs primary-mode-tabs" role="radiogroup" aria-labelledby="bip85-wallet-tabs-label">${childSilentPayment.tab}</div></div>${CHILD_WALLET_CARDANO_NOTE}${childSilentPayment.toggle === "" ? "" : `<div class="feature-tab-options span-three">${childSilentPayment.toggle}</div>`}${childSilentPayment.panel}
              <div id="bip85-wallet-legacy-field" hidden><input id="bip85-wallet-legacy-toggle" type="checkbox" hidden></div>
              <div id="bip85-wallet-account-field" class="nested-standard-content"><label id="bip85-wallet-account-label" for="bip85-wallet-account">Account</label><input id="bip85-wallet-account" type="number" value="0" min="0" max="2147483647"></div>
              <div id="bip85-wallet-branch-field" class="nested-standard-content"><label id="bip85-wallet-branch-label" for="bip85-wallet-branch-input">Branch</label><input id="bip85-wallet-branch-input" type="number" value="0" min="0" max="2147483647"><select id="bip85-wallet-branch-select" hidden></select></div>
              <div class="nested-standard-content"><label id="bip85-wallet-start-label" for="bip85-wallet-start">Start index</label><input id="bip85-wallet-start" type="number" value="0" min="0" max="2147483647"></div>
              <div class="nested-standard-content"><label id="bip85-wallet-count-label" for="bip85-wallet-count">Number of results</label><input id="bip85-wallet-count" type="number" value="20" min="1" max="${EmbeddedDerivation.maximumRows}"></div>
              <div class="path-preview span-three nested-standard-content"><label>Standard derivation path · read-only</label><code id="bip85-wallet-path"></code></div>
              <div id="bip85-wallet-change-field" class="change-addresses-option span-three nested-standard-content" hidden><label for="bip85-wallet-include-change"><input id="bip85-wallet-include-change" type="checkbox"><span><strong>Also generate change addresses</strong><small id="bip85-wallet-change-help"></small></span></label></div>
              <div id="bip85-wallet-coinjoin-field" class="change-addresses-option span-three nested-standard-content" hidden><label for="bip85-wallet-include-coinjoin"><input id="bip85-wallet-include-coinjoin" type="checkbox"><span><strong>Show CoinJoin addresses</strong><small><code id="bip85-wallet-coinjoin-help"></code></small></span></label></div>
            </div>
            <div class="actions nested-standard-content"><button id="derive-bip85-wallet" class="primary" type="button">Derive child wallet addresses</button></div>
            <div id="bip85-wallet-error" class="error nested-standard-content" role="alert" hidden></div>
            <div id="bip85-wallet-status" class="status nested-standard-content" role="status" hidden></div>
            <section id="bip85-wallet-results" class="nested-standard-content" hidden data-doc="deriver-bip85-wallet-results">
              <div class="results-title nested-results-title">
                <span id="bip85-wallet-result-title">Child wallet results</span>
                <div class="result-controls">
                  <button class="danger-outline compact" id="bip85-wallet-toggle-secrets" type="button" aria-pressed="false">Show private keys</button>
                  <div class="mode-toggle" role="group" aria-label="Child wallet result detail mode" data-result-mode-switch><button id="bip85-wallet-basic" class="active" type="button" aria-pressed="true" data-result-mode="basic">Simple</button><button id="bip85-wallet-advanced" type="button" aria-pressed="false" data-result-mode="advanced">Advanced</button></div>
                </div>
              </div>
              <div id="bip85-wallet-branch-tabs" class="result-branch-tabs" hidden></div>
              <section class="panel bulk-panel nested-bulk-panel" aria-label="Child wallet selection and export">
                <div class="bulk-row bulk-toolbar-row">
                  <div class="bulk-format-control">
                    <div class="bulk-format-heading"><label for="bip85-wallet-export-format">Clipboard format</label><span class="selection-count"><span id="bip85-wallet-selected-count">0</span> selected</span></div>
                    <select id="bip85-wallet-export-format"><option value="structured">Human-readable structured text</option><option value="plain">Plain values</option><option value="tsv">TSV for spreadsheets</option></select>
                  </div>
                  <div class="mini-actions">
                    <div id="bip85-wallet-account-export" hidden><button class="secondary compact" id="bip85-wallet-open-account-export" type="button" aria-haspopup="dialog">Account export</button></div>
                    <button class="secondary compact" id="bip85-wallet-select-all" type="button">Select all</button>
                    <button class="secondary compact" id="bip85-wallet-select-none" type="button">Select none</button>
                    <button class="secondary compact" id="bip85-wallet-select-invert" type="button">Invert selection</button>
                  </div>
                </div>
                <div class="bulk-row export-row"><div class="bulk-actions">
                  <button class="secondary compact" data-bip85-bulk="addresses" type="button">Copy addresses</button>
                  <button class="secondary compact" data-bip85-bulk="publicKeys" type="button">Copy public keys</button>
                  <button class="secret-action compact" data-bip85-bulk="privateKeys" type="button">Copy private keys</button>
                  <button class="secret-action compact" data-bip85-bulk="selected" type="button">Copy selected</button>
                  <button class="secret-action compact" data-bip85-bulk="allDisplayed" type="button">Copy all displayed fields</button>
                  <button class="secondary compact" data-bip85-download="allDisplayed" type="button">Save selected</button>
                </div></div>
                <p class="field-note">Exports use selected child-wallet rows. Account export includes receive and change descriptors for this child account. Sensitive exports remain disabled until private keys are revealed.</p>
              </section>
              <dialog id="bip85-wallet-account-export-dialog" aria-labelledby="bip85-wallet-account-export-title">
                <div class="account-export-heading"><h3 id="bip85-wallet-account-export-title">Child wallet account export</h3><button class="secondary compact" id="bip85-wallet-close-account-export" type="button" aria-label="Close account export">Close</button></div>
                <p id="bip85-wallet-account-export-description"></p>
                <label for="bip85-wallet-account-export-format">Export format</label>
                <select id="bip85-wallet-account-export-format"><option value="core">Core wallet console command</option><option value="raw">Raw descriptors · Scanner / other wallets</option></select>
                <h4>Public descriptors</h4><p>Watch-only account data; cannot spend funds.</p>
                <div class="watch-only-actions"><button class="secondary" data-bip85-descriptor="publicCopy" type="button">Copy public descriptors</button><button class="secondary" data-bip85-descriptor="publicDownload" type="button">Save public descriptors</button></div>
                <h4>Private descriptors</h4><p>Unencrypted keys allow spending. Show private keys before export.</p>
                <div class="watch-only-actions"><button class="secondary" data-bip85-descriptor="privateCopy" type="button">Copy private descriptors</button><button class="secondary" data-bip85-descriptor="privateDownload" type="button">Save private descriptors</button></div>
              </dialog>
              <div id="bip85-wallet-summary"></div>
              <div id="bip85-wallet-notices"></div>
              <div id="bip85-wallet-list"></div>
            </section>
          </section>
        </div>
      </div></section>`;
  return `${bip85Toggle}\n        ${bip85Panel}`;
}

/**
 * The Inspector's custom Miniscript fields in its template. They go with the custom-miniscript
 * option of secondaryToolMarkup: both are Bitcoin-only (R64 M-1).
 */
const PSBT_CUSTOM_MINISCRIPT_FIELDS = {
  start: "<!--__PSBT_CUSTOM_MINISCRIPT_FIELDS_START__-->",
  end: "<!--__PSBT_CUSTOM_MINISCRIPT_FIELDS_END__-->",
  block:
    /[ \t]*<!--__PSBT_CUSTOM_MINISCRIPT_FIELDS_START__-->[\s\S]*?<!--__PSBT_CUSTOM_MINISCRIPT_FIELDS_END__-->\n?/u,
};

/** The coins a build includes: the selected ones, else all of its edition. */
function selectedCoins(profile, selection) {
  return new Set(
    selection?.coins ??
      // Every coin any tool has; each tool's copy names only its own.
      (profile.id === "dash-community"
        ? ["dash"]
        : Object.values(TOOL_MANIFESTS).flatMap(({ coins }) => coins)),
  );
}

function secondaryToolMarkup(profile, bitcoinPsbt, dashPsbt) {
  const psbtBuilderWrapperOptions = !bitcoinPsbt
    ? '<option value="p2sh">Legacy P2SH</option>'
    : '<option value="p2wsh">Native P2WSH</option><option value="p2sh">Legacy P2SH</option><option value="p2tr">Taproot P2TR · Tapscript policy</option><option value="p2tr-musig2">Taproot P2TR · MuSig2 key path</option>';
  const psbtWrapperHelp = optionHelp(
    "inspector-output-wrapper",
    "What the output wrapper does",
    "Output wrapper",
    [
      !bitcoinPsbt
        ? "Dash policies use Legacy P2SH: the address commits to the script's HASH160, and the script may be at most 520 bytes, about 15 keys in plain multisig."
        : "How the policy's script becomes an address: Native P2WSH is the usual choice for multisig, Legacy P2SH limits the script to 520 bytes, and the two Taproot forms hide the policy in a script leaf or replace it by one MuSig2 key that all must sign.",
    ],
  );
  const psbtRangedKeysHelp = optionHelp(
    "inspector-ranged-keys",
    "What a ranged descriptor key is",
    "Ranged keys",
    [
      "A key written with <code>&lt;0;1&gt;</code> and <code>*</code> stands for many keys; these fields pick the branch and index of the address shown. A P2SH address is exported for this one address only, so keep the ranged keys to make the others.",
    ],
  );
  const psbtScriptRoleHelp = optionHelp(
    "inspector-script-role",
    "What the two kinds of script are",
    "What the script is",
    [
      !bitcoinPsbt
        ? "A redeem script is what a spender reveals, such as a multisig script; the page also shows its P2SH address. A scriptPubKey is an output's own locking script, as a block explorer shows it."
        : "A redeem or witness script is what a spender reveals, such as a multisig script; the page also shows its P2SH and P2WSH addresses. A scriptPubKey is an output's own locking script, as a block explorer shows it.",
    ],
  );
  const psbtWalletWrapperOptions = !bitcoinPsbt
    ? '<option value="p2sh">Legacy P2SH</option>'
    : '<option value="p2sh">Legacy P2SH</option><option value="p2wsh">Bitcoin Native P2WSH</option>';
  const activityRuntimeDescription =
    profile.id === "dash-community"
      ? "Dash Core, Platform, Identity and Orchard reads · Orchard processing local · Blob Worker check pending"
      : "Selected-coin public reads · local sensitive-key processing where required · Blob Worker check pending";
  const psbtCustomMiniscriptOption = !bitcoinPsbt
    ? ""
    : '<option value="custom-miniscript">Custom Bitcoin Miniscript · P2WSH or Tapscript</option>';
  const psbtVerifyAddressPlaceholder = `${[bitcoinPsbt && "Bitcoin", dashPsbt && "Dash"].filter(Boolean).join(" or ")} address`;
  const psbtVerifySignaturePlaceholder = !bitcoinPsbt
    ? "Base64 Dash Core compact signature"
    : "Base64 signature, prefixed with smp, ful, or pof when applicable";
  const psbtMessageVerifyScope = !bitcoinPsbt
    ? "<strong>Dash:</strong> Dash Core compact P2PKH signatures are checked with the Dash signed-message domain."
    : `<strong>Bitcoin:</strong> BIP-322 legacy, simple, full, and proof-of-funds formats are checked by the pinned btcutil verifier; unprefixed simple signatures are accepted too.${dashPsbt ? " <strong>Dash:</strong> Dash Core compact P2PKH signatures are checked with the Dash signed-message domain." : ""}`;
  // The chains the Inspector inspects, after its name in the top bar; the Dash Community Edition's
  // brand names its one chain already.
  const psbtChains = [bitcoinPsbt && "Bitcoin", dashPsbt && "Dash"].filter(Boolean);
  const psbtChainScope =
    profile.id === "dash-community" || psbtChains.length === 0
      ? ""
      : ` · ${psbtChains.join(" &amp; ")}`;
  return {
    psbtBuilderWrapperOptions,
    psbtWrapperHelp,
    psbtRangedKeysHelp,
    psbtScriptRoleHelp,
    psbtWalletWrapperOptions,
    activityRuntimeDescription,
    psbtCustomMiniscriptOption,
    psbtVerifyAddressPlaceholder,
    psbtVerifySignaturePlaceholder,
    psbtMessageVerifyScope,
    psbtChainScope,
  };
}

/** Expands edition-specific markup without changing the source template. */
/**
 * What a page that embeds btcutil-js says of it and of the Go code its WebAssembly compiles, in the
 * PSBT Inspector's and the Deriver's passports; THIRD_PARTY_NOTICES.md holds the versions and texts.
 */
const BTCUTIL_NOTICE =
  "btcutil-js — MIT. Its WebAssembly is compiled Go code: the Go standard library, golang.org/x/crypto and golang.org/x/sys — BSD-3-Clause; btcd, btclog and dcrd — ISC; siphash and bstream — MIT. THIRD_PARTY_NOTICES.md gives their versions and licence texts.";

/**
 * The passport's credit of the Dash mark that the Dash Community Edition's pages show, recoloured
 * by its theme (packages/shared-ui/styles/dash-community.css): CC BY 4.0 asks for the licence's URI
 * and a note of the change (R68 build-text L-1). The Scanner and the Viewer say it in their
 * attribution paragraph, `__DASH_MARK_CREDIT__`, true in either edition; the Deriver and the
 * Inspector on a line of its own, `__DASH_MARK_ATTRIBUTION__`, which goes with it from the pages
 * without the mark (R67 L-1).
 */
// The licence is named without a scheme, as the page names its sources: the offline pages may hold
// no http(s) URL outside their reviewed links, which the artifact verifiers refuse (R69 build-text H-1).
export const DASH_MARK_CREDIT =
  "The Dash mark is © Dash (dash.org), an official brand asset, shown recoloured in the Dash Community Edition and used under CC BY 4.0 (creativecommons.org/licenses/by/4.0).";
const DASH_MARK_ATTRIBUTION = `<p class="field-note"><strong>Dash mark:</strong> This independent tool is not an official Dash product and no endorsement is implied. ${DASH_MARK_CREDIT} Source: dash.org/brand-guidelines.</p>`;

/**
 * The line under each tool's passport grid that opens its folded licences.
 * @help deriver-passport-notes
 */
const PASSPORT_NOTES_SUMMARY = "MIT licence · third-party licences";

export class ProfileTemplate {
  static render(template, profile, tool, selection) {
    template = new MnemoCodeWalletTemplate().expand(template);
    template = new MnemoCodeHelpTemplate().expand(template);
    const coins = selectedCoins(profile, selection);
    // The Inspector's Bitcoin-only controls and text need Bitcoin in the edition and in the build:
    // a Multi-Chain `--coins dash` build has the edition's capability but not the coin (R64 M-1).
    const bitcoinPsbt = profile.capabilities.advancedPsbt && coins.has("bitcoin");
    // Its Dash text needs Dash in the build: a `--coins bitcoin` build names no Dash (R65 L-1).
    const dashPsbt = coins.has("dash");
    // Only the Dash Community Edition shows the Dash mark, and its passport credits it.
    const dashMark = profile.id === "dash-community";
    const dashBrandMark = dashMark
      ? '<span class="dash-header-brand"><span class="dash-header-mark" aria-hidden="true"><svg viewBox="0 0 943 943"><circle cx="471.5" cy="471.5" r="471"/><path d="M572.3 207.7H335.6L316 317.3l213.6.3c105.2 0 136.3 38.2 135.4 101.5-.5 32.5-14.5 87.4-20.6 105.2-16.2 47.4-49.5 101.6-174.3 101.4l-207.6-.1-19.7 109.7h236.1c83.3 0 118.7-9.7 156.2-27 83.2-38.4 132.7-120.5 152.5-227.6 29.5-159.5-7.3-273-215.3-273"/><path d="M233.5 416.5c-62 0-70.9 40.4-76.7 64.8-7.7 32-10.2 44.9-10.2 44.9h242.3c62 0 70.9-40.4 76.7-64.8 7.7-32 10.2-44.9 10.2-44.9Z"/></svg></span><span>Dash Community Edition</span></span>'
      : '<span class="profile-header-brand">Multi-Chain Wallet Tools</span>';
    const profileBrandMark = dashMark
      ? '<span class="profile-brand-mark" aria-hidden="true"><svg viewBox="0 0 943 943"><circle fill="#008de4" cx="471.5" cy="471.5" r="471"/><path fill="#fff" d="M572.3 207.7H335.6L316 317.3l213.6.3c105.2 0 136.3 38.2 135.4 101.5-.5 32.5-14.5 87.4-20.6 105.2-16.2 47.4-49.5 101.6-174.3 101.4l-207.6-.1-19.7 109.7h236.1c83.3 0 118.7-9.7 156.2-27 83.2-38.4 132.7-120.5 152.5-227.6 29.5-159.5-7.3-273-215.3-273"/><path fill="#fff" d="M233.5 416.5c-62 0-70.9 40.4-76.7 64.8-7.7 32-10.2 44.9-10.2 44.9h242.3c62 0 70.9-40.4 76.7-64.8 7.7-32 10.2-44.9 10.2-44.9Z"/></svg></span>'
      : "";
    const recoveryCoinField =
      profile.id === "dash-community"
        ? ""
        : '<div><label for="recovery-coin">Coin</label><select id="recovery-coin" data-doc="scanner-coin"></select></div>';
    // The Scanner's descriptors are Bitcoin's and Dash's, its Orchard viewing keys Dash's (R66 L-4).
    const publicKeyKinds = ["a public key", "account xpub"];
    if (coins.has("bitcoin") || coins.has("dash")) publicKeyKinds.push("descriptor");
    if (coins.has("dash")) publicKeyKinds.push("Dash Orchard viewing key");
    const recoveryPublicKeyPlaceholder =
      profile.id === "dash-community"
        ? "Paste a public key, account xpub, or Dash Orchard viewing key. One key per line."
        : `Paste ${new Intl.ListFormat("en", { type: "disjunction" }).format(publicKeyKinds)}. One key per line.`;
    const recoveryPublicKeyScope =
      profile.id === "dash-community"
        ? "<strong>Limited search scope.</strong> Public keys only cover their own account, branch or reachable address formats; other hardened accounts are excluded. For the broadest search across supported Dash wallet schemes, use your seed phrase and original BIP39 passphrase, if any."
        : "<strong>Limited search scope.</strong> Public keys only cover their own account, branch or reachable address formats; other hardened accounts are excluded. For the broadest search across supported wallet schemes, use your seed phrase and original BIP39 passphrase, if any. Trying different formats for one xpub does not search the separate Legacy, SegWit and Taproot accounts.";
    // The EVM networks come from the EVM network table (tooling/evm-networks.mjs), the account
    // coins from the account coin table (tooling/account-coins.mjs).
    const activityCoinControl =
      profile.id === "dash-community"
        ? ""
        : `<div class="viewer-coin-field"><label for="viewer-coin">Coin</label><select id="viewer-coin" data-doc="viewer-coin">${coinMenuOptions(ACTIVITY_VIEWER_COINS, "bitcoin")}</select><p class="field-note">Choose the coin before entering a public lookup.</p></div>`;
    const psbtChainOptions =
      profile.id === "dash-community"
        ? '<option value="dash">Dash Core</option>'
        : '<option value="bitcoin">Bitcoin</option><option value="dash">Dash Core</option>';
    // Signet and Regtest are Bitcoin's.
    const psbtNetworkOptions = !bitcoinPsbt
      ? '<option value="mainnet">Mainnet</option><option value="testnet">Testnet</option>'
      : '<option value="mainnet">Mainnet</option><option value="testnet">Testnet / Signet</option><option value="regtest">Regtest</option>';
    const silentPayment = profile.capabilities.bitcoinSilentPayments
      ? silentPaymentMarkup("")
      : { tab: "", toggle: "", panel: "" };
    const silentPaymentTab = silentPayment.tab;
    const silentPaymentToggle = silentPayment.toggle;
    const silentPaymentPanel = silentPayment.panel;
    const derivationHelp = derivationTypeHelp(coins);
    const bip85Block = bip85Markup(profile, derivationHelp);
    const secondaryMarkup = secondaryToolMarkup(profile, bitcoinPsbt, dashPsbt);
    const psbtText = psbtFeatureText(selection, bitcoinPsbt, dashPsbt);
    const replacements = {
      __DOCUMENT_TITLE__: tool.documentTitle,
      __EDITION_NAME__: profile.editionName,
      __BUILD_PROFILE__: profile.id,
      __BRAND_NAME__: profile.brandName,
      __TOOL_NAME__: tool.name,
      __DASH_HEADER_BRAND__: dashBrandMark,
      __PROFILE_BRAND_MARK__: profileBrandMark,
      __RECOVERY_COIN_FIELD__: recoveryCoinField,
      __RECOVERY_PUBLIC_KEY_PLACEHOLDER__: recoveryPublicKeyPlaceholder,
      __RECOVERY_PUBLIC_KEY_SCOPE__: recoveryPublicKeyScope,
      __ACTIVITY_COIN_CONTROL__: activityCoinControl,
      __ACTIVITY_RUNTIME_DESCRIPTION__: secondaryMarkup.activityRuntimeDescription,
      __PSBT_CHAIN_OPTIONS__: psbtChainOptions,
      __PSBT_NETWORK_OPTIONS__: psbtNetworkOptions,
      __SILENT_PAYMENT_TAB__: silentPaymentTab,
      __SILENT_PAYMENT_TOGGLE__: silentPaymentToggle,
      __SILENT_PAYMENT_PANEL__: silentPaymentPanel,
      ...MHFE_COMMAND_MARKUP,
      __DERIVATION_TYPE_HELP__: derivationHelp,
      __BTCUTIL_NOTICE__: BTCUTIL_NOTICE,
      __DASH_MARK_CREDIT__: DASH_MARK_CREDIT,
      __PASSPORT_NOTES_SUMMARY__: PASSPORT_NOTES_SUMMARY,
      __BIP85_BLOCK__: bip85Block,
      __PSBT_BUILDER_WRAPPER_OPTIONS__: secondaryMarkup.psbtBuilderWrapperOptions,
      __PSBT_WRAPPER_HELP__: secondaryMarkup.psbtWrapperHelp,
      __PSBT_RANGED_KEYS_HELP__: secondaryMarkup.psbtRangedKeysHelp,
      __PSBT_SCRIPT_ROLE_HELP__: secondaryMarkup.psbtScriptRoleHelp,
      __PSBT_WALLET_WRAPPER_OPTIONS__: secondaryMarkup.psbtWalletWrapperOptions,
      ...psbtText.markers,
      __PSBT_CUSTOM_MINISCRIPT_OPTION__: secondaryMarkup.psbtCustomMiniscriptOption,
      __PSBT_VERIFY_ADDRESS_PLACEHOLDER__: secondaryMarkup.psbtVerifyAddressPlaceholder,
      __PSBT_VERIFY_SIGNATURE_PLACEHOLDER__: secondaryMarkup.psbtVerifySignaturePlaceholder,
      __PSBT_MESSAGE_VERIFY_SCOPE__: secondaryMarkup.psbtMessageVerifyScope,
      __PSBT_CHAIN_SCOPE__: secondaryMarkup.psbtChainScope,
    };
    let rendered = bitcoinPsbt
      ? template
          .replace(PSBT_CUSTOM_MINISCRIPT_FIELDS.start, "")
          .replace(PSBT_CUSTOM_MINISCRIPT_FIELDS.end, "")
      : template.replace(PSBT_CUSTOM_MINISCRIPT_FIELDS.block, "");
    rendered = keepPsbtBlocks(rendered, "DASH", dashPsbt);
    rendered = keepPsbtBlocks(rendered, "WITHOUT_DASH", !dashPsbt);
    rendered = psbtText.keep(rendered);
    // The Inspector's passport names the libraries of its selection, or of every feature of the
    // edition's coins in a render without one (R66 M-1). No other template has its parts.
    const passportSelection = selection ?? {
      has: () => true,
      hasCoin: (coin) => coins.has(coin),
    };
    rendered = applyReleasePassport(rendered, "psbt-inspector", passportSelection);
    // The Dash mark's credit takes its own line, which a page without the mark drops (R67 L-1).
    rendered = rendered.replace(
      /^([ \t]*)__DASH_MARK_ATTRIBUTION__\n/gmu,
      dashMark ? `$1${DASH_MARK_ATTRIBUTION}\n` : "",
    );
    for (const [marker, value] of Object.entries(replacements)) {
      if (value !== undefined) rendered = rendered.replaceAll(marker, value);
    }
    // Every help mark's "More" link to docs/HELP.md, and the MHFE help's links to MHFE's README,
    // those of the markup above included.
    rendered = applyHelpLinks(rendered, `${tool?.documentTitle ?? "Page"} template`);
    const remaining = rendered.match(
      /__(?:DOCUMENT_TITLE|EDITION_NAME|BUILD_PROFILE|BRAND_NAME|TOOL_NAME|KEY_DERIVATION_[A-Z_]+|DISCOVERY_[A-Z_]+|DASH_HEADER_BRAND|DASH_MARK_ATTRIBUTION|DASH_MARK_CREDIT|PASSPORT_NOTES_SUMMARY|PROFILE_BRAND_MARK|RECOVERY_COIN_FIELD|RECOVERY_PUBLIC_KEY_PLACEHOLDER|RECOVERY_PUBLIC_KEY_SCOPE|ACTIVITY_[A-Z_]+|PSBT_[A-Z_]+|MHFE_[A-Z_]+|BTCUTIL_NOTICE)__/gu,
    );
    if (remaining !== null)
      throw new Error(`Unexpanded build-profile marker: ${remaining.join(", ")}`);
    return rendered;
  }
}

/** Compatibility entry for the existing tool builders. */
export const applyProfileTemplate = ProfileTemplate.render.bind(ProfileTemplate);
