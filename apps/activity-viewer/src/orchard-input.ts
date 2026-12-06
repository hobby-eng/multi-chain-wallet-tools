// What the Orchard boundary decides about Orchard input typed into the Viewer's fields: which values
// Auto detection takes as Orchard input, their shape for the page's label, and how a kept value
// opens as a viewing key. It runs inside the boundary only (field-values.ts decides what the page
// may see); the page never sees an Orchard value.
import { textLines } from "@ckd/core/text-lines.js";
import { assertPublicBatchLookupInput } from "@ckd/secret-boundary/public-input-guard.js";
import { OrchardViewingCapability } from "@ckd/dash-network/viewing-capability.js";
import type { normalizeViewingKey, NormalizedViewingKey } from "@ckd/dash-network/viewing-key.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import type { OrchardInputShape, OrchardKeyMode } from "./orchard-boundary-protocol.js";

const ORCHARD_PREFIX = /^(orchard|orchard-fvk|orchard-ivk|orchard-ovk)\s*:\s*(.*)$/isu;
const ROUTING_PREFIX =
  /^(core|platform|identity|orchard|orchard-fvk|orchard-ivk|orchard-ovk)\s*:\s*(.*)$/iu;
const RAW_32_BYTE_HEX = /^(?:0x)?[0-9a-f]{64}$/iu;
/** Hex lengths of an Orchard IVK and FVK, which Auto detection takes as viewing keys. */
const AUTO_ORCHARD_HEX_LENGTHS = new Set([128, 192]);
const SHAPE_BY_HEX_LENGTH: ReadonlyMap<number, OrchardInputShape> = new Map([
  [192, "full"],
  [128, "incoming"],
  [64, "32-byte"],
]);

const hexBody = (value: string): string => value.replace(/^0x/iu, "").replace(/\s+/gu, "");

/** Whether Auto detection takes `value` as Orchard input: a prefix, a JSON bundle or IVK/FVK hex. */
export function looksLikeAutoOrchardInput(value: string): boolean {
  const trimmed = value.trim();
  if (/^orchard(?:-(?:fvk|ivk|ovk))?\s*:/iu.test(trimmed)) return true;
  if (trimmed.startsWith("{")) return true;
  const hex = hexBody(trimmed);
  return /^[0-9a-f]+$/iu.test(hex) && AUTO_ORCHARD_HEX_LENGTHS.has(hex.length);
}

/** The shape of a kept value, which the page names in the field's label. */
export function orchardInputShape(value: string): OrchardInputShape {
  const trimmed = value.trim();
  if (trimmed.startsWith("{")) return "bundle";
  return SHAPE_BY_HEX_LENGTH.get(hexBody(trimmed).length) ?? "other";
}

/**
 * Refuses a mixed batch that holds private material anywhere, before anything is detected or sent;
 * an explicitly labelled 32-byte Orchard outgoing viewing key is not taken for a private key. The
 * values behind routing prefixes are screened again without them; a batch without a prefix is
 * screened once, since that text is the same.
 */
export function assertAutoViewerBatchInput(value: string): void {
  assertPublicBatchLookupInput(value);
  let routed = false;
  const effectivePublicValues = textLines(value)
    .map((line) => {
      const trimmed = line.trim();
      const [, prefix, effective] = ROUTING_PREFIX.exec(trimmed) ?? [];
      if (prefix === undefined || effective === undefined) return trimmed;
      routed = true;
      const effectiveValue = effective.trim();
      if (prefix.toLowerCase() === "orchard-ovk" && RAW_32_BYTE_HEX.test(effectiveValue)) {
        return "explicit-orchard-viewing-capability";
      }
      return effectiveValue;
    })
    .join("\n");
  if (routed) assertPublicBatchLookupInput(effectivePublicValues);
}

interface OrchardKeyValidation {
  normalize: typeof normalizeViewingKey;
  canonical: (key: NormalizedViewingKey) => void;
}

/**
 * Opens a kept value as a viewing capability for `network`. In `detected` mode an `orchard-fvk:`,
 * `orchard-ivk:` or `orchard-ovk:` prefix sets what the key must be; without one the key's length
 * decides. The caller owns and disposes the capability.
 */
export function openOrchardInput(
  value: string,
  mode: OrchardKeyMode,
  network: ViewerNetwork,
  validation: OrchardKeyValidation,
): OrchardViewingCapability {
  if (mode !== "detected") return OrchardViewingCapability.open(value, mode, network, validation);
  const explicit = ORCHARD_PREFIX.exec(value.trim());
  const prefix = explicit?.[1]?.toLowerCase();
  // The prefix's value, or the whole value without one; the pattern's second group always matches.
  const keyValue = (explicit?.[2] ?? value).trim();
  if (prefix !== undefined && keyValue.length === 0)
    throw new Error(`${prefix}: requires a value.`);
  // The prefix's kind is checked before the key's canonical form, so that a wrong kind is named.
  const capability = OrchardViewingCapability.open(
    keyValue,
    prefix === "orchard-ovk" ? "outgoing" : "automatic",
    network,
    { normalize: validation.normalize },
  );
  try {
    if (prefix === "orchard-fvk" && capability.kind !== "full")
      throw new Error("orchard-fvk: requires a 96-byte Full Viewing Key.");
    if (prefix === "orchard-ivk" && capability.kind !== "incoming")
      throw new Error("orchard-ivk: requires a 64-byte Incoming Viewing Key.");
    validation.canonical(capability.normalized);
    return capability;
  } catch (cause) {
    capability.dispose();
    throw cause;
  }
}
