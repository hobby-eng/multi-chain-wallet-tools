/** The networks on which the Viewer and the Scanner read Dash. */
export type ViewerNetwork = "mainnet" | "testnet";
/**
 * The kind of an Orchard viewing key: `full` sees received and sent notes and spends, `incoming`
 * received notes only, `outgoing` sent notes only.
 */
export type ViewerKeyKind = "full" | "incoming" | "outgoing";

export interface ShieldedEncryptedNote {
  cmx: Uint8Array;
  nullifier: Uint8Array;
  cvNet: Uint8Array;
  encryptedNote: Uint8Array;
}

/**
 * One proof-verified page of the shielded pool: its encrypted notes in pool order and the proof's
 * heights, time in Unix milliseconds and protocol version.
 */
export interface ShieldedPage {
  notes: ShieldedEncryptedNote[];
  proofHeight: bigint;
  coreChainLockedHeight: number;
  timeMs: bigint;
  protocolVersion: number;
}

/**
 * Where pages of the shielded pool come from. connect() runs before fetchPage, which reads `count`
 * notes from the pool position `startPosition`.
 */
export interface ShieldedPageSource {
  connect(): Promise<void>;
  fetchPage(startPosition: bigint, count: number): Promise<ShieldedPage>;
}

export interface DecryptedNoteView {
  value: bigint;
  addressRaw: string;
  address: string;
  memoHex: string;
  memo: string;
  noteNullifier?: string;
}

export interface ScannedMatch {
  position: bigint;
  cmx: string;
  actionNullifier: string;
  incoming?: DecryptedNoteView;
  outgoing?: DecryptedNoteView;
}

type ActivityDirection = "received" | "sent" | "self";

/**
 * A recovered note and what it is for the key: received, sent, or self for change. `spent` is set
 * only with a full viewing key; values are in credits.
 */
export interface ShieldedActivity {
  position: bigint;
  cmx: string;
  actionNullifier: string;
  direction: ActivityDirection;
  incoming?: DecryptedNoteView;
  outgoing?: DecryptedNoteView;
  spent?: boolean;
  spentAtPosition?: bigint;
}

/**
 * The activity a ledger holds: its records in pool order, and the totals in credits that the key's
 * kind can know; a total it cannot know is null. `complete` when the scan reached the end of the
 * pool.
 *
 * Only a full key decrypts both legs of a note, so only it tells change and transfers within the
 * wallet (`selfOrChange`) from external flows (`receivedExternal`, `sentExternal`). The visible
 * totals sum every note the key decrypts as received or as sent, change and self-transfers
 * included: all a one-sided key can say (AUD-042-FUN003).
 */
export interface ActivitySnapshot {
  records: ShieldedActivity[];
  scannedNotes: bigint;
  proofHeight: bigint;
  protocolVersion: number;
  complete: boolean;
  keyKind: ViewerKeyKind;
  balance: bigint | null;
  receivedExternal: bigint | null;
  sentExternal: bigint | null;
  selfOrChange: bigint | null;
  /** Every received note's value; null for an outgoing-only key. */
  receivedVisible: bigint | null;
  /** Every sent output's value; null for an incoming-only key. */
  sentVisible: bigint | null;
}
