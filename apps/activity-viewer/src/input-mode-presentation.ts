// How the Viewer's fields and their controls look in each mode: Auto detection, or one advanced Dash
// type. Each mode's presentation follows from what the page knows of the fields (InputState), never
// a value; the page's view applies it.
import type { IdentityLookupKind } from "@ckd/dash-network/identity-lookup-input.js";
import type { OrchardInputShape } from "./orchard-boundary-protocol.js";
import type { ViewerMode, ViewerQueryMode } from "./view-types.js";

/** The Identity type's label for the kind of lookup the boundary reads the single field as. */
const IDENTITY_LOOKUP_LABELS: Record<IdentityLookupKind, string> = {
  "identity-id": "Identity ID / public key",
  "identity-id-hex": "Hex Identity ID · explicit public input",
  "registration-transaction": "Registration transition · local owner verification",
  "public-key-hash": "Registered public-key HASH160 · auto-detected",
  "ecdsa-public-key": "ECDSA public key · local HASH160",
  "bls-public-key": "BLS public key · local HASH160",
  "dpns-name": "DPNS name · proof resolved",
};

/** The hex length the advanced Orchard label names for each shape of a kept value. */
const SHAPE_HEX_LENGTH: Record<OrchardInputShape, number> = {
  bundle: 0,
  full: 192,
  incoming: 128,
  "32-byte": 64,
  other: 0,
};

/** What the page knows of the fields and its controls when it presents them. */
export interface InputState {
  readonly queryMode: ViewerQueryMode;
  readonly network: string;
  readonly batchCount: number;
  /** Whether the scope of the query mode holds Orchard input. */
  readonly orchard: boolean;
  readonly lookup: IdentityLookupKind | null;
  readonly shape: OrchardInputShape | undefined;
  readonly outgoing: boolean;
  /** Whether the person pressed Show on the single and on the batch field. */
  readonly revealed: { readonly single: boolean; readonly batch: boolean };
}

/** How the fields and their controls look in one mode. */
export interface ModePresentation {
  readonly privacy: string;
  readonly capability: boolean;
  readonly history: boolean;
  /** Which Show buttons are offered, and which fields show dots. */
  readonly reveal: { readonly single: boolean; readonly batch: boolean };
  readonly concealed: { readonly single: boolean; readonly batch: boolean };
  readonly placeholders: { readonly single: string; readonly batch: string };
  readonly label: string;
  readonly keyMode: string;
  /** The help text, or a bold lead and the text after it. */
  readonly help: string | { readonly lead: string; readonly text: string };
  readonly scanLabel: string;
}

const NONE = { single: false, batch: false } as const;

/** Auto detection: any supported Dash lookup, Orchard input concealed. */
export function autoPresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  return {
    privacy: state.orchard
      ? " Auto detection · viewing keys stay local"
      : " Automatic local detection",
    capability: false,
    history: true,
    reveal: { single: !batch && state.orchard, batch: batch && state.orchard },
    concealed: {
      single: state.orchard && !state.revealed.single,
      batch: state.orchard && !state.revealed.batch,
    },
    placeholders: {
      single: "Core, Platform, Identity, or Orchard viewing key",
      batch: "One Core, Platform, Identity, or Orchard input per line",
    },
    label: "Any supported Dash lookup",
    keyMode: batch
      ? `${state.batchCount.toLocaleString()} input${state.batchCount === 1 ? "" : "s"} · mixed types allowed`
      : state.orchard
        ? "Orchard viewing key · local scan"
        : "Auto detect",
    help: batch
      ? "Enter one value per line. Core, Platform, Identity, and Orchard inputs may be mixed; write each DPNS name as name.dash. Detection happens locally before networking; Orchard pages are fetched once for every detected viewing key."
      : "The type is detected locally before any request. Use Advanced to force a type, or prefixes such as core:, platform:, identity:, orchard-fvk:, orchard-ivk:, and orchard-ovk: for ambiguous values.",
    scanLabel: batch ? "Detect & load mixed batch" : "Detect type & load activity",
  };
}

/** The label of the advanced Orchard type's field: the key kind its value's shape names. */
function orchardKeyMode(state: InputState): string {
  const length = state.shape === undefined ? 0 : SHAPE_HEX_LENGTH[state.shape];
  if (state.queryMode === "batch")
    return `${state.batchCount.toLocaleString()} viewing key${state.batchCount === 1 ? "" : "s"}`;
  if (!state.outgoing && state.shape === "bundle") return "Viewing bundle · FVK";
  if (state.outgoing && length === 64) return "OVK · outgoing only";
  if (state.outgoing) return "Explicit OVK mode";
  if (length === 192) return "FVK · complete view";
  if (length === 128) return "IVK · incoming only";
  if (length === 64) return "32-byte input · select OVK mode";
  return "Auto-detected by length";
}

/**
 * The advanced Orchard type: every value a viewing key of the chosen capability, concealed.
 * @help viewer-input-orchard
 */
function orchardPresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  return {
    privacy: " Key processed locally",
    capability: true,
    history: false,
    reveal: { single: !batch, batch },
    concealed: { single: !state.revealed.single, batch: !state.revealed.batch },
    placeholders: state.outgoing
      ? {
          single: "Paste OVK explicitly labeled Outgoing Viewing Key (64 hex)",
          batch: "One 64-hex OVK per line",
        }
      : {
          single: "Paste viewing bundle, FVK (192), or IVK (128 hex)",
          batch: "One viewing bundle, FVK, or IVK per line",
        },
    label: "Raw Orchard Viewing Key",
    keyMode: orchardKeyMode(state),
    help: {
      lead: "96-byte Full Viewing Key (FVK) is recommended: ",
      text: `it finds received and sent activity, derives note nullifiers, and identifies spent notes. IVK shows received notes only; OVK shows sent outputs only.${batch ? " Enter one key or one-line viewing bundle per line; each verified pool page is reused across the batch." : ""}`,
    },
    scanLabel: batch ? "Scan batch across shielded pool" : "Scan complete shielded pool",
  };
}

/**
 * The advanced Core type: public Dash Core addresses of the selected network.
 * @help viewer-input-dash-core
 */
function corePresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  const mainnet = state.network === "mainnet";
  return {
    privacy: " Public address lookup",
    capability: false,
    history: true,
    reveal: NONE,
    concealed: NONE,
    placeholders: {
      single: mainnet ? "Paste X… or 7… Dash Core address" : "Paste y… or 8… testnet address",
      batch: mainnet
        ? "One X… or 7… Dash Core address per line"
        : "One y… or 8… testnet address per line",
    },
    label: "Dash Core public address",
    keyMode: batch ? `${state.batchCount.toLocaleString()} public addresses` : "Public L1 lookup",
    help: `Queries the Dash-specific DashScan index for Mainnet or Testnet. Its synchronization status and latest indexed block are checked first. ${batch ? "Enter one address per line. " : ""}Public addresses are sent to DashScan; no private or viewing key is used.`,
    scanLabel: batch ? "Load Core address batch" : "Load Core address activity",
  };
}

/**
 * The advanced Platform type: Dash Platform payment addresses of the selected network.
 * @help viewer-input-platform-address
 */
function platformPresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  const mainnet = state.network === "mainnet";
  return {
    privacy: " Proof + public history",
    capability: false,
    history: true,
    reveal: NONE,
    concealed: NONE,
    placeholders: {
      single: mainnet ? "Paste dash1k… Platform address" : "Paste tdash1k… Platform address",
      batch: mainnet
        ? "One dash1k… Platform address per line"
        : "One tdash1k… Platform address per line",
    },
    label: "Dash Platform payment address",
    keyMode: batch
      ? `${state.batchCount.toLocaleString()} Platform addresses`
      : "DIP18 · proof verified",
    help: `Verifies current balance and outgoing nonce with a GroveDB proof, then loads synchronized address totals and transitions from Dash Platform Explorer. ${batch ? "Enter one address per line. " : ""}Public addresses are sent to both network services.`,
    scanLabel: batch ? "Verify Platform address batch" : "Verify state & load Platform history",
  };
}

/**
 * The advanced Identity type: an Identity ID, a public key or its HASH160, or a DPNS name.
 * @help viewer-input-identity
 */
function identityPresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  return {
    privacy: " Public Identity proof + history",
    capability: false,
    history: true,
    reveal: NONE,
    concealed: NONE,
    placeholders: {
      single: "Identity ID, idhex:<hex>, tx:<registration hash>, key, or name",
      batch: "One Identity ID, name, HASH160, public key, or prefixed hash per line",
    },
    label: "Dash Platform Identity lookup",
    keyMode: batch
      ? `${state.batchCount.toLocaleString()} Identity lookups`
      : IDENTITY_LOOKUP_LABELS[state.lookup ?? "identity-id"],
    help: `Accepts ${batch ? "one value per line: " : ""}a public Base58 Identity ID, idhex:<64-hex Identity ID>, tx:<64-hex registration transition>, the 40-hex HASH160 fingerprint of a registered public key, a compressed ECDSA/BLS public key, or a DPNS name with or without .dash. A bare hex value of 32 digits or more is refused as possible key material${batch ? ", and in a batch each DPNS name needs .dash" : "; write a DPNS name of hex digits as name.dash"}.`,
    scanLabel: batch ? "Verify Identity batch & load activity" : "Verify Identity & load activity",
  };
}

export const ADVANCED_PRESENTATIONS: Record<ViewerMode, (state: InputState) => ModePresentation> = {
  shielded: orchardPresentation,
  core: corePresentation,
  platform: platformPresentation,
  identity: identityPresentation,
};
