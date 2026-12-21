// How the Viewer's fields and their controls look in each mode: Auto detection, or one advanced Dash
// type. Each mode's presentation follows from what the page knows of the fields (InputState), never
// a value; the page's view applies it.
import {
  BATCH_DPNS_NAME_ADVICE,
  type IdentityLookupKind,
} from "@ckd/dash-network/identity-lookup-input.js";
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
      single: "Address, txid:, protx:, Identity, DPNS name or viewing key",
      batch: "One address, txid:, protx:, Identity or viewing key per line",
    },
    label: "Any supported Dash lookup",
    keyMode: batch
      ? `${state.batchCount.toLocaleString()} input${state.batchCount === 1 ? "" : "s"} · mixed types allowed`
      : state.orchard
        ? "Orchard viewing key · local scan"
        : "Auto detect",
    help: batch
      ? "Enter one value per line. Addresses, txid: and protx: hashes, Identity lookups and Orchard keys may be mixed; write each DPNS name as name.dash. Detection happens locally before networking; Orchard pages are fetched once for every detected viewing key."
      : "The type is detected locally before any request. Write a transaction as txid:<hash> and a masternode as protx:<ProTx hash>: a bare 64-hex value could be a private key and is refused. Use Advanced to force a type, or the prefixes core:, platform:, identity:, orchard-fvk:, orchard-ivk: and orchard-ovk: for ambiguous values.",
    scanLabel: batch ? "Detect and load mixed batch" : "Detect type and load activity",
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
      single: mainnet ? "Any X… or 7… Dash Core address" : "Any y… or 8… testnet address",
      batch: mainnet
        ? "One X… or 7… Dash Core address per line"
        : "One y… or 8… testnet address per line",
    },
    label: "Dash Core public address",
    keyMode: batch ? `${state.batchCount.toLocaleString()} public addresses` : "Public L1 lookup",
    help: `Any Dash Core address works, whatever path made it: BIP44, CoinJoin (DIP9), a legacy mobile wallet, masternode collateral or Identity funding. The Viewer reads the address, not the path. DashScan's synchronization and latest indexed block are checked first. ${batch ? "Enter one address per line. " : ""}The address is sent to DashScan; no private or viewing key is used.`,
    scanLabel: batch ? "Load Core address batch" : "Load Core address activity",
  };
}

/** The refusal of a bare hash, which the hash types' help repeats. */
const BARE_HASH_NOTE = "a bare 64-hex value could be a private key and is refused.";

/**
 * The advanced transaction type: one Dash Core transaction, written txid:<hash>.
 * @help viewer-input-dash-transaction
 */
function transactionPresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  return {
    privacy: " Public transaction lookup",
    capability: false,
    history: true,
    reveal: NONE,
    concealed: NONE,
    placeholders: {
      single: "txid:<64-hex transaction ID>",
      batch: "One txid:<64-hex transaction ID> per line",
    },
    label: "Dash Core transaction",
    keyMode: batch ? `${state.batchCount.toLocaleString()} transactions` : "txid: · DashScan",
    help: `Shows one transaction from DashScan: inputs, outputs, amounts, fee, confirmations, time and the fields of a special transaction. A masternode registration (ProRegTx) also shows its masternode. Write the ID as txid:<hash>; ${BARE_HASH_NOTE} ${batch ? "Enter one transaction per line. " : ""}The ID is sent to DashScan.`,
    scanLabel: batch ? "Load transaction batch" : "Load transaction",
  };
}

/**
 * The advanced masternode type: a masternode by its ProTx hash, written protx:<hash>.
 * @help viewer-input-dash-masternode
 */
function masternodePresentation(state: InputState): ModePresentation {
  const batch = state.queryMode === "batch";
  return {
    privacy: " Public masternode lookup",
    capability: false,
    history: true,
    reveal: NONE,
    concealed: NONE,
    placeholders: {
      single: "protx:<64-hex ProTx hash>",
      batch: "One protx:<64-hex ProTx hash> per line",
    },
    label: "Dash masternode",
    keyMode: batch ? `${state.batchCount.toLocaleString()} masternodes` : "protx: · DashScan",
    help: `Shows a masternode from DashScan by its ProTx hash, the ID of its registration: status, service, collateral, payout, owner and voting addresses, last payment and the newest transactions of its addresses. Write the hash as protx:<hash>; ${BARE_HASH_NOTE} ${batch ? "Enter one masternode per line. " : ""}The hash is sent to DashScan; no key is needed.`,
    scanLabel: batch ? "Load masternode batch" : "Load masternode",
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
    scanLabel: batch ? "Verify Platform address batch" : "Verify state and load Platform history",
  };
}

/** What an Identity lookup takes, as the Identity type's help lists it. */
const IDENTITY_LOOKUPS =
  "a public Base58 Identity ID, idhex:<64-hex Identity ID>, tx:<64-hex registration transition>, the 40-hex HASH160 fingerprint of a registered public key, a compressed ECDSA/BLS public key, or a DPNS name";
/** The refusal of a bare hex value that the Identity type's help names. */
const KEY_MATERIAL_REFUSAL =
  "A bare hex value of 32 digits or more is refused as possible key material";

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
      batch: "One Identity ID, name.dash, HASH160, public key, or prefixed hash per line",
    },
    label: "Dash Platform Identity lookup",
    keyMode: batch
      ? `${state.batchCount.toLocaleString()} Identity lookups`
      : IDENTITY_LOOKUP_LABELS[state.lookup ?? "identity-id"],
    // Single takes a DPNS name with or without .dash; a batch only with it, as its check says
    // (field-values.ts), so that no line of a key wrapped over the batch passes as a name.
    help: batch
      ? `Accepts one value per line: ${IDENTITY_LOOKUPS}. ${BATCH_DPNS_NAME_ADVICE} ${KEY_MATERIAL_REFUSAL}.`
      : `Accepts ${IDENTITY_LOOKUPS} with or without .dash. ${KEY_MATERIAL_REFUSAL}; write a DPNS name of hex digits as name.dash.`,
    scanLabel: batch
      ? "Verify Identity batch and load activity"
      : "Verify Identity and load activity",
  };
}

export const ADVANCED_PRESENTATIONS: Record<ViewerMode, (state: InputState) => ModePresentation> = {
  shielded: orchardPresentation,
  core: corePresentation,
  transaction: transactionPresentation,
  masternode: masternodePresentation,
  platform: platformPresentation,
  identity: identityPresentation,
};
