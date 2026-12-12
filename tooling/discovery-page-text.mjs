// The Scanner's vault text that follows the coins and the input of its build. The template words
// it for a seed build with Dash; applyDiscoveryFeatureTemplate (discovery-composition.mjs) rewrites
// it here for a build without Dash or without seeds.

/** The template's text `text` as a pattern that matches it wherever Prettier breaks its lines. */
const flowing = (text) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replaceAll(" ", "\\s+"), "u");

/**
 * Rewrites `text` of the Scanner's template as `kept`. The template must hold the text: a template
 * change that leaves a rewrite matching nothing fails the build, instead of keeping words that the
 * build does not follow (R67 L-2).
 */
function rewritten(template, [text, kept]) {
  const held = typeof text === "string" ? template.includes(text) : template.search(text) !== -1;
  if (!held) throw new Error(`Discovery template no longer holds the text it rewrites: ${text}`);
  return template.replace(text, kept);
}

/**
 * The Scanner's Dash text, as the template words it, each with what a build without Dash keeps of
 * it: the instructions (R66 L-4), the Platform trust item, the Dash capabilities and the Evo SDK of
 * the workflow (R67 L-4). The footer's sentence is footerPrivacy's.
 */
const DASH_TEXT = [
  [/; Dash component settings below apply only to Dash\./u, "."],
  [/\s*<p class="field-note">\s*Dash Core public descriptors:[\s\S]*?<\/p>/u, ""],
  [/\s*<p class="field-note">\s*For Dash legacy mobile keys,[\s\S]*?<\/p>/u, ""],
  [/<\/span\s*><span>Proof-verified Platform state<\/span>/u, "</span>"],
  ["<span>Core receive + change</span>", "<span>Standard wallet paths and address formats</span>"],
  ["<span>Platform addresses + identities</span>", "<span>Balances by address or account</span>"],
  [
    /\s*<div><span class="capability-check">✓<\/span><span>Orchard account pool<\/span><\/div>/u,
    "",
  ],
  [
    flowing("Evo SDK receives public query data only"),
    "Network Worker receives public query data only",
  ],
];

/** The footer's privacy sentences, as the template words them for a seed build with Dash. */
const FOOTER_PRIVACY = flowing(
  "No persistence, analytics, cookies, external scripts, or secret-bearing network requests. Mnemonic, seed and Orchard FVK remain inside a CSP network-denied Secret Vault; Evo SDK runs in a separate Worker.",
);

/**
 * The footer's privacy sentences of a build that takes no phrase, or that has no Orchard viewing
 * key and no Evo SDK (R67 L-2, L-4); the template's own words otherwise.
 */
function footerPrivacy(options) {
  if (!options.has("seed-discovery"))
    return "No persistence, analytics, cookies, external scripts, or private-key input. Entered public keys remain inside a CSP network-denied Public Input Boundary; only derived public requests cross into the Network Worker.";
  if (!options.hasCoin("dash"))
    return "No persistence, analytics, cookies, external scripts, or secret-bearing network requests. Mnemonic and seed remain inside a CSP network-denied Secret Vault; only derived public requests cross into the Network Worker.";
  return undefined;
}

/**
 * The Scanner's introduction in each edition (tool.introduction, build-profile-definitions.mjs):
 * that of a build that takes phrases, and that of a watch-only build, which takes none. The Dash
 * Community wording follows its watch-only scans (apps/discovery-scanner/src/coins/dash/
 * watch-only.ts): Core chains from account xpubs, Platform addresses from Platform xpubs,
 * identities from public keys, and the Orchard pool from Orchard viewing keys (R68 build-text).
 */
export const DISCOVERY_INTRODUCTIONS = Object.freeze({
  multiChain: Object.freeze({
    seed: "Search supported wallet account structures from one or several BIP39 recovery phrases, then review and export discovery findings.",
    watchOnly:
      "Search supported wallet account structures from public keys and account xpubs, without a recovery phrase, then review and export discovery findings.",
  }),
  dashCommunity: Object.freeze({
    seed: "Scan Dash Core receive and change chains, Platform payment addresses, identities, and the complete Orchard pool from one or several BIP39 phrases.",
    watchOnly:
      "Scan Dash Core receive and change chains, Platform payment addresses, identities, and the Orchard pool from public keys, account xpubs, and Orchard viewing keys.",
  }),
});

/** The watch-only introduction in place of the seed one, in the edition whose page it is. */
function watchOnlyIntroduction(template) {
  const edition = Object.values(DISCOVERY_INTRODUCTIONS).find(({ seed }) =>
    template.includes(`<p>${seed}</p>`),
  );
  if (edition === undefined)
    throw new Error("Discovery template no longer holds an edition's introduction.");
  return template.replace(`<p>${edition.seed}</p>`, `<p>${edition.watchOnly}</p>`);
}

/** The watch-only page's words and state in place of the seed page's, as the template has them. */
const WATCH_ONLY_TEXT = [
  [
    'class="recovery-mode-tab primary-mode-tab"',
    'class="recovery-mode-tab primary-mode-tab active"',
  ],
  ['aria-selected="false"', 'aria-selected="true"'],
  [/\s+tabindex="-1"/u, ""],
  [
    "<strong>Enter locally</strong><small>BIP39 phrases or a public key</small>",
    "<strong>Enter locally</strong><small>Public keys only</small>",
  ],
  [
    /use your original recovery phrase or wallet backup,[\s\S]*?viewing key\./u,
    "use your original wallet backup, confirm the listed derivation paths, and move funds to a newly generated wallet. The export contains public recovery metadata only; no private or spending material is included.",
  ],
  [
    /For the broadest search across supported(?: Dash)? wallet schemes, use your seed phrase and original BIP39 passphrase, if any\.(?: Trying different formats for one xpub does not search the separate Legacy, SegWit and Taproot accounts\.)?/u,
    "This watch-only build cannot search separate hardened accounts that are not reachable from the entered public key.",
  ],
  [/Secret Vault/gu, "Public Input Boundary"],
];

/**
 * The Dash text of a build without Dash (R66 L-4, R67 L-4) and the footer's privacy sentences of the
 * build's coins and input (R67 L-2, L-4).
 */
export function applyDiscoveryBuildText(template, options) {
  const rendered = options.hasCoin("dash") ? template : DASH_TEXT.reduce(rewritten, template);
  const privacy = footerPrivacy(options);
  return privacy === undefined ? rendered : rewritten(rendered, [FOOTER_PRIVACY, privacy]);
}

/** The watch-only page's words and state in place of the seed page's (R67 L-2), its introduction too. */
export const applyWatchOnlyText = (template) =>
  watchOnlyIntroduction(WATCH_ONLY_TEXT.reduce(rewritten, template));
