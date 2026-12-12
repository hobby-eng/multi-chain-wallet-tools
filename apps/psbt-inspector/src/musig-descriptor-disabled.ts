import type { MusigDescriptorAnalysis } from "./musig-descriptor.js";
import type { PsbtNetwork } from "./psbt.js";

// Every build without Bitcoin bundles this stub, Multi-Chain builds too, so its text names no
// edition (R64 L-1).
export function analyzeMusigDescriptor(
  input: string,
  _network: PsbtNetwork,
  _wildcardIndex: number,
): MusigDescriptorAnalysis | null {
  if (input.includes("musig(")) throw new Error("MuSig2 is not included in this build.");
  return null;
}

export function compileTaprootDescriptor(..._args: unknown[]): never {
  throw new Error("Taproot is not available on Dash.");
}
