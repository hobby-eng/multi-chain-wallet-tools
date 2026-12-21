import type { ParsedPsbt } from "./psbt.js";
import { PsbtFieldRegistry } from "./psbt-field-registry.js";

/** How many maps of `scope` hold a record of one of `types`, as the chain's registry reads them. */
function mapCount(parsed: ParsedPsbt, scope: "input" | "output", types: readonly bigint[]): number {
  const registry = new PsbtFieldRegistry(parsed.chain);
  const maps = scope === "input" ? parsed.inputs : parsed.outputs;
  return maps.filter((map) =>
    registry.interpreted(map, scope).some((item) => types.includes(item.type)),
  ).length;
}

/** BIP174's BIP32_DERIVATION and BIP371's TAP_BIP32_DERIVATION, in input and output maps. */
const INPUT_ORIGINS = [0x06n, 0x16n] as const;
const OUTPUT_ORIGINS = [0x02n, 0x07n] as const;

/** The lines of the decoded package summary that read only the PSBT's maps. */
export class PsbtSummary {
  /** Whether the inputs are unsigned, partly signed or finalized. */
  static signingState(parsed: ParsedPsbt): string {
    const finalized = mapCount(parsed, "input", [0x07n, 0x08n]);
    if (parsed.inputs.length > 0 && finalized === parsed.inputs.length)
      return "Final scripts supplied for all inputs";
    const signed = mapCount(parsed, "input", [0x02n, 0x07n, 0x08n, 0x13n, 0x14n, 0x1cn]);
    if (signed > 0)
      return `Signature or final-script data supplied for ${signed}/${parsed.inputs.length} inputs`;
    return "Unsigned · no signatures or final scripts supplied";
  }

  /** For how many inputs the PSBT supplies the spent output. */
  static utxoState(parsed: ParsedPsbt): string {
    const known = parsed.inputValues.filter((value) => value !== null).length;
    if (known === 0) return `Missing for all ${parsed.inputs.length} inputs`;
    if (known === parsed.inputs.length) return `Supplied for all ${parsed.inputs.length} inputs`;
    return `Supplied for ${known}/${parsed.inputs.length} inputs`;
  }

  /**
   * How many inputs, and outputs where any, carry BIP32 key origins for the signers. A PSBT whose
   * outputs alone carry them, such as a signer's change keys, is not one without any.
   */
  static signerMetadata(parsed: ParsedPsbt): string {
    const inputs = mapCount(parsed, "input", INPUT_ORIGINS);
    const outputs = mapCount(parsed, "output", OUTPUT_ORIGINS);
    if (inputs === 0 && outputs === 0)
      return "No BIP32 key origins supplied; an external signer may still recognize its keys independently";
    const counts = [`${inputs}/${parsed.inputs.length} inputs`];
    if (outputs > 0) counts.push(`${outputs}/${parsed.outputs.length} outputs`);
    return `BIP32 key origins supplied for ${counts.join(" and ")}`;
  }
}
