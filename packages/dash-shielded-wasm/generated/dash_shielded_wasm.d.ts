/* tslint:disable */
/* eslint-disable */

/**
 * Derives one Dash Orchard account under ZIP 32 from `seed` (32 to 252 bytes), for coin type 5
 * (mainnet) or 1 (testnet) and an account below 2^31, and its external addresses at diversifier
 * indexes `start` to `start + count - 1` (`count` 1 to 50). Returns JSON with the official raw
 * encodings in hex: `spendingKey`, `fullViewingKey`, `incomingViewingKey`,
 * `outgoingViewingKey` and `rows` of `{ index, rawAddress }`; Dash's Bech32m display encoding is
 * applied in TypeScript. `seed` is overwritten before return, on success or refusal; a refusal is
 * thrown as its text.
 */
export function derive_shielded_json(
  seed: Uint8Array,
  coin_type: number,
  account: number,
  start: number,
  count: number,
): string;

/**
 * r" Trial-decrypts a Dash Platform DAPI page with a raw FullViewingKey, which has no spending
 * r" authority.
 * The page is one DAPI page of notes starting at `start_position`, its four fields side
 * by side: `cmx`, `nullifiers`, `cv_net` and `encrypted_notes`. Returns the JSON of the
 * notes the key finds. The key buffer is overwritten before return, on success or
 * refusal; a refusal is thrown as its text.
 */
export function scan_shielded_batch_json(
  key: Uint8Array,
  start_position: bigint,
  cmx: Uint8Array | number[],
  nullifiers: Uint8Array | number[],
  cv_net: Uint8Array | number[],
  encrypted_notes: Uint8Array | number[],
): string;

/**
 * r" Scans a Dash Platform DAPI page with a raw IncomingViewingKey: outgoing notes and
 * r" nullifiers are not available.
 * The page is one DAPI page of notes starting at `start_position`, its four fields side
 * by side: `cmx`, `nullifiers`, `cv_net` and `encrypted_notes`. Returns the JSON of the
 * notes the key finds. The key buffer is overwritten before return, on success or
 * refusal; a refusal is thrown as its text.
 */
export function scan_shielded_incoming_batch_json(
  key: Uint8Array,
  start_position: bigint,
  cmx: Uint8Array | number[],
  nullifiers: Uint8Array | number[],
  cv_net: Uint8Array | number[],
  encrypted_notes: Uint8Array | number[],
): string;

/**
 * r" Recovers the outgoing notes of a Dash Platform DAPI page with a raw OutgoingViewingKey:
 * r" balance and spent notes are not available.
 * The page is one DAPI page of notes starting at `start_position`, its four fields side
 * by side: `cmx`, `nullifiers`, `cv_net` and `encrypted_notes`. Returns the JSON of the
 * notes the key finds. The key buffer is overwritten before return, on success or
 * refusal; a refusal is thrown as its text.
 */
export function scan_shielded_outgoing_batch_json(
  key: Uint8Array,
  start_position: bigint,
  cmx: Uint8Array | number[],
  nullifiers: Uint8Array | number[],
  cv_net: Uint8Array | number[],
  encrypted_notes: Uint8Array | number[],
): string;

/**
 * Checks the canonical raw FullViewingKey encoding, offline; throws the refusal as its text. The
 * buffer is overwritten before return, on success or refusal.
 */
export function validate_full_viewing_key(full_viewing_key: Uint8Array): void;

/**
 * Checks the canonical raw IncomingViewingKey encoding, offline; throws the refusal as its text.
 * The buffer is overwritten before return, on success or refusal.
 */
export function validate_incoming_viewing_key(incoming_viewing_key: Uint8Array): void;

/**
 * Checks the fixed-width raw OutgoingViewingKey encoding: every 32-byte value is one. The buffer is
 * overwritten before return.
 */
export function validate_outgoing_viewing_key(outgoing_viewing_key: Uint8Array): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly derive_shielded_json: (
    a: number,
    b: number,
    c: number,
    d: any,
    e: number,
    f: number,
    g: number,
    h: number,
  ) => void;
  readonly scan_shielded_batch_json: (
    a: number,
    b: number,
    c: number,
    d: any,
    e: bigint,
    f: number,
    g: number,
    h: number,
    i: number,
    j: number,
    k: number,
    l: number,
    m: number,
  ) => void;
  readonly scan_shielded_incoming_batch_json: (
    a: number,
    b: number,
    c: number,
    d: any,
    e: bigint,
    f: number,
    g: number,
    h: number,
    i: number,
    j: number,
    k: number,
    l: number,
    m: number,
  ) => void;
  readonly scan_shielded_outgoing_batch_json: (
    a: number,
    b: number,
    c: number,
    d: any,
    e: bigint,
    f: number,
    g: number,
    h: number,
    i: number,
    j: number,
    k: number,
    l: number,
    m: number,
  ) => void;
  readonly validate_full_viewing_key: (a: number, b: number, c: number, d: any) => void;
  readonly validate_incoming_viewing_key: (a: number, b: number, c: number, d: any) => void;
  readonly validate_outgoing_viewing_key: (a: number, b: number, c: number, d: any) => void;
  readonly __wbindgen_externrefs: WebAssembly.Table;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
  readonly __wbindgen_export: (a: number, b: number) => number;
  readonly __wbindgen_export2: (a: number, b: number, c: number) => void;
  readonly __wbindgen_export3: (a: number) => void;
  readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;
