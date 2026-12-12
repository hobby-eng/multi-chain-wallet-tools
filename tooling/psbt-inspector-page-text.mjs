// The PSBT Inspector's page text that follows the features of its build. The profile template
// (profile-template.mjs) fills these markers and keeps or removes these blocks. A render without
// the Inspector's selection names every feature, as the canonical pages do.

/**
 * Keeps the Inspector template's `__PSBT_${name}_START__` to `_END__` blocks, or removes them; each
 * marker stands on a line of its own, which goes with it (R65 L-1).
 */
export function keepPsbtBlocks(template, name, kept) {
  const marker = (edge) => `[ \\t]*<!--__PSBT_${name}_${edge}__-->\\n`;
  const pattern = `${marker("START")}${kept ? "|" : "[\\s\\S]*?"}${marker("END")}`;
  return template.replace(new RegExp(pattern, "gu"), "");
}

/** The Inspector's workflows, one tab each, by the features that build them (R66 L-3). */
const WORKFLOWS = [
  ["psbt-decoder"],
  ["script-decoder", "descriptor-decoder"],
  ["policy-builder"],
  ["multisig-wallet"],
  ["message-verification"],
  ["bip38-decrypt"],
];
const COUNT_WORDS = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX"];

/**
 * The decoder note's sentence on each input kind, which a build without that kind's decoder drops
 * (R66 L-3, the rest of R65 L-2).
 */
const DECODER_NOTE = {
  script: / Raw Script is\s+decoded operation by operation;[^.]*\./u,
  descriptor: /Descriptor input is shown as a policy tree[^.]*\. /u,
};

/**
 * The Inspector's text for the features of `selection`: `markers` to fill, and `keep(template)`,
 * which keeps or removes the blocks of the features (R66 L-3). The decoder names raw Script,
 * descriptors or both as the build decodes (R65 L-2); with neither decoder, it has no panel.
 */
export function psbtFeatureText(selection, bitcoinPsbt, dashPsbt) {
  const has = (feature) => selection?.has?.(feature) ?? true;
  const script = has("script-decoder") || !has("descriptor-decoder");
  const descriptor = has("descriptor-decoder") || !has("script-decoder");
  const either = (scriptText, descriptorText) =>
    [script && scriptText, descriptor && descriptorText].filter(Boolean).join(" or ");
  const decoders = [has("script-decoder") && "Script", has("descriptor-decoder") && "descriptor"];
  const decoding = decoders.some(Boolean) && `${decoders.filter(Boolean).join(" and ")} decoding`;
  const psbt = has("psbt-decoder");
  // The Scope sentence names the workflows of the build only.
  const scope = (
    !bitcoinPsbt
      ? [
          psbt && "Dash Core BIP-174-compatible PSBT v0 inspection",
          decoding && `legacy ${decoding}`,
          has("policy-builder") &&
            "P2SH multisig, hashlock, and CLTV/CSV recovery-policy construction",
          has("multisig-wallet") && "deterministic watch-only P2SH multisig construction",
        ]
      : [
          psbt && "Bitcoin BIP-174/BIP-370/BIP-371/BIP-373 field inspection",
          psbt && dashPsbt && "Dash Core BIP-174-compatible v0 inspection",
          decoding,
          has("policy-builder") &&
            "P2SH/P2WSH multisig, hashlock, Taproot/MuSig2 inspection, and CLTV/CSV recovery-policy construction",
          has("multisig-wallet") && "deterministic watch-only multisig construction",
        ]
  )
    .filter(Boolean)
    .join("; ");
  const capability = (text) =>
    `<div><span class="capability-check">✓</span><span>${text}</span></div>`;
  const workflows = WORKFLOWS.filter((features) => features.some(has)).length;
  return {
    markers: {
      __PSBT_WORKFLOWS__: `${COUNT_WORDS[workflows - 1]} WORKFLOW${workflows === 1 ? "" : "S"}`,
      __PSBT_CAPABILITIES__: !psbt
        ? ""
        : !bitcoinPsbt
          ? capability("Dash Core PSBT v0")
          : `${capability("Bitcoin PSBT v0 / v2")}${dashPsbt ? capability("Dash Core PSBT v0") : ""}`,
      __PSBT_PROTOCOL_SCOPE__:
        scope === ""
          ? ""
          : `${scope[0].toUpperCase()}${scope.slice(1)}.${!bitcoinPsbt ? " SegWit, Taproot, Schnorr, and MuSig2 are excluded." : ""}`,
      __PSBT_DECODER_TITLE__: `Decode ${either("script", "descriptor")}`,
      __PSBT_DECODER_INPUT_LABEL__: `${script ? either("Script hex", "output descriptor") : "Output descriptor"}`,
      __PSBT_DECODER_INTRODUCTION__: `Inspect ${!bitcoinPsbt ? either("raw Dash Script hex", "a supported legacy Dash output descriptor/Miniscript") : either("raw Script hex", "a Bitcoin output descriptor/Miniscript exported by wallets such as Nunchuk")}.`,
      __PSBT_SCRIPT_PLACEHOLDER__: `${either("522102...53ae", !bitcoinPsbt ? "sh(sortedmulti(...))#checksum" : "tr(xpub.../0/*,{multi_a(...)})#checksum")}`,
    },
    keep(template) {
      let kept = keepPsbtBlocks(template, "LOCK_POLICIES", has("policy-builder"));
      kept = keepPsbtBlocks(kept, "SCOPE", scope !== "");
      // script-decoder-feature.ts reads each field only where its decoder is built.
      kept = keepPsbtBlocks(kept, "SCRIPT_ROLE", script);
      kept = keepPsbtBlocks(kept, "DESCRIPTOR_FIELDS", descriptor);
      for (const [kind, sentence] of Object.entries(DECODER_NOTE))
        if (!(kind === "script" ? script : descriptor)) kept = kept.replace(sentence, "");
      return kept;
    },
  };
}
