// The detection of a public Dash lookup: a Core address, a Core transaction (txid:), a masternode
// (protx:), a Platform address or an Identity lookup. The Orchard boundary runs it on every typed
// value before the page may see it (field-values.ts), and the page runs it again on the values it
// received; Orchard input never reaches the page.
import {
  hasCoreHashPrefix,
  normalizeCoreHashLookupInput,
} from "@ckd/dash-network/core-hash-lookup-input.js";
import { normalizeIdentityLookupInput } from "@ckd/dash-network/identity-lookup-input.js";
import { assertPublicLookupInput } from "@ckd/secret-boundary/public-input-guard.js";
import { validateCoreAddress, validatePlatformAddress } from "@ckd/dash-network/address-forms.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import { isCoreHashMode, type ViewerMode } from "./view-types.js";

export interface DetectedViewerInput {
  mode: Exclude<ViewerMode, "shielded">;
  value: string;
  explicit: boolean;
}

const EXPLICIT_PREFIX = /^(core|platform|identity)\s*:\s*(.+)$/isu;

function explicitInput(prefix: string, value: string, network: ViewerNetwork): DetectedViewerInput {
  assertPublicLookupInput(value);
  if (prefix === "core") {
    validateCoreAddress(value, network);
    return { mode: "core", value, explicit: true };
  }
  if (prefix === "platform") {
    validatePlatformAddress(value, network);
    return { mode: "platform", value, explicit: true };
  }
  if (isCoreHashMode(prefix)) {
    normalizeCoreHashLookupInput(value, prefix);
    return { mode: prefix, value, explicit: true };
  }
  normalizeIdentityLookupInput(value);
  return { mode: "identity", value, explicit: true };
}

/**
 * `value` read as a public lookup of the advanced type `mode` on `network`, or its refusal as a
 * lookup of that type refuses it: private material as PrivateMaterialError, any other form with a
 * message that does not repeat the value.
 */
export function assertDashLookupInput(
  mode: DetectedViewerInput["mode"],
  value: string,
  network: ViewerNetwork,
): DetectedViewerInput {
  return explicitInput(mode, value.trim(), network);
}

/** Detects the type of a public lookup value, or refuses it with the reason. */
export function detectViewerInput(value: string, network: ViewerNetwork): DetectedViewerInput {
  const trimmed = value.trim();
  if (trimmed.length === 0)
    throw new Error(
      "Enter a public address, txid:, protx:, Identity lookup, or Orchard viewing key.",
    );

  const explicit = EXPLICIT_PREFIX.exec(trimmed);
  if (explicit !== null) {
    const [, prefixText = "", valueText = ""] = explicit;
    const prefix = prefixText.toLowerCase();
    const explicitValue = valueText.trim();
    if (explicitValue.length === 0) throw new Error(`${prefix}: requires a value.`);
    return explicitInput(prefix, explicitValue, network);
  }

  assertPublicLookupInput(trimmed);
  if (hasCoreHashPrefix(trimmed)) {
    const { kind } = normalizeCoreHashLookupInput(trimmed);
    return { mode: kind, value: trimmed, explicit: false };
  }
  if (/^t?dash1/iu.test(trimmed)) {
    validatePlatformAddress(trimmed, network);
    return { mode: "platform", value: trimmed, explicit: false };
  }

  try {
    validateCoreAddress(trimmed, network);
    return { mode: "core", value: trimmed, explicit: false };
  } catch (networkError) {
    const otherNetwork: ViewerNetwork = network === "mainnet" ? "testnet" : "mainnet";
    try {
      validateCoreAddress(trimmed, otherNetwork);
    } catch {
      normalizeIdentityLookupInput(trimmed);
      return { mode: "identity", value: trimmed, explicit: false };
    }
    throw networkError;
  }
}
