import type { NetworkName } from "@ckd/core/types.js";

/** The networks the recovery scan reads. */
export type RecoveryNetwork = NetworkName;

/** The most Dash Core addresses one core.address-info request asks for. */
export const RECOVERY_CORE_ADDRESS_BATCH = 100;
/** The most Platform addresses one platform.addresses request asks for. */
export const RECOVERY_PLATFORM_ADDRESS_BATCH = 100;

/**
 * The metadata of a proof-verified Platform answer: the Platform and Core chain-locked heights, the
 * protocol version, and the time in Unix milliseconds; 64-bit values as decimal text.
 */
export interface ProofMetadataView {
  height: string;
  coreChainLockedHeight: number;
  protocolVersion: number;
  timeMs: string;
}
interface PlatformAddressInfoView {
  balance: string;
  nonce: string;
}
/**
 * Each asked Platform address with its balance in credits and nonce, as decimal text, or null when
 * it does not exist; with the proof's metadata.
 */
export interface PlatformAddressBatchView {
  entries: Array<[string, PlatformAddressInfoView | null]>;
  metadata: ProofMetadataView;
}
/**
 * A Platform address's or Identity's history in brief, from Platform Explorer: counts, balance and
 * totals in credits as decimal text, its first and last activity, and the explorer's indexed
 * height.
 */
export interface PlatformHistorySummaryView {
  resource: string;
  balance: string;
  transactionCount: number;
  incomingCount: number;
  outgoingCount: number;
  totalReceived: string;
  totalSent: string;
  totalFees: string | null;
  firstSeen: string | null;
  lastSeen: string | null;
  indexedHeight: number;
  fundingCoreTx?: string;
}
/**
 * A Dash Core transaction as the Identity scan reads it: its type, time, the addresses of its
 * inputs, and for an asset lock each credit output's amount in duffs and public key hash.
 */
export interface DashCoreTransactionView {
  hash: string;
  type: string;
  timestamp: string | null;
  inputAddresses: string[];
  assetLockCreditOutputs: Array<{ amount: string; publicKeyHash: string }>;
}
export interface IdentityView {
  identifier: string;
  balance: string;
  revision: string;
}
/**
 * The Platform Identities a public key hash finds, with proof metadata, the number of proof queries
 * made and the DAPI duration of each in milliseconds.
 */
export interface IdentityLookupView {
  identities: IdentityView[];
  metadata: ProofMetadataView;
  proofQueries: number;
  dapiDurationsMs: number[];
}
interface ShieldedNoteView {
  cmx: Uint8Array;
  nullifier: Uint8Array;
  cvNet: Uint8Array;
  encryptedNote: Uint8Array;
}
/** One proof-verified page of encrypted Orchard notes, in pool order, with the proof's metadata. */
export interface ShieldedPageView {
  notes: ShieldedNoteView[];
  metadata: ProofMetadataView;
}

export type DashRecoveryRequestInput =
  | { operation: "core.status"; payload: { network: RecoveryNetwork } }
  | { operation: "core.tip"; payload: { network: RecoveryNetwork } }
  | { operation: "core.address-info"; payload: { network: RecoveryNetwork; addresses: string[] } }
  | { operation: "core.address-history"; payload: { network: RecoveryNetwork; address: string } }
  | { operation: "core.transaction"; payload: { network: RecoveryNetwork; hash: string } }
  | { operation: "platform.addresses"; payload: { network: RecoveryNetwork; addresses: string[] } }
  | {
      operation: "platform.address-history";
      payload: { network: RecoveryNetwork; address: string };
    }
  | {
      operation: "platform.identity-by-public-key-hash";
      payload: { network: RecoveryNetwork; publicKeyHashHex: string };
    }
  | {
      operation: "platform.identity-history";
      payload: { network: RecoveryNetwork; identifier: string };
    }
  | {
      operation: "shielded.page";
      payload: { network: RecoveryNetwork; startPosition: string; count: number };
    };
