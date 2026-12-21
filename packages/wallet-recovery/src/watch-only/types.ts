import type { NetworkName } from "@ckd/core/types.js";

type RecoveryWatchOnlyKind =
  | "bitcoin-descriptor"
  | "bitcoin-xpub"
  | "ethereum-xpub"
  | "dash-legacy-xpub"
  | "dash-core-xpub"
  | "dash-coinjoin-xpub"
  | "dash-platform-xpub"
  | "public-key"
  | "identity"
  | "orchard-fvk"
  | "orchard-ivk"
  | "orchard-ovk";

/**
 * Public material a coin's detector recognised: its coin, kind and value, and the network its own
 * form names, if any.
 */
export interface DetectedWatchOnlyMaterial {
  coinId: string;
  kind: RecoveryWatchOnlyKind;
  value: string;
  detectionLabel?: string;
  descriptorPath?: string;
  bundleNetwork?: "mainnet" | "testnet";
}

/** Detected watch-only material as one input of a scan, with its id and label. */
export interface RecoveryWatchOnlyInput extends DetectedWatchOnlyMaterial {
  id: string;
  label: string;
}

/**
 * How a watch-only scan runs: its network, the fewest addresses it reads on each branch, and
 * whether used addresses with no balance are kept.
 */
export interface RecoveryWatchOnlyScanConfig {
  network: NetworkName;
  minimumCount: number;
  includeUsedZeroBalance: boolean;
}

/** A coin variant as watch-only input needs it: its id, label and detector. */
export interface WatchOnlyAdapterLike {
  readonly id: string;
  readonly label: string;
  detectWatchOnly?(raw: string, mode: { auto: boolean }): DetectedWatchOnlyMaterial;
}

export interface ResolvedWatchOnlyTarget {
  adapterId: string;
  material: DetectedWatchOnlyMaterial;
  network?: "mainnet" | "testnet";
  ambiguity?: { kind: "bip32" | "sec1"; depth?: number };
}
