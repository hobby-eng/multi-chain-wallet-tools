import { taprootNumsKey } from "@scure/btc-signer";
import { tapLeafHash } from "@scure/btc-signer/payment.js";
import { bytesToHex, sha256 } from "@ckd/core/crypto.js";
import { descriptorChecksum } from "@ckd/core/descriptor-checksum.js";
import { compilePolicyMiniscript } from "./miniscript-engine.js";
import type { PsbtNetwork } from "./psbt.js";
import { assertCoreMiniscript } from "./core-miniscript-rules.js";
import { taprootOutput } from "./musig-descriptor.js";
import { InspectorNetworkProfile } from "./network-profile.js";

export type CustomMiniscriptContext = "p2wsh" | "tapscript";

export interface CustomMiniscriptPolicy {
  readonly address: string;
  readonly descriptor: string;
  readonly miniscript: string;
  readonly asm: string;
  readonly analysis: string;
  readonly script: Uint8Array;
  readonly scriptPubKey: Uint8Array;
  readonly requirement: string;
  readonly compatibility: string;
}

function checksummedDescriptor(payload: string): string {
  return `${payload}#${descriptorChecksum(payload)}`;
}

export function buildCustomMiniscriptPolicy(
  miniscriptInput: string,
  context: CustomMiniscriptContext,
  network: PsbtNetwork,
): CustomMiniscriptPolicy {
  // An unknown context is refused, never built as Tapscript (AUD-036-API002).
  if (context !== "p2wsh" && context !== "tapscript")
    throw new Error("The custom Miniscript context is not one the policy builder offers.");
  const miniscript = miniscriptInput.trim().replaceAll("\\_", "_").replaceAll(/\s+/gu, "");
  if (miniscript.length === 0) throw new Error("Enter a Miniscript fragment.");
  if (miniscript.length > 100_000) throw new Error("Miniscript is unreasonably large.");
  const tapscript = context === "tapscript";
  const compiled = compilePolicyMiniscript(miniscript, { tapscript, context });
  // A policy Bitcoin Core would refuse is refused here, never built with a warning.
  assertCoreMiniscript(miniscript, compiled, context);

  if (context === "p2wsh") {
    const digest = sha256(compiled.script);
    const scriptPubKey = Uint8Array.of(0x00, 0x20, ...digest);
    const address = new InspectorNetworkProfile("bitcoin", network).witnessAddress(0, digest);
    return {
      address,
      descriptor: checksummedDescriptor(`wsh(${miniscript})`),
      miniscript,
      asm: compiled.asm,
      analysis: compiled.analysis,
      script: compiled.script,
      scriptPubKey,
      requirement:
        "Custom P2WSH Miniscript. The fragment and its satisfactions define the exact spending requirements.",
      compatibility:
        "Bitcoin SegWit v0 P2WSH. Confirm that every intended wallet and signer supports this exact Miniscript before funding.",
    };
  }

  const internalKey = taprootNumsKey();
  // The commitment the descriptor decoder makes for the same tr(): any leaf the checks above admit,
  // pkh() too, which the dependency's p2tr() refuses (AUD-041-FUN003).
  const output = taprootOutput(internalKey, tapLeafHash(compiled.script), network);
  return {
    address: output.address,
    descriptor: checksummedDescriptor(`tr(${bytesToHex(internalKey)},${miniscript})`),
    miniscript,
    asm: compiled.asm,
    analysis: compiled.analysis,
    script: compiled.script,
    scriptPubKey: output.script,
    requirement:
      "Custom single-leaf Tapscript Miniscript. Spending uses the displayed script leaf; the internal key is the standard unspendable NUMS key.",
    compatibility:
      "Bitcoin Taproot script-path output. The internal key is chosen by Scure BTC Signer as its standard unspendable NUMS key; confirm descriptor and signer support before funding.",
  };
}
