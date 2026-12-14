// The PSBT Inspector's page text that follows the features of its build. The profile template
// (profile-template.mjs) fills these markers and keeps or removes these blocks. A render without
// the Inspector's selection names every feature, as the canonical pages do.

import { formatEnglishList } from "./project-metadata.mjs";

/**
 * Keeps the Inspector template's `__PSBT_${name}_START__` to `_END__` blocks, or removes them; each
 * marker stands on a line of its own, which goes with it (R65 L-1).
 */
export function keepPsbtBlocks(template, name, kept) {
  const marker = (edge) => `[ \\t]*<!--__PSBT_${name}_${edge}__-->\\n`;
  const pattern = `${marker("START")}${kept ? "|" : "[\\s\\S]*?"}${marker("END")}`;
  return template.replace(new RegExp(pattern, "gu"), "");
}

/**
 * The sentence of the decoder input's "?" on each input kind, which a build without that kind's
 * decoder drops (R66 L-3, the rest of R65 L-2). The formatter may break a sentence anywhere.
 */
const DECODER_NOTE = {
  script: /\s+Raw\s+Script\s+is\s+decoded\s+operation\s+by\s+operation;[^.]*\./u,
  descriptor: /Descriptor\s+input\s+is\s+shown\s+as\s+a\s+policy\s+tree[^.]*\.\s+/u,
};

/**
 * The chains the Inspector's build reads, by name, in menu order: `coins` are the build's entries
 * of tooling/psbt-inspector-coins.mjs.
 */
export function psbtChainNames(coins) {
  return coins.map(({ name }) => name);
}

/**
 * The "?" of the passport's line "What this build reads", in two plain sentences: the chains of
 * the build, what its workflows inspect and what they make (R66 L-3, R67 L-3); docs/HELP.md,
 * #inspector-scope, has the rest. Empty in a build without such a workflow, which has no line.
 */
function buildReads(has, coins) {
  const chains = formatEnglishList(psbtChainNames(coins));
  const inspects = [
    has("psbt-decoder") && "PSBTs",
    has("script-decoder") && "scripts",
    has("descriptor-decoder") && "descriptors",
  ].filter(Boolean);
  const makes = [
    has("policy-builder") && "multisig policies",
    has("multisig-wallet") && "watch-only multisig wallets",
  ].filter(Boolean);
  // The chains go with the first list the build has.
  const does = [
    { verb: "inspects", items: inspects },
    { verb: "makes", items: makes },
  ]
    .filter(({ items }) => items.length > 0)
    .map(
      ({ verb, items }, index) =>
        `${verb} ${index === 0 ? `${chains} ` : ""}${formatEnglishList(items)}`,
    );
  // A comma before "and makes" after a list of two or more, to set apart that list's own "and".
  const and = inspects.length > 1 ? ", and " : " and ";
  return does.length === 0
    ? ""
    : `This build ${does.join(and)}. It never signs or broadcasts a transaction.`;
}

/**
 * The Inspector's text for the features of `selection`: `markers` to fill, and `keep(template)`,
 * which keeps or removes the blocks of the features (R66 L-3). The decoder names raw Script,
 * descriptors or both as the build decodes (R65 L-2); with neither decoder, it has no panel. The
 * passport's line "What this build reads" follows the features too (R67 L-3).
 */
export function psbtFeatureText(selection, coins) {
  const has = (feature) => selection?.has?.(feature) ?? true;
  const bitcoinPsbt = coins.some(({ id }) => id === "bitcoin");
  const chains = formatEnglishList(psbtChainNames(coins));
  // A build of legacy coins only, Dash among them, reads legacy descriptors.
  const legacy = coins.every(({ wrappers }) => !wrappers.includes("p2wsh")) ? "legacy " : "";
  const script = has("script-decoder") || !has("descriptor-decoder");
  const descriptor = has("descriptor-decoder") || !has("script-decoder");
  const either = (scriptText, descriptorText) =>
    [script && scriptText, descriptor && descriptorText].filter(Boolean).join(" or ");
  const reads = buildReads(has, coins);
  return {
    markers: {
      __PSBT_BUILD_READS__: reads,
      __PSBT_DECODER_TITLE__: `Decode ${either("script", "descriptor")}`,
      __PSBT_DECODER_INPUT_LABEL__: `${script ? either("Script hex", "output descriptor") : "Output descriptor"}`,
      __PSBT_DECODER_INTRODUCTION__: `Inspect ${!bitcoinPsbt ? either(`raw ${chains} Script hex`, `a supported ${legacy}${chains} output descriptor/Miniscript`) : either("raw Script hex", "a Bitcoin output descriptor/Miniscript exported by wallets such as Nunchuk")}.`,
      __PSBT_SCRIPT_PLACEHOLDER__: `${either("522102...53ae", !bitcoinPsbt ? "sh(sortedmulti(...))#checksum" : "tr(xpub.../0/*,{multi_a(...)})#checksum")}`,
    },
    keep(template) {
      let kept = keepPsbtBlocks(template, "BUILD_READS", reads !== "");
      // script-decoder-feature.ts reads each field only where its decoder is built.
      kept = keepPsbtBlocks(kept, "SCRIPT_ROLE", script);
      kept = keepPsbtBlocks(kept, "DESCRIPTOR_FIELDS", descriptor);
      for (const [kind, sentence] of Object.entries(DECODER_NOTE))
        if (!(kind === "script" ? script : descriptor)) kept = kept.replace(sentence, "");
      return kept;
    },
  };
}
