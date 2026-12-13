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

/**
 * The sentence of the decoder input's "?" on each input kind, which a build without that kind's
 * decoder drops (R66 L-3, the rest of R65 L-2). The formatter may break a sentence anywhere.
 */
const DECODER_NOTE = {
  script: /\s+Raw\s+Script\s+is\s+decoded\s+operation\s+by\s+operation;[^.]*\./u,
  descriptor: /Descriptor\s+input\s+is\s+shown\s+as\s+a\s+policy\s+tree[^.]*\.\s+/u,
};

/** `text` with its first letter in upper case, as a sentence begins. */
const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

/**
 * The notes under the Inspector's Scope, each with the workflows it is about (R67 L-3): the policy
 * builder's scope and Nunchuk-style presets, the descriptor decoder's coverage, and MuSig2, which
 * the descriptor decoder, the policy builder and the PSBT decoder handle with Scure BTC Signer.
 */
function scopeNotes(has, bitcoinPsbt, dashPsbt) {
  const note = (text) => `<p class="field-note">${text}</p>`;
  const policy = has("policy-builder");
  const musig = bitcoinPsbt && ["descriptor-decoder", "policy-builder", "psbt-decoder"].some(has);
  return {
    __PSBT_POLICY_SCOPE__: !policy
      ? ""
      : !bitcoinPsbt
        ? note(
            "<strong>Policy scope:</strong> Dash P2SH policies use legacy Script operations supported by Dash Core. Standard multisig is broadly interoperable; CLTV/CSV/hashlock branches require a separately tested custom signer and recovery procedure.",
          )
        : note(
            `<strong>Policy scope:</strong> advanced script shapes are Bitcoin-Script style policies. ${dashPsbt ? "Dash L1 supports standard P2SH multisig and common CLTV/CSV script opcodes, but wallet auto-signing/recovery support is not guaranteed for custom branches. " : ""}Hashlock/preimage scripts are contract-style policies, not normal multisig wallet recovery; OP_RETURN outputs are not spendable wallet outputs.`,
          ),
    __PSBT_NUNCHUK_SCOPE__:
      !policy || !bitcoinPsbt
        ? ""
        : note(
            "<strong>Nunchuk-style templates:</strong> HODL/Zen HODL maps to M-of-N after a lock. Named presets cover common flexible, decaying, expanding, and staged recovery shapes. Use Custom Bitcoin Miniscript for another exact policy tree, then independently confirm wallet-specific descriptor and signing support before funding.",
          ),
    __PSBT_DESCRIPTOR_SCOPE__: !has("descriptor-decoder")
      ? ""
      : !bitcoinPsbt
        ? note(
            "<strong>Dash descriptor coverage:</strong> legacy <code>pk()</code>, <code>pkh()</code>, <code>sh()</code>, <code>multi()</code>, <code>sortedmulti()</code>, <code>addr()</code>, <code>raw()</code>, and supported legacy Miniscript/hashlock/timelock fragments, with BitcoinerLab Miniscript safety analysis. SegWit, Taproot, Schnorr, MuSig2, and their PSBT fields are rejected.",
          )
        : note(
            "<strong>Bitcoin descriptor coverage:</strong> common wallet descriptors, Taproot/MuSig2, and Miniscript hashlock/timelock trees receive BitcoinerLab Miniscript safety analysis. Arbitrary descriptor address expansion and private-key descriptors remain unsupported.",
          ),
    // The note names @scure/btc-signer, which the passport names with these workflows (R66 M-1).
    __PSBT_MUSIG_SCOPE__: !musig
      ? ""
      : note(
          `<strong>MuSig2 scope:</strong> the BIP-390 descriptor spelling is <code>musig(...)</code>, but it represents the modern BIP-327 MuSig2 protocol—not legacy MuSig1. Pinned public-key routines from <code>@scure/btc-signer</code> calculate and cross-check KeySort/KeyAgg, Taproot outputs, and BIP-328 aggregate-key derivation${has("psbt-decoder") ? "; the PSBT inspector structurally recognizes BIP-373 fields" : ""}. The dependency package name contains “Signer”, but this utility does not expose transaction signing, secret nonces, or interactive partial-signature rounds.`,
        ),
  };
}

/**
 * The Inspector's text for the features of `selection`: `markers` to fill, and `keep(template)`,
 * which keeps or removes the blocks of the features (R66 L-3). The decoder names raw Script,
 * descriptors or both as the build decodes (R65 L-2); with neither decoder, it has no panel. The
 * notes under the Scope follow the features too (R67 L-3).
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
  return {
    markers: {
      ...scopeNotes(has, bitcoinPsbt, dashPsbt),
      __PSBT_PROTOCOL_SCOPE__:
        scope === ""
          ? ""
          : `${sentence(scope)}.${!bitcoinPsbt ? " SegWit, Taproot, Schnorr, and MuSig2 are excluded." : ""}`,
      __PSBT_DECODER_TITLE__: `Decode ${either("script", "descriptor")}`,
      __PSBT_DECODER_INPUT_LABEL__: `${script ? either("Script hex", "output descriptor") : "Output descriptor"}`,
      __PSBT_DECODER_INTRODUCTION__: `Inspect ${!bitcoinPsbt ? either("raw Dash Script hex", "a supported legacy Dash output descriptor/Miniscript") : either("raw Script hex", "a Bitcoin output descriptor/Miniscript exported by wallets such as Nunchuk")}.`,
      __PSBT_SCRIPT_PLACEHOLDER__: `${either("522102...53ae", !bitcoinPsbt ? "sh(sortedmulti(...))#checksum" : "tr(xpub.../0/*,{multi_a(...)})#checksum")}`,
    },
    keep(template) {
      let kept = keepPsbtBlocks(template, "SCOPE", scope !== "");
      // script-decoder-feature.ts reads each field only where its decoder is built.
      kept = keepPsbtBlocks(kept, "SCRIPT_ROLE", script);
      kept = keepPsbtBlocks(kept, "DESCRIPTOR_FIELDS", descriptor);
      for (const [kind, sentence] of Object.entries(DECODER_NOTE))
        if (!(kind === "script" ? script : descriptor)) kept = kept.replace(sentence, "");
      return kept;
    },
  };
}
