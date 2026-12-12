import type { CustomMiniscriptContext, CustomMiniscriptPolicy } from "./custom-miniscript.js";
import type { PsbtNetwork } from "./psbt.js";

export type { CustomMiniscriptContext, CustomMiniscriptPolicy };

// Every build without Bitcoin bundles this stub, Multi-Chain builds too, so its text names no
// edition (R64 L-1).
export function buildCustomMiniscriptPolicy(
  _miniscript: string,
  _context: CustomMiniscriptContext,
  _network: PsbtNetwork,
): CustomMiniscriptPolicy {
  throw new Error(
    "Custom Bitcoin P2WSH and Tapscript Miniscript construction is not included in this build.",
  );
}
