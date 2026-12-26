import { readFileSync } from "node:fs";
import { admitBuildArguments, TOOL_BUILD_OPTIONS } from "./build-arguments.mjs";
import { defaultCustomArtifact } from "./custom-artifact-name.mjs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MNEMOCODE_WASM_DIRECTORY } from "./sync-mnemocode-wasm.mjs";
import { elementById, removeElementById } from "./html-elements.mjs";
import { applyDeriverPassportCells } from "./deriver-passport-cells.mjs";
import { applyReleasePassport } from "./release-passports.mjs";
import { STABLECOIN_IDS } from "./stablecoins.mjs";
import { ToolBuildPolicy } from "./tool-build-policy.mjs";
import { commaOptionValues, requestedArtifact } from "./tool-feature-options.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { SHARE_QR_TAB_FEATURES } from "./share-qr-form-template.mjs";

/** `rendered` without the share tabs' decoy QR forms, which need MnemoCode's hidden QR. */
function withoutShareQrForms(rendered, features) {
  if (features.has("mnemocode")) return rendered;
  for (const [feature, tab] of SHARE_QR_TAB_FEATURES)
    if (features.has(feature))
      for (const id of [`${tab}-qr-form`, `${tab}-decoy`])
        rendered = removeBalancedElement(rendered, id);
  return rendered;
}

export const KEY_DERIVATION_COINS = TOOL_MANIFESTS["key-derivation"].coins;
export const KEY_DERIVATION_FEATURES = TOOL_MANIFESTS["key-derivation"].features;

const RECOVERY_FEATURES = Object.freeze([
  "wallet-matcher",
  "multisig",
  "seedqr",
  "mnemocode",
  "mhfe",
  "slip39",
  "codex32",
  "sskr",
  "gordian-envelope",
]);

const PROJECT_ROOT = fileURLToPath(new URL("..", import.meta.url));
const MNEMOCODE_VERSION_MARKER = "__MNEMOCODE_VERSION__";
/** The manifest of the multi-chain Deriver's MnemoCode file; every profile has the same version. */
const MNEMOCODE_MANIFEST = `${MNEMOCODE_WASM_DIRECTORY}/generated/multi-chain/key-derivation/modules.json`;

/**
 * Version of the vendored MnemoCode WebAssembly. The page shows this value and has no version
 * text of its own, so an update of MnemoCode cannot leave an old number on the page.
 */
export function vendoredMnemoCodeVersion() {
  const { version } = JSON.parse(readFileSync(resolve(PROJECT_ROOT, MNEMOCODE_MANIFEST), "utf8"));
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/u.test(version))
    throw new Error(`${MNEMOCODE_MANIFEST} has no usable version.`);
  return version;
}

/**
 * The Deriver's coins and features for `profile` from the command line `args` (--coins,
 * --exclude-coins, --features, --exclude). Throws on an unknown option, coin or feature, and on a
 * selection the profile does not allow.
 */
export function parseKeyDerivationFeatures(profile, args = process.argv.slice(2)) {
  admitBuildArguments(args, { values: TOOL_BUILD_OPTIONS });
  const policy = new ToolBuildPolicy("key-derivation", profile);
  const included = policy.normalize(commaOptionValues(args, "--features"), "--features");
  const excluded = policy.normalize(commaOptionValues(args, "--exclude"), "--exclude");
  const includedCoins = policy.normalize(commaOptionValues(args, "--coins"), "--coins");
  const excludedCoins = policy.normalize(
    commaOptionValues(args, "--exclude-coins"),
    "--exclude-coins",
  );
  const coins = policy.coins(includedCoins, excludedCoins);
  const profileDefaults = policy.defaultFeatures(coins);
  const ordered = policy.features(coins, included, excluded);
  const selectedCoins = new Set(coins);
  const selected = new Set(ordered);
  const custom =
    included.length + excluded.length + includedCoins.length + excludedCoins.length > 0;
  return Object.freeze({
    custom,
    coins: Object.freeze(KEY_DERIVATION_COINS.filter((coin) => selectedCoins.has(coin))),
    hasCoin: (coin) => selectedCoins.has(coin),
    selected: Object.freeze(ordered),
    excluded: Object.freeze(profileDefaults.filter((feature) => !selected.has(feature))),
    has: (feature) => selected.has(feature),
    hasRecovery: RECOVERY_FEATURES.some((feature) => selected.has(feature)),
    // The Dash Community Edition names no other coin, not even as the first of a list.
    dashCommunity: profile.id === "dash-community",
  });
}

/**
 * The page a custom Deriver build writes: the `--output` path when given, else a bounded name of
 * its selection under dist/custom-builds; undefined for a standard build. Throws on an output that
 * is not a safe .html path.
 */
export function customKeyDerivationArtifact(root, profile, features, requestedOutput) {
  if (!features.custom && requestedOutput === undefined) return undefined;
  if (requestedOutput !== undefined) return requestedArtifact(root, requestedOutput);
  return defaultCustomArtifact(root, profile, "Key_Derivation", features);
}

function removeBalancedElement(source, id) {
  return removeElementById(source, id, "Key Derivation template");
}

/** The ids of the Telegram option's mark beside the MHFE wallet check: its row, line and "?". */
const TON_WALLET_CHECK_MARK_IDS = Object.freeze([
  "ton-wallet-check-warning",
  "ton-wallet-check-warning-text",
  "ton-wallet-check-help",
]);

/**
 * Checks the Telegram option's mark beside the MHFE wallet check in a built Deriver page, whose
 * element ids are `ids`. Where both options are built, the row is there and hidden until both are
 * ticked, its line is a polite live region, its "?" sits in the row outside the line, and the "?"
 * has an accessible name; where either option is missing, none of the mark is. Throws on the first
 * defect.
 */
export function assertTonWalletCheckMark(html, ids) {
  const context = "Key Derivation artifact";
  if (!ids.includes("ton-generation") || !ids.includes("wallet-check-generation")) {
    const present = TON_WALLET_CHECK_MARK_IDS.find((id) => ids.includes(id));
    if (present !== undefined)
      throw new Error(`${context} has #${present} without both of its options.`);
    return;
  }
  const missing = TON_WALLET_CHECK_MARK_IDS.find((id) => !ids.includes(id));
  if (missing !== undefined)
    throw new Error(`Telegram option is missing required element #${missing}.`);
  const [rowId, lineId, helpId] = TON_WALLET_CHECK_MARK_IDS;
  const row = elementById(html, rowId, context) ?? "";
  const line = elementById(row, lineId, context);
  const help = elementById(row, helpId, context);
  const openingTag = (element) => /^<[^>]*>/u.exec(element)?.[0] ?? "";
  if (!/\shidden[\s=>]/u.test(openingTag(row)))
    throw new Error(`${context}: #${rowId} must be hidden until both options are ticked.`);
  const lineTag = openingTag(line ?? "");
  if (!/\srole="status"/u.test(lineTag) || !/\saria-live="polite"/u.test(lineTag))
    throw new Error(`${context}: #${lineId} must be a polite live region inside #${rowId}.`);
  if (help === undefined || line.includes(`id="${helpId}"`))
    throw new Error(`${context}: #${helpId} must lie inside #${rowId}, outside its line.`);
  if (!/<summary\b[^>]*\baria-label="[^"]+"/u.test(help))
    throw new Error(`${context}: the summary of #${helpId} has no accessible name.`);
}

function removeButtons(source, attribute, value) {
  const pattern = new RegExp(
    `<button\\b(?=[^>]*\\b${attribute}=["']${value}["'])[^>]*>[\\s\\S]*?<\\/button>`,
    "giu",
  );
  return source.replace(pattern, "");
}

/** `items` as an English list without a serial comma: "a, b and c". */
const listed = (items) =>
  `${items.slice(0, -1).join(", ")}${items.length > 1 ? " and " : ""}${items.at(-1)}`;

/**
 * The recovery notes that name a panel the build lacks, as the template words them, each with the
 * words that the build keeps (R66 L-3): the SSKR note's Seed Envelope advice comes with Gordian
 * Envelope, the hidden SeedQR's MHFE example with MHFE, MnemoCode's split with SSKR, and its cards
 * and sheet for heirs with mnemocode-cards.
 */
function notesOfBuild(features) {
  const split = features.has("sskr");
  const cards = features.has("mnemocode-cards");
  const notes = [];
  if (split && !features.has("gordian-envelope"))
    notes.push([
      /;\s+to\s+protect\s+the\s+passphrase\s+too,\s+use\s+Seed\s+Envelope\s+with\s+an\s+SSKR\s+permit/u,
      "",
    ]);
  if (features.has("seedqr") && features.has("mnemocode") && !features.has("mhfe"))
    notes.push([
      /,\s+for\s+example\s+by\s+putting\s+the\s+container\s+phrase\s+of\s+an\s+MHFE\s+backup\s+here\s+instead\s+of\s+the\s+seed\s+phrase\./u,
      ".",
    ]);
  if (!features.has("mnemocode") || (split && cards)) return notes;
  const dated = [
    split && "the split",
    cards && "the cards",
    "the pattern",
    cards && "the sheet for heirs",
  ];
  const uses = dated.filter(Boolean);
  const options = ["Encode", split && "share", cards && "card", "backup-check"].filter(Boolean);
  notes.push(
    [
      /The split, the cards, the pattern and the sheet for heirs above use these dates too\./u,
      `T${listed(uses).slice(1)} above ${uses.length > 1 ? "use" : "uses"} these dates too.`,
    ],
    [
      /the same Encode, share, card and backup-check options/u,
      `the same ${listed(options)} options`,
    ],
  );
  if (!split)
    notes.push([
      /applies to one copy, shares and Embroidery alike/u,
      "applies to one copy and Embroidery alike",
    ]);
  return notes;
}

/**
 * The Deriver's page template for the coins and features of `features`, with MnemoCode's vendored
 * version written in.
 */
export function applyKeyDerivationFeatureTemplate(template, features) {
  let rendered = template.replaceAll(MNEMOCODE_VERSION_MARKER, vendoredMnemoCodeVersion());
  for (const [note, kept] of notesOfBuild(features)) rendered = rendered.replace(note, kept);
  const wifCoins = [];
  for (const [coin, name] of [
    ["bitcoin", "Bitcoin"],
    ["dash", "Dash"],
  ]) {
    if (features.hasCoin(coin)) {
      wifCoins.push(name);
      continue;
    }
    rendered = rendered.replace(
      new RegExp(`<option\\b(?=[^>]*\\bdata-coin=["']${coin}["'])[^>]*>[^<]*</option>`, "giu"),
      "",
    );
  }
  if (wifCoins.length === 0) {
    rendered = rendered.replace(/<option value=["']wif["'][^>]*>[^<]*<\/option>/giu, "");
  } else {
    // The WIF application names only the coins whose encodings the build keeps (R65 L-4).
    rendered = rendered.replace(
      /(<option value=["']wif["'][^>]*>[^<·]*· )[^<]*(?=<\/option>)/giu,
      `$1${wifCoins.join(" / ")}`,
    );
  }
  const panels = {
    "wallet-matcher": "wallet-matcher-panel",
    multisig: "multisig-panel",
    seedqr: "seedqr-panel",
    mnemocode: "mnemocode-panel",
    mhfe: ["mhfe-panel", "wallet-check-generation", "wallet-check-passphrase-strength"],
    slip39: "slip39-panel",
    codex32: "codex32-panel",
    sskr: "sskr-panel",
    "gordian-envelope": "gordian-envelope-panel",
  };
  for (const [feature, ids] of Object.entries(panels)) {
    if (features.has(feature)) continue;
    for (const id of Array.isArray(ids) ? ids : [ids]) {
      rendered = removeBalancedElement(rendered, id);
      rendered = removeButtons(rendered, "aria-controls", id);
    }
    const menuTarget = feature === "wallet-matcher" ? "matcher" : feature;
    rendered = removeButtons(rendered, "data-recovery-target", menuTarget);
  }
  // MHFE's Check and Change password search an address of a coin that MHFE does not compare with
  // the Wallet Matcher's search, which comes with the Matcher; so do the notes that say so.
  if (features.has("mhfe") && !features.has("wallet-matcher"))
    for (const prefix of ["mhfe-check", "mhfe-rekey"])
      for (const id of [`${prefix}-coin-matcher-note`, `${prefix}-command-coin`])
        rendered = removeBalancedElement(rendered, id);
  // Without Bitcoin the Bitcoin key evidence leaves every wallet question. The address stays: it
  // names its coin, and every build has a coin whose addresses MnemoCode compares
  // (packages/recovery-backup/src/mnemocode-offered-coins.ts).
  const parts = features.hasCoin("bitcoin")
    ? []
    : ["key-row", "key-help", "key-field", "network-field"];
  for (const prefix of [
    "mnemocode-forgotten",
    "mnemocode-restore",
    "mnemocode-forgotten-shares",
    "mnemocode-decode",
    "mnemocode-reencode",
  ])
    for (const part of parts)
      rendered = removeBalancedElement(rendered, `${prefix}-wallet-${part}`);
  // MnemoCode's shares come with the sskr feature: without it, MnemoCode has no share tabs.
  if (features.has("mnemocode") && !features.has("sskr")) {
    rendered = removeBalancedElement(rendered, "mnemocode-split-stage");
    rendered = removeBalancedElement(rendered, "mnemocode-split-output");
    rendered = removeBalancedElement(rendered, "mnemocode-split-check-section");
    rendered = removeBalancedElement(rendered, "mnemocode-restore-panel");
    rendered = removeButtons(rendered, "aria-controls", "mnemocode-restore-panel");
    rendered = removeBalancedElement(rendered, "mnemocode-forgotten-kind-share-row");
    rendered = removeBalancedElement(rendered, "mnemocode-card-share-qr-row");
    rendered = removeBalancedElement(rendered, "mnemocode-forgotten-share");
    rendered = removeBalancedElement(rendered, "mnemocode-reencode-shares-note");
    rendered = removeBalancedElement(rendered, "mnemocode-reencode-stop");
  }
  // A SeedQR hidden in a decoy QR keeps its record with MnemoCode's hidden QR: without MnemoCode,
  // the SeedQR tab makes and reads ordinary SeedQRs only.
  if (features.has("seedqr") && !features.has("mnemocode"))
    for (const id of ["seedqr-qr-form", "seedqr-decoy", "seedqr-hidden-decode-note"])
      rendered = removeBalancedElement(rendered, id);
  // So do the shares of the share tabs in decoy QR codes: without MnemoCode, ordinary QR codes only.
  rendered = withoutShareQrForms(rendered, features);
  // A TON phrase's option and note come with TON (tooling/single-key-coins.mjs TON_PHRASE_MODULES),
  // and so does the link of its "?". The option's mark beside the MHFE wallet check, which names
  // MHFE, comes with MHFE as well.
  if (!features.hasCoin("ton")) rendered = removeBalancedElement(rendered, "ton-generation");
  else if (!features.has("mhfe"))
    rendered = removeBalancedElement(rendered, "ton-wallet-check-warning");
  // The stablecoins' Network pickers and their fee notes, and the Matcher's note on tokens, come
  // with USDT or USDC.
  if (!STABLECOIN_IDS.some((coin) => features.hasCoin(coin)))
    for (const id of [
      "token-network-field",
      "token-fee-row",
      "bip85-wallet-token-network-field",
      "bip85-wallet-token-fee-row",
      "matcher-token-note",
    ])
      rendered = removeBalancedElement(rendered, id);
  // The child wallet's note on its one Cardano tab, and the Matcher's on Cardano's roles, come with
  // Cardano.
  if (!features.hasCoin("cardano"))
    for (const id of ["bip85-wallet-cardano-note", "matcher-cardano-note"])
      rendered = removeBalancedElement(rendered, id);
  // The Matcher's note on Zcash's shielded addresses comes with Zcash.
  if (!features.hasCoin("zcash")) rendered = removeBalancedElement(rendered, "matcher-zcash-note");
  // The Matcher's Dash Identity entry, Dash change branches and Dash note come with Dash (R65 L-4).
  if (!features.hasCoin("dash"))
    for (const id of [
      "matcher-dash-identity-label",
      "matcher-dash-change-note",
      "matcher-dash-note",
    ])
      rendered = removeBalancedElement(rendered, id);
  // The passport names only what this build contains (R65 M-2).
  rendered = applyReleasePassport(rendered, "key-derivation", features);
  rendered = applyDeriverPassportCells(rendered, features);
  if (!features.has("mnemocode-cards")) {
    rendered = removeBalancedElement(rendered, "mnemocode-cards-section");
    rendered = removeBalancedElement(rendered, "mnemocode-cards-output");
    rendered = removeBalancedElement(rendered, "mnemocode-heirs-section");
    rendered = removeBalancedElement(rendered, "mnemocode-encode-qr-cards-note");
    rendered = removeBalancedElement(rendered, "mnemocode-repair-cards");
    rendered = removeBalancedElement(rendered, "mnemocode-repair-cards-note");
    rendered = removeBalancedElement(rendered, "mnemocode-preview-panel");
    rendered = removeButtons(rendered, "aria-controls", "mnemocode-preview-panel");
  }
  if (!features.has("bip38-encrypt"))
    rendered = removeBalancedElement(rendered, "bulk-bip38-panel");
  if (!features.has("message-signing"))
    rendered = removeBalancedElement(rendered, "message-signer-dialog");
  if (!features.hasRecovery) {
    rendered = removeBalancedElement(rendered, "recovery-workspace");
    rendered = removeBalancedElement(rendered, "recovery-backup-mode");
  }
  return removeEmptySourceMenus(rendered);
}

/**
 * Drops each "Use in Recover & Back Up" menu that the build leaves without a destination: a build
 * without recovery tools has none, and one with the Multisig wallet alone neither (AUD-045-UI010).
 */
function removeEmptySourceMenus(html) {
  return html.replace(
    /<details\b[^>]*class=["'][^"']*recovery-source-menu[^"']*["'][^>]*>[\s\S]*?<\/details>/giu,
    (menu) => (menu.includes("data-recovery-target=") ? menu : ""),
  );
}

/**
 * The page's derivation feature modules of a build, as [feature, file in apps/key-derivation/src/ui,
 * exported installer]: each optional feature's, and a coin's own (the TON phrase comes with TON,
 * Cardano's phrase seed readers with Cardano).
 */
export function derivationFeatureModules(features) {
  return [
    ["bip85", "bip85-feature.ts", "installBip85Feature"],
    ["silent-payments", "silent-payment-feature.ts", "installSilentPaymentFeature"],
    ["mhfe", "checked-mnemonic-feature.ts", "installCheckedMnemonicFeature"],
  ]
    .filter(([feature]) => features.has(feature))
    .concat(
      features.hasCoin("ton") ? [["ton", "ton-phrase-feature.ts", "installTonPhraseFeature"]] : [],
    )
    .concat(
      // Cardano's Icarus variants read their CIP-3 roots on the page (tooling/single-key-coins.mjs).
      features.hasCoin("cardano")
        ? [["cardano", "cardano-seed-sources.ts", "phraseSeedReaders"]]
        : [],
    );
}

/**
 * The esbuild defines that the Deriver's code reads for `features`: whether it has a recovery
 * feature.
 */
export function featureDefines(features) {
  return { __CKD_HAS_RECOVERY__: features.hasRecovery ? "true" : "false" };
}

/** The file name by which a build's log names the custom page at `path`. */
export function describeCustomArtifact(path) {
  return basename(path);
}
